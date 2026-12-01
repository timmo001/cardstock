/**
 * Making up a tune: a new melody over chords in a mood, from a seed, so the
 * same seed always makes the same tune. Each mood has its keys, tempo and
 * chord runs; the melody leans on the chord's notes on the strong beats,
 * steps between them, ends its first half open and its second at home. The
 * card keeps the notes it made, never the seed, as it does any other tune.
 * Pure, so the CLI can make one too.
 */
import type { InstrumentIdValue } from "../registry.ts";
import type { Tune } from "../schema.ts";

export const moods = [
  "calm",
  "bright",
  "festive",
  "dreamy",
  "playful",
  "spooky",
] as const;

export type Mood = (typeof moods)[number];

/** A list with at least one thing in it. */
type Some<A> = readonly [A, ...A[]];

interface Style {
  readonly tempo: readonly [number, number];
  /** Beats in a bar. */
  readonly bar: 3 | 4;
  /** Keys it can be in, by their tonic's MIDI number in the octave of middle C. */
  readonly keys: Some<number>;
  readonly minor: boolean;
  /** Chord runs of eight bars, as scale degrees from 0, each with its kind. */
  readonly runs: Some<readonly (readonly [number, string])[]>;
  /** Rhythms a bar can take, in beats. */
  readonly rhythms: Some<readonly number[]>;
  readonly instruments: Some<InstrumentIdValue>;
}

const four = [
  [1, 1, 1, 1],
  [2, 1, 1],
  [1, 1, 2],
  [1.5, 0.5, 1, 1],
  [1, 0.5, 0.5, 2],
  [0.5, 0.5, 1, 1, 1],
  [1, 1, 0.5, 0.5, 1],
] as const;

const lively = [
  ...four,
  [0.5, 0.5, 0.5, 0.5, 1, 1],
  [1, 0.5, 0.5, 1, 0.5, 0.5],
  [0.75, 0.25, 1, 0.75, 0.25, 1],
] as const;

const three = [
  [1, 1, 1],
  [2, 1],
  [1.5, 0.5, 1],
  [1, 0.5, 0.5, 1],
] as const;

const styles = {
  calm: {
    tempo: [66, 80],
    bar: 4,
    keys: [60, 65, 67],
    minor: false,
    runs: [
      [
        [0, ""],
        [5, "m"],
        [3, ""],
        [4, ""],
        [0, ""],
        [5, "m"],
        [3, ""],
        [4, "7"],
      ],
      [
        [0, "maj7"],
        [3, "maj7"],
        [5, "m7"],
        [4, ""],
        [0, ""],
        [3, ""],
        [1, "m7"],
        [4, "7"],
      ],
    ],
    rhythms: four,
    instruments: ["harp", "celesta", "music-box", "kalimba"],
  },
  bright: {
    tempo: [108, 124],
    bar: 4,
    keys: [60, 62, 67],
    minor: false,
    runs: [
      [
        [0, ""],
        [4, ""],
        [5, "m"],
        [3, ""],
        [0, ""],
        [4, ""],
        [3, ""],
        [4, ""],
      ],
      [
        [0, ""],
        [3, ""],
        [0, ""],
        [4, ""],
        [5, "m"],
        [3, ""],
        [1, "m"],
        [4, "7"],
      ],
    ],
    rhythms: lively,
    instruments: ["marimba", "toy-piano", "glockenspiel", "chiptune"],
  },
  festive: {
    tempo: [116, 138],
    bar: 3,
    keys: [60, 65, 67],
    minor: false,
    runs: [
      [
        [0, ""],
        [0, ""],
        [3, ""],
        [0, ""],
        [0, ""],
        [5, "m"],
        [1, "m"],
        [4, "7"],
      ],
      [
        [0, ""],
        [3, ""],
        [4, "7"],
        [0, ""],
        [5, "m"],
        [3, ""],
        [4, ""],
        [4, "7"],
      ],
    ],
    rhythms: three,
    instruments: ["handbells", "music-box", "glockenspiel", "celesta"],
  },
  dreamy: {
    tempo: [60, 72],
    bar: 4,
    keys: [60, 62, 65],
    minor: false,
    runs: [
      [
        [0, "maj7"],
        [3, "maj7"],
        [0, "maj7"],
        [3, "maj7"],
        [5, "m7"],
        [1, "m7"],
        [3, "maj7"],
        [4, "sus4"],
      ],
    ],
    rhythms: [[2, 2], [3, 1], [1, 1, 2], [4]],
    instruments: ["choir", "harp", "kalimba", "celesta"],
  },
  playful: {
    tempo: [120, 140],
    bar: 4,
    keys: [60, 65, 67],
    minor: false,
    runs: [
      [
        [0, ""],
        [3, ""],
        [4, "7"],
        [0, ""],
        [0, ""],
        [3, ""],
        [4, "7"],
        [4, "7"],
      ],
    ],
    rhythms: lively,
    instruments: ["toy-piano", "chiptune", "marimba", "kalimba"],
  },
  spooky: {
    tempo: [84, 104],
    bar: 4,
    keys: [57, 62, 64],
    minor: true,
    runs: [
      [
        [0, "m"],
        [5, ""],
        [3, "m"],
        [4, "7"],
        [0, "m"],
        [5, ""],
        [1, "dim"],
        [4, "7"],
      ],
    ],
    rhythms: four,
    instruments: ["marimba", "choir", "music-box", "glockenspiel"],
  },
} satisfies { readonly [M in Mood]: Style };

const major = [0, 2, 4, 5, 7, 9, 11];
const minor = [0, 2, 3, 5, 7, 8, 10];

const sharps = [
  "C",
  "C#",
  "D",
  "D#",
  "E",
  "F",
  "F#",
  "G",
  "G#",
  "A",
  "A#",
  "B",
];

const flats = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];

/** A string's hash, as a seed. */
const hash = (text: string) => {
  let value = 2166136261;

  for (const character of text) {
    value = Math.imul(value ^ (character.codePointAt(0) ?? 0), 16777619);
  }

  return value >>> 0;
};

/** The same seeded generator the synth uses (mulberry32). */
const seeded = (start: number) => {
  let seed = start;

  return () => {
    seed = (seed + 0x6d2b79f5) | 0;

    let mixed = Math.imul(seed ^ (seed >>> 15), 1 | seed);

    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;

    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
  };
};

const pick = <A>(random: () => number, from: Some<A>): A =>
  from[Math.floor(random() * from.length)] ?? from[0];

export interface MakeOptions {
  readonly mood?: Mood | undefined;
  /** Any text; the same seed makes the same tune. A fresh one makes a new tune. */
  readonly seed?: string | undefined;
  readonly instrument?: InstrumentIdValue | undefined;
}

/** A new tune in `mood`, from `seed`. */
export const makeTune = (options: MakeOptions = {}): Tune => {
  const seed = options.seed ?? String(Date.now());
  const random = seeded(hash(seed));
  const mood = options.mood ?? pick(random, moods);
  const style: Style = styles[mood];
  const tonic = pick(random, style.keys);
  const scale = style.minor ? minor : major;

  // F major and D minor are spelt with flats, the rest with sharps
  const names = tonic === 65 || (style.minor && tonic === 62) ? flats : sharps;

  const run = pick(random, style.runs);

  const tempo = Math.round(
    style.tempo[0] + random() * (style.tempo[1] - style.tempo[0]),
  );

  /** The MIDI note of scale degree `degree`, counting on through octaves. */
  const pitchOf = (degree: number) => {
    const octave = Math.floor(degree / 7);
    const step = scale[((degree % 7) + 7) % 7] ?? 0;

    return tonic + octave * 12 + step;
  };

  const spell = (midi: number) =>
    `${names[midi % 12] ?? "C"}${Math.floor(midi / 12) - 1}`;

  const chordName = ([degree, kind]: readonly [number, string]) =>
    `${names[pitchOf(degree) % 12] ?? "C"}${kind}`;

  /** The scale degrees of a chord's notes, near the melody's range. */
  const chordDegrees = (degree: number) => [degree, degree + 2, degree + 4];

  // The melody sits from the sixth below the tonic an octave up to the fifth
  // above it, starting on a note of the first chord
  const low = 5;
  const high = 11;
  let degree = 7 + pick(random, [0, 2, 4]);
  const notes: string[] = [];

  /** The notes of `target` within the melody's range, nearest the last first. */
  const nearest = (target: readonly number[]) =>
    target
      .flatMap((each) => [each, each + 7, each - 7, each + 14])
      .filter((each) => each >= low && each <= high)
      .toSorted((a, b) => Math.abs(a - degree) - Math.abs(b - degree));

  /** The note of `target` nearest the last. */
  const near = (target: readonly number[]) => nearest(target)[0] ?? degree;

  /**
   * A note of the chord to land on, one of the two nearest, and a new one
   * where it can, so the melody moves rather than sitting on one note.
   */
  const land = (tones: readonly number[]) => {
    const moved = nearest(tones).filter((each) => each !== degree);
    const [first = degree, second = first] = moved;

    return random() < 0.65 ? first : second;
  };

  // Two halves of four bars: the first ends open on the fifth, the second
  // at home on the tonic; the second half starts as the first did
  let firstBars: string[] = [];

  run.forEach((chord, bar) => {
    const ending = bar === 3 || bar === 7;
    const tones = chordDegrees(chord[0]);

    if (bar === 4) {
      // The second half answers the first: its opening bar again
      notes.push(...firstBars);
      degree = near([chord[0]]);

      return;
    }

    if (ending) {
      const home = near(bar === 7 ? [0] : [4]);
      // A step into it, from above or below
      const lead = home + (home + 1 <= high && random() < 0.5 ? 1 : -1);
      const held = style.bar - 1;

      notes.push(spell(pitchOf(lead)), `${spell(pitchOf(home))}:${held}`);
      degree = home;

      return;
    }

    const rhythm = pick(random, style.rhythms);
    const made: string[] = [];
    let beat = 0;

    for (const length of rhythm) {
      const strong = beat % 1 === 0 && (beat === 0 || beat === 2);

      degree = strong
        ? land(tones)
        : Math.min(
            high,
            Math.max(low, degree + pick(random, [-1, 1, 1, -1, -2, 2])),
          );

      const name = spell(pitchOf(degree));

      made.push(length === 1 ? name : `${name}:${length}`);
      beat += length;
    }

    if (bar === 0) firstBars = made;

    notes.push(...made);
  });

  // A bar's rest at the end, so it breathes before it loops
  notes.push(`-:${style.bar}`);

  const chords = [
    ...run.map((chord) => `${chordName(chord)}:${style.bar}`),
    `-:${style.bar}`,
  ];

  const instrument = options.instrument ?? pick(random, style.instruments);

  return {
    instrument,
    tempo,
    notes: notes.join(" "),
    chords: chords.join(" "),
  };
};
