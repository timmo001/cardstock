/**
 * A tune played in by hand: the sender taps each note in their own time, and
 * their timing becomes the tune's. It's written back into the lengths of its
 * notes, with the chords moved to stay under them, so the card carries the
 * sender's playing as data and every player, export and the CLI plays it as
 * they played it, with nothing new to read. Pure, with no Web Audio.
 */
import { Result, Schema } from "effect";
import type { Tune } from "../schema.ts";
import { libraryTuneOf } from "./library.ts";
import { readChords, readNotes } from "./notes.ts";

export class HandError extends Schema.TaggedError<HandError>()("HandError", {
  reason: Schema.String,
}) {}

/** What a card's tune can hold, as its schema allows. */
const limits = { notes: 1600, chords: 800, seconds: 180 };

/** How far one gap can stretch or shrink from the rest, so a long pause doesn't stall it. */
const stretch = { least: 0.25, most: 4 };

/** The text before a token's length: its pitch, chord or rest. */
const bodyOf = (token: string) => token.split(":")[0] ?? token;

/** A token with its length in beats, rounded to `places`; none for one beat. */
const tokenOf = (body: string, beats: number, places: number) => {
  const rounded = Math.max(Number(beats.toFixed(places)), 10 ** -places);

  // `.5` reads the same as `0.5`, a character shorter
  const length = String(rounded).replace(/^0\./u, ".");

  return rounded === 1 ? body : `${body}:${length}`;
};

/**
 * The tune as it was played: `taps` are the times, in seconds, the sender
 * played each of its sounding notes in turn, rests left out. Notes not
 * reached keep their written rhythm at the speed they played. Fails when
 * there are too few taps to hear a speed in, or the result won't fit a card.
 */
export const playedBy = (
  tune: Tune,
  taps: readonly number[],
): Result.Result<Tune, HandError> => {
  const tokens = tune.notes.split(" ");
  const notes = readNotes(tune.notes);

  // Where each note starts, in written beats, and which of them sound
  const starts: number[] = [];
  let counted = 0;

  for (const note of notes) {
    starts.push(counted);
    counted += note.beats;
  }

  const total = counted;

  const sounding = notes.flatMap((note, index) =>
    note.midi === undefined ? [] : [index],
  );

  const played = Math.min(taps.length, sounding.length);

  if (played < 2) {
    return Result.fail(new HandError({ reason: "Play at least two notes" }));
  }

  const firstTap = taps[0] ?? 0;
  const firstBeat = starts[sounding[0] ?? 0] ?? 0;
  const lastBeat = starts[sounding[played - 1] ?? 0] ?? 0;
  const lastTap = taps[played - 1] ?? 0;

  // Seconds a written beat took, on average, as they played it
  const perBeat =
    lastBeat > firstBeat && lastTap > firstTap
      ? (lastTap - firstTap) / (lastBeat - firstBeat)
      : 60 / tune.tempo;

  // Each played note's written beat and when it was played, from the start
  // of the tune, each gap kept within reason of the speed they played at
  const points: { readonly beat: number; readonly time: number }[] = [
    { beat: firstBeat, time: firstBeat * perBeat },
  ];

  for (let index = 1; index < played; index++) {
    const before = points[index - 1] ?? { beat: 0, time: 0 };
    const beat = starts[sounding[index] ?? 0] ?? 0;
    const written = (beat - before.beat) * perBeat;
    const gap = (taps[index] ?? 0) - (taps[index - 1] ?? 0);

    const kept = Math.min(
      Math.max(gap, written * stretch.least),
      written * stretch.most,
    );

    points.push({ beat, time: before.time + kept });
  }

  /** When a written beat falls, as they played it. */
  const timeOf = (beat: number) => {
    const first = points[0] ?? { beat: 0, time: 0 };

    if (beat <= first.beat) return beat * perBeat;

    for (let index = 1; index < points.length; index++) {
      const from = points[index - 1] ?? first;
      const to = points[index] ?? first;

      if (beat <= to.beat) {
        const along = (beat - from.beat) / Math.max(to.beat - from.beat, 1e-9);

        return from.time + along * (to.time - from.time);
      }
    }

    const last = points.at(-1) ?? first;

    return last.time + (beat - last.beat) * perBeat;
  };

  const seconds = timeOf(total);

  if (seconds > limits.seconds) {
    return Result.fail(
      new HandError({
        reason: `It lasts up to ${limits.seconds} seconds a pass, so play it a little quicker`,
      }),
    );
  }

  // The speed they played at, as the tune's tempo, within what a card allows.
  // Lengths are measured in the beat they played, so notes they didn't reach
  // keep their written lengths exactly; the tempo's rounding is too small to hear
  const speed = Math.round(60 / perBeat);
  const tempo = Math.min(Math.max(speed, 30), 260);
  const beat = tempo === speed ? perBeat : 60 / tempo;

  /** A run of tokens, each now as long as it was played, to `places`. */
  const retimed = (
    bodies: readonly string[],
    lengths: readonly number[],
    places: number,
  ) => {
    let at = 0;

    return bodies
      .map((body, index) => {
        const from = timeOf(at);

        at += lengths[index] ?? 0;

        return tokenOf(body, (timeOf(at) - from) / beat, places);
      })
      .join(" ");
  };

  const lengths = notes.map((note) => note.beats);
  const bodies = tokens.map(bodyOf);

  const chordTokens = tune.chords?.split(" ") ?? [];
  const chords = tune.chords === undefined ? [] : readChords(tune.chords);
  const chordBodies = chordTokens.map(bodyOf);
  const chordLengths = chords.map((chord) => chord.beats);

  // Finer timing where it fits, coarser where a long tune needs the room
  for (const places of [2, 1]) {
    const notesText = retimed(bodies, lengths, places);

    const chordsText =
      chords.length === 0
        ? undefined
        : retimed(chordBodies, chordLengths, places);

    if (
      notesText.length <= limits.notes &&
      (chordsText?.length ?? 0) <= limits.chords
    ) {
      const name = tune.name ?? libraryTuneOf(tune)?.name;

      const bare = {
        instrument: tune.instrument,
        tempo,
        notes: notesText,
        hand: true,
      };

      // It keeps its name, as one from the library no longer matches it
      const named = name === undefined ? bare : { ...bare, name };

      return Result.succeed(
        chordsText === undefined ? named : { ...named, chords: chordsText },
      );
    }
  }

  return Result.fail(
    new HandError({ reason: "It's too long to keep as it was played" }),
  );
};

/** How many notes there are to play in, rests left out. */
export const notesToPlay = (tune: Tune) =>
  readNotes(tune.notes).filter((note) => note.midi !== undefined).length;
