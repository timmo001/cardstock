/**
 * The tune synth: ten instruments built from plain Web Audio, with no
 * samples, and `renderTune`, which plays a card's tune once into a buffer
 * that loops without a seam. The live card and a saved video both play that
 * buffer as they would a music track, so they sound the same. Everything
 * random is seeded, so a tune renders the same every time.
 */
import { Effect, Schema } from "effect";
import type { InstrumentIdValue } from "../registry.ts";
import type { Tune } from "../schema.ts";
import {
  beatsOf,
  type Chord,
  frequencyOf,
  type Note,
  readChords,
  readNotes,
} from "./notes.ts";

export class TuneError extends Schema.TaggedError<TuneError>()("TuneError", {
  reason: Schema.String,
}) {}

/** The sample rate tunes render at. */
export const tuneSampleRate = 48_000;

/** The longest one pass of a tune may last, in seconds, to keep its buffer small. */
const longest = 180;

/** A small seeded random generator (mulberry32), from 0 up to 1. */
const seeded = (start: number) => {
  let seed = start;

  return () => {
    seed = (seed + 0x6d2b79f5) | 0;

    let mixed = Math.imul(seed ^ (seed >>> 15), 1 | seed);

    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;

    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
  };
};

/** What every instrument plays into. */
interface Desk {
  readonly context: BaseAudioContext;
  readonly into: AudioNode;
  readonly random: () => number;
  /** A second of white noise, for the click of a tine or a key. */
  readonly noise: AudioBuffer;
  /** Plucked strings already made, by frequency, as the harp reuses them. */
  readonly strings: Map<number, AudioBuffer>;
}

/** Plays one note: its frequency, when, for how long, and how loud. */
type Play = (
  desk: Desk,
  frequency: number,
  when: number,
  seconds: number,
  level: number,
) => void;

/** A partial of a struck note: its ratio to the note, its level and how long it rings. */
type Partial = readonly [ratio: number, level: number, ring: number];

/** A struck note: sine partials, each falling away at its own rate. */
const struck =
  (partials: readonly Partial[], attack: number): Play =>
  ({ context, into }, frequency, when, _seconds, level) => {
    for (const [ratio, amount, ring] of partials) {
      const pitch = frequency * ratio;

      if (pitch > 16_000) continue;

      const tone = context.createOscillator();
      const envelope = context.createGain();

      tone.frequency.value = pitch;
      envelope.gain.setValueAtTime(0, when);
      envelope.gain.linearRampToValueAtTime(level * amount, when + attack);
      envelope.gain.setTargetAtTime(0, when + attack, ring / 5);
      tone.connect(envelope);
      envelope.connect(into);
      tone.start(when);
      tone.stop(when + attack + ring * 1.4);
    }
  };

/** A short burst of filtered noise, the click of a tine or a hammer. */
const click =
  (cutoff: number, amount: number): Play =>
  ({ context, into, noise, random }, _frequency, when, _seconds, level) => {
    const burst = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const envelope = context.createGain();

    burst.buffer = noise;
    filter.type = "highpass";
    filter.frequency.value = cutoff;
    envelope.gain.setValueAtTime(level * amount, when);
    envelope.gain.setTargetAtTime(0, when, 0.004);
    burst.connect(filter);
    filter.connect(envelope);
    envelope.connect(into);
    burst.start(when, random() * 0.9, 0.04);
  };

const both =
  (...plays: readonly Play[]): Play =>
  (...args) => {
    for (const play of plays) play(...args);
  };

/**
 * A plucked string, by Karplus-Strong: a burst of noise fed round a delay
 * the length of one cycle, softening as it goes, so it rings like a harp.
 */
const plucked: Play = (desk, frequency, when, _seconds, level) => {
  const { context, into, random, strings } = desk;
  const key = Math.round(frequency * 100);
  const made = strings.get(key) ?? pluck(context, frequency, random);

  strings.set(key, made);

  const string = context.createBufferSource();
  const envelope = context.createGain();

  string.buffer = made;
  envelope.gain.value = level;
  string.connect(envelope);
  envelope.connect(into);
  string.start(when);
};

const pluck = (
  context: BaseAudioContext,
  frequency: number,
  random: () => number,
) => {
  const rate = context.sampleRate;
  const length = Math.ceil(rate * 2.6);
  const period = Math.max(2, Math.round(rate / frequency));
  const ring = new Float32Array(period);
  const buffer = context.createBuffer(1, length, rate);
  const out = buffer.getChannelData(0);

  // Softened noise, so the pluck is warm rather than a hiss
  let last = 0;

  for (let index = 0; index < period; index++) {
    last = last * 0.5 + (random() * 2 - 1) * 0.5;
    ring[index] = last;
  }

  for (let index = 0; index < length; index++) {
    const at = index % period;
    const next = (index + 1) % period;
    const sample = ring[at] ?? 0;

    out[index] = sample;
    ring[at] = (sample + (ring[next] ?? 0)) * 0.4985;
  }

  return buffer;
};

/**
 * A held note: `make` builds its sound into the envelope, which rises,
 * holds for the note's length and lets go.
 */
const held =
  (
    attack: number,
    release: number,
    make: (
      desk: Desk,
      frequency: number,
      into: AudioNode,
    ) => AudioScheduledSourceNode[],
  ): Play =>
  (desk, frequency, when, seconds, level) => {
    const { context, into } = desk;
    const envelope = context.createGain();
    const end = when + Math.max(seconds * 0.92, attack + 0.02);

    envelope.gain.setValueAtTime(0, when);
    envelope.gain.linearRampToValueAtTime(level, when + attack);
    envelope.gain.setValueAtTime(level, end);
    envelope.gain.linearRampToValueAtTime(0, end + release);
    envelope.connect(into);

    for (const source of make(desk, frequency, envelope)) {
      source.start(when);
      source.stop(end + release + 0.05);
    }
  };

/** Voices singing "ah": two detuned saws, with a little vibrato, through vowel formants. */
const choir = held(0.14, 0.4, ({ context }, frequency, into) => {
  const vibrato = context.createOscillator();
  const depth = context.createGain();

  vibrato.frequency.value = 5.1;
  depth.gain.value = 7;
  vibrato.connect(depth);

  const formants = (
    [
      [720, 7, 1],
      [1200, 9, 0.45],
      [2600, 12, 0.2],
    ] as const
  ).map(([centre, q, amount]) => {
    const filter = context.createBiquadFilter();
    const gain = context.createGain();

    filter.type = "bandpass";
    filter.frequency.value = centre;
    filter.Q.value = q;
    gain.gain.value = amount * 2.4;
    filter.connect(gain);
    gain.connect(into);

    return filter;
  });

  const voices = [-8, 8].map((cents) => {
    const voice = context.createOscillator();

    voice.type = "sawtooth";
    voice.frequency.value = frequency;
    voice.detune.value = cents;
    depth.connect(voice.detune);

    for (const filter of formants) voice.connect(filter);

    return voice;
  });

  return [vibrato, ...voices];
});

/** An eight-bit square wave, held for the note. */
const chiptune = held(0.005, 0.04, ({ context }, frequency, into) => {
  const wave = context.createOscillator();
  const soften = context.createGain();

  wave.type = "square";
  wave.frequency.value = frequency;
  soften.gain.value = 0.32;
  wave.connect(soften);
  soften.connect(into);

  return [wave];
});

interface Instrument {
  readonly play: Play;
  /** Held instruments play a chord as a pad; struck ones break it up. */
  readonly held: boolean;
  /** Semitones it sounds above the written note, as a glockenspiel does. */
  readonly shift: number;
}

const instruments = {
  "music-box": {
    play: both(
      struck(
        [
          [1, 1, 1.3],
          [2, 0.1, 0.6],
          [4, 0.28, 0.45],
        ],
        0.002,
      ),
      click(5000, 0.12),
    ),
    held: false,
    shift: 0,
  },
  celesta: {
    play: struck(
      [
        [1, 1, 1.7],
        [2, 0.28, 0.8],
        [3, 0.08, 0.4],
      ],
      0.004,
    ),
    held: false,
    shift: 0,
  },
  handbells: {
    play: struck(
      [
        [0.5, 0.22, 3.6],
        [1, 1, 3],
        [1.19, 0.34, 2],
        [1.5, 0.22, 1.6],
        [2, 0.32, 1.4],
        [2.5, 0.1, 0.8],
        [3, 0.07, 0.6],
      ],
      0.002,
    ),
    held: false,
    shift: 0,
  },
  glockenspiel: {
    play: struck(
      [
        [1, 1, 1.9],
        [2.76, 0.32, 0.7],
        [5.4, 0.14, 0.3],
      ],
      0.001,
    ),
    held: false,
    shift: 12,
  },
  marimba: {
    play: struck(
      [
        [1, 1, 0.75],
        [4, 0.14, 0.2],
        [10, 0.035, 0.06],
      ],
      0.003,
    ),
    held: false,
    shift: 0,
  },
  kalimba: {
    play: both(
      struck(
        [
          [1, 1, 1.15],
          [3, 0.05, 0.3],
          [5.9, 0.11, 0.15],
        ],
        0.002,
      ),
      click(2500, 0.06),
    ),
    held: false,
    shift: 0,
  },
  "toy-piano": {
    play: struck(
      [
        [1, 1, 0.9],
        [2, 0.42, 0.6],
        [3.92, 0.32, 0.4],
        [6.1, 0.1, 0.2],
      ],
      0.001,
    ),
    held: false,
    shift: 0,
  },
  harp: { play: plucked, held: false, shift: 0 },
  choir: { play: choir, held: true, shift: 0 },
  chiptune: { play: chiptune, held: true, shift: 0 },
} satisfies { readonly [Id in InstrumentIdValue]: Instrument };

/** How loud the melody and the chords under it play. */
const levels = { melody: 0.34, bass: 0.17, broken: 0.1, pad: 0.07 };

/** Plays the melody from `start`, a beat lasting `beat` seconds. */
const playMelody = (
  desk: Desk,
  instrument: Instrument,
  notes: readonly Note[],
  start: number,
  beat: number,
) => {
  let at = start;

  for (const note of notes) {
    const seconds = note.beats * beat;

    if (note.midi !== undefined) {
      instrument.play(
        desk,
        frequencyOf(note.midi + instrument.shift),
        at,
        seconds,
        levels.melody,
      );
    }

    at += seconds;
  }
};

/**
 * Plays the chords from `start`, stopping at `end`: a held instrument holds
 * each chord as a pad, and a struck one plays its root, then its other
 * notes an octave up, one a beat, as a music box would.
 */
const playChords = (
  desk: Desk,
  instrument: Instrument,
  chords: readonly Chord[],
  start: number,
  end: number,
  beat: number,
) => {
  let at = start;

  for (const chord of chords) {
    const seconds = chord.beats * beat;

    if (at >= end) return;

    const [root, ...rest] = chord.midi.map((midi) => midi + instrument.shift);

    if (root !== undefined && instrument.held) {
      for (const midi of [root, ...rest]) {
        instrument.play(desk, frequencyOf(midi), at, seconds, levels.pad);
      }
    } else if (root !== undefined) {
      instrument.play(desk, frequencyOf(root), at, seconds, levels.bass);

      for (let step = 1; step < Math.floor(chord.beats); step++) {
        const midi = rest[(step - 1) % rest.length];

        if (midi === undefined) continue;

        instrument.play(
          desk,
          frequencyOf(midi + 12),
          at + step * beat,
          beat,
          levels.broken,
        );
      }
    }

    at += seconds;
  }
};

/** A room's echo: seeded noise, fading over about two seconds, in stereo. */
const room = (context: BaseAudioContext, random: () => number) => {
  const length = Math.ceil(context.sampleRate * 2.2);
  const echo = context.createBuffer(2, length, context.sampleRate);

  for (let channel = 0; channel < 2; channel++) {
    const data = echo.getChannelData(channel);

    for (let index = 0; index < length; index++) {
      data[index] = (random() * 2 - 1) * Math.exp((-index / length) * 6);
    }
  }

  return echo;
};

const whiteNoise = (context: BaseAudioContext, random: () => number) => {
  const noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const data = noise.getChannelData(0);

  for (let index = 0; index < data.length; index++) {
    data[index] = random() * 2 - 1;
  }

  return noise;
};

/**
 * The second half of a buffer of the tune played twice, as a buffer of its
 * own, turned up so its loudest moment sits a little under full. The first pass
 * rings on into the second, so the loop has no seam.
 */
const secondPass = (twice: AudioBuffer, length: number) => {
  const once = new AudioBuffer({
    length,
    numberOfChannels: twice.numberOfChannels,
    sampleRate: twice.sampleRate,
  });

  let peak = 0;

  for (let channel = 0; channel < twice.numberOfChannels; channel++) {
    const data = twice.getChannelData(channel).subarray(length, length * 2);

    for (const sample of data) peak = Math.max(peak, Math.abs(sample));
  }

  // Under full, so the paper's sounds over it don't clip
  const gain = peak > 0 ? 0.8 / peak : 1;

  for (let channel = 0; channel < twice.numberOfChannels; channel++) {
    const data = twice.getChannelData(channel).subarray(length, length * 2);

    once.copyToChannel(
      data.map((sample) => sample * gain),
      channel,
    );
  }

  return once;
};

/** A desk on `context` that plays into `into` through the room's echo. */
const deskOn = (context: BaseAudioContext, into: AudioNode): Desk => {
  const random = seeded(2412);
  const bus = context.createGain();
  const echo = context.createConvolver();
  const wet = context.createGain();

  echo.buffer = room(context, random);
  wet.gain.value = 0.2;
  bus.connect(into);
  bus.connect(echo);
  echo.connect(wet);
  wet.connect(into);

  return {
    context,
    into: bus,
    random,
    noise: whiteNoise(context, random),
    strings: new Map(),
  };
};

/** A tune someone plays note by note, live, by tapping or turning a handle. */
export interface LiveTune {
  /** Plays the next note now, with its chord's root when the chord changes. */
  readonly next: () => void;
  /** Moves the tune on by `beats`, playing each note it passes, now. */
  readonly wind: (beats: number) => void;
  /** Plays the tune's note at `index` now, as a key for it does. */
  readonly strike: (index: number) => void;
}

/** A tune to play live on `context`, into `into`. */
export const liveTune = (
  context: BaseAudioContext,
  into: AudioNode,
  tune: Tune,
): LiveTune => {
  const notes = readNotes(tune.notes);
  const chords = tune.chords === undefined ? [] : readChords(tune.chords);
  const beat = 60 / tune.tempo;
  const length = beatsOf(notes);
  const desk = deskOn(context, into);
  const instrument: Instrument = instruments[tune.instrument];

  // Where each note and chord starts, in beats
  const starts: number[] = [];
  const chordStarts = new Map<number, Chord>();
  let counted = 0;

  for (const note of notes) {
    starts.push(counted);
    counted += note.beats;
  }

  counted = 0;

  for (const chord of chords) {
    chordStarts.set(Number(counted.toFixed(3)), chord);
    counted += chord.beats;
  }

  let index = 0;
  let position = 0;

  const strike = (at: number) => {
    const note = notes[at];
    const now = context.currentTime;

    if (note?.midi === undefined) return;

    instrument.play(
      desk,
      frequencyOf(note.midi + instrument.shift),
      now,
      note.beats * beat,
      levels.melody,
    );

    const chord = chordStarts.get(Number((starts[at] ?? 0).toFixed(3)));
    const root = chord?.midi[0];

    if (root !== undefined) {
      instrument.play(
        desk,
        frequencyOf(root + instrument.shift),
        now,
        (chord?.beats ?? 1) * beat,
        levels.bass,
      );
    }
  };

  return {
    next: () => {
      // Rests are skipped, so every tap sounds
      for (let tries = 0; tries < notes.length; tries++) {
        const at = index;

        index = (index + 1) % notes.length;

        if (notes[at]?.midi !== undefined) {
          strike(at);
          position = (starts[index] ?? 0) % length;

          return;
        }
      }
    },
    wind: (beats) => {
      if (length <= 0 || beats <= 0) return;

      // `index` is the next note to strike; each note it reaches sounds
      let left = Math.min(beats, length);

      for (let struck = 0; struck <= notes.length; struck++) {
        const start = starts[index] ?? 0;
        const ahead = (start - position + length) % length;

        if (ahead > left) {
          position = (position + left) % length;

          return;
        }

        left -= ahead;
        position = start;
        strike(index);
        index = (index + 1) % notes.length;
      }
    },
    strike,
  };
};

/** Plays a tune once into a buffer that loops without a seam. */
export const renderTune = Effect.fnUntraced(function* (tune: Tune) {
  const notes = readNotes(tune.notes);
  const chords = tune.chords === undefined ? [] : readChords(tune.chords);
  const beat = 60 / tune.tempo;
  const seconds = beatsOf(notes) * beat;

  if (seconds <= 0 || seconds > longest) {
    return yield* new TuneError({
      reason: `A tune lasts up to ${longest} seconds a pass`,
    });
  }

  const length = Math.ceil(seconds * tuneSampleRate);
  const context = new OfflineAudioContext(2, length * 2, tuneSampleRate);
  const desk = deskOn(context, context.destination);
  const instrument: Instrument = instruments[tune.instrument];

  // Twice through, so the first pass's ringing carries into the second
  for (const start of [0, length / tuneSampleRate]) {
    playMelody(desk, instrument, notes, start, beat);
    playChords(desk, instrument, chords, start, start + seconds, beat);
  }

  const twice = yield* Effect.tryPromise({
    try: () => context.startRendering(),
    catch: (cause) =>
      new TuneError({ reason: `The tune didn't render: ${String(cause)}` }),
  });

  return secondPass(twice, length);
});
