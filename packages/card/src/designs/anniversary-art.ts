/**
 * The Anniversary design's artworks for its front, in foil on its soft
 * stock: the linked rings between sprigs it began with, an arch of leaves
 * like a wedding arch with the title standing inside it, and a large
 * ampersand in the design's italic inside a fine ring.
 */
import type { ArtIdValue } from "../registry.ts";
import type { Artwork } from "./art.ts";
import { frame, leaf, rings, sprig } from "./ornaments.ts";
import { foiled, measure } from "./paint.ts";

/** Two linked rings between sprigs, inside a fine frame. */
const ringsArt: Artwork = (front, build) => {
  const unit = measure(front);
  const { width, height } = front;

  foiled(front, build.colours.foil, (paint) => {
    frame(paint, front, unit * 0.06);
    rings(paint, width / 2, height * 0.36, unit * 0.12);
    sprig(paint, width / 2 - unit * 0.24, height * 0.46, unit * 0.2, -0.9);
    sprig(paint, width / 2 + unit * 0.24, height * 0.46, unit * 0.2, 0.9);
  });

  return { top: 0.62, size: 0.125, flourish: true };
};

/**
 * An arch of leaves: two leafy stems rising from the foot of the front and
 * meeting in a round arch over the title, leaves turning out either side of
 * the line, filled in the accent's ink under foil outlines.
 */
const arch: Artwork = (front, build) => {
  const unit = measure(front);
  const middle = front.width / 2;
  const radius = Math.min(unit * 0.36, front.width * 0.36);
  const springs = front.height * 0.46;
  const foot = front.height * 0.82;

  /** A point on the arch's line, from 0 at its left foot to 1 at its right. */
  const along = (share: number) => {
    const legs = foot - springs;
    const curve = Math.PI * radius;
    const whole = legs * 2 + curve;
    const distance = share * whole;

    if (distance < legs) {
      return { x: middle - radius, y: foot - distance, angle: -Math.PI / 2 };
    }

    if (distance > legs + curve) {
      const down = distance - legs - curve;

      return { x: middle + radius, y: springs + down, angle: Math.PI / 2 };
    }

    const turn = Math.PI + ((distance - legs) / curve) * Math.PI;

    return {
      x: middle + Math.cos(turn) * radius,
      y: springs + Math.sin(turn) * radius,
      angle: turn + Math.PI / 2,
    };
  };

  const leaves = 46;

  // Every leaf turns outward, leaning one way then the other along the line,
  // so the arch's inside stays clear for the title
  const laid = Array.from({ length: leaves }, (_, index) => {
    const point = along((index + 0.5) / leaves);
    const lean = index % 2 === 0 ? 0.45 : -0.45;

    return {
      x: point.x,
      y: point.y,
      angle: point.angle - Math.PI / 2 + lean,
      length: unit * (0.05 + (index % 3) * 0.008),
    };
  });

  // Ink first: each leaf filled in a soft tint of the accent
  front.colour.save();
  front.colour.globalAlpha = 0.35;
  front.colour.fillStyle = build.colours.accent;

  for (const each of laid) {
    leaf(front.colour, each.x, each.y, each.length, each.angle, true);
  }

  front.colour.restore();

  foiled(front, build.colours.foil, (paint) => {
    paint.lineCap = "round";
    paint.lineWidth = Math.max(1.5, unit * 0.004);
    paint.beginPath();

    for (let step = 0; step <= 80; step++) {
      const point = along(step / 80);

      paint.lineTo(point.x, point.y);
    }

    paint.stroke();
    paint.lineWidth = Math.max(1, unit * 0.0025);

    for (const each of laid) {
      leaf(paint, each.x, each.y, each.length, each.angle);
    }
  });

  return {
    top: 0.44,
    size: 0.1,
    flourish: true,
    width: ((radius * 2) / front.width) * 0.82,
  };
};

/** A large ampersand in the design's italic, in foil, inside a fine ring. */
const ampersand: Artwork = (front, build) => {
  const unit = measure(front);
  const x = front.width / 2;
  const y = front.height * 0.35;
  const size = unit * 0.42;

  foiled(front, build.colours.foil, (paint) => {
    paint.lineWidth = Math.max(1, unit * 0.003);
    paint.beginPath();
    paint.arc(x, y, unit * 0.26, 0, Math.PI * 2);
    paint.stroke();
    paint.beginPath();
    paint.arc(x, y, unit * 0.245, 0, Math.PI * 2);
    paint.stroke();
    paint.font = `italic 400 ${size}px ${build.fonts.display}`;
    paint.textAlign = "center";
    paint.textBaseline = "middle";
    paint.fillText("&", x, y + size * 0.06);
  });

  return { top: 0.64, size: 0.115, flourish: true };
};

export const anniversaryArt = {
  rings: ringsArt,
  arch,
  ampersand,
} satisfies { readonly [Id in ArtIdValue<"anniversary">]: Artwork };
