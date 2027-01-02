/**
 * Tear property tests for the pure parts a card carries: ink strokes, links,
 * Shuffle and advent days.
 * Each checks a rule that holds for every input, so a failure shrinks to the
 * smallest text or stroke that breaks it.
 */
import { expect } from "bun:test";
import { assume, gen, property } from "@anomaly/tear/pbt";
import { propTest } from "@anomaly/tear/pbt/bun";
import { Effect, Option, Schema } from "effect";
import {
  adventDoors,
  CalendarDay,
  decodeStroke,
  encodeStroke,
  Ink,
  makeCard,
  openWholeCardUrl,
  shuffleCard,
  tones,
  wholeCardUrl,
} from "./index.ts";

const isInk = Schema.is(Ink);
const isDay = Schema.is(CalendarDay);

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
