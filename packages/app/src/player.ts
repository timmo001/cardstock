/**
 * Playing a card as its link plays it, shared by the viewer and the editor's
 * preview so the two never differ: the card from its first stage, a ripple
 * where to tap once it's sat a while, the hint under it
 * for screen readers, Back to the stage before, the card's sounds on the way
 * forward, and the mute button.
 */
import {
  type Card,
  hasCracker,
  openingOf,
  type PlayIdValue,
  type HiddenIdValue,
  type PopUpIdValue,
  type SceneIdValue,
} from "@timmo001/cardstock-card";
import {
  type CardRenderer,
  type CardStage,
  type StageDirection,
  mountCard,
  nextStage,
  type Picture,
  stagesOf,
} from "@timmo001/cardstock-card/render";
import { slideDelay, type SoundBoard } from "@timmo001/cardstock-card/sounds";
import { Effect } from "effect";
import { adventCalendar } from "./advent.ts";
import { h } from "./groundwork.ts";
import { stripsGame } from "./strips.ts";
import {
  phArrowClockwise,
  phArrowCounterClockwise,
  phCalendarBlank,
  phEnvelopeSimple,
  phSpeakerHigh,
  phSpeakerSlash,
} from "./icons.ts";
import { saveMuted } from "./sound.ts";

/** A line under the card saying what a tap does next. */
const hints = {
  cracker: "Pull the cracker, or tap it",
  sealed: "Tap the envelope to open it",
  out: "Tap the card to open it",
  open: "Drag to turn it over",
  full: "",
} satisfies { readonly [Stage in CardStage]: string };

/** What to do with the open card when its tune is played by hand. */
const playHints = {
  baubles: "Tap the baubles to play the tune",
  crank: "Turn the music box's handle to play the tune",
} satisfies { readonly [Play in PlayIdValue]: string };

/** What a tap on the pop-up does, for a card whose tune isn't played by hand. */
const popUpHints = {
  tree: "Tap the tree to light it up",
  village: "Tap the village to light its windows",
  house: "Tap the house to light its windows",
  cake: "Tap the cake to blow out the candles",
  arch: "Tap the arch to let the petals fall",
  heart: "Tap the heart",
} satisfies { readonly [PopUp in PopUpIdValue]: string };

/** How a thing found behind the pop-up is named as it's drawn out. */
const foundNames = {
  heart: "a paper heart",
  star: "a star",
  key: "a key",
  bird: "a little bird",
  ring: "a ring",
  letter: "a little letter",
} satisfies { readonly [Thing in HiddenIdValue]: string };

/** What to do with a 3D scene on the open card. */
const sceneHints = {
  globe: "Tap the glass to shake the snow, or a cottage to light it",
  "winter-village":
    "Tap the houses, the tree and the lamps, or drag to look round",
} satisfies { readonly [Scene in SceneIdValue]: string };

/** The hint at `stage`, for a card that might grow into its full view after it. */
const hintAt = (stage: CardStage, order: readonly CardStage[], card: Card) => {
  const shown = stage === "open" || stage === "full";

  // A pop-up book's message comes after it, so it says how to get there
  const opening = openingOf(card);

  if (opening === "pop-up" || opening === "world") {
    if (stage === "full")
      return "Tap the message, or off the pieces, to hide it";

    if (stage !== "open") return hints[stage];

    // A world without its own scene opens into the village
    const scene =
      card.scene ?? (opening === "world" ? "winter-village" : undefined);

    return scene === undefined
      ? "Tap the pieces to bring them to life, or drag to look round"
      : sceneHints[scene];
  }

  if (shown && card.play !== undefined) return playHints[card.play];

  if (shown && card.popUp !== undefined) return popUpHints[card.popUp];

  return stage === "open" && order.includes("full")
    ? "Tap to see it all, or drag to turn it"
    : hints[stage];
};

/** How long the tap mark waits for a move to settle before it shows again. */
const settle = 1600;

/**
 * How long the card sits untouched before the tap mark shows, so it's a
 * reminder rather than an answer to every tap.
 */
const quiet = 3000;

export interface PlayOptions {
  readonly images: ReadonlyMap<string, Picture>;
  /** The card's sounds and music, when the browser can play them. */
  readonly sounds?: SoundBoard | undefined;
  /**
   * Where to start instead of the card's first stage, such as an editor
   * that stays on the inside while its message changes.
   */
  readonly at?: CardStage | undefined;
  /** Called as the card reaches each stage, either way. */
  readonly onStage?: (stage: CardStage, direction: StageDirection) => void;
  /** Called as the card finishes moving to a stage. */
  readonly onSettled?: (stage: CardStage) => void;
  /**
   * Shows sound as off while the browser holds it back, such as on a card
   * opened by a press outside its frame.
   */
  readonly showBlocked?: boolean | undefined;
  /**
   * Where the hint and Back go instead of over the foot of the card, such as
   * under an editor's small preview, where they'd cover the card.
   */
  readonly foot?: HTMLElement | undefined;
  /**
   * A renderer on `canvas` that outlives this card, such as an editor's
   * preview, which repaints the card on it as it changes.
   */
  readonly renderer?: CardRenderer | undefined;
}

/**
 * Mounts a card in `box`, on `canvas`, as its link plays it. Everything it
 * adds to the box goes when its scope closes.
 */
export const playCard = Effect.fnUntraced(function* (
  box: HTMLElement,
  canvas: HTMLCanvasElement,
  card: Card,
  options: PlayOptions,
) {
  const opening = openingOf(card);
  const cracker = hasCracker(card);
  const order: readonly CardStage[] = stagesOf(opening, cracker);
  const first = order[0] ?? "full";
  // A letter's flap and the card's cover make their sounds on the way to
  // whichever stage comes after them
  const opened = order.includes("open") ? "open" : "full";
  const { sounds } = options;

  const hint = h("p", { class: "player-hint", "aria-live": "polite" });

  const prompt = h("span", {
    class: "player-prompt",
    "aria-hidden": "true",
    hidden: true,
  });

  const back = h(
    "gw-button",
    {
      class: "player-back",
      appearance: "filled",
      variant: "neutral",
      size: "small",
      icon: phArrowCounterClockwise,
      hidden: true,
    },
    "Back a step",
  );

  // On an open pop-up book, a tap that misses every piece does nothing, so
  // playing with it never loses it by accident; this is the way on
  const isBook = opening === "pop-up" || opening === "world";

  const read = h(
    "gw-button",
    {
      class: "player-read",
      appearance: "filled",
      size: "small",
      icon: phEnvelopeSimple,
      hidden: true,
    },
    "Read the message",
  );

  // A card for a day comes wrapped till then, by this device's clock, which
  // anyone can change: so it's never locked, only a tap further away
  const today = new Date();

  const localDay = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, "0"),
    String(today.getDate()).padStart(2, "0"),
  ].join("-");

  const beforeDay = card.on !== undefined && localDay < card.on;
  let openedEarly = false;

  // A frosted front asks to be wiped before it's opened
  let frostClear = card.frost !== true;

  // And things hidden behind a pop-up are counted down as they're found
  let stillHidden = card.hidden?.length ?? 0;

  // And a parcel's layers as they're torn off
  let wrapping = opening === "page" ? 0 : (card.parcel?.length ?? 0);

  const dayName =
    card.on === undefined
      ? ""
      : new Date(`${card.on}T12:00:00`).toLocaleDateString("en-GB", {
          day: "numeric",
          month: "long",
        });

  const early = h(
    "gw-button",
    {
      class: "player-early",
      appearance: "filled",
      variant: "neutral",
      size: "small",
      icon: phEnvelopeSimple,
      hidden: !beforeDay,
    },
    "Open it early",
  );

  // A card with an advent calendar shows it over the envelope till its day,
  // and keeps it a button away after
  const calendar =
    card.advent === undefined || card.on === undefined
      ? undefined
      : adventCalendar(card);

  const calendarButton = h(
    "gw-button",
    {
      class: "player-calendar",
      appearance: "filled",
      variant: "neutral",
      size: "small",
      icon: phCalendarBlank,
      hidden: true,
    },
    "Advent calendar",
  );

  const showCalendar = (shown: boolean) => {
    calendar?.toggleAttribute("hidden", !shown);
    calendarButton.toggleAttribute("hidden", calendar === undefined || shown);
  };

  calendarButton.addEventListener("click", () => {
    showCalendar(true);
  });
  calendar?.querySelector(".advent-close")?.addEventListener("click", () => {
    showCalendar(false);
  });
  showCalendar(beforeDay);

  // Turning the open card over, or looking round a world, a tap away for
  // anyone who can't drag
  const isWorld = opening === "world";

  const turnButton = h(
    "gw-button",
    {
      class: "player-turn",
      appearance: "filled",
      variant: "neutral",
      size: "small",
      icon: phArrowClockwise,
      hidden: true,
    },
    isWorld ? "Look round" : "Turn it over",
  );

  /** Whether a drag turns the card at `stage`, so the button can too. */
  const turnsAt = (stage: CardStage) =>
    isWorld
      ? stage === "open" || stage === "full"
      : stage === "open" && (opening === "card" || opening === "grow");

  // Out of Order lies over the envelope till it's solved or skipped, unless
  // the card's shown past its envelope already
  const game =
    options.at === undefined
      ? stripsGame(
          card,
          () => sounds === undefined || sounds.muted(),
          () => {
            game?.setAttribute("hidden", "");
          },
        )
      : undefined;

  // A game is never in the way of the card: this skips it from the start
  const skip = h(
    "gw-button",
    {
      class: "player-skip",
      appearance: "filled",
      variant: "neutral",
      size: "small",
      icon: phEnvelopeSimple,
      hidden: true,
    },
    "Skip the game",
  );

  const actions = h(
    "div",
    { class: "player-actions" },
    back,
    turnButton,
    read,
    early,
    skip,
    calendarButton,
  );

  const mute =
    sounds === undefined
      ? undefined
      : h("gw-button", {
          class: "player-mute",
          appearance: "plain",
          variant: "neutral",
          labels: "hide",
          toggle: true,
        });

  // The hint and Back over the card's foot, unless they go somewhere of
  // their own, as under an editor's preview
  const overFoot =
    options.foot === undefined
      ? h("div", { class: "player-foot" }, hint, actions)
      : undefined;

  const layer = h(
    "div",
    { class: "player", "data-backdrop": card.background !== undefined },
    prompt,
    overFoot,
    mute,
    calendar,
    game,
  );

  box.append(layer);

  let waiting: ReturnType<typeof setTimeout> | undefined;

  /** Shows what the stage asks for: the hint, Back, and the tap mark once it settles. */
  const show = (stage: CardStage, delay: number) => {
    const held = beforeDay && !openedEarly && stage === "sealed";
    const frosted = !frostClear && stage === "out";

    hint.textContent = held
      ? `It's for ${dayName}, so it's wrapped till then`
      : hintAt(stage, order, card);

    if (frosted)
      hint.textContent = "Wipe the frost off with a finger, or tap it";

    // A parcel says how to play, till it's unwrapped
    if (stage === "sealed" && wrapping > 0) {
      hint.textContent =
        "Tap to pass the parcel. When the music stops, tear off a layer";
    }

    // Things tucked behind the pop-up say so, till they're all found
    if (stage === "open" && stillHidden > 0) {
      hint.textContent =
        stillHidden === (card.hidden?.length ?? 0)
          ? "Something's tucked behind the pop-up. Tap it to find it"
          : "There's more behind it. Tap it again";
    }

    back.toggleAttribute("hidden", stage === first);
    turnButton.toggleAttribute("hidden", !turnsAt(stage));
    skip.toggleAttribute("hidden", !(stage === "sealed" && wrapping > 0));
    early.toggleAttribute("hidden", !held);

    const onBook = isBook && stage === "open";

    read.toggleAttribute("hidden", !onBook);
    prompt.setAttribute("hidden", "");
    clearTimeout(waiting);

    // The tap mark shows where a tap moves it on, which on a book it doesn't
    if (nextStage(stage, opening, cracker) !== stage && !onBook) {
      waiting = setTimeout(() => {
        prompt.removeAttribute("hidden");
      }, delay);
    }
  };

  const view = yield* mountCard(canvas, card, {
    onSettled: (stage) => {
      options.onSettled?.(stage);
    },
    images: options.images,
    renderer: options.renderer,
    clearOf: overFoot,
    wrapped: beforeDay,
    hold: (stage) => beforeDay && !openedEarly && stage === "sealed",
    onHeld: () => {
      hint.textContent = `It's for ${dayName}. Open it early, or keep it till then`;
    },
    onCleared: () => {
      frostClear = true;
      hint.textContent = hintAt("out", order, card);
    },
    onParcel: (event) => {
      if (event.kind === "passing") {
        sounds?.passMusic(true);
        hint.textContent = "Passing it round. Wait for the music to stop";

        return;
      }

      if (event.kind === "waiting") {
        hint.textContent = "Not yet. Wait for the music to stop";

        return;
      }

      if (event.kind === "stopped") {
        sounds?.passMusic(false);
        hint.textContent = "The music's stopped. Tap to tear off a layer";

        return;
      }

      wrapping = event.left;
      skip.toggleAttribute("hidden", wrapping === 0);

      const more =
        event.left === 1 ? "1 more layer" : `${event.left} more layers`;

      hint.textContent =
        event.left > 0
          ? `"${event.line}" (${more}). Tap to pass it again`
          : `"${event.line}" Tap the envelope to open it`;
    },
    onFound: (found) => {
      stillHidden = Math.max(stillHidden - 1, 0);

      const what = foundNames[found.thing];

      // Its note, if the sender left one, and whether there's more to find
      const said =
        found.note === undefined
          ? `You found ${what}`
          : `${what.charAt(0).toUpperCase()}${what.slice(1)}: "${found.note}"`;

      hint.textContent =
        stillHidden > 0 ? `${said} (there's more behind it)` : said;
    },
    onPlay: (event) => {
      if (event.kind === "note") sounds?.playNext();
      else sounds?.wind(event.beats);
    },
    onStage: (stage, direction) => {
      show(stage, settle + quiet);
      options.onStage?.(stage, direction);

      if (direction !== "forward") return;

      // A cracker snaps as it's pulled
      if (stage === "sealed" && first === "cracker") {
        sounds?.play("snap", 0.25);
      }

      const sealedAt = order.indexOf("sealed");

      if (sealedAt !== -1 && stage === order[sealedAt + 1]) {
        // The envelope's flap opens and the card slides out
        sounds?.play("flap");
        sounds?.play("slide", slideDelay);

        // Music that starts once it's out of the envelope starts here
        if (card.musicStarts === "out") sounds?.startMusic();
      }

      if (stage === opened) {
        sounds?.play("open");
        sounds?.startMusic();
      }
    },
  });

  const start =
    options.at !== undefined && order.includes(options.at) ? options.at : first;

  if (start !== first) view.seek(start);

  // A page has nothing to open, so its music waits only for a first tap, as
  // does a card already shown open, or out when its music starts there
  if (
    start === opened ||
    start === "full" ||
    (start === "out" && card.musicStarts === "out")
  ) {
    sounds?.startMusic();
  }

  show(start, quiet);

  // Once it's drawn, a repaint's hint takes the place of the one before it,
  // which stays till then so the line never blinks empty
  options.foot?.replaceChildren(hint, actions);

  back.addEventListener("click", () => {
    view.back();
  });

  read.addEventListener("click", () => {
    view.advance();
  });

  turnButton.addEventListener("click", () => {
    view.turn();
  });

  skip.addEventListener("click", () => {
    sounds?.passMusic(false);
    view.unwrap();
    wrapping = 0;
    show(view.stage(), settle + quiet);
  });

  early.addEventListener("click", () => {
    openedEarly = true;
    early.setAttribute("hidden", "");
    view.advance();
  });

  // A video's own sound follows the card's, once a tap lets it play
  const videos = [...options.images.values()].flatMap((picture) =>
    "video" in picture ? [picture.video] : [],
  );

  const hearVideos = () => {
    if (sounds === undefined) return;

    for (const video of videos) video.muted = sounds.muted();
  };

  // Browsers only let sound play after a tap or a key press
  const wake = () => {
    sounds?.wake();
    hearVideos();
  };

  box.addEventListener("pointerdown", wake);
  box.addEventListener("keydown", wake);
  // A touch counts as a tap only once it's lifted
  box.addEventListener("click", wake);

  if (mute !== undefined && sounds !== undefined) {
    const blocked = () => options.showBlocked === true && !sounds.running();
    let shownBlocked = false;
    // As the button read when it was pressed, which the press itself changes
    let pressedBlocked = false;

    const showMute = () => {
      shownBlocked = blocked();

      const off = sounds.muted() || shownBlocked;

      mute.toggleAttribute("pressed", off);
      mute.setAttribute("icon", off ? phSpeakerSlash : phSpeakerHigh);
      mute.setAttribute("label", off ? "Turn sound on" : "Mute");
    };

    const notePress = () => {
      pressedBlocked = shownBlocked;
    };

    mute.addEventListener("pointerdown", notePress);
    mute.addEventListener("keydown", notePress);

    mute.addEventListener("click", () => {
      // Held back by the browser, the press only lets it play
      if (pressedBlocked && !sounds.muted()) sounds.wake();
      else sounds.setMuted(!sounds.muted());

      pressedBlocked = false;
      Effect.runFork(saveMuted(sounds.muted()));
      hearVideos();
      showMute();
    });

    sounds.onRunning(showMute);
    showMute();
  }

  yield* Effect.addFinalizer(() =>
    Effect.sync(() => {
      clearTimeout(waiting);
      box.removeEventListener("pointerdown", wake);
      box.removeEventListener("keydown", wake);
      box.removeEventListener("click", wake);
      layer.remove();
    }),
  );

  return view;
});
