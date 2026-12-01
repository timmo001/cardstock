/**
 * An advent calendar's doors: one for each of the card's `advent` lines,
 * counting down to its `on` day, the last door opening the day before it.
 * Days are calendar days, as `YYYY-MM-DD`, so they compare as text and
 * don't shift with time zones or clocks going back.
 */
import type { Card } from "./schema.ts";

export interface AdventDoor {
  /** Its number on the calendar, from 1. */
  readonly number: number;
  /** The line behind it. */
  readonly line: string;
  /** The day it opens, as `YYYY-MM-DD`. */
  readonly opens: string;
}

/** `day`, as `YYYY-MM-DD`, moved on by `days`, which can be less than none. */
const shifted = (day: string, days: number) => {
  const [year = 2000, month = 1, date = 1] = day.split("-").map(Number);

  // Noon UTC, so adding days never lands across a midnight
  const moved = new Date(Date.UTC(year, month - 1, date + days, 12));

  return moved.toISOString().slice(0, 10);
};

/** The card's advent doors, in order, or none without a calendar. */
export const adventDoors = (
  card: Pick<Card, "advent" | "on">,
): readonly AdventDoor[] => {
  const { advent, on } = card;

  if (advent === undefined || on === undefined) return [];

  return advent.map((line, index) => ({
    number: index + 1,
    line,
    opens: shifted(on, index - advent.length),
  }));
};

/** Today on this device, as `YYYY-MM-DD` in its own time zone. */
export const localDay = (now = new Date()) =>
  [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
