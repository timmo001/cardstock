/**
 * The demo's made-up card, the one the docs' own demo link is made from, and
 * the other looks the docs home page's quick jumps put it in.
 */
import { makeCard } from "@timmo001/cardstock-card";
import { Schema } from "effect";
import fixture from "../../../../docs/demo-card.json";

export { marker } from "./marker.ts";

// A palette belongs to its design, so another design takes its own; the quick
// jumps drop the default card's music box so each shows its own trick cleanly
const { palette: _, play: _play, track: _track, ...plain } = fixture;
const { play: _demoPlay, track: _demoTrack, ...still } = fixture;

const looks = {
  demo: fixture,
  christmas: { ...plain, design: "christmas", effect: "snow" },
  cake: { ...still, popUp: "cake" },
  music: { ...still, track: "birthday-celesta-harp" },
};

export type Look = keyof typeof looks;

/** A quick jump's message, as it comes in, before `Change` has checked it. */
export interface Asked {
  readonly look?: string;
}

/** What the docs home page's quick jumps send. */
export const Change = Schema.Struct({
  look: Schema.Literals(["demo", "christmas", "cake", "music"]),
});

export const lookCard = (look: Look) => makeCard(looks[look]);

export const demoCard = lookCard("demo");
