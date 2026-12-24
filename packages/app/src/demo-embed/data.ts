/**
 * The demo's made-up card, the one the docs' own demo link is made from, and
 * a mark the tests look for to tell the demo's build from the app's.
 */
import { makeCard } from "@timmo001/cardstock-card";
import fixture from "../../../../docs/demo-card.json";

export const marker = "cardstock-demo-made-up-data";

export const demoCard = makeCard(fixture);
