/**
 * The card's one timeline, its stages set by how it opens. From `sealed`, a
 * tap opens the flap, the card slides out and the envelope drops away, to
 * `out`. A second tap opens the cover, to `open`. A card that grows goes on
 * to `full`, its full view; a letter goes from `sealed` straight there, and a
 * page starts there. A card with a cracker starts at `cracker`, the cracker
 * beside the envelope, and a pull snaps it on to `sealed`. It only moves the stage's groups and the full view's
 * progress, so it runs without a renderer.
 */
import { gsap } from "gsap";
import type { OpeningValue } from "../registry.ts";
import { type Dimensions, sizeDimensions } from "../size.ts";
import { envelopeFor, flapDepth } from "./stage.ts";

export const stages = ["cracker", "sealed", "out", "open", "full"] as const;

export type CardStage = (typeof stages)[number];

/** The stages a card passes through, in order, by how it opens. */
export const stagesFor = {
  card: ["sealed", "out", "open"],
  grow: ["sealed", "out", "open", "full"],
  letter: ["sealed", "full"],
  page: ["full"],
  "pop-up": ["sealed", "out", "open", "full"],
  world: ["sealed", "out", "open", "full"],
} as const satisfies {
  readonly [Opening in OpeningValue]: readonly [CardStage, ...CardStage[]];
};

/**
 * The stages a card that opens as `opening` passes through, with its
 * cracker pulled first when it has one beside its envelope.
 */
export const stagesOf = (
  opening: OpeningValue,
  cracker = false,
): readonly [CardStage, ...CardStage[]] =>
  cracker && opening !== "page"
    ? ["cracker", ...stagesFor[opening]]
    : stagesFor[opening];

interface Movable {
  readonly position: { x: number; y: number; z: number };
  readonly rotation: { x: number; y: number; z: number };
}

/** How far into the full view a card is, from 0 (the card) to 1 (all of it). */
export interface FullView {
  progress: number;
}

export interface TimelineTargets {
  readonly envelope: Movable;
  readonly flap: Movable;
  readonly tilt: Movable;
  readonly turn: Movable;
  readonly card: Movable;
  readonly hinge: Movable;
  readonly full: FullView;
  /** How far the envelope's gone on its last drop, out of the frame, from 0 to 1. */
  readonly fall?: FullView;
  /** How far a card that opens into a world has dived into it, from 0 to 1. */
  readonly dive?: FullView;
  /**
   * How far a cracker's gone from pulled to its halves gone and the view
   * back on the envelope, from 0 to 1, evenly over `cracking` seconds, so
   * its pieces move by the clock.
   */
  readonly crack?: FullView;
}

/** The cover stops just short of flat, so the open card stands like a real one. */
export const openAngle = -0.94 * Math.PI;

/** How long the card takes to grow into its full view, in seconds. */
const growing = 1.8;

/**
 * A pop-up book lies flat on the table, and you look down on it from this
 * far above the table, in radians.
 */
export const bookTilt = 0.62;

/** How long a pop-up book takes to open out on the table, in seconds. */
const unfolding = 2.2;

/** How long a card takes to dive into its world, in seconds. */
const diving = 3.2;

/** How long a cracker takes from its pull to the view back on the envelope, in seconds. */
export const cracking = 2.4;

/**
 * The timeline for a card of `size` that opens as `opening`, with a cracker
 * beside its envelope or not: the card rises by enough to clear its
 * envelope, and the open spread centres by half its width.
 */
export const buildTimeline = (
  targets: TimelineTargets,
  size: Dimensions = sizeDimensions.portrait,
  opening: OpeningValue = "card",
  cracker = false,
) => {
  const { full } = targets;
  const timeline = gsap.timeline({ paused: true });

  if (opening === "page") {
    full.progress = 1;

    return timeline.addLabel("full");
  }

  // The cracker's pulled first: it snaps, its slip falls out, and the view
  // comes back in on the envelope, still sealed
  if (cracker) {
    timeline.addLabel("cracker");

    if (targets.crack !== undefined) {
      timeline.to(
        targets.crack,
        { progress: 1, duration: cracking, ease: "none" },
        "cracker",
      );
    }
  }

  envelopeOpens(timeline, targets, size);

  return opens(timeline, targets, size, opening);
};

/**
 * How far the card rises and the envelope drops for a card of `size`, scaled
 * from the portrait card's, so a tall card still clears its envelope and a
 * wide one isn't flung.
 */
const liftFor = (size: Dimensions) =>
  envelopeFor(size).height / envelopeFor(sizeDimensions.portrait).height;

/**
 * Where the timeline leaves the envelope of a card of `size`, below the card:
 * at least as far down as the portrait card's, so a wide spread never shows
 * it. A view that reaches further down takes it on from there, by `fall`.
 */
export const envelopeRest = (size: Dimensions) =>
  -3 * Math.max(liftFor(size), 1);

/**
 * The envelope's part: the flap opens, the card rises out as the envelope
 * drops away, and settles facing you, at `out`.
 */
const envelopeOpens = (
  timeline: gsap.core.Timeline,
  { envelope, flap, turn, fall }: TimelineTargets,
  size: Dimensions,
) => {
  const lift = liftFor(size);
  const falling = { duration: 0.8, ease: "power2.in" };

  timeline
    .addLabel("sealed")
    .to(flap.rotation, { x: 0, duration: 0.8, ease: "power2.inOut" }, "sealed")
    .to(
      flap.position,
      { z: flapDepth.open, duration: 0.8, ease: "power2.inOut" },
      "sealed",
    )
    .addLabel("flapOpen")
    // The card rises while the envelope drops, so it clears the envelope
    // without leaving the frame
    .to(
      turn.position,
      { y: 0.4 * lift, duration: 1, ease: "power2.inOut" },
      "flapOpen-=0.1",
    )
    .to(
      envelope.position,
      { y: -1.14 * lift, duration: 1, ease: "power2.inOut" },
      "<",
    )
    .addLabel("fall")
    .to(envelope.position, { y: envelopeRest(size), ...falling }, "fall")
    .to(
      turn.position,
      { y: 0, z: 0.2, duration: 0.9, ease: "power2.inOut" },
      "fall",
    )
    .addLabel("out");

  if (fall !== undefined)
    timeline.to(fall, { progress: 1, ...falling }, "fall");
};

/**
 * The rest, from `out`, by how it opens: a card's cover turns, a pop-up
 * book lies open, a world dives in, and a full view comes in after.
 */
const opens = (
  timeline: gsap.core.Timeline,
  targets: TimelineTargets,
  size: Dimensions,
  opening: OpeningValue,
) => {
  const { tilt, card: cardGroup, hinge, full } = targets;

  // A pop-up book opens all the way as it lies back on the table, and the
  // view tips down to look on it, a little lower so the scene's in the frame
  if (opening === "pop-up") {
    const move = { duration: unfolding, ease: "power2.inOut" };

    return timeline
      .to(hinge.rotation, { y: -Math.PI, ...move }, "out")
      .to(cardGroup.position, { x: size.width / 2, ...move }, "out")
      .to(cardGroup.rotation, { x: -Math.PI / 2, ...move }, "out")
      .to(tilt.rotation, { x: bookTilt, ...move }, "out")
      .to(tilt.position, { y: -0.06 * size.height, z: -0.45, ...move }, "out")
      .addLabel("open")
      .to(full, { progress: 1, duration: 1, ease: "power1.inOut" })
      .addLabel("full");
  }

  // A world opens the card, then dives through it into the scene; its
  // message comes over the scene after that
  if (opening === "world") {
    const turning = { duration: 1.2, ease: "power2.inOut" };

    timeline
      .to(hinge.rotation, { y: openAngle, ...turning }, "out")
      .to(cardGroup.position, { x: size.width / 2, ...turning }, "out");

    if (targets.dive !== undefined) {
      timeline.to(targets.dive, {
        progress: 1,
        duration: diving,
        ease: "power1.inOut",
      });
    }

    return timeline
      .addLabel("open")
      .to(full, { progress: 1, duration: 1, ease: "power1.inOut" })
      .addLabel("full");
  }

  if (opening !== "letter") {
    timeline
      .to(
        hinge.rotation,
        { y: openAngle, duration: 1.2, ease: "power2.inOut" },
        "out",
      )
      .to(
        cardGroup.position,
        { x: size.width / 2, duration: 1.2, ease: "power2.inOut" },
        "out",
      )
      .addLabel("open");
  }

  if (opening === "card") return timeline;

  // The scene eases the card towards the camera from this, so it's linear
  return timeline
    .to(full, { progress: 1, duration: growing, ease: "none" })
    .addLabel("full");
};

export type CardTimeline = ReturnType<typeof buildTimeline>;

/**
 * The stage after `current` for a card that opens as `opening`, with a
 * cracker or not, staying at its last.
 */
export const nextStage = (
  current: CardStage,
  opening: OpeningValue = "card",
  cracker = false,
): CardStage => {
  const order: readonly CardStage[] = stagesOf(opening, cracker);
  const last = order.at(-1) ?? current;
  const at = order.indexOf(current);

  return at === -1 ? last : (order[at + 1] ?? last);
};

/**
 * The stage before `current` for a card that opens as `opening`, with a
 * cracker or not, staying at its first.
 */
export const previousStage = (
  current: CardStage,
  opening: OpeningValue = "card",
  cracker = false,
): CardStage => {
  const order: readonly CardStage[] = stagesOf(opening, cracker);
  const at = order.indexOf(current);

  return at <= 0 ? (order[0] ?? current) : (order[at - 1] ?? current);
};
