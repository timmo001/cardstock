/**
 * Saving a card for chats: a still of its front as a PNG, or the card
 * opening as an MP4 or a GIF. Each draws the card offscreen at a fixed size
 * and steps the timeline and the particles one frame at a time, so the file
 * comes out the same however fast the device is. An MP4 carries the card's
 * sounds and music too, rendered offline on the same cues the frames use, so
 * they land where a tap would play them. A GIF's colours and file are
 * worked out in a worker the page passes in, while the page draws the next
 * frame. The MP4 encoder loads only when an MP4 is made. Browser only: the
 * CLI runs it in headless Chromium.
 */
import { Effect, Option, Schema } from "effect";
import type { Picture } from "./designs/define.ts";
import { gifEncoding } from "./gif.ts";
import { paintBackdrop } from "./render/backdrop.ts";
import {
  buildCardScene,
  type CardScene,
  type Framing,
  frontOnly,
  wholeCard,
} from "./render/scene.ts";
import type { Card } from "./schema.ts";
import { type CardStage, stagesOf } from "./render/timeline.ts";
import {
  createMasterBus,
  loadSound,
  musicOf,
  slideDelay,
  soundUrls,
  startMusicAt,
  trimExportPeaks,
} from "./sounds/index.ts";
import { dimensionsOf, type Dimensions } from "./size.ts";

export class ExportError extends Schema.TaggedError<ExportError>()(
  "ExportError",
  {
    message: Schema.String,
    cause: Schema.optional(Schema.Defect()),
  },
) {}

export const exportKinds = ["still", "mp4", "gif"] as const;

export type ExportKind = (typeof exportKinds)[number];

export interface ExportOptions {
  /** The card's pictures, decoded, by media id. */
  readonly images?: ReadonlyMap<string, Picture> | undefined;
  /** The card's music, as encoded audio, for an MP4's sound. */
  readonly music?: ArrayBuffer | undefined;
  /** The colour behind the card. Defaults to Cardstock's own plum. */
  readonly background?: string;
  /** Called as frames are made, from 0 to 1. */
  readonly onProgress?: (done: number) => void;
  /**
   * Starts the worker a GIF is encoded in, built from `gif-worker.ts`, so
   * the page only draws its frames; without one it's encoded in place.
   */
  readonly gifWorker?: (() => Worker) | undefined;
}

interface Size {
  readonly width: number;
  readonly height: number;
  readonly framing: (card: Dimensions) => Framing;
  /** Frames a second; a still has one frame. */
  readonly fps: number;
}

/**
 * A still is a phone-sized picture of the front, turned to suit a wide card,
 * or of the full view for a card with no card to show. Videos are square, so
 * the envelope and the open card both fit; a GIF is smaller and slower, as
 * every frame is a whole picture.
 */
const sizes = {
  still: { width: 1080, height: 1350, framing: frontOnly, fps: 1 },
  mp4: { width: 720, height: 720, framing: wholeCard, fps: 30 },
  gif: { width: 480, height: 480, framing: wholeCard, fps: 15 },
} satisfies { readonly [Kind in ExportKind]: Size };

/** `kind`'s size for `card`: a still of a wider-than-tall card lies on its side. */
const sizeFor = (forCard: Card, kind: ExportKind): Size => {
  const size = sizes[kind];
  const card = dimensionsOf(forCard);

  if (kind !== "still" || card.width <= card.height) return size;

  return card.width === card.height
    ? { ...size, height: size.width }
    : { ...size, width: size.height, height: size.width };
};

export const exportTypes = {
  still: { extension: "png", type: "image/png" },
  mp4: { extension: "mp4", type: "video/mp4" },
  gif: { extension: "gif", type: "image/gif" },
} as const satisfies {
  readonly [Kind in ExportKind]: {
    readonly extension: string;
    readonly type: string;
  };
};

const backdrop = "#221b25";

/** The pauses in a video, in seconds, at each stage on the way through. */
const holds = {
  cracker: 0.8,
  sealed: 0.6,
  out: 1,
  open: 1.4,
  full: 2.5,
} as const;

/** The pause at the end, on the inside or the full view. */
const lastHold = 2.5;

/** The pause on an open pop-up book, long enough to tap its pieces in turn. */
const bookHold = 6;

const attempt = <A>(message: string, run: () => Promise<A>) =>
  Effect.tryPromise({
    try: run,
    catch: (cause) => new ExportError({ message, cause }),
  });

/** The card's scene at `kind`'s size, and a 2D copy of each frame to save. */
const record = Effect.fnUntraced(function* (
  card: Card,
  kind: ExportKind,
  options: ExportOptions,
) {
  const size = sizeFor(card, kind);
  const canvas = document.createElement("canvas");

  const scene = yield* buildCardScene(canvas, card, {
    images: options.images,
  });

  scene.fit(size.width, size.height, size.framing(scene.size), 1);
  yield* scene.ready;

  const copy = new OffscreenCanvas(size.width, size.height);
  const paint = copy.getContext("2d", { willReadFrequently: kind === "gif" });

  if (paint === null) {
    return yield* new ExportError({ message: "This browser can't draw it" });
  }

  // The scene is see-through, as on the page, so its shadows fall on the
  // background behind it exactly as they do there
  const capture = () => {
    if (scene.backdrop === undefined) {
      paint.fillStyle = options.background ?? backdrop;
      paint.fillRect(0, 0, size.width, size.height);
    } else {
      paintBackdrop(paint, scene.backdrop, size.width, size.height);
    }

    paint.drawImage(canvas, 0, 0, size.width, size.height);
  };

  return { scene, size, copy, paint, capture };
});

/**
 * When a video's sounds play, in seconds into it: the snap as a cracker's
 * pulled, if it has one, the flap as the envelope starts to open, if it has
 * one, and the cover's sound and the music as the card starts to open, or at
 * once for a card that's only a full view.
 */
interface Cues {
  readonly snap: number | undefined;
  readonly flap: number | undefined;
  readonly open: number;
  /** When the music starts: as it opens, or once out of the envelope. */
  readonly music: number;
}

/** The video's frames: how many, how to draw each one, and its sound's cues. */
const reel = (
  scene: CardScene,
  fps: number,
  musicStarts: Card["musicStarts"],
) => {
  const order: readonly CardStage[] = stagesOf(
    scene.opening,
    scene.withCracker,
  );

  const at = (stage: CardStage) => scene.timeline.labels[stage] ?? 0;

  // A pause at each stage, then the way to the next, the last held longest
  const parts = order.flatMap((stage, index) => {
    const next = order[index + 1];

    // A pop-up book stays open a while, as its pieces come to life
    const hold =
      stage === "open" &&
      (scene.opening === "pop-up" || scene.opening === "world")
        ? bookHold
        : holds[stage];

    const pause = {
      from: at(stage),
      to: at(stage),
      seconds: next === undefined ? lastHold : hold,
      into: undefined,
    };

    return next === undefined
      ? [pause]
      : [
          pause,
          {
            from: at(stage),
            to: at(next),
            seconds: at(next) - at(stage),
            into: next,
          },
        ];
  });

  const seconds = parts.reduce((total, part) => total + part.seconds, 0);

  // A move starts where a tap would, so its sounds go there, as the player
  // plays them on reaching each stage
  const starts = new Map<CardStage, number>();
  let clock = 0;

  for (const part of parts) {
    if (part.into !== undefined) starts.set(part.into, clock);
    clock += part.seconds;
  }

  const opened = order.includes("open") ? "open" : "full";
  const afterSealed = order[order.indexOf("sealed") + 1];

  const flap =
    order.includes("sealed") && afterSealed !== undefined
      ? starts.get(afterSealed)
      : undefined;

  const open = starts.get(opened) ?? 0;

  const cues: Cues = {
    snap: order[0] === "cracker" ? starts.get("sealed") : undefined,
    flap,
    open,
    music: musicStarts === "out" && flap !== undefined ? flap : open,
  };

  /** Where the timeline is `elapsed` seconds in. */
  const playhead = (elapsed: number) => {
    let start = 0;

    for (const part of parts) {
      if (elapsed < start + part.seconds) {
        return part.from === part.to ? part.from : part.from + elapsed - start;
      }

      start += part.seconds;
    }

    return parts.at(-1)?.to ?? 0;
  };

  return {
    count: Math.ceil(seconds * fps),
    seconds,
    cues,
    draw: Effect.fnUntraced(function* (frame: number) {
      const elapsed = frame / fps;

      yield* scene.holdVideos(elapsed);
      scene.timeline.seek(playhead(elapsed), false);
      // Music played by hand is played steadily from when the card opens
      scene.autoplay(elapsed - cues.open, elapsed);
      scene.draw(elapsed, frame === 0 ? 0 : 1 / fps);
    }),
  };
};

/** The sample rate of an MP4's sound. */
const sampleRate = 48_000;

/**
 * The video's sound, rendered offline: the paper sounds and the card's
 * music on `cues`, `seconds` long. A sound that won't load is left out.
 */
const soundtrack = Effect.fnUntraced(function* (
  cues: Cues,
  seconds: number,
  track: Card["track"],
  music: ArrayBuffer | undefined,
) {
  const context = new OfflineAudioContext(
    2,
    Math.ceil(seconds * sampleRate),
    sampleRate,
  );

  const bus = createMasterBus(context, { muted: false });

  const [flap, slide, open, snap, played] = yield* Effect.all(
    [
      loadSound(context, soundUrls.flap),
      loadSound(context, soundUrls.slide),
      loadSound(context, soundUrls.open),
      loadSound(context, soundUrls.snap),
      musicOf(context, track, music),
    ],
    { concurrency: "unbounded" },
  );

  const play = (buffer: AudioBuffer | undefined, when: number | undefined) => {
    if (buffer === undefined || when === undefined) return;

    const source = context.createBufferSource();

    source.buffer = buffer;
    source.connect(bus.foleyBus);
    source.start(when);
  };

  // A cracker snaps a moment into its pull, before the envelope's opened
  play(snap, cues.snap === undefined ? undefined : cues.snap + 0.25);
  play(flap, cues.flap);
  play(slide, cues.flap === undefined ? undefined : cues.flap + slideDelay);

  play(open, cues.open);

  if (played !== undefined) {
    startMusicAt(context, bus.musicBus, played, cues.music);
  }

  const rendered = yield* attempt("Couldn't make the sound", () =>
    context.startRendering(),
  );

  return trimExportPeaks(rendered);
});

const still = Effect.fnUntraced(function* (card: Card, options: ExportOptions) {
  const { scene, copy, capture } = yield* record(card, "still", options);

  // The front, or the full view of a card that's only ever that
  scene.timeline.seek(scene.opening === "page" ? "full" : "out", false);
  yield* scene.holdVideos(0);
  // A moment in, so the particles have spread and the light sits straight
  scene.draw(Math.PI * 0.95, 0);
  capture();
  options.onProgress?.(1);

  return yield* attempt("Couldn't save the picture", () =>
    copy.convertToBlob({ type: exportTypes.still.type }),
  );
});

const mp4 = Effect.fnUntraced(function* (card: Card, options: ExportOptions) {
  const { width, height, fps } = sizes.mp4;

  // The video encoder is a quarter of a megabyte, so it's fetched when a
  // video is saved rather than with the editor (see `mp4.ts`)
  const {
    AudioBufferSource,
    BufferTarget,
    CanvasSource,
    canEncodeVideo,
    getFirstEncodableAudioCodec,
    Mp4OutputFormat,
    Output,
    QUALITY_HIGH,
  } = yield* attempt(
    "Couldn't load the video encoder",
    () => import("./mp4.ts"),
  );

  const supported = yield* attempt("Couldn't check for MP4", () =>
    canEncodeVideo("avc", { width, height }),
  );

  if (!supported) {
    return yield* new ExportError({
      message: "This browser can't make an MP4. Try a GIF.",
    });
  }

  const { scene, copy, capture } = yield* record(card, "mp4", options);
  const target = new BufferTarget();

  const output = new Output({
    format: new Mp4OutputFormat({ fastStart: "in-memory" }),
    target,
  });

  const source = new CanvasSource(copy, {
    codec: "avc",
    quality: QUALITY_HIGH,
  });

  output.addVideoTrack(source, { frameRate: fps });

  const frames = reel(scene, fps, card.musicStarts);

  // Sound is a bonus, as it is in the viewer: a browser that can't encode or
  // render it still saves the video, silent, rather than with an empty track
  const codec = yield* Effect.tryPromise(() =>
    getFirstEncodableAudioCodec(["aac", "opus"], {
      numberOfChannels: 2,
      sampleRate,
      quality: QUALITY_HIGH,
    }),
  ).pipe(Effect.orElseSucceed(() => null));

  const sound =
    codec === null
      ? Option.none<AudioBuffer>()
      : yield* soundtrack(
          frames.cues,
          frames.seconds,
          card.track,
          options.music,
        ).pipe(Effect.option);

  const audio =
    codec === null || Option.isNone(sound)
      ? undefined
      : new AudioBufferSource({ codec, quality: QUALITY_HIGH });

  if (audio !== undefined) output.addAudioTrack(audio);

  yield* attempt("Couldn't start the video", () => output.start());

  if (audio !== undefined && Option.isSome(sound)) {
    yield* attempt("Couldn't add the sound", () => audio.add(sound.value));
    audio.close();
  }

  for (let frame = 0; frame < frames.count; frame++) {
    yield* frames.draw(frame);
    capture();
    yield* attempt("Couldn't add a frame", () =>
      source.add(frame / fps, 1 / fps),
    );
    options.onProgress?.((frame + 1) / frames.count);
  }

  yield* attempt("Couldn't finish the video", () => output.finalize());

  if (target.buffer === null) {
    return yield* new ExportError({ message: "The video came out empty" });
  }

  return new Blob([target.buffer], { type: exportTypes.mp4.type });
});

const gif = Effect.fnUntraced(function* (card: Card, options: ExportOptions) {
  const { scene, size, paint, capture } = yield* record(card, "gif", options);
  const { width, height, fps } = size;
  const frames = reel(scene, fps, card.musicStarts);

  // The colours and the file are worked out in a worker, where there is
  // one, while the page draws the next frame
  const encoding = yield* gifEncoding(options.gifWorker);

  for (let frame = 0; frame < frames.count; frame++) {
    yield* frames.draw(frame);
    capture();

    const { data } = paint.getImageData(0, 0, width, height);

    yield* attempt("Couldn't make the GIF", () =>
      encoding.add(data, width, height, 1000 / fps),
    );
    options.onProgress?.((frame + 1) / frames.count);
    // Lets the page draw between frames, such as the progress
    yield* Effect.sleep(0);
  }

  const bytes = yield* attempt("Couldn't make the GIF", () =>
    encoding.finish(),
  );

  return new Blob([bytes], { type: exportTypes.gif.type });
});

const makers = { still, mp4, gif } as const;

/** Saves `card` as `kind`: a PNG of its front, or an MP4 or GIF of it opening. */
export const exportCard = (
  card: Card,
  kind: ExportKind,
  options: ExportOptions = {},
) => Effect.scoped(makers[kind](card, options));

/** A file name for the export, from the card's occasion. */
export const exportName = (card: Card, kind: ExportKind) => {
  const name = card.occasion
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, "-")
    .replace(/^-|-$/gu, "");

  return `${name === "" ? "card" : name}.${exportTypes[kind].extension}`;
};
