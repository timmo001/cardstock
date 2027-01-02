/**
 * Mounts a card on a canvas, live: the card's scene, drawn every frame. A
 * tap moves the card to its next stage; once it's open, a drag turns it. The
 * card always plays in full: the motion is the point of it. Everything is
 * released when the mount's scope closes.
 */
import { Effect } from "effect";
import {
  buildCardScene,
  roomRound,
  type SceneOptions,
  wholeCard,
} from "./scene.ts";
import { beatsPerTurn } from "./toys.ts";
import {
  type CardStage,
  nextStage,
  previousStage,
  stagesOf,
} from "./timeline.ts";
import type { Card, Hidden } from "../schema.ts";

export { RenderError } from "./scene.ts";

/**
 * Which way a card moved to a stage: on, as a tap moves it, back a step, or
 * straight to one picked, as an editor's stage picker does.
 */
export type StageDirection = "forward" | "back" | "picked";

/** Someone playing the card's music: a bauble tapped, or the handle turned on. */
export type PlayEvent =
  { readonly kind: "note" } | { readonly kind: "wind"; readonly beats: number };

export interface MountOptions extends SceneOptions {
  /**
   * Called as the card reaches each stage, and which way it moved there,
   * such as to play a sound only on the way forward.
   */
  readonly onStage?: (stage: CardStage, direction: StageDirection) => void;
  /** Called as the card finishes moving to a stage it was sent to. */
  readonly onSettled?: (stage: CardStage) => void;
  /** Called as someone plays the music on the baubles or the music box. */
  readonly onPlay?: (event: PlayEvent) => void;
  /**
   * Whether a tap may not move on from `stage` yet, such as a card's sealed
   * envelope before its day. Asked on every tap, so letting it go is
   * answering `false` from then on.
   */
  readonly hold?: (stage: CardStage) => boolean;
  /** Called when a tap meets a held stage, to say why it stays. */
  readonly onHeld?: (stage: CardStage) => void;
  /** Called once the frost over the front is clear enough to open it. */
  readonly onCleared?: () => void;
  /** Called as a thing hidden behind the pop-up is drawn out, with its note. */
  readonly onFound?: (found: Hidden) => void;
  /** Called as the parcel's passed, the music stops, or a layer's torn off. */
  readonly onParcel?: (event: ParcelEvent) => void;
  /**
   * Something laid over the foot of the canvas, such as a viewer's hint and
   * Back, that the card's framed to stay clear of. It matters on a short,
   * wide screen, such as a phone on its side, where the card would
   * otherwise fill the height and sit under it.
   */
  readonly clearOf?: Element | undefined;
}

/** A turn of pass the parcel, for the viewer to play the music and say what's next. */
export type ParcelEvent =
  | { readonly kind: "passing" }
  | { readonly kind: "waiting" }
  | { readonly kind: "stopped" }
  | { readonly kind: "torn"; readonly line: string; readonly left: number };

export interface CardView {
  /** Which GPU API is drawing it. */
  readonly backend: "webgpu" | "webgl";
  /** The stages it passes through, in order, by how it opens. */
  readonly stages: readonly CardStage[];
  readonly stage: () => CardStage;
  /** Moves to the next stage, as a tap does. */
  readonly advance: () => CardStage;
  /** Plays back to the stage before, as Back or the left arrow does. */
  readonly back: () => CardStage;
  /** Jumps straight to a stage, without playing the way there. */
  readonly seek: (stage: CardStage) => void;
  /** Plays to a stage, backwards too, such as an editor showing the inside. */
  readonly playTo: (stage: CardStage) => void;
  /**
   * Turns the open card over, or a world a sixth of the way round, as a
   * drag does, `by` turns either way. `false` where nothing turns yet.
   */
  readonly turn: (by?: 1 | -1) => boolean;
  /** Takes off all a parcel's wrapping at once, for anyone who'd sooner skip the game. */
  readonly unwrap: () => void;
}

/** A press that moves less than this is a tap, not a drag. */
const tapSlop = 8;

/** How fast a tap or a key sets the music box's handle turning, in radians a second. */
const push = Math.PI * 3;

export const mountCard = Effect.fnUntraced(function* (
  canvas: HTMLCanvasElement,
  card: Card,
  options: MountOptions = {},
) {
  const scene = yield* buildCardScene(canvas, card, options);
  const { stage, timeline, opening } = scene;

  const fit = () => {
    const width = Math.max(canvas.clientWidth, 1);
    const height = Math.max(canvas.clientHeight, 1);
    const framing = wholeCard(scene.size);
    const over = options.clearOf?.getBoundingClientRect();

    const below =
      over === undefined || over.height === 0
        ? 0
        : Math.max(canvas.getBoundingClientRect().bottom - over.top, 0);

    // The card stays centred, so the room's kept above it too, and it never
    // shrinks below half the height for it. Half the framing's own room round
    // the card may go under the foot, so it only shrinks where the card, its
    // envelope's edge and its shadow would
    const usable = Math.max(height - 2 * below, height / 2);
    const kept = framing.height - roomRound / 2;

    scene.fit(width, height, {
      width: framing.width,
      height: Math.max(framing.height, (kept * height) / usable),
    });
  };

  const resize = new ResizeObserver(fit);

  resize.observe(canvas);

  if (options.clearOf !== undefined) resize.observe(options.clearOf);

  fit();

  // A preview scrolled out of view, as an editor's is on a phone, keeps time
  // but stops drawing, so the GPU isn't busy with a card no one can see
  let visible = true;

  const sight = new IntersectionObserver((entries) => {
    for (const entry of entries) visible = entry.isIntersecting;
  });

  sight.observe(canvas);

  // Every shader's built in the background before the first frame, rather
  // than all at once inside it, which would hold the page up
  yield* scene.ready;

  const { withCracker } = scene;
  const order: readonly CardStage[] = stagesOf(opening, withCracker);

  let current: CardStage = stagesOf(opening, withCracker)[0];

  /** Whether this card passes through `stage`, as a card that never opens has no `open`. */
  const ownStage = (stage: CardStage) => order.includes(stage);

  // Turning: a drag sets where the card should face, and it eases there
  const aim = { x: 0, y: 0 };

  /** A move waiting for the card to turn back flat before it plays. */
  let afterFlat: (() => void) | undefined;

  /** How near facing you counts as flat, in radians. */
  const flatEnough = 0.02;

  /**
   * Turns the card back to face you, the short way round, then runs `then`;
   * at once when it's already flat or `now` asks, as seeking does.
   */
  const straighten = (then: () => void, now = false) => {
    aim.x = 0;
    aim.y = 0;

    const { rotation } = stage.turn;

    rotation.y -= Math.PI * 2 * Math.round(rotation.y / (Math.PI * 2));

    if (now) {
      rotation.x = 0;
      rotation.y = 0;
    }

    if (Math.max(Math.abs(rotation.x), Math.abs(rotation.y)) < flatEnough) {
      afterFlat = undefined;
      then();

      return;
    }

    afterFlat = then;
  };

  /** Whether a pop-up book or a world shows a note over it at `full`. */
  const noted = opening === "pop-up" || opening === "world";

  /**
   * Turns flat before moving from `from` to `to`, except in a world, whose
   * view stays where it's been turned while its note comes and goes.
   */
  const settleThen = (from: CardStage, to: CardStage, then: () => void) => {
    const inWorld = (stage: CardStage) => stage === "open" || stage === "full";

    if (opening === "world" && inWorld(from) && inWorld(to)) {
      then();

      return;
    }

    straighten(then);
  };

  /**
   * Switches the light round the card on once it's past its envelope: in
   * time, from `seconds`, as the envelope's opened, or all at once for a
   * card shown past it already, such as one kept open. Any wrapping left on
   * it goes then too.
   */
  const lightPast = (stage: CardStage, seconds?: number) => {
    if (order.indexOf(stage) > order.indexOf("sealed")) {
      scene.light?.switchOn(seconds);
      scene.parcel?.clear();
    }
  };

  /** Where pass the parcel's got to: waiting, passed round, or stopped. */
  let passing: "still" | "passing" | "stopped" = "still";

  /** When the music stops while it's passed, in seconds. */
  let stopsAt = 0;

  /**
   * One turn of pass the parcel: a tap passes it and the music plays, a tap
   * while it's passed waits, and a tap once the music's stopped tears off a
   * layer. No timer, no score and no losing: it only waits for the music.
   */
  const playParcel = () => {
    const { parcel } = scene;

    if (parcel === undefined) return;

    if (passing === "still") {
      passing = "passing";
      // A different while each time, from two and a bit to four and a half seconds
      stopsAt = clock + 2.2 + ((parcel.left() * 1.37) % 2.3);
      parcel.pass(clock);
      options.onParcel?.({ kind: "passing" });

      return;
    }

    if (passing === "passing") {
      options.onParcel?.({ kind: "waiting" });

      return;
    }

    const line = parcel.tear(clock);

    passing = "still";

    if (line !== undefined) {
      options.onParcel?.({ kind: "torn", line, left: parcel.left() });
    }
  };

  lightPast(current);

  /** A press rubbing the frost: where it went down, on the page and on the pane. */
  let rubbing:
    | {
        readonly x: number;
        readonly y: number;
        readonly u: number;
        readonly v: number;
      }
    | undefined;

  /** How many baubles a key has played, for the next one round. */
  let struck = 0;

  /** How many patches a key or a tap off the card has cleared, for the next one's place. */
  let patched = 0;

  const frostLeft = () => scene.frost !== undefined && !scene.frost.cleared();

  let saidClear = false;

  /** Says once that the frost's clear, so a hint can move on. */
  const sayIfClear = () => {
    if (saidClear || frostLeft()) return;

    saidClear = true;
    options.onCleared?.();
  };

  /** Plays on to `stage`, saying so once the card's arrived there. */
  const playOn = (stage: CardStage) => {
    const move = timeline.tweenTo(stage, {
      onComplete: () => {
        if (current === stage) options.onSettled?.(stage);
      },
    });

    // If the move has no length left to play, it's already there
    if (move.duration() === 0) options.onSettled?.(stage);
  };

  const advance = () => {
    // An open card with things still hidden behind its pop-up draws out the
    // next instead, so a key finds them as well as a tap on the pop-up does
    if (current === "open" && scene.hiddenLeft() > 0) {
      const found = scene.revealHidden(clock);

      if (found !== undefined) options.onFound?.(found);

      return current;
    }

    // An envelope still wrapped as a parcel plays a turn of the game instead
    if (current === "sealed" && (scene.parcel?.left() ?? 0) > 0) {
      playParcel();

      return current;
    }

    const next = nextStage(current, opening, withCracker);

    // With nowhere further to go, a key plays the music instead: the next
    // bauble, or a push on the music box's handle
    if (next === current) {
      if (current === "open" && scene.toys !== undefined) {
        if (scene.toys.play === "crank") {
          spin = push;
        } else {
          scene.toys.strike(struck % scene.toys.count, clock);
          struck += 1;
          options.onPlay?.({ kind: "note" });
        }
      }

      return current;
    }

    // A stage held, such as a card's envelope before its day, stays put and
    // says so instead
    if (options.hold?.(current) === true) {
      options.onHeld?.(current);

      return current;
    }

    // A front still frosted over loses a patch of frost instead, so a key
    // or a tap off the card clears it as well as a finger does
    if (current === "out" && frostLeft()) {
      const patches = [
        [0.5, 0.5],
        [0.28, 0.25],
        [0.72, 0.75],
        [0.72, 0.25],
        [0.28, 0.75],
      ] as const;

      const [u, v] = patches[patched % patches.length] ?? patches[0];

      patched += 1;
      scene.frost?.clearPatch(u, v);
      sayIfClear();

      return current;
    }

    const from = current;

    current = next;
    settleThen(from, next, () => {
      playOn(next);
      lightPast(next, clock);
      options.onStage?.(next, "forward");
    });

    return current;
  };

  const back = () => {
    const before = previousStage(current, opening, withCracker);

    if (before === current) return current;

    const from = current;

    current = before;
    settleThen(from, before, () => {
      playOn(before);
      options.onStage?.(before, "back");
    });

    return current;
  };

  let press: { x: number; y: number; aimX: number; aimY: number } | undefined;

  // The baubles and music box on the open cover: a tap on a bauble plays the
  // next few notes, and a drag round the handle turns it, the music playing
  // as it turns and coasting to a stop once let go
  const { toys } = scene;
  let clock = 0;
  let cranking: { angle: number; at: number } | undefined;
  let spin = 0;

  /** Where a press on the handle went down, to tell a tap from a turn. */
  let crankFrom: { readonly x: number; readonly y: number } | undefined;

  /** A pointer's place on the drawing, from -1 to 1 across and up. */
  const onDrawing = (event: PointerEvent) => {
    const box = canvas.getBoundingClientRect();

    return {
      across: ((event.clientX - box.left) / box.width) * 2 - 1,
      up: -(((event.clientY - box.top) / box.height) * 2 - 1),
    };
  };

  /** The pointer's angle round the handle's axle, on the screen. */
  const angleRound = (event: PointerEvent) => {
    const centre = scene.crankOnScreen();
    const point = onDrawing(event);

    if (centre === undefined) return 0;

    const box = canvas.getBoundingClientRect();

    return Math.atan2(
      ((point.up - centre.up) * box.height) / 2,
      ((point.across - centre.across) * box.width) / 2,
    );
  };

  const wind = (radians: number) => {
    toys?.turn(radians);
    options.onPlay?.({
      kind: "wind",
      beats: (Math.abs(radians) / (Math.PI * 2)) * beatsPerTurn,
    });
  };

  const onDown = (event: PointerEvent) => {
    canvas.setPointerCapture(event.pointerId);

    const point = onDrawing(event);

    // A cracker's slip, once it's out, opens with a tap and goes with the next
    if (current !== "cracker" && scene.tapJoke(point.across, point.up, clock)) {
      press = undefined;

      return;
    }

    // Frost on the front is rubbed where it's pressed, and on as it's dragged
    const frosted =
      current === "out" ? scene.frostAt(point.across, point.up) : undefined;

    if (frosted !== undefined) {
      scene.frost?.wipe(frosted.u, frosted.v);
      rubbing = { x: event.clientX, y: event.clientY, ...frosted };
      press = undefined;

      return;
    }

    const hit =
      current === "open" || current === "full"
        ? scene.pick(point.across, point.up)
        : undefined;

    if (hit?.toy === "bauble") {
      toys?.strike(hit.index, clock);
      options.onPlay?.({ kind: "note" });
      press = undefined;

      return;
    }

    if (hit?.toy === "crank") {
      cranking = { angle: angleRound(event), at: clock };
      crankFrom = { x: event.clientX, y: event.clientY };
      spin = 0;
      press = undefined;

      return;
    }

    if (hit?.toy === "popUp") {
      const found = scene.tapPopUp(hit, clock);

      if (found !== undefined) options.onFound?.(found);

      press = undefined;

      return;
    }

    press = { x: event.clientX, y: event.clientY, aimX: aim.x, aimY: aim.y };
  };

  const onMove = (event: PointerEvent) => {
    if (rubbing !== undefined) {
      const point = onDrawing(event);
      const at = scene.frostAt(point.across, point.up);

      if (at !== undefined) scene.frost?.wipe(at.u, at.v);

      return;
    }

    if (cranking !== undefined) {
      const angle = angleRound(event);

      const turned = Math.atan2(
        Math.sin(angle - cranking.angle),
        Math.cos(angle - cranking.angle),
      );

      const took = Math.max(clock - cranking.at, 1 / 120);

      spin = spin * 0.6 + (turned / took) * 0.4;
      cranking = { angle, at: clock };
      wind(turned);

      return;
    }

    // A world can be looked round with its note up, too
    const turns =
      current === "open" || (opening === "world" && current === "full");

    if (press === undefined || !turns) return;

    aim.y =
      press.aimY +
      ((event.clientX - press.x) / canvas.clientWidth) * Math.PI * 2;
    aim.x = Math.min(
      0.5,
      Math.max(
        -0.5,
        press.aimX +
          ((event.clientY - press.y) / canvas.clientHeight) * Math.PI,
      ),
    );
  };

  const onUp = (event: PointerEvent) => {
    // A tap on the frost clears a patch of it, so no one has to drag
    if (rubbing !== undefined) {
      const moved = Math.hypot(
        event.clientX - rubbing.x,
        event.clientY - rubbing.y,
      );

      if (moved < tapSlop) scene.frost?.clearPatch(rubbing.u, rubbing.v);

      rubbing = undefined;
      sayIfClear();

      return;
    }

    // A tap on the handle gives it a push, so it plays without a drag
    if (
      crankFrom !== undefined &&
      Math.hypot(event.clientX - crankFrom.x, event.clientY - crankFrom.y) <
        tapSlop
    ) {
      spin = push;
    }

    crankFrom = undefined;

    // Let go, the handle coasts on with the speed it had
    cranking = undefined;

    if (press === undefined) return;

    const moved = Math.hypot(event.clientX - press.x, event.clientY - press.y);

    press = undefined;

    // A cracker's pulled, by a drag as well as a tap
    const pulled = current === "cracker";

    if (moved >= tapSlop && !pulled) return;

    // On an open pop-up book, a tap that misses every piece does nothing,
    // so playing with it never loses it; Read the message, or a key, moves
    // on, and a tap on its message's popover hides it again
    if (noted && current === "full") {
      back();

      return;
    }

    if (noted && current === "open") return;

    advance();
  };

  /**
   * A press the browser takes back, as when it becomes the page's scroll,
   * never counts as a tap, and leaves the card as it was facing.
   */
  const onCancel = () => {
    if (press !== undefined) {
      aim.x = press.aimX;
      aim.y = press.aimY;
      press = undefined;
    }

    if (rubbing !== undefined) {
      rubbing = undefined;
      sayIfClear();
    }

    cranking = undefined;
    crankFrom = undefined;
  };

  /** Turns the card over, or a world round a sixth, `by` turns, where it turns. */
  const turn = (by: 1 | -1 = 1) => {
    const world = opening === "world";
    const turns = current === "open" || (world && current === "full");

    if (!turns) return false;

    aim.x = 0;
    aim.y += by * (world ? Math.PI / 3 : Math.PI);

    return true;
  };

  // The canvas owns these keys while it has the focus
  const onKey = (event: KeyboardEvent) => {
    // Up and down turn it, as a drag does
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      if (turn(event.key === "ArrowUp" ? 1 : -1)) event.preventDefault();

      return;
    }

    if (event.key === "ArrowLeft" || event.key === "Backspace") {
      event.preventDefault();
      back();

      return;
    }

    if (
      event.key !== "Enter" &&
      event.key !== " " &&
      event.key !== "ArrowRight"
    )
      return;

    event.preventDefault();
    advance();
  };

  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onCancel);
  canvas.addEventListener("keydown", onKey);

  yield* Effect.addFinalizer(() =>
    Effect.sync(() => {
      resize.disconnect();
      sight.disconnect();
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onCancel);
      canvas.removeEventListener("keydown", onKey);
    }),
  );

  let last: number | undefined;

  yield* Effect.promise(() =>
    scene.play((now) => {
      // The band stays round the envelope while it's held shut, and goes
      // once it's let open
      if (stage.band !== undefined) {
        stage.band.visible =
          order.indexOf(current) <= order.indexOf("sealed") &&
          options.hold?.("sealed") === true;
      }

      stage.turn.rotation.y += (aim.y - stage.turn.rotation.y) * 0.12;
      stage.turn.rotation.x += (aim.x - stage.turn.rotation.x) * 0.12;

      const waiting = afterFlat;

      if (
        waiting !== undefined &&
        Math.max(
          Math.abs(stage.turn.rotation.x),
          Math.abs(stage.turn.rotation.y),
        ) < flatEnough
      ) {
        afterFlat = undefined;
        stage.turn.rotation.set(0, 0, 0);
        waiting();
      }

      // A frame after a long pause, such as a hidden tab, moves on one frame
      const step = last === undefined ? 0 : Math.min((now - last) / 1000, 0.1);

      last = now;
      clock = now / 1000;

      // The music stops by itself while the parcel's passed
      if (passing === "passing" && clock >= stopsAt) {
        passing = "stopped";
        scene.parcel?.stop(clock);
        options.onParcel?.({ kind: "stopped" });
      }

      // A handle let go keeps turning, slowing to a stop, and plays as it goes
      if (cranking === undefined && Math.abs(spin) > 0.3) {
        wind(spin * step);
        spin *= Math.exp(-step * 1.6);
      }

      scene.draw(now / 1000, step, visible);
    }),
  );

  return {
    backend: scene.backend,
    stages: order,
    stage: () => current,
    advance,
    back,
    seek: (next) => {
      if (!ownStage(next)) return;

      current = next;
      lightPast(next);
      straighten(() => {
        timeline.seek(next);
      }, true);
    },
    playTo: (next) => {
      if (!ownStage(next)) return;

      current = next;
      lightPast(next, clock);
      straighten(() => {
        playOn(next);
        options.onStage?.(next, "picked");
      });
    },
    turn,
    unwrap: () => {
      passing = "still";
      scene.parcel?.clear();
    },
  } satisfies CardView;
});
