/**
 * The card's sounds, through Web Audio: the envelope's flap, the card sliding
 * out and the cover turning, as short CC0 samples (see README.md), and the
 * card's own music, a track or a tune the app plays, which loops once the
 * card is open. Browsers keep audio
 * silent until a tap, so `wake` is called from the first one. A mute turns
 * the whole board down at once. A saved video renders the same sounds and
 * fade offline, so it sounds as the card does.
 */
import { Effect, Option } from "effect";
import type { PlayIdValue } from "../registry.ts";
import type { Tune } from "../schema.ts";
import { liveTune, renderTune } from "../tunes/index.ts";
import flapUrl from "./flap.mp3";
import openUrl from "./open.mp3";
import slideUrl from "./slide.mp3";

export type CardSound = "flap" | "slide" | "open" | "snap";

/** The sounds that are recordings; a cracker's snap is made, by `snapSound`. */
export const soundUrls = {
  flap: flapUrl,
  slide: slideUrl,
  open: openUrl,
} satisfies {
  readonly [Sound in Exclude<CardSound, "snap">]: string;
};

/**
 * A cracker's snap, made on `context`: a sharp crack of noise that dies in
 * a few hundredths of a second over a short low thump, as card snapping does.
 */
export const snapSound = (context: BaseAudioContext) => {
  const seconds = 0.45;
  const rate = context.sampleRate;
  const buffer = context.createBuffer(1, Math.ceil(seconds * rate), rate);
  const samples = buffer.getChannelData(0);
  // A steady noise, the same each time, so a saved video sounds the same
  let seed = 7;

  for (let index = 0; index < samples.length; index++) {
    const time = index / rate;

    seed = (seed * 16_807) % 2_147_483_647;

    const noise = (seed / 2_147_483_647) * 2 - 1;
    const crackle = noise * Math.exp(-time * 55) * 0.9;
    const tail = noise * Math.exp(-time * 9) * 0.12;

    const thump =
      Math.sin(time * Math.PI * 2 * 85) * Math.exp(-time * 18) * 0.5;

    samples[index] = crackle + tail + thump;
  }

  return buffer;
};

/** How long after the flap the card starts sliding out, in seconds. */
export const slideDelay = 0.65;

export interface SoundBoardOptions {
  /** The card's music, as encoded audio, when it has some. */
  readonly music?: ArrayBuffer | undefined;
  /** The card's tune, which plays as its music instead, when it has one. */
  readonly tune?: Tune | undefined;
  /**
   * How the person plays the tune themselves, if they do: then it doesn't
   * play by itself, only as they tap or turn.
   */
  readonly play?: PlayIdValue | undefined;
  readonly muted: boolean;
}

export interface SoundBoard {
  /** Lets audio play; call it from a tap or a key press. */
  readonly wake: () => void;
  /** Whether audio can be heard, which a browser may hold back till a tap. */
  readonly running: () => boolean;
  /** Calls `listener` as that changes. */
  readonly onRunning: (listener: () => void) => void;
  /** Plays a sound, `delay` seconds from now. */
  readonly play: (sound: CardSound, delay?: number) => void;
  /** Starts the card's music, fading in, looping until the page closes. */
  readonly startMusic: () => void;
  /** Plays the music while the parcel's passed, or stops it, picking up where it stopped. */
  readonly passMusic: (on: boolean) => void;
  /** Plays the tune's next note, as a tap on a bauble does. */
  readonly playNext: () => void;
  /** Moves the tune on by `beats`, as turning a music box's handle does. */
  readonly wind: (beats: number) => void;
  readonly muted: () => boolean;
  readonly setMuted: (muted: boolean) => void;
}

/** How long the music takes to fade in, and the level it settles at. */
const musicFade = { seconds: 2.5, level: 0.6 };

/**
 * Decodes audio on `context`, or `undefined` when the browser can't, so it's
 * skipped. Decoding takes the bytes over, so it works on a copy.
 */
export const decodeSound = (context: BaseAudioContext, bytes: ArrayBuffer) =>
  Effect.tryPromise(() => context.decodeAudioData(bytes.slice(0))).pipe(
    Effect.option,
    Effect.map(Option.getOrUndefined),
  );

/** Loads and decodes one of the card's sounds, or `undefined` when it won't. */
export const loadSound = (context: BaseAudioContext, url: string) =>
  Effect.tryPromise(() =>
    fetch(url).then((response) => response.arrayBuffer()),
  ).pipe(
    Effect.flatMap((bytes) => decodeSound(context, bytes)),
    Effect.orElseSucceed(() => undefined),
  );

/**
 * The card's music as sound to play: its tune, rendered, or its track,
 * decoded, or `undefined` when it has neither or it won't play.
 */
export const musicOf = (
  context: BaseAudioContext,
  tune: Tune | undefined,
  music: ArrayBuffer | undefined,
) =>
  tune !== undefined
    ? renderTune(tune).pipe(Effect.option, Effect.map(Option.getOrUndefined))
    : music === undefined
      ? Effect.succeed(undefined)
      : decodeSound(context, music);

/**
 * Starts `music` at `when` on `context`'s clock, fading in and looping, into
 * `into`. The live card and a saved video both start it this way.
 */
export const startMusicAt = (
  context: BaseAudioContext,
  into: AudioNode,
  music: AudioBuffer,
  when: number,
) => {
  const source = context.createBufferSource();
  const fade = context.createGain();

  source.buffer = music;
  source.loop = true;
  fade.gain.setValueAtTime(0, when);
  fade.gain.linearRampToValueAtTime(musicFade.level, when + musicFade.seconds);
  source.connect(fade);
  fade.connect(into);
  source.start(when);
};

export const soundBoard = Effect.fnUntraced(function* (
  options: SoundBoardOptions,
) {
  const context = new AudioContext();
  const master = context.createGain();
  let muted = options.muted;

  master.gain.value = muted ? 0 : 1;
  master.connect(context.destination);

  const [flap, slide, open] = yield* Effect.all(
    [
      loadSound(context, soundUrls.flap),
      loadSound(context, soundUrls.slide),
      loadSound(context, soundUrls.open),
    ],
    { concurrency: "unbounded" },
  );

  const samples = { flap, slide, open, snap: snapSound(context) };

  // A tune played by hand doesn't also play by itself
  const played =
    options.play === undefined || options.tune === undefined
      ? undefined
      : liveTune(context, master, options.tune);

  /** The music once it's rendered or decoded; until then, none. */
  let music: AudioBuffer | undefined;

  let musicStarted = false;

  /**
   * Whether the music's been asked for before it was ready, to start or to
   * play for the parcel, so it does once it is.
   */
  let musicWanted = false;
  let passWanted = false;

  // The music for pass the parcel, while it's playing, and how far in it's got
  let passing:
    | {
        readonly source: AudioBufferSourceNode;
        readonly fade: GainNode;
        readonly from: number;
      }
    | undefined;

  let passedFor = 0;

  yield* Effect.addFinalizer(() =>
    Effect.promise(() => context.close()).pipe(Effect.ignore),
  );

  const startMusic = () => {
    if (musicStarted) return;

    if (music === undefined) {
      musicWanted = true;

      return;
    }

    musicStarted = true;
    startMusicAt(context, master, music, context.currentTime);
  };

  const passMusic = (on: boolean) => {
    if (music === undefined) {
      passWanted = on;

      return;
    }

    const now = context.currentTime;

    if (!on) {
      // Stops quickly, as music for the parcel does, and picks up from there
      if (passing === undefined) return;

      passing.fade.gain.setTargetAtTime(0, now, 0.04);
      passing.source.stop(now + 0.2);
      passedFor = (passedFor + now - passing.from) % music.duration;
      passing = undefined;

      return;
    }

    if (passing !== undefined) return;

    const source = context.createBufferSource();
    const fade = context.createGain();

    source.buffer = music;
    source.loop = true;
    fade.gain.setValueAtTime(0, now);
    fade.gain.linearRampToValueAtTime(musicFade.level, now + 0.15);
    source.connect(fade);
    fade.connect(master);
    source.start(now, passedFor);
    passing = { source, fade, from: now };
  };

  // Rendering a tune takes a few seconds, so the board's ready without it,
  // and the card opens meanwhile; music asked for before then starts once
  // it's there
  if (played === undefined) {
    yield* Effect.forkScoped(
      musicOf(context, options.tune, options.music).pipe(
        Effect.tap((made) =>
          Effect.sync(() => {
            music = made;

            if (musicWanted) startMusic();

            if (passWanted) passMusic(true);
          }),
        ),
      ),
    );
  }

  return {
    wake: () => {
      if (context.state === "suspended") void context.resume();
    },
    running: () => context.state === "running",
    onRunning: (listener) => {
      context.addEventListener("statechange", listener);
    },
    play: (sound, delay = 0) => {
      const buffer = samples[sound];

      if (buffer === undefined) return;

      const source = context.createBufferSource();

      source.buffer = buffer;
      source.connect(master);
      source.start(context.currentTime + delay);
    },
    startMusic,
    passMusic,
    playNext: () => {
      played?.next();
    },
    wind: (beats) => {
      played?.wind(beats);
    },
    muted: () => muted,
    setMuted: (next) => {
      muted = next;
      master.gain.setTargetAtTime(next ? 0 : 1, context.currentTime, 0.05);
    },
  } satisfies SoundBoard;
});
