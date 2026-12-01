/**
 * The Birthday design's artworks for its front, in its bright inks with foil
 * over them: the confetti it began with, a row of tall candles alight,
 * three balloons on strings gathered to one knot, and two swags of bunting
 * across the top over a large title.
 */
import type { ArtIdValue } from "../registry.ts";
import { type Artwork, dot } from "./art.ts";
import { confetti, seeded, star } from "./ornaments.ts";
import { foiled, measure } from "./paint.ts";

/** The inks the confetti, candles, balloons and flags are printed in. */
export const birthdayInks = [
  "#e85d75",
  "#f2a541",
  "#3fa7a0",
  "#4361ee",
  "#9b5de5",
] as const;

const ink = (index: number) =>
  birthdayInks[index % birthdayInks.length] ?? birthdayInks[0];

/** Confetti thrown over the front, with a few foil stars in it. */
const confettiArt: Artwork = (front, build) => {
  const unit = measure(front);

  confetti(front.colour, front, birthdayInks, 48, 7);

  const random = seeded(11);

  foiled(front, build.colours.foil, (paint) => {
    for (let index = 0; index < 8; index++) {
      star(
        paint,
        random() * front.width,
        random() * front.height * 0.55,
        unit * (0.012 + random() * 0.018),
      );
    }
  });

  return { top: 0.6, size: 0.14, flourish: true };
};

/** A flame: a teardrop pointing up, its foot at `y`. */
const flame = (
  paint: OffscreenCanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
) => {
  paint.beginPath();
  paint.moveTo(x, y - size);
  paint.bezierCurveTo(
    x + size * 0.5,
    y - size * 0.45,
    x + size * 0.38,
    y,
    x,
    y,
  );
  paint.bezierCurveTo(
    x - size * 0.38,
    y,
    x - size * 0.5,
    y - size * 0.45,
    x,
    y - size,
  );
  paint.fill();
};

/** Five tall, slim candles in a row, striped, each alight with a foil flame. */
const candles: Artwork = (front, build) => {
  const unit = measure(front);
  const foot = front.height * 0.56;
  const wide = unit * 0.042;
  const tall = [0.2, 0.26, 0.3, 0.24, 0.18];
  const gap = unit * 0.075;
  const first = front.width / 2 - (gap * (tall.length - 1)) / 2;

  const placed = tall.map((height, index) => ({
    x: first + gap * index,
    top: foot - unit * height,
    colour: ink(index),
  }));

  for (const candle of placed) {
    front.colour.fillStyle = candle.colour;
    front.colour.fillRect(
      candle.x - wide / 2,
      candle.top,
      wide,
      foot - candle.top,
    );

    // Pale stripes wound round it
    front.colour.save();
    front.colour.beginPath();
    front.colour.rect(candle.x - wide / 2, candle.top, wide, foot - candle.top);
    front.colour.clip();
    front.colour.globalAlpha = 0.45;
    front.colour.strokeStyle = build.colours.paper;
    front.colour.lineWidth = wide * 0.28;

    for (let y = candle.top - wide; y < foot + wide; y += wide * 0.9) {
      front.colour.beginPath();
      front.colour.moveTo(candle.x - wide, y + wide);
      front.colour.lineTo(candle.x + wide, y - wide * 0.2);
      front.colour.stroke();
    }

    front.colour.restore();
  }

  foiled(front, build.colours.foil, (paint) => {
    paint.lineCap = "round";

    for (const candle of placed) {
      paint.lineWidth = Math.max(1.5, unit * 0.004);
      paint.beginPath();
      paint.moveTo(candle.x, candle.top);
      paint.lineTo(candle.x, candle.top - unit * 0.018);
      paint.stroke();
      flame(paint, candle.x, candle.top - unit * 0.014, unit * 0.055);
    }

    // The table they stand on, a fine rule
    paint.lineWidth = Math.max(1.5, unit * 0.004);
    paint.beginPath();
    paint.moveTo(front.width / 2 - unit * 0.26, foot);
    paint.lineTo(front.width / 2 + unit * 0.26, foot);
    paint.stroke();
  });

  // A warm heart to each flame, in ink
  front.colour.fillStyle = build.colours.accent;

  for (const candle of placed) {
    flame(front.colour, candle.x, candle.top - unit * 0.016, unit * 0.022);
  }

  return { top: 0.63, size: 0.13, flourish: false };
};

/** Three balloons, each on a fine foil string gathered to one knot below them. */
const balloons: Artwork = (front, build) => {
  const unit = measure(front);
  const knot = { x: front.width / 2, y: front.height * 0.55 };

  const held = [
    { x: 0.36, y: 0.22, tilt: -0.22 },
    { x: 0.62, y: 0.17, tilt: 0.18 },
    { x: 0.5, y: 0.31, tilt: 0.02 },
  ].map((each, index) => ({
    x: front.width * each.x,
    y: front.height * each.y,
    tilt: each.tilt,
    colour: ink(index * 2),
  }));

  const across = unit * 0.1;
  const down = unit * 0.125;

  // Strings first, so the balloons sit over their ends
  foiled(front, build.colours.foil, (paint) => {
    paint.lineWidth = Math.max(1, unit * 0.0025);

    for (const balloon of held) {
      const tail = balloon.y + down;

      paint.beginPath();
      paint.moveTo(balloon.x, tail);
      paint.bezierCurveTo(
        balloon.x + unit * 0.04,
        tail + (knot.y - tail) * 0.4,
        knot.x - unit * 0.03,
        knot.y - (knot.y - tail) * 0.3,
        knot.x,
        knot.y,
      );
      paint.stroke();
    }

    dot(paint, knot.x, knot.y, unit * 0.007);
  });

  for (const balloon of held) {
    front.colour.save();
    front.colour.translate(balloon.x, balloon.y);
    front.colour.rotate(balloon.tilt);
    front.colour.fillStyle = balloon.colour;
    front.colour.beginPath();
    front.colour.ellipse(0, 0, across, down, 0, 0, Math.PI * 2);
    front.colour.fill();
    front.colour.beginPath();
    front.colour.moveTo(0, down * 0.94);
    front.colour.lineTo(across * 0.14, down * 1.1);
    front.colour.lineTo(-across * 0.14, down * 1.1);
    front.colour.closePath();
    front.colour.fill();
    front.colour.restore();
  }

  // A foil glint on each
  foiled(front, build.colours.foil, (paint) => {
    paint.lineCap = "round";
    paint.lineWidth = Math.max(1.5, unit * 0.007);

    for (const balloon of held) {
      paint.save();
      paint.translate(balloon.x, balloon.y);
      paint.rotate(balloon.tilt);
      paint.beginPath();
      paint.ellipse(
        0,
        0,
        across * 0.68,
        down * 0.7,
        0,
        Math.PI * 1.1,
        Math.PI * 1.38,
      );
      paint.stroke();
      paint.restore();
    }
  });

  return { top: 0.63, size: 0.13, flourish: false };
};

/** Two swags of bunting strung across the top, flags in turn of each ink. */
const bunting: Artwork = (front, build) => {
  const unit = measure(front);

  const swags = [
    { from: -0.02, to: 1.02, y: 0.05, sag: 0.09, flags: 9 },
    { from: 0.08, to: 0.92, y: 0.15, sag: 0.08, flags: 7 },
  ];

  for (const [row, swag] of swags.entries()) {
    const at = (along: number) => ({
      x: front.width * (swag.from + (swag.to - swag.from) * along),
      y: front.height * (swag.y + swag.sag * Math.sin(Math.PI * along)),
    });

    foiled(front, build.colours.foil, (paint) => {
      paint.lineWidth = Math.max(1, unit * 0.003);
      paint.beginPath();

      for (let step = 0; step <= 30; step++) {
        const point = at(step / 30);

        paint.lineTo(point.x, point.y);
      }

      paint.stroke();
    });

    const wide = unit * 0.075;
    const deep = unit * 0.095;

    for (let flag = 0; flag < swag.flags; flag++) {
      const along = (flag + 0.5) / swag.flags;
      const point = at(along);
      const next = at(along + 0.01);
      const slope = Math.atan2(next.y - point.y, next.x - point.x);

      front.colour.save();
      front.colour.translate(point.x, point.y);
      front.colour.rotate(slope);
      front.colour.fillStyle = ink(flag + row * 2);
      front.colour.beginPath();
      front.colour.moveTo(-wide / 2, 0);
      front.colour.lineTo(wide / 2, 0);
      front.colour.lineTo(0, deep);
      front.colour.closePath();
      front.colour.fill();
      front.colour.restore();
    }
  }

  return { top: 0.4, size: 0.17, flourish: true };
};

export const birthdayArt = {
  confetti: confettiArt,
  candles,
  balloons,
  bunting,
} satisfies { readonly [Id in ArtIdValue<"birthday">]: Artwork };
