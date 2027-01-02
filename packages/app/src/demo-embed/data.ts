/**
 * The demo's made-up card, the one the docs' own demo link is made from, the
 * other looks the docs home page's quick jumps put it in, and a mark the tests
 * look for to tell the demo's build from the app's.
 */
import { makeCard, tuneLibrary } from "@timmo001/cardstock-card";
import { Schema } from "effect";
import fixture from "../../../../docs/demo-card.json";

export const marker = "cardstock-demo-made-up-data";

// A palette belongs to its design, so another design takes its own
const { palette: _, ...plain } = fixture;

const looks = {
  demo: fixture,
  christmas: { ...plain, design: "christmas", effect: "snow" },
  cake: { ...fixture, popUp: "cake" },
  tune: {
    ...fixture,
    tune: tuneLibrary.find((each) => each.id === "happy-birthday")?.tune,
  },
};

export type Look = keyof typeof looks;

/** What the docs home page's quick jumps send. */
export const Change = Schema.Struct({
  look: Schema.Literals(["demo", "christmas", "cake", "tune"]),
});

export const lookCard = (look: Look) => makeCard(looks[look]);

export const demoCard = lookCard("demo");
