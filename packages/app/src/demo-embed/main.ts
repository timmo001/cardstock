/**
 * The docs demo: the viewer playing a made-up card, with the app's own player
 * and sounds. Nothing is kept but the theme and whether sound is on, so the
 * card is sealed again on every visit.
 */
import "@timmo001/groundwork-tokens/themes.css";
import "../index.css";
import { soundBoard } from "@timmo001/cardstock-card/sounds";
import { pageTheme } from "@timmo001/groundwork-tokens/page";
import { toast } from "@timmo001/groundwork-ui/gw-toast.ts";
import { Effect, Exit } from "effect";
import { fadeIn, GwButton } from "../groundwork.ts";
import { phPencilSimple } from "../icons.ts";
import { playCard } from "../player.ts";
import { readMuted } from "./sound.ts";
import { demoCard, marker } from "./data.ts";
import { demoThemeSettings } from "./theme.ts";

const editingOff = "Editing is in the full app.";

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

const program = Effect.gen(function* () {
  const page = document.querySelector("main.viewer");
  const canvas = page?.querySelector("canvas");
  const loading = page?.querySelector(".viewer-loading");
  const missing = page?.querySelector(".viewer-missing");
  const edit = page?.querySelector(".viewer-edit");

  if (
    !(canvas instanceof HTMLCanvasElement) ||
    !(page instanceof HTMLElement)
  ) {
    return;
  }

  // Framed in a docs page, a swipe up or down on the card scrolls that page,
  // and a sideways drag still turns the card
  canvas.style.touchAction = "pan-y";

  const shown = yield* Effect.gen(function* () {
    const card = yield* demoCard;
    const muted = yield* readMuted;

    // Sound is a bonus: a browser without Web Audio still gets the card
    const sounds = yield* soundBoard({
      tune: card.tune,
      play: card.play,
      muted,
    }).pipe(
      Effect.exit,
      Effect.map((exit) => (Exit.isSuccess(exit) ? exit.value : undefined)),
    );

    yield* playCard(page, canvas, card, { images: new Map(), sounds });

    loading?.setAttribute("hidden", "");
    fadeIn(canvas);
  }).pipe(Effect.exit);

  if (Exit.isFailure(shown)) {
    canvas.hidden = true;
    loading?.setAttribute("hidden", "");
    missing?.removeAttribute("hidden");

    return yield* Effect.failCause(shown.cause);
  }

  if (edit instanceof GwButton) yield* Effect.promise(() => turnOff(edit));

  // Opened by itself, Enter opens the card straight away, as in the app. Framed,
  // it would take the cursor from the page round it, even from inside `inert`
  if (window.parent === window) canvas.focus({ preventScroll: true });

  return yield* Effect.never;
});

document.documentElement.dataset["demo"] = marker;

pageTheme(demoThemeSettings);

Effect.runFork(Effect.scoped(program));
