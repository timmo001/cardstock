/**
 * Reading a tune's notes and chords from the text a card carries, into
 * pitches and lengths the synth plays. Pure, with no Web Audio, so the CLI
 * and the tests can use it too. Pitches are equal-tempered from A4 at 440 Hz.
 */
import type { Tune } from "../schema.ts";

/** One note of the melody: its MIDI number, or `undefined` for a rest. */
export interface Note {
  readonly midi: number | undefined;
  readonly beats: number;
}

/** One chord: the MIDI numbers of its notes from its root up, or none for a rest. */
export interface Chord {
  readonly midi: readonly number[];
  readonly beats: number;
}

const letters = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 } as const;

const isLetter = (text: string): text is keyof typeof letters =>
  text in letters;

/** Each kind of chord, as semitones above its root. */
const kinds = {
  "": [0, 4, 7],
  m: [0, 3, 7],
  "7": [0, 4, 7, 10],
  maj7: [0, 4, 7, 11],
  m7: [0, 3, 7, 10],
  dim: [0, 3, 6],
  sus2: [0, 2, 7],
  sus4: [0, 5, 7],
} as const;

const isKind = (text: string): text is keyof typeof kinds => text in kinds;

const accidentals = { "#": 1, b: -1 } as const;

const isAccidental = (text: string): text is keyof typeof accidentals =>
  text in accidentals;

/** The semitone of a letter and its sharp or flat, from C. */
const pitchClass = (letter: string, accidental: string) =>
  (isLetter(letter) ? letters[letter] : 0) +
  (isAccidental(accidental) ? accidentals[accidental] : 0);

/** A token's text and its length in beats, one without a length. */
const split = (token: string) => {
  const [body = "", length] = token.split(":");

  return { body, beats: length === undefined ? 1 : Number(length) };
};

/** The melody's notes. The schema has already checked every token. */
export const readNotes = (notes: string): readonly Note[] =>
  notes.split(" ").map((token) => {
    const { body, beats } = split(token);
    const match = /^([A-G])(#|b)?(\d)$/u.exec(body);

    if (match === null) return { midi: undefined, beats };

    const [, letter = "C", accidental = "", octave = "4"] = match;

    return {
      midi: (Number(octave) + 1) * 12 + pitchClass(letter, accidental),
      beats,
    };
  });

/** The chords, each voiced from a root in the octave below middle C. */
export const readChords = (chords: string): readonly Chord[] =>
  chords.split(" ").map((token) => {
    const { body, beats } = split(token);
    const match = /^([A-G])(#|b)?(.*)$/u.exec(body);

    if (match === null) return { midi: [], beats };

    const [, letter = "C", accidental = "", kind = ""] = match;
    const root = 48 + ((pitchClass(letter, accidental) + 12) % 12);

    return {
      midi: (isKind(kind) ? kinds[kind] : kinds[""]).map((step) => root + step),
      beats,
    };
  });

/** A MIDI note's frequency, in hertz. */
export const frequencyOf = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** How many beats a run of notes or chords lasts. */
export const beatsOf = (items: readonly { readonly beats: number }[]) =>
  items.reduce((total, item) => total + item.beats, 0);

/** How long one pass of the tune lasts, in seconds: its melody, at its tempo. */
export const tuneSeconds = (tune: Tune) =>
  (beatsOf(readNotes(tune.notes)) * 60) / tune.tempo;
