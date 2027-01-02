/**
 * The card's sounds, through Web Audio: the envelope's flap, the card sliding
 * out, the cover turning and a cracker's snap, as short recordings (see
 * README.md), and the card's own music, a built-in track or the sender's,
 * which loops once the card is open, or plays only as whoever opened it taps
 * the baubles or turns the handle. Browsers keep audio silent until a tap, so
 * `wake` is called from the first one. Everything plays through the master bus
 * (`master-bus.ts`), and a mute turns the whole board down at once. A saved
 * video renders the same sounds and fade offline, so it sounds as the card
 * does.
 */
import { Effect, Option } from "effect";
import { trackUrl } from "../music/index.ts";
import type { PlayIdValue, TrackIdValue } from "../registry.ts";
import flapUrl from "./flap.m4a";
import {
  createMasterBus,
  normalizeExternalGain,
  scaleSamples,
} from "./master-bus.ts";
import openUrl from "./open.m4a";
import slideUrl from "./slide.m4a";
import snapUrl from "./snap.m4a";

export * from "./master-bus.ts";

export type CardSound = "flap" | "slide" | "open" | "snap";

export const soundUrls = {
  flap: flapUrl,
  slide: slideUrl,
  open: openUrl,
  snap: snapUrl,
} satisfies { readonly [Sound in CardSound]: string };

/** How long after the flap the card starts sliding out, in seconds. */
export const slideDelay = 0.65;

export interface SoundBoardOptions {
  /** The sender's own music, as encoded audio, when the card has some. */
  readonly music?: ArrayBuffer | undefined;
  /** The card's built-in track, which plays as its music instead. */
  readonly track?: TrackIdValue | undefined;
  /**
   * How the person plays the music themselves, if they do: then it doesn't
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
  /** Plays the music's next few notes, as a tap on a bauble does. */
  readonly playNext: () => void;
  /** Plays the music on, as turning a music box's handle by `beats` does. */
  readonly wind: (beats: number) => void;
  readonly muted: () => boolean;
  readonly setMuted: (muted: boolean) => void;
}

/** How long the music takes to fade in, in seconds. */
const musicFadeSeconds = 2.5;

/** What a tapped bauble plays: this long, faded in and out. */
const slice = { seconds: 0.65, fadeIn: 0.015, fadeOut: 0.08 };

/**
 * A music box's handle: a beat of turning is this much music, the speed it
 * plays at stays in this range, and it stops this long after the last turn.
 */
const crank = {
  secondsPerBeat: 0.5,
  slowest: 0.6,
  fastest: 1.3,
  hold: 0.12,
  coast: 0.45,
};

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
 * The card's music as sound to play: its built-in track, or the sender's own
 * brought to the tracks' level, or `undefined` when it has neither or it won't
 * play.
 */
export const musicOf = (
  context: BaseAudioContext,
  track: TrackIdValue | undefined,
  music: ArrayBuffer | undefined,
) => {
  if (track !== undefined) return loadSound(context, trackUrl(track));

  return music === undefined
    ? Effect.succeed(undefined)
    : decodeSound(context, music).pipe(
        Effect.tap((decoded) =>
          Effect.sync(() => {
            if (decoded !== undefined) {
              scaleSamples(decoded, normalizeExternalGain(decoded));
            }
          }),
        ),
      );
};

/** A source for `buffer` through a gain of its own, starting silent, into `into`. */
const voiceOf = (
  context: BaseAudioContext,
  into: AudioNode,
  buffer: AudioBuffer,
) => {
  const source = context.createBufferSource();
  const fade = context.createGain();

  source.buffer = buffer;
  source.loop = true;
  fade.gain.value = 0;
  source.connect(fade);
  fade.connect(into);

  return { source, fade };
};

/**
 * Starts `music` at `when` on `context`'s clock, fading in and looping, into
 * `into`. The live card and a saved video both start it this way.
 */
export const startMusicAt = (
  context: BaseAudioContext,
  into: AudioNode,
  music: AudioBuffer,
  when: number,
  fadeSeconds = musicFadeSeconds,
) => {
  const { source, fade } = voiceOf(context, into, music);

  fade.gain.setValueAtTime(0, when);
  fade.gain.linearRampToValueAtTime(1, when + fadeSeconds);
  source.start(when);
};

/**
 * The music as a music box's handle plays it: it goes while the handle turns,
 * about as fast, and slows to a stop when let go, to carry on from there.
 */
const crankOf = (context: BaseAudioContext, into: AudioNode) => {
  let turning:
    | (ReturnType<typeof voiceOf> & {
        rate: number;
        /** When it falls silent, unless the handle turns again. */
        stopsAt: number;
      })
    | undefined;

  /** How far into the music it had got at `reachedAt`. */
  let position = 0;
  let reachedAt = 0;

  return (music: AudioBuffer, beats: number) => {
    const now = context.currentTime;

    if (turning !== undefined) {
      position =
        (position +
          turning.rate *
            Math.max(0, Math.min(now, turning.stopsAt) - reachedAt)) %
        music.duration;
    }

    // Turns come a frame apart; a first one has nothing to measure against
    const apart =
      turning === undefined || now >= turning.stopsAt
        ? undefined
        : Math.max(now - reachedAt, 1 / 120);

    reachedAt = now;

    if (turning === undefined || now >= turning.stopsAt) {
      turning = {
        ...voiceOf(context, into, music),
        rate: 1,
        stopsAt: now,
      };
      turning.source.start(now, position);
    }

    const { source, fade } = turning;

    const speed =
      apart === undefined ? 1 : (beats * crank.secondsPerBeat) / apart;

    // Eased, so an uneven hand doesn't make it warble
    const rate = Math.min(
      crank.fastest,
      Math.max(crank.slowest, turning.rate * 0.7 + speed * 0.3),
    );

    const lets = now + crank.hold;

    turning.rate = rate;
    turning.stopsAt = lets + crank.coast;
    source.playbackRate.cancelScheduledValues(now);
    source.playbackRate.setTargetAtTime(rate, now, 0.08);
    source.playbackRate.setTargetAtTime(rate * 0.7, lets, 0.2);
    fade.gain.cancelScheduledValues(now);
    fade.gain.setTargetAtTime(1, now, 0.04);
    fade.gain.setTargetAtTime(0, lets, 0.09);
    source.stop(turning.stopsAt);
  };
};

/**
 * Plays a built-in track by itself, as a picker's preview does, until its
 * scope closes. `false` when it won't load.
 */
export const previewTrack = Effect.fnUntraced(function* (track: TrackIdValue) {
  const context = new AudioContext();
  const bus = createMasterBus(context, { muted: false });

  yield* Effect.addFinalizer(() =>
    Effect.promise(() => context.close()).pipe(Effect.ignore),
  );

  void context.resume();

  const music = yield* loadSound(context, trackUrl(track));

  if (music === undefined) return false;

  startMusicAt(context, bus.musicBus, music, context.currentTime, 0.2);

  return true;
});

export const soundBoard = Effect.fnUntraced(function* (
  options: SoundBoardOptions,
) {
  const context = new AudioContext();
  const bus = createMasterBus(context, options);
  let muted = options.muted;

  const [flap, slide, open, snap] = yield* Effect.all(
    [
      loadSound(context, soundUrls.flap),
      loadSound(context, soundUrls.slide),
      loadSound(context, soundUrls.open),
      loadSound(context, soundUrls.snap),
    ],
    { concurrency: "unbounded" },
  );

  const samples = { flap, slide, open, snap };

  /** The music once it's loaded; until then, none. */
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
    (ReturnType<typeof voiceOf> & { readonly from: number }) | undefined;

  let passedFor = 0;

  /** Where the next bauble's notes start. */
  let tapped = 0;

  const turn = crankOf(context, bus.musicBus);

  yield* Effect.addFinalizer(() =>
    Effect.promise(() => context.close()).pipe(Effect.ignore),
  );

  const startMusic = () => {
    // Music played by hand doesn't also play by itself
    if (musicStarted || options.play !== undefined) return;

    if (music === undefined) {
      musicWanted = true;

      return;
    }

    musicStarted = true;
    startMusicAt(context, bus.musicBus, music, context.currentTime);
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

    const { source, fade } = voiceOf(context, bus.musicBus, music);

    fade.gain.setValueAtTime(0, now);
    fade.gain.linearRampToValueAtTime(1, now + 0.15);
    source.start(now, passedFor);
    passing = { source, fade, from: now };
  };

  // Loading the music can take a moment, so the board's ready without it, and
  // the card opens meanwhile; music asked for before then starts once it's
  // there
  yield* Effect.forkScoped(
    musicOf(context, options.track, options.music).pipe(
      Effect.tap((made) =>
        Effect.sync(() => {
          music = made;

          if (musicWanted) startMusic();

          if (passWanted) passMusic(true);
        }),
      ),
    ),
  );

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
      source.connect(bus.foleyBus);
      source.start(context.currentTime + delay);
    },
    startMusic,
    passMusic,
    playNext: () => {
      if (music === undefined) return;

      const now = context.currentTime;
      const end = now + slice.seconds;
      const { source, fade } = voiceOf(context, bus.musicBus, music);

      fade.gain.setValueAtTime(0, now);
      fade.gain.linearRampToValueAtTime(1, now + slice.fadeIn);
      fade.gain.setValueAtTime(1, end - slice.fadeOut);
      fade.gain.linearRampToValueAtTime(0, end);
      source.start(now, tapped);
      source.stop(end);
      tapped = (tapped + slice.seconds) % music.duration;
    },
    wind: (beats) => {
      if (music !== undefined && beats > 0) turn(music, beats);
    },
    muted: () => muted,
    setMuted: (next) => {
      muted = next;
      bus.setMuted(next);
    },
  } satisfies SoundBoard;
});
