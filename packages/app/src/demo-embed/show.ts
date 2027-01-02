/**
 * The demo's card, its 3D and its sounds, in a chunk of their own, so the docs
 * home page loads none of them before the first press.
 */
import { type Card, cardOrigin, wholeCardUrl } from "@timmo001/cardstock-card";
import {
  type CardStage,
  type CardView,
  makeCardRenderer,
} from "@timmo001/cardstock-card/render";
import { soundBoard } from "@timmo001/cardstock-card/sounds";
import type { HostThemeMessage } from "@timmo001/groundwork-tokens/choices";
import { pageTheme } from "@timmo001/groundwork-tokens/page";
import type { Stage } from "@timmo001/groundwork-tokens/stage";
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
import { playCard, type PlayOptions } from "../player.ts";
import { type Asked, Change, demoCard, type Look, lookCard } from "./data.ts";
import { readMuted } from "./sound.ts";
import { demoThemeSettings } from "./theme.ts";

const editingOff = "Editing is in the full app.";

/** The demo page's own elements. */
export interface DemoParts {
  readonly page: HTMLElement;
  readonly canvas: HTMLCanvasElement;
  readonly still: HTMLElement;
}

/** What the stage's line says as the visitor moves the card. */
const moving = {
  cracker: "Putting it back.",
  sealed: "Putting it back in its envelope.",
  out: "Taking it out.",
  open: "Opening the card.",
  full: "Opening the card.",
} satisfies { readonly [At in CardStage]: string };

/** What can be done with the card once it's open. */
const canDo = (card: Card) => {
  const cake = card.popUp === "cake" ? "tap the cake, " : "";
  const crank = card.play === "crank" ? "turn the handle for music, " : "";
  const things = `${cake}${crank}${cake || crank ? "or " : ""}drag to turn it over.`;

  return `${things.charAt(0).toUpperCase()}${things.slice(1)}`;
};

/** What the stage's line says once the card has arrived at `at`. */
const arrived = (at: CardStage, card: Card, calm: boolean) => {
  if (at === "sealed") {
    return "The card's sealed again. Tap the envelope to open it.";
  }

  if (at === "out") return "It's out of the envelope. Tap the card to open it.";

  const open = calm
    ? "The card's open, with motion turned down."
    : "The card's open.";

  return `${open} ${canDo(card)}`;
};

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

const showEdit = (page: HTMLElement) =>
  Effect.suspend(() => {
    const edit = page.querySelector(".viewer-edit");

    return edit instanceof GwButton && edit.hidden
      ? Effect.promise(() => turnOff(edit))
      : Effect.void;
  });

/** Tells the page round the demo the link of the card on show. */
const tellLink = Effect.fnUntraced(function* (card: Card) {
  const link = yield* wholeCardUrl(card, cardOrigin);

  window.parent.postMessage(
    { type: "cardstock-demo:card", link, card },
    location.origin,
  );
});

const unavailable = ({ page, canvas, still }: DemoParts) =>
  Effect.sync(() => {
    canvas.hidden = true;
    still.hidden = true;
    page.querySelector(".viewer-loading")?.setAttribute("hidden", "");
    page.querySelector(".viewer-missing")?.removeAttribute("hidden");
  });

const play = Effect.fnUntraced(function* (
  { page, canvas }: DemoParts,
  card: Card,
  options: Omit<PlayOptions, "images" | "sounds"> = {},
) {
  const muted = yield* readMuted;

  // Sound is a bonus: a browser without Web Audio still gets the card
  const sounds = yield* soundBoard({
    track: card.track,
    play: card.play,
    muted,
  }).pipe(
    Effect.exit,
    Effect.map((exit) => (Exit.isSuccess(exit) ? exit.value : undefined)),
  );

  const view = yield* playCard(page, canvas, card, {
    ...options,
    images: new Map(),
    sounds,
  });

  return { view, sounds };
});

// Framed in a docs page, a swipe up or down on the card scrolls that page, and
// a sideways drag still turns the card
const prepare = ({ canvas }: DemoParts) => {
  canvas.style.touchAction = "pan-y";
};

/**
 * The demo on the docs home page's stage: hands `ready` a way to open a look,
 * either one named or the one a quick jump `asked` for.
 */
export const stageDemo = (
  parts: DemoParts,
  stage: Stage<Asked>,
  hostTheme: Partial<HostThemeMessage> | undefined,
  ready: (open: (asked: Asked, look: Look | undefined) => void) => void,
) => {
  const { page, canvas, still } = parts;

  pageTheme(demoThemeSettings);

  // The docs page may have changed theme since this frame was loaded
  if (hostTheme !== undefined) {
    window.dispatchEvent(
      new MessageEvent("message", {
        data: hostTheme,
        origin: location.origin,
        source: window.parent,
      }),
    );
  }

  prepare(parts);

  const program = Effect.gen(function* () {
    const scope = yield* Effect.scope;
    // The card on the stage, replaced by the next one asked for
    const showing = yield* FiberHandle.make();
    const run = yield* FiberHandle.runtime(showing)();

    // One renderer for every look, as a canvas gives its WebGL context only
    // once. It draws with WebGL 2, as the docs home page does
    const renderer = yield* Effect.cached(
      makeCardRenderer(canvas, { forceWebGL: true }).pipe(
        Scope.provide(scope),
        Effect.uninterruptible,
      ),
    );

    // The look the link under the stage is for: the one it was built with
    let linked: Look = "demo";

    /** Mounts a look sealed, then opens the envelope and the card in turn. */
    const show = (look: Look, pressed: boolean) =>
      Effect.gen(function* () {
        still.setAttribute("aria-busy", "true");

        const card = yield* lookCard(look);

        if (look !== linked) {
          yield* tellLink(card);
          linked = look;
        }

        // Asked for less motion, the card is shown already open: its envelope
        // would move all the way there
        const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

        const say = (line: string) => {
          stage.changed({ look }, line);
        };

        // Reduced motion skips the opening, so the line catches up right after

        // Whether the demo is still opening the card itself, which a move of
        // the visitor's back to the envelope ends
        let opening = !calm;
        let view: CardView | undefined;

        const played = yield* play(parts, card, {
          renderer: yield* renderer,
          at: calm ? "open" : undefined,
          showBlocked: true,
          onStage: (at, direction) => {
            if (direction === "back") opening = false;

            if (at === "open" || !opening) {
              page.removeAttribute("data-opening");
            }

            if (!opening) say(moving[at]);
          },
          onSettled: (at) => {
            // The envelope has finished, so the card can open
            if (opening && at === "out") {
              view?.advance();

              return;
            }

            if (opening && at !== "open") return;

            opening = false;
            say(arrived(at, card, calm));
          },
        });

        view = played.view;

        played.sounds?.wake();

        if (!still.hidden) {
          still.hidden = true;
          canvas.style.visibility = "";
          fadeIn(canvas);

          if (pressed) canvas.focus({ preventScroll: true });
        }

        // On a short screen the stage may be half out of sight
        window.frameElement?.scrollIntoView({
          block: "nearest",
          behavior: calm ? "auto" : "smooth",
        });

        yield* showEdit(page);

        if (calm) say(arrived("open", card, calm));
        else {
          // The card opens by itself, so the hint under it waits
          page.setAttribute("data-opening", "");
          view.advance();
        }

        return yield* Effect.never;
      }).pipe(
        Effect.scoped,
        Effect.ensuring(
          Effect.sync(() => {
            page.removeAttribute("data-opening");
          }),
        ),
        Effect.tapCause((cause) =>
          Cause.hasInterruptsOnly(cause) ? Effect.void : unavailable(parts),
        ),
      );

    ready((asked, look) => {
      const wanted =
        look ??
        Option.getOrUndefined(Schema.decodeUnknownOption(Change)(asked))?.look;

      if (wanted !== undefined) run(show(wanted, look !== undefined));
    });

    return yield* Effect.never;
  });

  Effect.runFork(Effect.scoped(program));
};

/** The demo opened by itself, or in a plain frame: the card, sealed. */
export const aloneDemo = (parts: DemoParts) => {
  const { page, canvas } = parts;

  pageTheme(demoThemeSettings);
  prepare(parts);

  const program = Effect.gen(function* () {
    const shown = yield* Effect.gen(function* () {
      const card = yield* demoCard;

      yield* play(parts, card);

      page.querySelector(".viewer-loading")?.setAttribute("hidden", "");
      fadeIn(canvas);
    }).pipe(Effect.exit);

    if (Exit.isFailure(shown)) {
      yield* unavailable(parts);

      return yield* Effect.failCause(shown.cause);
    }

    yield* showEdit(page);

    // Opened by itself, Enter opens the card straight away, as in the app.
    // Framed, it would take the cursor from the page round it, even from
    // inside `inert`
    if (window.parent === window) canvas.focus({ preventScroll: true });

    return yield* Effect.never;
  });

  Effect.runFork(Effect.scoped(program));
};
