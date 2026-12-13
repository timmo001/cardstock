/**
 * Reading a tune written in ABC notation, the plain-text music format most
 * online tune collections share, into a card's tune: its melody, its chords
 * and its tempo. It reads what melodies use: the key, metre, note length and
 * tempo, notes with their octaves, accidentals and lengths, rests, chords in
 * quotes, ties, broken rhythms, tuplets, chord brackets (the top note), and
 * repeats with first and second endings. Ornaments, grace notes, lyrics and
 * other voices are left out. Only the first tune in the text is read. Pure,
 * so the CLI reads ABC the same way the editor does.
 */
import { Result, Schema } from "effect";
import type { InstrumentIdValue } from "../registry.ts";
import type { Tune } from "../schema.ts";

export class AbcError extends Schema.TaggedError<AbcError>()("AbcError", {
  reason: Schema.String,
}) {}

export interface AbcTune {
  readonly tune: Tune;
  /** The tune's title, from its `T:` line. */
  readonly title: string | undefined;
  /** Whether it was cut short to fit in a card. */
  readonly shortened: boolean;
}

/** What a card's tune can hold, as its schema allows. */
const limits = { notes: 1600, chords: 800, seconds: 180 };

const letters = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 } as const;

const isLetter = (text: string): text is keyof typeof letters =>
  text in letters;

const sharpOrder = ["F", "C", "G", "D", "A", "E", "B"];
const flatOrder = ["B", "E", "A", "D", "G", "C", "F"];

/** Each mode's tonic, in semitones above the major key that shares its notes. */
const modes = [
  ["maj", 0],
  ["ion", 0],
  ["min", 9],
  ["aeo", 9],
  ["mix", 7],
  ["dor", 2],
  ["phr", 4],
  ["lyd", 5],
  ["loc", 11],
  ["m", 9],
] as const;

/** Sharps (positive) or flats (negative) of each major key, by its tonic's semitone. */
const signatures = new Map([
  [0, 0],
  [7, 1],
  [2, 2],
  [9, 3],
  [4, 4],
  [11, 5],
  [5, -1],
  [10, -2],
  [3, -3],
  [8, -4],
  [1, -5],
  [6, -6],
]);

const keyAccidentals = { "#": 1, b: -1 } as const;

const isKeyAccidental = (text: string): text is keyof typeof keyAccidentals =>
  text in keyAccidentals;

/** The sharp or flat each letter takes in a key such as `G`, `Dm`, `Ador` or `Bb`. */
const keySignature = (key: string) => {
  const match = /^\s*([A-G])([#b]?)\s*([A-Za-z]*)/u.exec(key);
  const signature = new Map<string, number>();

  if (match === null) return { signature, flats: false };

  const [, letter = "C", accidental = "", rest = ""] = match;
  const mode = rest.toLowerCase();
  const offset = modes.find(([name]) => mode.startsWith(name))?.[1] ?? 0;

  const tonic =
    (isLetter(letter) ? letters[letter] : 0) +
    (isKeyAccidental(accidental) ? keyAccidentals[accidental] : 0);

  const major = (((tonic - offset) % 12) + 12) % 12;
  const count = signatures.get(major) ?? 0;
  const order = count >= 0 ? sharpOrder : flatOrder;

  for (const each of order.slice(0, Math.abs(count))) {
    signature.set(each, Math.sign(count));
  }

  return { signature, flats: count < 0 };
};

/** A fraction such as `1/8` or `6/8`, or `undefined`. */
const fraction = (text: string) => {
  const match = /(\d+)\s*\/\s*(\d+)/u.exec(text);

  return match === null
    ? undefined
    : Number(match[1] ?? 0) / Number(match[2] ?? 1);
};

/** The metre as a fraction of a whole note: `C` is 4/4 and `C|` is 2/2. */
const metreOf = (text: string) =>
  ["C", "C|"].includes(text.trim()) ? 1 : (fraction(text) ?? 1);

/** Beats a minute, counting crotchets, from a `Q:` line. */
const tempoOf = (text: string, unit: number) => {
  const beat = /(\d+\s*\/\s*\d+)\s*=\s*(\d+)/u.exec(text);

  if (beat !== null) {
    return Number(beat[2] ?? 0) * ((fraction(beat[1] ?? "") ?? 0.25) / 0.25);
  }

  const plain = /(\d+)/u.exec(text);

  return plain === null ? undefined : Number(plain[1]) * (unit / 0.25);
};

/** A chord symbol such as `Am`, `G7`, `D/F#` or `Bbmaj7`, as a card's chord, or `undefined`. */
const chordOf = (symbol: string) => {
  const match = /^([A-G])([#b]?)([^/\s]*)/u.exec(symbol.trim());

  if (match === null) return undefined;

  const [, letter = "C", accidental = "", quality = ""] = match;

  const kind = (
    [
      [/^(m7|min7|-7)$/u, "m7"],
      [/^(maj7|M7|Maj7|Δ7?|ma7)$/u, "maj7"],
      [/^(dim7?|o7?|°7?|m7b5|ø7?)$/u, "dim"],
      [/^sus2$/u, "sus2"],
      [/^(sus4?|7sus4?)$/u, "sus4"],
      [/^(7|9|11|13|7b9|7#9)$/u, "7"],
      [/^(m|min|-|m6|m9|madd9|m11)$/u, "m"],
    ] as const
  ).find(([pattern]) => pattern.test(quality))?.[1];

  return `${letter}${accidental}${kind ?? ""}`;
};

const sharpNames = [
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

const flatNames = [
  "C",
  "Db",
  "D",
  "Eb",
  "E",
  "F",
  "Gb",
  "G",
  "Ab",
  "A",
  "Bb",
  "B",
];

/** One thing in the tune, in order: a note or rest, or a chord change. */
type Event =
  | {
      readonly kind: "note";
      midi: number | undefined;
      beats: number;
      tied: boolean;
    }
  | { readonly kind: "chord"; readonly symbol: string | undefined };

/** A length such as `2`, `/`, `/2`, `3/2` or `//`, as a multiple of the unit. */
const lengthAt = (text: string, start: number) => {
  const match = /^(\d*)(\/*)(\d*)/u.exec(text.slice(start)) ?? ["", "", "", ""];
  const [whole = "", top = "", slashes = "", bottom = ""] = match;
  const numerator = top === "" ? 1 : Number(top);

  const denominator =
    slashes === ""
      ? 1
      : bottom === ""
        ? 2 ** slashes.length
        : Number(bottom) * 2 ** (slashes.length - 1);

  return { length: numerator / denominator, used: whole.length };
};

/** Reads the first tune in ABC text as a card's tune, played on `instrument`. */
export const readAbc = (
  text: string,
  instrument: InstrumentIdValue = "music-box",
): Result.Result<AbcTune, AbcError> => {
  const lines = text.replace(/\r/gu, "").split("\n");
  const first = lines.findIndex((line) => line.startsWith("X:"));
  const from = first === -1 ? 0 : first;

  let title: string | undefined;
  let metre = 1;
  let unit: number | undefined;
  let tempoText: string | undefined;
  let key = keySignature("C");
  let inBody = false;
  let voice: string | undefined;
  let skippingVoice = false;

  const events: Event[] = [];
  let sectionStart = 0;
  let firstEnding: number | undefined;
  let barAccidentals = new Map<string, number>();
  let broken = 1;
  let tuplet = { left: 0, scale: 1 };

  const lastNote = () => {
    for (let index = events.length - 1; index >= 0; index--) {
      const event = events[index];

      if (event?.kind === "note") return event;
    }

    return undefined;
  };

  const addNote = (midi: number | undefined, beats: number) => {
    let length = beats * broken;

    broken = 1;

    if (tuplet.left > 0) {
      length *= tuplet.scale;
      tuplet = { left: tuplet.left - 1, scale: tuplet.scale };
    }

    const last = lastNote();

    // A tie joins this note to the one before when they're the same pitch
    if (last?.tied === true && last.midi === midi) {
      last.beats += length;
      last.tied = false;

      return;
    }

    if (last !== undefined) last.tied = false;

    events.push({ kind: "note", midi, beats: length, tied: false });
  };

  const field = (name: string, value: string) => {
    if (name === "T" && title === undefined) title = value.trim();

    if (name === "M") metre = metreOf(value);

    if (name === "L") unit = fraction(value) ?? unit;

    if (name === "Q") tempoText = value;

    if (name === "K") key = keySignature(value);

    if (name === "V") {
      const id = value.trim().split(/\s+/u)[0] ?? "";

      voice ??= id;
      skippingVoice = id !== voice;
    }
  };

  /** The default note length: an eighth, or a sixteenth for metres under 3/4. */
  const unitOf = () => unit ?? (metre < 0.75 ? 1 / 16 : 1 / 8);

  const bar = (symbol: string) => {
    barAccidentals = new Map();

    if (symbol.includes(":") && symbol.indexOf(":") < symbol.indexOf("|")) {
      // An end repeat: play from the section's start again, without its
      // first ending
      const end = firstEnding ?? events.length;

      events.push(
        ...events.slice(sectionStart, end).map((each) => ({ ...each })),
      );
      firstEnding = undefined;
      sectionStart = events.length;
    }

    if (symbol.endsWith(":") || symbol === "||" || symbol === "|]") {
      sectionStart = events.length;
    }
  };

  for (const line of lines.slice(from)) {
    if (inBody && first !== -1 && line.startsWith("X:") && events.length > 0)
      break;

    const header = /^([A-Za-z]):(.*)$/u.exec(line);

    if (header !== null) {
      const [, name = "", value = ""] = header;

      field(name, value.replace(/%.*$/u, ""));

      if (name === "K") inBody = true;

      continue;
    }

    if (!inBody || skippingVoice) continue;

    const body = line.replace(/%.*$/u, "");
    let at = 0;

    while (at < body.length) {
      const character = body[at] ?? "";
      const rest = body.slice(at);

      // Chord symbols and annotations, in quotes
      if (character === '"') {
        const end = body.indexOf('"', at + 1);
        const inside = body.slice(at + 1, end === -1 ? body.length : end);

        if (!/^[_^<>@]/u.test(inside)) {
          events.push({ kind: "chord", symbol: chordOf(inside) });
        }

        at = end === -1 ? body.length : end + 1;
        continue;
      }

      // Decorations and grace notes
      const skipped = /^(![^!]*!|\+[^+]*\+|\{[^}]*\})/u.exec(rest);

      if (skipped !== null) {
        at += skipped[0].length;
        continue;
      }

      // Inline fields, such as [K:G] or [L:1/4]
      const inline = /^\[([A-Za-z]):([^\]]*)\]/u.exec(rest);

      if (inline !== null) {
        field(inline[1] ?? "", inline[2] ?? "");
        at += inline[0].length;
        continue;
      }

      // Bar lines, repeats and endings
      const barline = /^(:*\|+\]?:*|\[\|:*|:{2,})\s*(\[?\d)?/u.exec(rest);

      if (barline !== null) {
        const symbol = barline[1] === undefined ? "|" : barline[1];

        bar(symbol.startsWith("::") ? ":|:" : symbol);

        if (barline[2]?.endsWith("1") === true) firstEnding = events.length;

        at += barline[0].length;
        continue;
      }

      // A first or second ending on its own, such as [1 or [2
      const ending = /^\[(\d)/u.exec(rest);

      if (ending !== null) {
        if (ending[1] === "1") firstEnding = events.length;

        at += ending[0].length;
        continue;
      }

      // Tuplets, such as (3 for three in the time of two
      const tupletMark = /^\((\d)(?::(\d)?)?(?::(\d))?/u.exec(rest);

      if (tupletMark !== null) {
        const notes = Number(tupletMark[1]);

        const time = Number(
          tupletMark[2] ?? (notes === 3 || notes === 6 ? 2 : 3),
        );

        tuplet = {
          left: Number(tupletMark[3] ?? notes),
          scale: time / notes,
        };
        at += tupletMark[0].length;
        continue;
      }

      // Broken rhythm: a> makes a longer and the next shorter, a< the other way
      const brokenMark = /^(>{1,3}|<{1,3})/u.exec(rest);

      if (brokenMark !== null) {
        const mark = brokenMark[0];
        const amount = 1 - 0.5 ** mark.length;
        const last = lastNote();

        if (last !== undefined) {
          last.beats *= mark.startsWith(">") ? 1 + amount : 1 - amount;
        }

        broken = mark.startsWith(">") ? 1 - amount : 1 + amount;
        at += mark.length;
        continue;
      }

      if (character === "-") {
        const last = lastNote();

        if (last !== undefined) last.tied = true;

        at += 1;
        continue;
      }

      // A chord bracket: its top note carries the melody
      const bracket = /^\[([^\]]*)\]/u.exec(rest);

      if (bracket !== null) {
        const notes = [
          ...(bracket[1] ?? "").matchAll(
            /(\^{1,2}|_{1,2}|=)?([A-Ga-g])([,']*)(\d*\/*\d*)/gu,
          ),
        ];

        const pitches = notes.map((note) =>
          pitchOf(note[1] ?? "", note[2] ?? "C", note[3] ?? ""),
        );

        const top = pitches.length === 0 ? undefined : Math.max(...pitches);
        const inner = lengthAt(notes[0]?.[4] ?? "", 0).length;
        const outer = lengthAt(body, at + bracket[0].length);

        addNote(top, inner * outer.length * unitOf() * 4);
        at += bracket[0].length + outer.used;
        continue;
      }

      // A note
      const note = /^(\^{1,2}|_{1,2}|=)?([A-Ga-g])([,']*)/u.exec(rest);

      if (note !== null) {
        const midi = pitchOf(note[1] ?? "", note[2] ?? "C", note[3] ?? "");
        const length = lengthAt(body, at + note[0].length);

        addNote(midi, length.length * unitOf() * 4);
        at += note[0].length + length.used;
        continue;
      }

      // Rests, and a whole bar's rest or several
      if (character === "z" || character === "x") {
        const length = lengthAt(body, at + 1);

        addNote(undefined, length.length * unitOf() * 4);
        at += 1 + length.used;
        continue;
      }

      if (character === "Z" || character === "X") {
        const length = lengthAt(body, at + 1);

        addNote(undefined, length.length * metre * 4);
        at += 1 + length.used;
        continue;
      }

      // Anything else, such as slurs, spaces and ornaments, plays nothing
      at += 1;
    }
  }

  /** A note's MIDI number, with its accidental, the key's, or one earlier in the bar. */
  function pitchOf(accidental: string, letter: string, octaves: string) {
    const upper = letter.toUpperCase();
    const base = isLetter(upper) ? letters[upper] : 0;

    // Each ' is an octave up and each , an octave down
    const octave =
      (letter === upper ? 4 : 5) +
      (octaves.match(/'/gu)?.length ?? 0) -
      (octaves.match(/,/gu)?.length ?? 0);

    const place = `${upper}${octave}`;

    if (accidental !== "") {
      const shift =
        accidental === "="
          ? 0
          : (accidental.startsWith("^") ? 1 : -1) * accidental.length;

      barAccidentals.set(place, shift);
    }

    const shift = barAccidentals.get(place) ?? key.signature.get(upper) ?? 0;

    return (octave + 1) * 12 + base + shift;
  }

  const played = events.filter((event) => event.kind === "note");

  if (!played.some((event) => event.midi !== undefined)) {
    return Result.fail(
      new AbcError({ reason: "That ABC has no notes to play" }),
    );
  }

  const tempo = Math.round(
    Math.min(260, Math.max(30, tempoOf(tempoText ?? "", unitOf()) ?? 110)),
  );

  const names = key.flats ? flatNames : sharpNames;

  const spell = (midi: number) => {
    // Kept within the octaves a card's notes can name
    const kept = Math.min(107, Math.max(24, midi));

    return `${names[kept % 12] ?? "C"}${Math.floor(kept / 12) - 1}`;
  };

  const length = (beats: number) => {
    const rounded = Number(beats.toFixed(3));

    return rounded === 1 ? "" : `:${rounded}`;
  };

  // Notes until a card can't hold more
  const notes: string[] = [];
  const chords: { symbol: string | undefined; beats: number }[] = [];
  let beats = 0;
  let size = 0;
  let shortened = false;

  for (const event of events) {
    if (event.kind === "chord") {
      chords.push({ symbol: event.symbol, beats: 0 });
      continue;
    }

    // A length of nothing, or one like `/0`, plays nothing
    if (!Number.isFinite(event.beats) || event.beats <= 0) continue;

    const token = `${event.midi === undefined ? "-" : spell(event.midi)}${length(event.beats)}`;
    const seconds = ((beats + event.beats) * 60) / tempo;

    if (size + token.length + 1 > limits.notes || seconds > limits.seconds) {
      shortened = true;
      break;
    }

    notes.push(token);
    size += token.length + 1;
    beats += event.beats;

    const current = chords.at(-1);

    if (current === undefined)
      chords.push({ symbol: undefined, beats: event.beats });
    else current.beats += event.beats;
  }

  // Every note had no length, or the first was too long for a card
  if (notes.every((token) => token.startsWith("-"))) {
    return Result.fail(
      new AbcError({ reason: "That ABC has no notes a card can play" }),
    );
  }

  const chordText = chords
    .flatMap((chord) =>
      chord.beats > 0 ? [`${chord.symbol ?? "-"}${length(chord.beats)}`] : [],
    )
    .join(" ");

  const hasChords = chords.some((chord) => chord.symbol !== undefined);

  const melody: Tune =
    hasChords && chordText.length <= limits.chords
      ? { instrument, tempo, notes: notes.join(" "), chords: chordText }
      : { instrument, tempo, notes: notes.join(" ") };

  const tune: Tune =
    title === undefined || title === ""
      ? melody
      : Object.assign(melody, { name: title.slice(0, 80) });

  return Result.succeed({ tune, title, shortened });
};
