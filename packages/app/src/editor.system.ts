/**
 * A Tear model of the editor in a real Chromium: a ready-made card, with
 * what ready-made cards lack (a date and advent calendar, a parcel, strips,
 * light, frost, ink, keepsakes, words in more lines or longer than the
 * editor's fields) added from the trial's seed, is kept on the device,
 * opened in the editor and saved again. A card nobody changed has nothing to
 * save, and saving it anyway has to keep what it says and does; the editor
 * may only drop what a card means anyway, such as its design's own
 * colourway. It runs in Playwright's Chromium headless shell for the version
 * `@anomaly/tear-browser` pins, installed once with
 * `bunx playwright-core@1.62.1 install chromium-headless-shell`;
 * `bun run test:tear` builds the app and runs it.
 */
import { assert, choice, expect, test, type Choice } from "@anomaly/tear/mbt";
import { browser } from "@anomaly/tear-browser";
import {
  artIds,
  Card,
  encodeStroke,
  hasCracker,
  hiddenIds,
  lightIds,
  openingOf,
  paletteIds,
  sizeOf,
  templates,
} from "@timmo001/cardstock-card";
import { Option, Schema } from "effect";

type Act = { op: "save" };

/** What the page shows, read from it at quiet and sent across as JSON. */
const Snap = Schema.Struct({
  /** Whether the editor has finished loading the card. */
  ready: Schema.Boolean,
  /** Whether Save is on, which it is only while there are unsaved changes. */
  unsaved: Schema.Boolean,
  /** The device's kept cards, as their stored text. */
  cards: Schema.NullOr(Schema.String),
  /**
   * The card this trial opened, as its text. The page's seed is its own,
   * not the test's, so it says which.
   */
  opened: Schema.NullOr(Schema.String),
});

interface Snap extends Schema.Schema.Type<typeof Snap> {}

const readSnap = Schema.decodeUnknownSync(Snap);

/** The kept cards as the card list stores them, each with when it was saved. */
const readKept = Schema.decodeUnknownOption(
  Schema.fromJsonString(
    Schema.Array(Schema.Struct({ updatedAt: Schema.Number, card: Card })),
  ),
);

const readCard = Schema.decodeUnknownOption(Schema.fromJsonString(Card));

const isCard = Schema.is(Card);

/** A copy of a card, or a part of one, to change before it's checked. */
type Draft<T> = { -readonly [Key in keyof T]: T[Key] };

/** A small seeded generator: the same seed, the same picks. */
const picker = (seed: bigint) => {
  let state = seed & 0xffff_ffffn;

  return (count: number) => {
    state = (state * 1_103_515_245n + 12_345n) & 0x7fff_ffffn;

    return Number(state % BigInt(count));
  };
};

/** Some lines, for an advent calendar, a parcel or strips. */
const lines = (pick: (count: number) => number, most: number, least = 1) =>
  Array.from(
    { length: least + pick(most - least + 1) },
    (_, index) => `Line ${index + 1}`,
  );

/** Whether the card's hidden keepsakes show: behind a small pop-up only. */
const hiddenShows = (card: Card) =>
  card.popUp !== undefined &&
  openingOf(card) !== "pop-up" &&
  openingOf(card) !== "world";

/**
 * The trial's card, from the page's seed: a ready-made one, with what no
 * ready-made card has added at random, as long as it's still a card.
 */
const cardFor = (seed: bigint): Card => {
  const pick = picker(seed);
  const base = templates[pick(templates.length)]?.card;

  if (base === undefined) throw new Error("There are no ready-made cards");

  const card: Draft<Card> = structuredClone(base);
  const inside: Draft<Card["inside"]> = structuredClone(base.inside);

  // Words as an agent's spec might have them, which the format takes but the
  // editor's fields might not: a break in a one-line field, or more than the
  // field's limit. Ready-made cards have no pictures, so the front is a title
  if (pick(4) === 0) card.front = { title: "Happy\nBirthday" };

  if (pick(4) === 0) inside.from = "Love,\nSam";

  if (pick(4) === 0) {
    inside.to = "Grandma, Grandad and everyone else at number 42";
  }

  if (pick(4) === 0) inside.message = base.inside.message.repeat(10);

  card.inside = inside;

  if (pick(4) === 0) card.joke = "Ha. ".repeat(50).trim();

  if (pick(2) === 0) {
    card.on = "2026-12-25";
    card.advent = lines(pick, 25);
  }

  if (pick(3) === 0 && openingOf(base) !== "page") {
    card.parcel = lines(pick, 5);
  }

  if (pick(2) === 0 && base.tune !== undefined) {
    card.strips = lines(pick, 6, 3);
  }

  if (pick(3) === 0) card.light = lightIds[pick(lightIds.length)] ?? "string";

  if (pick(3) === 0) card.frost = true;

  if (pick(3) === 0) card.footnote = true;

  if (pick(3) === 0) {
    const strokes = [
      encodeStroke([
        { x: 0, y: 0 },
        { x: 1, y: 1 },
      ]),
    ];

    card.ink = pick(2) === 0 ? { strokes, foil: true } : { strokes };
  }

  if (hiddenShows(base) && pick(2) === 0) {
    card.hidden = [
      { thing: hiddenIds[pick(hiddenIds.length)] ?? "star", note: "Hi" },
    ];
  }

  return isCard(card) ? card : base;
};

const id = "tearxxxxxxxxxxxxxxxxxx";

const dist = new URL("../dist/", import.meta.url);

/** The built code the card page loads once it's laid out: the editor's and what it shares. */
const editorChunks = [...new Bun.Glob("chunks/*.js").scanSync(dist.pathname)];

const web = browser<void, Act, Snap>({
  dir: dist,
  spa: true,
  url: "/",
  // The trial's card kept on the device, before the app's first script. The
  // offline service worker, WebGPU and live Web Audio run outside Tear, so
  // the page goes without, its sounds going to a silent offline context. The
  // model is about the form, so the 3D preview gets no WebGL either: drawn in
  // software, a big scene takes minutes, and the editor already shows a
  // preview that can't draw as failed and carries on
  initScript: (ctx) => `delete Navigator.prototype.serviceWorker;
  delete Navigator.prototype.gpu;
  Object.defineProperty(navigator, "gpu", { value: undefined, configurable: true });
  for (const Canvas of [HTMLCanvasElement, OffscreenCanvas]) {
    const getContext = Canvas.prototype.getContext;
    Canvas.prototype.getContext = function (kind, ...rest) {
      return String(kind).startsWith("webgl") ? null : getContext.call(this, kind, ...rest);
    };
  }
  window.AudioContext = class extends OfflineAudioContext {
    constructor() { super(2, 44100, 44100); }
    close() { return Promise.resolve(); }
    resume() { return Promise.resolve(); }
    suspend() { return Promise.resolve(); }
  };
  try {
    if (window === window.top && localStorage.getItem("cardstock:cards") === null) {
      localStorage.setItem("cardstock:cards", ${JSON.stringify(
        JSON.stringify([{ id, updatedAt: 0, card: cardFor(ctx.seed) }]),
      )});
      localStorage.setItem("tear:opened", ${JSON.stringify(
        JSON.stringify(cardFor(ctx.seed)),
      )});
    }
  } catch {}`,
  // Navigating more than once in a trial hangs under Tear's clock, so the
  // card opens here, once, and the actions work on it
  start: async (page) => {
    await page.goto(new URL(`/cards/${id}`, page.url()).href);

    // The editor's code loads outside Tear's clock, so a page that fetched
    // it mid-step would change while observed: fetch it now, ahead of time
    for (const chunk of editorChunks) {
      await page.evaluate(
        (href) =>
          new Promise<void>((resolve) => {
            const link = document.createElement("link");

            link.rel = "modulepreload";
            link.href = href;
            link.addEventListener("load", () => resolve());
            link.addEventListener("error", () => resolve());
            document.head.append(link);
          }),
        `/${chunk}`,
      );
    }
  },
  act: async (page) => {
    await page.evaluate(() => {
      const form = document.querySelector("form.card-form");

      if (form instanceof HTMLFormElement) form.requestSubmit();
    });

    return null;
  },
  observe: (page) =>
    page.evaluate((): Snap => {
      const editor = document.querySelector(".card-editor");
      const ready = editor !== null && !editor.hasAttribute("hidden");

      const save = document.querySelector(
        "form.card-form gw-button[type='submit']",
      );

      return {
        ready,
        unsaved: ready && save !== null && !save.hasAttribute("disabled"),
        cards: localStorage.getItem("cardstock:cards"),
        opened: localStorage.getItem("tear:opened"),
      };
    }),
});

/**
 * What a card says and does, as the card format reads it: the parts the
 * editor may write differently but must mean the same, read through the
 * format's own defaults.
 */
const meaning = (card: Card) => ({
  occasion: card.occasion,
  design: card.design,
  palette: card.palette ?? paletteIds[card.design][0],
  art: card.art ?? artIds[card.design][0],
  effect: card.effect,
  size: sizeOf(card),
  opening: openingOf(card),
  cracker: hasCracker(card),
  frost: card.frost === true,
  light: card.light,
  on: card.on,
  advent: card.advent,
  parcel: card.parcel,
  strips: card.strips,
  popUp: card.popUp,
  scene: card.scene,
  // Behind a pop-up book or a world they don't show, so they mean nothing
  hidden: hiddenShows(card) ? card.hidden : undefined,
  joke: card.joke,
  front: card.front,
  inside: card.inside,
  tune: card.tune,
  play: card.play,
  musicStarts: card.musicStarts ?? "open",
  ink: card.ink,
  footnote: card.footnote === true,
  media: card.media,
  music: card.music,
  background: card.background,
});

/**
 * An action for the one node, the page, routed by its key, or time moving
 * on while the editor loads.
 */
type Routed = { web: Act } | { env: { kind: "advance"; by: { ms: number } } };

export default test<Routed, null, { web: typeof web }>({
  id: "editor-round-trip",
  maxSteps: 4,
  hosts: { web },
  choices(w): Choice<Routed>[] {
    return readSnap(w.snapshots.web).ready
      ? [choice<Routed>({ web: { op: "save" } })]
      : // A small step: the page may be waiting on nothing Tear's clock holds
        [choice<Routed>({ env: { kind: "advance", by: { ms: 100 } } })];
  },
  check(w) {
    const { ready, unsaved, cards, opened } = readSnap(w.snapshots.web);
    const kept = readKept(cards);
    const card = readCard(opened);

    assert(Option.isSome(kept), "kept-as-cards", "the card list isn't cards");

    if (Option.isNone(kept) || Option.isNone(card)) return;

    expect(kept.value.length, "one-card-kept").toEqual(1);

    // Nothing here changes a field, so there's never anything to save
    expect(unsaved, "nothing-unsaved").toEqual(false);

    // Saved again once its time is a real one rather than the seeded 0
    const saved = kept.value.find((entry) => entry.updatedAt > 0);

    if (ready && saved !== undefined) {
      expect(meaning(saved.card), "same-card").toEqual(meaning(card.value));
    }
  },
});
