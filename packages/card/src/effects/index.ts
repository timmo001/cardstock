/**
 * Every effect, by the id a card names: falling snow, confetti, leaves,
 * petals and stars, rising hearts, bubbles and fireflies, slow sparkle, or
 * none. Typed against the registry's ids, so an id without an effect doesn't
 * compile. The shapes are shared with Overlay effects for Home Assistant,
 * which sizes them in screen pixels instead.
 */
import type { EffectIdValue } from "../registry.ts";
import { defineEffect, type Effect } from "./define.ts";

const softDot = (paint: OffscreenCanvasRenderingContext2D, size: number) => {
  const glow = paint.createRadialGradient(
    size / 2,
    size / 2,
    0,
    size / 2,
    size / 2,
    size / 2,
  );

  glow.addColorStop(0, "rgba(255, 255, 255, 1)");
  glow.addColorStop(0.45, "rgba(255, 255, 255, 0.8)");
  glow.addColorStop(1, "rgba(255, 255, 255, 0)");
  paint.fillStyle = glow;
  paint.fillRect(0, 0, size, size);
};

/**
 * The six-armed flake Home Assistant's frontend draws for its Winter Mode
 * (`src/components/ha-snowflakes.ts`), on a 16 by 16 grid. Kept as text and
 * made into a `Path2D` when drawn, so importing this needs no canvas.
 */
const snowflake =
  "M7.991 0a.644.644 0 0 1 .283 1.221v2.553l.986-.988a.645.645 0 0 1 .612-.839.644.644 0 1 1-.222 1.247l-1.376 1.38V7.52l1.65-.954.466-1.879a.645.645 0 0 1 .1-1.042.643.643 0 1 1 .445 1.189l-.363 1.356 3.145-1.82a.643.643 0 1 1 .282.49l-2.205 1.277 1.347.361a.643.643 0 1 1-.158.543l-1.88-.505L8.573 8l1.632.945 1.858-.535a.64.64 0 0 1 .95-.434.643.643 0 1 1-.805.98l-1.354.364L14 11.14a.641.641 0 0 1 .914.855.643.643 0 0 1-1.197-.366l-2.205-1.276.36 1.35a.642.642 0 0 1 .419.95.643.643 0 1 1-.967-.816l-.503-1.884L8.273 8.48v1.909l1.39 1.344a.644.644 0 1 1 .208 1.252.644.644 0 0 1-.606-.852l-.991-.994v3.64A.644.644 0 0 1 7.99 16a.644.644 0 0 1-.282-1.221v-2.553l-.986.988a.645.645 0 0 1-.612.839.644.644 0 1 1 .222-1.247l1.376-1.38V8.5l-1.632.945-.467 1.879q.079.068.134.163a.643.643 0 1 1-.68-.31l.364-1.357-3.145 1.82A.643.643 0 1 1 2 11.15l2.205-1.276-1.347-.361a.643.643 0 1 1 .158-.543l1.88.505L7.444 8l-1.65-.954-1.857.534a.64.64 0 0 1-.95.434.643.643 0 1 1 .805-.98l1.354-.364L2 4.85a.641.641 0 0 1-.914-.855.643.643 0 0 1 1.197.366l2.205 1.276-.36-1.35a.642.642 0 0 1-.419-.95.643.643 0 1 1 .967.816l.503 1.884L7.71 7.5V5.611L6.32 4.267a.644.644 0 1 1-.208-1.252.644.644 0 0 1 .607.852l.991.994V1.22A.644.644 0 0 1 7.991 0";

export const effects = {
  none: defineEffect({
    id: "none",
    count: 0,
    colours: ["#ffffff"],
    size: [0, 0],
    speed: 0,
    drift: 0,
    spin: 0,
    twinkle: false,
    draw: () => undefined,
  }),
  snow: defineEffect({
    id: "snow",
    count: 260,
    colours: ["#ffffff", "#f3f7ff", "#e8effa"],
    size: [0.022, 0.04],
    speed: 0.15,
    drift: 0.08,
    spin: 0.3,
    twinkle: false,
    // A crisp flake with a faint cool edge, so it shows on light pages too
    draw: (paint, size) => {
      const flake = new Path2D(snowflake);

      paint.scale(size / 16, size / 16);
      paint.strokeStyle = "rgba(150, 170, 200, 0.45)";
      paint.lineWidth = 0.25;
      paint.stroke(flake);
      paint.fillStyle = "#fff";
      paint.fill(flake);
    },
  }),
  confetti: defineEffect({
    id: "confetti",
    count: 170,
    colours: ["#ef476f", "#ffd166", "#06d6a0", "#118ab2", "#f78c6b"],
    size: [0.024, 0.04],
    speed: 0.32,
    drift: 0.14,
    spin: 4,
    twinkle: false,
    draw: (paint, size) => {
      paint.fillStyle = "#fff";
      paint.fillRect(size * 0.2, size * 0.35, size * 0.6, size * 0.3);
    },
  }),
  hearts: defineEffect({
    id: "hearts",
    count: 70,
    colours: ["#ff4d6d", "#ff8fa3", "#c9184a", "#ffb3c1"],
    size: [0.042, 0.07],
    speed: -0.11,
    drift: 0.1,
    spin: 0.4,
    twinkle: false,
    draw: (paint, size) => {
      const s = size / 32;

      paint.fillStyle = "#fff";
      paint.beginPath();
      paint.moveTo(16 * s, 27 * s);
      paint.bezierCurveTo(4 * s, 19 * s, 3 * s, 8 * s, 10 * s, 6 * s);
      paint.bezierCurveTo(13 * s, 5 * s, 15 * s, 7 * s, 16 * s, 9 * s);
      paint.bezierCurveTo(17 * s, 7 * s, 19 * s, 5 * s, 22 * s, 6 * s);
      paint.bezierCurveTo(29 * s, 8 * s, 28 * s, 19 * s, 16 * s, 27 * s);
      paint.fill();
    },
  }),
  sparkle: defineEffect({
    id: "sparkle",
    count: 140,
    // Warm golds as well as white, so it still shows on cream stock
    colours: ["#ffd25e", "#f0a92e", "#fff3c4", "#ffffff"],
    size: [0.026, 0.058],
    speed: 0.035,
    drift: 0.03,
    spin: 0.6,
    twinkle: true,
    draw: (paint, size) => {
      const middle = size / 2;

      softDot(paint, size);
      paint.fillStyle = "#fff";
      paint.beginPath();
      paint.moveTo(middle, 0);
      paint.quadraticCurveTo(middle, middle, size, middle);
      paint.quadraticCurveTo(middle, middle, middle, size);
      paint.quadraticCurveTo(middle, middle, 0, middle);
      paint.quadraticCurveTo(middle, middle, middle, 0);
      paint.fill();
    },
  }),
  leaves: defineEffect({
    id: "leaves",
    count: 90,
    colours: ["#d1495b", "#edae49", "#e07a1f", "#8c4a1c", "#b5651d"],
    size: [0.034, 0.06],
    speed: 0.12,
    drift: 0.22,
    spin: 1.6,
    twinkle: false,
    // A leaf from two curves, tip to tip
    draw: (paint, size) => {
      const middle = size / 2;

      paint.fillStyle = "#fff";
      paint.beginPath();
      paint.moveTo(middle, size * 0.08);
      paint.quadraticCurveTo(size * 0.98, size * 0.4, middle, size * 0.92);
      paint.quadraticCurveTo(size * 0.02, size * 0.4, middle, size * 0.08);
      paint.fill();
    },
  }),
  petals: defineEffect({
    id: "petals",
    count: 110,
    colours: ["#ffd1dc", "#ffb7c5", "#f7a1b5", "#fbe4ea", "#ffffff"],
    size: [0.026, 0.045],
    speed: 0.09,
    drift: 0.2,
    spin: 1.2,
    twinkle: false,
    // A blossom petal, round at the tip with a small notch, narrow at its foot
    draw: (paint, size) => {
      const s = size / 32;

      paint.fillStyle = "#fff";
      paint.beginPath();
      paint.moveTo(16 * s, 29 * s);
      paint.bezierCurveTo(6 * s, 22 * s, 4 * s, 10 * s, 9 * s, 5 * s);
      paint.bezierCurveTo(12 * s, 2 * s, 14 * s, 3 * s, 16 * s, 7 * s);
      paint.bezierCurveTo(18 * s, 3 * s, 20 * s, 2 * s, 23 * s, 5 * s);
      paint.bezierCurveTo(28 * s, 10 * s, 26 * s, 22 * s, 16 * s, 29 * s);
      paint.fill();
    },
  }),
  stars: defineEffect({
    id: "stars",
    count: 110,
    colours: ["#ffd25e", "#ffe08a", "#fff3c4", "#ffffff"],
    size: [0.026, 0.05],
    speed: 0.06,
    drift: 0.04,
    spin: 0.5,
    twinkle: true,
    // A five-pointed star
    draw: (paint, size) => {
      const middle = size / 2;

      paint.fillStyle = "#fff";
      paint.beginPath();

      for (let point = 0; point < 10; point++) {
        const reach = point % 2 === 0 ? middle * 0.95 : middle * 0.42;
        const angle = -Math.PI / 2 + (point * Math.PI) / 5;

        paint.lineTo(
          middle + Math.cos(angle) * reach,
          middle + Math.sin(angle) * reach,
        );
      }

      paint.closePath();
      paint.fill();
    },
  }),
  bubbles: defineEffect({
    id: "bubbles",
    count: 80,
    colours: ["#ffffff", "#d7f0ff", "#e9dcff", "#d9fff4"],
    size: [0.03, 0.065],
    speed: -0.1,
    drift: 0.06,
    spin: 0.2,
    twinkle: false,
    // A clear bubble: a faint film inside a bright rim with a cool edge, so
    // it shows on light pages too, and a glint
    draw: (paint, size) => {
      const middle = size / 2;
      const radius = size * 0.42;

      paint.beginPath();
      paint.arc(middle, middle, radius, 0, Math.PI * 2);
      paint.fillStyle = "rgba(255, 255, 255, 0.14)";
      paint.fill();
      paint.strokeStyle = "rgba(150, 170, 200, 0.45)";
      paint.lineWidth = size * 0.1;
      paint.stroke();
      paint.strokeStyle = "rgba(255, 255, 255, 0.95)";
      paint.lineWidth = size * 0.05;
      paint.stroke();
      paint.fillStyle = "#fff";
      paint.beginPath();
      paint.ellipse(
        size * 0.36,
        size * 0.33,
        size * 0.09,
        size * 0.05,
        -Math.PI / 4,
        0,
        Math.PI * 2,
      );
      paint.fill();
    },
  }),
  fireflies: defineEffect({
    id: "fireflies",
    count: 90,
    // Amber as well as pale yellow, so they still show on cream stock
    colours: ["#fff4a3", "#d9ff7a", "#ffe066", "#f5b83d"],
    size: [0.02, 0.04],
    speed: -0.03,
    drift: 0.06,
    spin: 0,
    twinkle: true,
    // A soft glow round a bright core
    draw: (paint, size) => {
      const middle = size / 2;

      softDot(paint, size);
      paint.fillStyle = "#fff";
      paint.beginPath();
      paint.arc(middle, middle, size * 0.14, 0, Math.PI * 2);
      paint.fill();
    },
  }),
} satisfies { readonly [Id in EffectIdValue]: Effect & { readonly id: Id } };

export * from "./define.ts";
