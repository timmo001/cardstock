/**
 * The docs demo: the viewer playing a made-up card, with the app's own player
 * and sounds. Nothing is kept but the theme and whether sound is on, so the
 * card is sealed again on every visit. On the docs home page's stage it starts
 * as a still of the sealed card, and loads the 3D and sound at the first press.
 */
import "@timmo001/groundwork-tokens/themes.css";
import "../index.css";
import "./stage.css";
import { type Card, cardOrigin, wholeCardUrl } from "@timmo001/cardstock-card";
import { pageTheme } from "@timmo001/groundwork-tokens/page";
import { joinStage } from "@timmo001/groundwork-tokens/stage";
import { toast } from "@timmo001/groundwork-ui/gw-toast.ts";
import {
  Cause,
  Effect,
  Exit,
  FiberHandle,
  Option,
  Schema,
  Scope,
} from "effect";
import { fadeIn, GwButton } from "../groundwork.ts";
import { phPencilSimple } from "../icons.ts";
import { Change, demoCard, type Look, lookCard, marker } from "./data.ts";
import { demoThemeSettings } from "./theme.ts";

const editingOff = "Editing is in the full app.";

/** The envelope takes this long to open and let the card out. */
const opening = "3800 millis";

const play = Effect.promise(() => import("./play.ts"));

/**
 * Stays focusable, with `aria-disabled` rather than `disabled`, so a keyboard
 * or screen reader can reach the reason.
 */
const turnOff = async (button: GwButton) => {
  button.setAttribute("icon", phPencilSimple);
  button.setAttribute("title", editingOff);
  // `gw-button` passes this on to its own button, which is what takes focus
  button.setAttribute("aria-disabled", "true");
  button.style.opacity = "0.6";
  button.addEventListener("click", () => {
    toast(editingOff, { key: "editing-off" });
  });
  button.removeAttribute("hidden");

  // It doesn't pass on a description, so that's set on its button directly
  await button.updateComplete;

  button.shadowRoot
    ?.querySelector("button")
    ?.setAttribute("aria-description", editingOff);
};

/** Tells the page round the demo the link of the card on show. */
const tellLink = Effect.fnUntraced(function* (card: Card) {
  const link = yield* wholeCardUrl(card, cardOrigin);

  window.parent.postMessage(
    { type: "cardstock-demo:card", link, card },
    location.origin,
  );
});

const program = Effect.gen(function* () {
  const page = document.querySelector("main.viewer");
  const canvas = page?.querySelector("canvas");
  const loading = page?.querySelector(".viewer-loading");
  const missing = page?.querySelector(".viewer-missing");
  const edit = page?.querySelector(".viewer-edit");
  const still = page?.querySelector(".demo-still");

  if (
    !(canvas instanceof HTMLCanvasElement) ||
    !(page instanceof HTMLElement) ||
    !(still instanceof HTMLButtonElement)
  ) {
    return;
  }

  // Framed in a docs page, a swipe up or down on the card scrolls that page,
  // and a sideways drag still turns the card
  canvas.style.touchAction = "pan-y";

  const unavailable = Effect.sync(() => {
    canvas.hidden = true;
    still.hidden = true;
    loading?.setAttribute("hidden", "");
    missing?.removeAttribute("hidden");
  });

  const showEdit = Effect.suspend(() =>
    edit instanceof GwButton && edit.hidden
      ? Effect.promise(() => turnOff(edit))
      : Effect.void,
  );

  const scope = yield* Effect.scope;
  // The card on the stage, replaced by the next one asked for
  const showing = yield* FiberHandle.make();
  const run = yield* FiberHandle.runtime(showing)();

  // One renderer for every look, as a canvas gives its WebGL context only once
  const renderer = yield* Effect.cached(
    play.pipe(
      Effect.flatMap(({ webGlRenderer }) => webGlRenderer(canvas)),
      Scope.provide(scope),
      Effect.uninterruptible,
    ),
  );

  /** Mounts a look sealed, then opens the envelope and the card in turn. */
  const show = (look: Look, pressed: boolean) =>
    Effect.gen(function* () {
      still.setAttribute("aria-busy", "true");

      const card = yield* lookCard(look);
      const { playDemo } = yield* play;

      yield* tellLink(card);

      // Asked for less motion, the card is shown already open: its envelope
      // would move all the way there
      const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

      const { view, sounds } = yield* playDemo(page, canvas, card, {
        renderer: yield* renderer,
        at: calm ? "open" : undefined,
      });

      sounds?.wake();

      if (!still.hidden) {
        still.hidden = true;
        canvas.style.visibility = "";
        fadeIn(canvas);

        if (pressed) canvas.focus({ preventScroll: true });
      }

      yield* showEdit;

      if (!calm) {
        view.advance();
        yield* Effect.sleep(opening);

        // Anyone who's moved it on or back since keeps it where they put it
        if (view.stage() === "out") view.advance();
      }

      return yield* Effect.never;
    }).pipe(
      Effect.scoped,
      Effect.tapCause((cause) =>
        Cause.hasInterruptsOnly(cause) ? Effect.void : unavailable,
      ),
    );

  const stage = joinStage<unknown>({
    apply: (change) => {
      const asked = Schema.decodeUnknownOption(Change)(change);

      if (Option.isSome(asked)) run(show(asked.value.look, false));
    },
    first: () => (still.hidden ? canvas : still),
  });

  if (stage !== undefined) {
    const img = still.querySelector("img");

    if (img !== null) img.src = "sealed.webp";

    loading?.setAttribute("hidden", "");
    still.hidden = false;
    // Out of the keyboard's way till there's a card on it
    canvas.style.visibility = "hidden";
    still.addEventListener("click", () => {
      if (still.getAttribute("aria-busy") === "true") return;

      stage.changed({ look: "demo" }, "Opening the envelope, then the card.");
      run(show("demo", true));
    });

    // Once the picture's there, so the first thing to press can be seen
    yield* Effect.promise(
      () => img?.decode().catch(() => {}) ?? Promise.resolve(),
    );
    stage.ready();
    yield* tellLink(yield* demoCard);

    return yield* Effect.never;
  }

  const shown = yield* Effect.gen(function* () {
    const card = yield* demoCard;
    const { playDemo } = yield* play;

    yield* playDemo(page, canvas, card);

    loading?.setAttribute("hidden", "");
    fadeIn(canvas);
  }).pipe(Effect.exit);

  if (Exit.isFailure(shown)) {
    yield* unavailable;

    return yield* Effect.failCause(shown.cause);
  }

  yield* showEdit;

  // Opened by itself, Enter opens the card straight away, as in the app. Framed,
  // it would take the cursor from the page round it, even from inside `inert`
  if (window.parent === window) canvas.focus({ preventScroll: true });

  return yield* Effect.never;
});

document.documentElement.dataset["demo"] = marker;

pageTheme(demoThemeSettings);

Effect.runFork(Effect.scoped(program));
