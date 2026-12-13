/**
 * Tear property tests for the pure parts a card carries: cutting a tune into
 * strips, a tune played in by hand, ABC import, ink strokes, links, Shuffle
 * and advent days.
 * Each checks a rule that holds for every input, so a failure shrinks to the
 * smallest tune, text or stroke that breaks it.
 */
import { expect } from "bun:test";
import { assume, gen, property } from "@anomaly/tear/pbt";
import { propTest } from "@anomaly/tear/pbt/bun";
import { Effect, Option, Result, Schema } from "effect";
import {
  adventDoors,
  beatsOf,
  CalendarDay,
  decodeStroke,
  encodeStroke,
  Ink,
  makeCard,
  openWholeCardUrl,
  playedBy,
  readAbc,
  readChords,
  readNotes,
  shuffleCard,
  stripsOf,
  tones,
  Tune,
  wholeCardUrl,
} from "./index.ts";

const isTune = Schema.is(Tune);
const isInk = Schema.is(Ink);
const isDay = Schema.is(CalendarDay);

const pitch = gen.constantFrom("C4", "E4", "G4", "A5", "F#5", "Bb3", "-");
const length = gen.constantFrom("", ":.5", ":1.5", ":2", ":3", ":4", ":.25");

/** A tune as the schema allows it, short enough to shrink well. */
const tune = gen
  .array(gen.tuple(pitch, length), { minLength: 1, maxLength: 12 })
  .map((tokens): Tune => ({
    instrument: "music-box",
    tempo: 120,
    notes: tokens.map(([body, beats]) => `${body}${beats}`).join(" "),
  }))
  .filter((each) =>
    readNotes(each.notes).some((note) => note.midi !== undefined),
  );

propTest(
  "a tune cut into strips makes as many strips as asked, when it has the notes",
  property(tune, gen.int({ min: 3, max: 6 }), (each, count) => {
    const strips = stripsOf(each, count);
    const notes = readNotes(each.notes).length;

    expect(strips.map((strip) => strip.notes).join(" ")).toBe(each.notes);
    expect(strips.length).toBe(Math.min(count, notes));
  }),
);

propTest(
  "a tune played in by hand is still a tune a card takes",
  property(
    tune,
    gen.array(gen.int({ min: 0, max: 200 }), { minLength: 2, maxLength: 12 }),
    (each, gaps) => {
      // Taps in seconds, in order, from the gaps between them in hundredths
      const taps = gaps.reduce<number[]>(
        (times, gap) => [...times, (times.at(-1) ?? 0) + gap / 100],
        [],
      );

      const chords = readNotes(each.notes)
        .map((note) => `C:${note.beats}`)
        .join(" ");

      const played = playedBy(
        {
          instrument: each.instrument,
          tempo: each.tempo,
          notes: each.notes,
          chords,
        },
        taps,
      );

      if (Result.isFailure(played)) return;

      expect(isTune(played.success)).toBe(true);

      const notesBeats = beatsOf(readNotes(played.success.notes));
      const chordBeats = beatsOf(readChords(played.success.chords ?? ""));

      expect(Math.abs(notesBeats - chordBeats)).toBeLessThan(0.05);
    },
  ),
);

/** ABC body text from the pieces tunes are written with. */
const abcBody = gen
  .array(
    gen.constantFrom(
      "A",
      "c",
      "e'",
      "G,",
      "^F",
      "_B",
      "=E",
      "z",
      "Z",
      "2",
      "3",
      "/",
      "4",
      "0",
      ">",
      "<",
      "-",
      "(3",
      '"G"',
      '"Am7"',
      "|",
      "|:",
      ":|",
      "|1",
      "|2",
      "[CEG]",
      "||",
      " ",
    ),
    { minLength: 1, maxLength: 30 },
  )
  .map((pieces) => pieces.join(""));

const abcHeader = gen.constantFrom(
  "L:1/8",
  "L:1/4",
  "L:1/16",
  "M:6/8",
  "M:C|",
  "Q:1/4=100",
  "Q:60",
  "K:G",
  "K:Dm",
);

propTest(
  "ABC that reads makes a tune a card takes",
  property(gen.array(abcHeader, { maxLength: 3 }), abcBody, (headers, body) => {
    const text = ["X:1", ...headers, "K:C", body].join("\n");
    const read = readAbc(text);

    if (Result.isFailure(read)) return;

    expect(isTune(read.success.tune)).toBe(true);
  }),
);

const point = gen.record({
  x: gen.int({ min: 0, max: 255 }).map((step) => step / 255),
  y: gen.int({ min: 0, max: 255 }).map((step) => step / 255),
});

propTest(
  "an ink stroke comes back from its text, and a card takes it",
  property(gen.array(point, { minLength: 1, maxLength: 20 }), (points) => {
    const text = encodeStroke(points);
    const back = decodeStroke(text);

    // Every point kept is one that was drawn, in order
    let from = 0;

    for (const kept of back) {
      const found = points.findIndex(
        (drawn, index) =>
          index >= from &&
          Math.abs(drawn.x - kept.x) < 1e-9 &&
          Math.abs(drawn.y - kept.y) < 1e-9,
      );

      expect(found).toBeGreaterThanOrEqual(0);
      from = found + 1;
    }

    expect(back[0]).toEqual(points[0]);
    // Nothing more is lost the second time round
    expect(encodeStroke(back)).toBe(text);
    expect(isInk({ strokes: [text] })).toBe(true);
  }),
);

propTest(
  "a card's words come back out of its link as they went in",
  property(
    gen.string({ maxLength: 12 }),
    gen.string({ maxLength: 12 }),
    async (title, message) => {
      const card = await Effect.runPromise(
        makeCard({
          version: 1,
          occasion: "Christmas",
          design: "christmas",
          effect: "snow",
          front: { title },
          inside: { message, from: "Alex" },
          media: [],
        }),
      );

      const opened = await Effect.runPromise(
        Effect.flatMap(wholeCardUrl(card), openWholeCardUrl),
      );

      expect(Option.getOrUndefined(opened)).toEqual(card);
    },
  ),
);

const plainCard = Effect.runSync(
  makeCard({
    version: 1,
    occasion: "Christmas",
    design: "christmas",
    effect: "snow",
    front: { title: "Merry Christmas" },
    inside: { message: "Have a lovely one", from: "Alex" },
    media: [],
  }),
);

const plainLink = await Effect.runPromise(wholeCardUrl(plainCard));

propTest(
  "a link changed anywhere opens as its own card or not at all",
  property(
    gen.int({ min: 0, max: 400 }),
    gen.constantFrom("A", "_", "-", "z", "", ".", " ", "%", "#", "/"),
    gen.constantFrom("replace", "insert", "cut"),
    async (at, character, how) => {
      const place = Math.min(at, plainLink.length);

      const changed = {
        replace: `${plainLink.slice(0, place)}${character}${plainLink.slice(place + 1)}`,
        insert: `${plainLink.slice(0, place)}${character}${plainLink.slice(place)}`,
        cut: plainLink.slice(0, place),
      };

      const link = changed[how];

      const opened = await Effect.runPromise(openWholeCardUrl(link));

      // Sealed, so a changed link never opens as some other card
      if (Option.isSome(opened)) expect(opened.value).toEqual(plainCard);
    },
  ),
);

propTest(
  "Shuffle makes a card for any occasion typed, in any tone",
  property(
    gen.string({ maxLength: 40 }),
    gen.option(gen.constantFrom(...tones)),
    async (occasion, tone) => {
      const { card } = await Effect.runPromise(
        shuffleCard(tone === null ? { occasion } : { occasion, tone }),
      );

      await Effect.runPromise(makeCard(card));

      if (occasion.trim() !== "") expect(card.occasion).toBe(occasion.trim());
    },
  ),
);

propTest(
  "an advent calendar's last door opens before the day it counts down to",
  property(
    gen.int({ min: 2000, max: 2100 }),
    gen.int({ min: 1, max: 12 }),
    gen.int({ min: 1, max: 31 }),
    gen.int({ min: 1, max: 25 }),
    (year, month, day, count) => {
      const on = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

      // A day the card's schema takes
      assume(isDay(on));

      const opens = adventDoors({
        on,
        advent: Array.from({ length: count }, (_, index) => `Door ${index}`),
      }).map((door) => door.opens);

      // Each door a later day than the one before, the last before its day
      for (const [index, each] of opens.entries()) {
        expect(each < (opens[index + 1] ?? on)).toBe(true);
      }
    },
  ),
);

propTest(
  "a card only takes days the calendar has",
  property(
    gen.int({ min: 2000, max: 2100 }),
    gen.int({ min: 0, max: 13 }),
    gen.int({ min: 0, max: 32 }),
    (year, month, day) => {
      const on = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      const real = new Date(`${on}T12:00:00Z`);

      // Any day the platform reads back as itself is one the calendar has
      expect(isDay(on)).toBe(
        !Number.isNaN(real.getTime()) && real.toISOString().startsWith(on),
      );
    },
  ),
);
