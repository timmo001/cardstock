/**
 * Cracker jokes, for a card that opens from a cracker without its own. Each
 * is a question and its answer, as a cracker's slip has them, and groan-worthy
 * on purpose. A card always tells the same one, picked from its words.
 */
import type { Card } from "./schema.ts";

export const crackerJokes = [
  "Why did the bauble go to therapy? It kept hanging on to things.",
  "What do you call a snowman in July? A puddle.",
  "Why was the turkey in the band? It had the drumsticks.",
  "What do reindeer hang on their trees? Horn-aments.",
  "Why did the mince pie go to the gym? To get its filling in shape.",
  "What's a sprout's favourite game? Brussels the parcel.",
  "Why don't Christmas trees knit? They always drop their needles.",
  "What do you get if you cross a bell with a skunk? Jingle smells.",
  "Why was the gingerbread man late? He was feeling crumby.",
  "What did one candle say to the other? Big night out tonight?",
  "Why did the cracker get the job? It always came out with a bang.",
  "What do snowmen eat for breakfast? Frosted flakes.",
  "Why did the robin cross the road? It saw a Christmas card on the other side.",
  "What's the wrapping paper's favourite song? Rip it good.",
] as const;

/** The joke `card`'s cracker tells: its own, or a built-in one by its words. */
export const jokeOf = (card: Card) => {
  if (card.joke !== undefined && card.joke.trim() !== "") return card.joke;

  const words = `${card.front.title}${card.inside.message}${card.inside.from}`;
  let hash = 0;

  for (const character of words) {
    hash = (hash * 31 + (character.codePointAt(0) ?? 0)) % 1_000_003;
  }

  return crackerJokes[hash % crackerJokes.length] ?? crackerJokes[0];
};
