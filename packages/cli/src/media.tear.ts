/**
 * A Tear model of `media add` as an agent uses it: one spec, changed again
 * and again, each time with a picture, video or sound from a made-up web.
 * Whatever an add hands back has to be a spec `card link` still takes, so an
 * agent never gets a card it can't send. Run it with `bun run test:tear`.
 */
import { assert, choice, host, test, type Choice } from "@anomaly/tear/mbt";
import { pictureMedia, tuneLibrary } from "@timmo001/cardstock-card";
import { Effect, Option, Predicate } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";
import { type MediaAs, mediaAdd } from "./media.ts";
import { readSpecText } from "./operations.ts";

type Fit = "frame" | "fill" | "behind";

type Page = "front" | "left" | "right";

type Act =
  | { op: "start"; with: "plain" | "tune" | "play" }
  | { op: "add"; url: string; as?: MediaAs; fit?: Fit; on?: Page };

interface Snap {
  /** Why `card link` would refuse the spec, or nothing when it takes it. */
  readonly refused: string | null;
}

/** The web as the model sees it: each address's type. */
const web = new Map([
  ["https://example.com/photo.png", "image/png"],
  ["https://example.com/clip.mp4", "video/mp4"],
  ["https://example.com/song.mp3", "audio/mpeg"],
  ["https://example.com/photo", "image/jpeg"],
]);

const client = HttpClient.make((request) =>
  Effect.succeed(
    HttpClientResponse.fromWeb(
      request,
      new Response(new Uint8Array([1, 2, 3]), {
        status: web.has(request.url) ? 200 : 404,
        headers: { "content-type": web.get(request.url) ?? "text/html" },
      }),
    ),
  ),
);

const tune = tuneLibrary[0]?.tune;

const starts = {
  plain: {},
  tune: { tune },
  play: { tune, play: "baubles" },
};

const specOf = (start: keyof typeof starts) =>
  JSON.stringify({
    version: 1,
    occasion: "Christmas",
    design: "christmas",
    effect: "snow",
    front: { title: "Merry Christmas" },
    inside: { message: "Have a lovely one", from: "Alex" },
    media: [],
    ...starts[start],
  });

/**
 * Why `card link` refuses a spec, or `null` when it takes it. A file the
 * card no longer shows or plays counts too: it would load for nothing.
 */
const refusal = (spec: string) =>
  readSpecText(spec).pipe(
    Effect.match({
      onFailure: (error) => error.message,
      onSuccess: (card) => {
        const shown = new Set([
          ...pictureMedia(card).map((each) => each.id),
          card.music,
        ]);

        const unused = card.media.filter((each) => !shown.has(each.id));

        return unused.length === 0
          ? null
          : `it lists ${unused.length} file(s) it doesn't use`;
      },
    }),
  );

const media = host<{ spec: string }, Act, string | null, Snap>({
  open: () => ({ spec: specOf("plain") }),
  act: (card, action) => {
    if (action.op === "start") {
      card.spec = specOf(action.with);

      return Promise.resolve(null);
    }

    return Effect.runPromise(
      mediaAdd({
        spec: card.spec,
        url: action.url,
        as: Option.fromNullishOr(action.as),
        fit: Option.fromNullishOr(action.fit),
        on: Option.fromNullishOr(action.on),
      }).pipe(
        Effect.map(({ spec }) => {
          card.spec = JSON.stringify(spec);

          return null;
        }),
        // A refused add leaves the spec as it was, and says why
        Effect.catch((error) => Effect.succeed(error.message)),
        Effect.provideService(HttpClient.HttpClient, client),
      ),
    );
  },
  observe: (card) =>
    Effect.runPromise(
      refusal(card.spec).pipe(Effect.map((refused) => ({ refused }))),
    ),
});

const urls = [...web.keys(), "https://example.com/page.html"];
const places: MediaAs[] = ["front", "inside", "picture", "background", "music"];
const fits: (Fit | undefined)[] = [undefined, "frame", "fill", "behind"];

export default test<Act, null, { media: typeof media }>({
  id: "media-add",
  maxSteps: 8,
  hosts: { media },
  choices(): Choice<Act>[] {
    return [
      choice<Act>({ op: "start", with: "plain" }),
      choice<Act>({ op: "start", with: "tune" }),
      choice<Act>({ op: "start", with: "play" }),
      ...urls.flatMap((url) => [
        choice<Act>({ op: "add", url }),
        ...places.flatMap((as) =>
          fits.map((fit) =>
            choice<Act>(
              fit === undefined
                ? { op: "add", url, as }
                : as === "picture"
                  ? { op: "add", url, as, fit, on: "left" }
                  : { op: "add", url, as, fit },
            ),
          ),
        ),
      ]),
    ];
  },
  act(w, action) {
    w.hosts.media.send(action);
  },
  check(w) {
    const { refused } = w.snapshots.media;

    assert(
      !Predicate.isString(refused),
      "spec-links",
      `card link refuses the spec media add gave back: ${refused ?? ""}`,
    );
  },
});
