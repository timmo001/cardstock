/**
 * The Any occasion design's artworks for its front, quiet enough for any
 * card, in foil and one ink: the pair of sprigs it began with, three tall
 * stems of leaves, a sun rising over a fine horizon, and overlapping rings
 * with one filled.
 */
import type { ArtIdValue } from "../registry.ts";
import type { Artwork } from "./art.ts";
import { frame, sprig } from "./ornaments.ts";
import { foiled, measure } from "./paint.ts";

/** A pair of sprigs, inside a fine frame. */
const sprigs: Artwork = (front, build) => {
  const unit = measure(front);
  const { width, height } = front;

  foiled(front, build.colours.foil, (paint) => {
    frame(paint, front, unit * 0.06);
    sprig(paint, width / 2 - unit * 0.03, height * 0.48, unit * 0.26, -0.45);
    sprig(paint, width / 2 + unit * 0.03, height * 0.48, unit * 0.22, 0.45);
  });

  return { top: 0.6, size: 0.11, flourish: true };
};

/** Three tall stems of leaves rising from one point, leaning a little apart. */
const stems: Artwork = (front, build) => {
  const unit = measure(front);
  const x = front.width / 2;
  const foot = front.height * 0.57;

  foiled(front, build.colours.foil, (paint) => {
    for (const [lean, tall] of [
      [-0.48, 0.32],
      [0.02, 0.44],
      [0.52, 0.29],
    ] as const) {
      sprig(paint, x, foot, unit * tall, lean);
    }
  });

  return { top: 0.64, size: 0.11, flourish: false };
};

/**
 * A sun rising over a fine horizon: half a disc in the accent's ink, fine
 * foil rays above it, and its light broken on the water below in short
 * rules.
 */
const sun: Artwork = (front, build) => {
  const unit = measure(front);
  const x = front.width / 2;
  const horizon = front.height * 0.46;
  const radius = unit * 0.13;

  front.colour.fillStyle = build.colours.accent;
  front.colour.beginPath();
  front.colour.arc(x, horizon, radius, Math.PI, Math.PI * 2);
  front.colour.closePath();
  front.colour.fill();

  foiled(front, build.colours.foil, (paint) => {
    paint.lineCap = "round";
    paint.lineWidth = Math.max(1, unit * 0.003);

    for (let ray = 1; ray < 18; ray++) {
      const angle = Math.PI + (ray / 18) * Math.PI;
      const reach = ray % 2 === 0 ? 1.85 : 1.6;

      paint.beginPath();
      paint.moveTo(
        x + Math.cos(angle) * radius * 1.22,
        horizon + Math.sin(angle) * radius * 1.22,
      );
      paint.lineTo(
        x + Math.cos(angle) * radius * reach,
        horizon + Math.sin(angle) * radius * reach,
      );
      paint.stroke();
    }

    paint.lineWidth = Math.max(1.5, unit * 0.004);
    paint.beginPath();
    paint.moveTo(x - unit * 0.32, horizon);
    paint.lineTo(x + unit * 0.32, horizon);
    paint.stroke();

    // The light on the water: shorter rules the further down they lie
    paint.lineWidth = Math.max(1, unit * 0.003);

    for (let line = 1; line <= 4; line++) {
      const half = radius * (1 - line * 0.2);
      const y = horizon + line * unit * 0.022;

      paint.beginPath();
      paint.moveTo(x - half, y);
      paint.lineTo(x + half, y);
      paint.stroke();
    }
  });

  return { top: 0.62, size: 0.11, flourish: false };
};

/** Three rings overlapping, outlined in foil, one filled in the accent's ink. */
const circles: Artwork = (front, build) => {
  const unit = measure(front);
  const radius = unit * 0.13;

  const placed = [
    { x: 0.4, y: 0.3 },
    { x: 0.6, y: 0.3 },
    { x: 0.5, y: 0.42 },
  ].map((each) => ({ x: front.width * each.x, y: front.height * each.y }));

  const [, , filled] = placed;

  if (filled !== undefined) {
    front.colour.save();
    front.colour.globalAlpha = 0.85;
    front.colour.fillStyle = build.colours.accent;
    front.colour.beginPath();
    front.colour.arc(filled.x, filled.y, radius, 0, Math.PI * 2);
    front.colour.fill();
    front.colour.restore();
  }

  foiled(front, build.colours.foil, (paint) => {
    paint.lineWidth = Math.max(1.5, unit * 0.004);

    for (const each of placed) {
      paint.beginPath();
      paint.arc(each.x, each.y, radius, 0, Math.PI * 2);
      paint.stroke();
    }
  });

  return { top: 0.63, size: 0.11, flourish: true };
};

export const anyArt = {
  sprigs,
  stems,
  sun,
  circles,
} satisfies { readonly [Id in ArtIdValue<"any">]: Artwork };
