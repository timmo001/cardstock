/**
 * Your cards on this device: the editor's card list, kept in this browser's
 * localStorage and never sent anywhere. A card goes out only as its link,
 * with the whole card sealed in it, and its pictures, video and music load
 * from their web addresses.
 */
import {
  Card,
  CardId,
  pictureMedia,
  webAddress,
} from "@timmo001/cardstock-card";
import type { Picture } from "@timmo001/cardstock-card/render";
import { Effect, Option, Schema } from "effect";
import { decodePicture, webBytes } from "./picture.ts";

const storageKey = "cardstock:cards";

/** A card as this device keeps it, with when it was last saved. */
export const StoredCard = Schema.Struct({
  id: CardId,
  updatedAt: Schema.Int,
  card: Card,
});

export interface StoredCard extends Schema.Schema.Type<typeof StoredCard> {}

const StoredEntries = Schema.fromJsonString(Schema.Array(Schema.Unknown));

const decodeEntries = Schema.decodeUnknownOption(StoredEntries);

const encodeEntries = Schema.encodeEffect(StoredEntries);

const decodeStored = Schema.decodeUnknownOption(StoredCard);

const encodeStored = Schema.encodeEffect(Schema.Array(StoredCard));

interface Store {
  readonly cards: readonly StoredCard[];
  readonly unread: readonly unknown[];
}

/**
 * What this device keeps: the cards this version reads, and any it can't,
 * such as one saved by a version that changed since. Each card is read on
 * its own, so one that can't be read doesn't hide the rest, and the ones it
 * can't are written back as they were rather than lost on the next save.
 */
const readStore = Effect.try(() => localStorage.getItem(storageKey)).pipe(
  Effect.map((text): Store => {
    const entries =
      text === null
        ? []
        : Option.getOrElse(decodeEntries(text), (): readonly unknown[] => []);

    const read = entries.map((entry) => ({
      entry,
      stored: decodeStored(entry),
    }));

    return {
      cards: read.flatMap(({ stored }) =>
        Option.isSome(stored) ? [stored.value] : [],
      ),
      unread: read.flatMap(({ entry, stored }) =>
        Option.isNone(stored) ? [entry] : [],
      ),
    };
  }),
  Effect.orElseSucceed((): Store => ({ cards: [], unread: [] })),
);

/** Every card on this device, the most recently changed first. */
export const listCards = readStore.pipe(
  Effect.map(({ cards }) =>
    cards.toSorted((a, b) => b.updatedAt - a.updatedAt),
  ),
);

const writeCards = (cards: readonly StoredCard[], unread: readonly unknown[]) =>
  encodeStored(cards).pipe(
    Effect.flatMap((encoded) => encodeEntries([...encoded, ...unread])),
    Effect.flatMap((text) =>
      Effect.try(() => localStorage.setItem(storageKey, text)),
    ),
  );

/** One card on this device, or `None`. */
export const findCard = (id: CardId) =>
  listCards.pipe(
    Effect.map((cards) =>
      Option.fromUndefinedOr(cards.find((stored) => stored.id === id)),
    ),
  );

/** Keeps a card on this device, replacing the one with the same id. */
export const saveCard = Effect.fnUntraced(function* (id: CardId, card: Card) {
  const { cards, unread } = yield* readStore;

  yield* writeCards(
    [
      { id, updatedAt: Date.now(), card },
      ...cards.filter((stored) => stored.id !== id),
    ],
    unread,
  );
});

/** Drops a card from this device. Links already sent still open it. */
export const deleteCard = (id: CardId) =>
  readStore.pipe(
    Effect.flatMap(({ cards, unread }) =>
      writeCards(
        cards.filter((stored) => stored.id !== id),
        unread,
      ),
    ),
  );

/** The card's pictures, loaded from their web addresses and decoded, by media id. */
export const cardPictures = Effect.fnUntraced(function* (card: Card) {
  const decoded = yield* Effect.forEach(
    pictureMedia(card),
    Effect.fnUntraced(function* (media) {
      const bytes = yield* webBytes(webAddress(media));

      return [media.id, yield* decodePicture(bytes, media.type)] as const;
    }),
    { concurrency: "unbounded" },
  );

  return new Map<string, Picture>(decoded);
});

/** The card's music, loaded from its web address, or nothing; a card plays without it. */
export const cardMusic = (card: Card) => {
  const media = card.media.find((each) => each.id === card.music);

  return media === undefined
    ? Effect.succeed(undefined)
    : webBytes(webAddress(media)).pipe(
        Effect.map((bytes) => new Uint8Array(bytes).buffer),
        Effect.orElseSucceed(() => undefined),
      );
};
