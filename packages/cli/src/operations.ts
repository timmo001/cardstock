/**
 * What the CLI and the MCP server can do, as Effect operations that return
 * plain data: list the ready-made templates and tunes, make up a tune,
 * shuffle a card, put a card in
 * its link and read one back, and say whether the server answers. A card is
 * a spec, JSON you
 * keep where you like; it goes out only as its link, with the whole card
 * sealed in it, so nothing is stored anywhere and there's nothing to sign
 * in to.
 */
import {
  decodeCard,
  type InstrumentIdValue,
  instrumentIds,
  readAbc,
  type MakeOptions,
  makeTune,
  missingMedia,
  moods,
  openWholeCardUrl,
  type ShuffleOptions,
  shuffleCard,
  templates,
  tuneLibrary,
  wholeCardUrl,
} from "@timmo001/cardstock-card";
import { Api } from "@timmo001/cardstock-server/api";
import { Effect, Option, Predicate, Result, Schema } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";
import { HttpApiClient } from "effect/http-api";
import { Settings } from "./settings.ts";

export class CardstockError extends Schema.TaggedError<CardstockError>()(
  "CardstockError",
  { message: Schema.String, cause: Schema.optionalKey(Schema.Defect()) },
) {}

export const fail = (message: string) => new CardstockError({ message });

/** Any of the failures an operation can meet, each tagged. */
interface Failure {
  readonly _tag: string;
}

/** A failure, in words a person or an agent can act on. */
export const describe = (error: Failure) => {
  // Our own failures already say what to do
  if (
    Predicate.isTagged(error, "CardstockError") &&
    Predicate.hasProperty(error, "message")
  ) {
    return fail(String(error.message));
  }

  const detail = Predicate.hasProperty(error, "message")
    ? `${error._tag}: ${String(error.message)}`
    : error._tag;

  return new CardstockError({
    message: `Something went wrong (${detail})`,
    cause: error,
  });
};

/** Reads a card spec's JSON, checking it against the card format. */
export const readSpecText = (text: string) =>
  decodeCard(text).pipe(
    Effect.mapError((error) =>
      fail(`That isn't a card spec: ${error.message}`),
    ),
    Effect.flatMap((card) => {
      const missing = missingMedia(card);

      return missing.length === 0
        ? Effect.succeed(card)
        : Effect.fail(
            fail(`The card names media it doesn't list: ${missing.join(", ")}`),
          );
    }),
  );

/** Where links open: cards.timmo.dev, or `CARDSTOCK_SERVER`. */
export const linkOrigin = Effect.gen(function* () {
  return (yield* Settings).server;
});

/**
 * The ready-made cards, each with the spec a card made from it starts as,
 * and for a featured one, the line saying what it does; a basic template
 * has no `featured`.
 */
export const templateList = () =>
  templates.map((template) => ({
    id: template.id,
    name: template.name,
    category: template.category,
    tone: template.tone,
    featured: template.featured,
    spec: template.card,
  }));

/**
 * The tunes the app knows, each with the `tune` to put in a spec, and what
 * a tune can be played on and the moods one can be made up in.
 */
export const tuneList = () => ({
  tunes: tuneLibrary.map((each) => ({
    id: each.id,
    name: each.name,
    suits: each.suits,
    tune: each.tune,
  })),
  instruments: instrumentIds,
  moods,
});

/**
 * A new tune made up in a mood, as the `tune` to put in a spec. The same
 * seed makes the same tune; without one, it's a new one each time.
 */
export const tuneMake = (options: MakeOptions) => ({
  tune: makeTune(options),
});

/**
 * A tune written in ABC notation, given as its text or the https address of
 * its file, as the `tune` to put in a spec, with its title and whether it
 * was cut short to fit.
 */
export const tuneImport = Effect.fn("tuneImport")(function* (options: {
  readonly abc?: string | undefined;
  readonly url?: string | undefined;
  readonly instrument?: InstrumentIdValue | undefined;
}) {
  const text =
    options.url === undefined
      ? options.abc
      : yield* HttpClient.get(options.url).pipe(
          Effect.flatMap(HttpClientResponse.filterStatusOk),
          Effect.flatMap((response) => response.text),
          Effect.mapError(() =>
            fail(
              `${options.url} didn't load; give the .abc file's own address`,
            ),
          ),
        );

  if (text === undefined) {
    return yield* fail("Give the tune's ABC, or the address of its .abc file");
  }

  const read = readAbc(text, options.instrument);

  if (Result.isFailure(read)) return yield* fail(read.failure.reason);

  return read.success;
}, Effect.mapError(describe));

/**
 * A card picked at random from what suits the occasion, as a spec to change
 * and put in its link, with the tone its words came out in.
 */
export const cardShuffle = (options: ShuffleOptions) =>
  shuffleCard(options).pipe(
    Effect.map(({ card, tone }) => ({ tone, spec: card })),
  );

/** The card's link, with the whole card sealed in it, made here and stored nowhere. */
export const cardLink = Effect.fn("cardLink")(function* (spec: string) {
  const card = yield* readSpecText(spec);

  const url = yield* wholeCardUrl(card, yield* linkOrigin).pipe(
    Effect.mapError(() => fail("That card doesn't go into a link")),
  );

  // The same sealed card, opened in the editor as a new card to carry on with
  const edit = url.replace(/\/c#/u, "/cards/new#");

  return { occasion: card.occasion, url, edit };
}, Effect.mapError(describe));

/** The spec of the card sealed in a link, to change and make a new link from. */
export const cardRead = Effect.fn("cardRead")(function* (link: string) {
  const opened = yield* openWholeCardUrl(link.trim());

  if (Option.isNone(opened)) {
    return yield* fail(
      "That isn't a card's link, or it's been cut short: it should end /c# and a long code",
    );
  }

  return { occasion: opened.value.occasion, spec: opened.value };
}, Effect.mapError(describe));

/** Whether the server answers, and which version. */
export const status = Effect.fn("status")(function* () {
  const { server } = yield* Settings;
  const client = yield* HttpApiClient.make(Api, { baseUrl: server });
  const health = yield* client.health.health().pipe(Effect.option);

  return {
    server,
    reachable: Option.isSome(health),
    version: Option.match(health, {
      onNone: () => null,
      onSome: (answer) => answer.version,
    }),
  };
});
