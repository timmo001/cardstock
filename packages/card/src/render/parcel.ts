/**
 * Pass the parcel: the envelope wrapped in a layer of paper for each line the
 * sender wrote, each in its own pattern in the card's colours, tied with a
 * foil ribbon and bow. While it's passed, it shuffles about on the table;
 * when the music stops, a tap tears the outer layer down the middle along a
 * ragged line, and its halves swing away and drop, showing the next. Every
 * movement is worked out from when it was passed or torn, so it can be
 * cleared at once for a card shown past its envelope.
 */
import {
  Group,
  type Material,
  Mesh,
  PlaneGeometry,
  type Texture,
} from "three/webgpu";
import type { Colours, Paint, Paper } from "../designs/define.ts";
import { blankFace, type PaintedFace } from "../designs/faces.ts";
import { seeded, star } from "../designs/ornaments.ts";
import { cutPaper } from "./paper.ts";

/** How long a torn layer's halves take to swing away and go, in seconds. */
const tearing = 0.9;

/** Each layer's pattern, from the outside in, painted over its ground. */
const patterns = [
  // Broad diagonal stripes
  (paint: Paint, width: number, height: number, ink: string) => {
    paint.strokeStyle = ink;
    paint.lineWidth = width * 0.03;

    for (let across = -height; across < width; across += width * 0.09) {
      paint.beginPath();
      paint.moveTo(across, height);
      paint.lineTo(across + height, 0);
      paint.stroke();
    }
  },
  // Small dots, offset row to row
  (paint: Paint, width: number, height: number, ink: string) => {
    paint.fillStyle = ink;

    const step = width * 0.06;

    for (let row = 0; row * step < height + step; row++) {
      for (let column = 0; column * step < width + step; column++) {
        paint.beginPath();
        paint.arc(
          column * step + (row % 2) * (step / 2),
          row * step,
          step * 0.14,
          0,
          Math.PI * 2,
        );
        paint.fill();
      }
    }
  },
  // Fine twinkling stars, scattered
  (paint: Paint, width: number, height: number, ink: string) => {
    const random = seeded(31);

    paint.fillStyle = ink;

    for (let count = 0; count < 70; count++) {
      star(
        paint,
        random() * width,
        random() * height,
        width * (0.012 + random() * 0.014),
      );
    }
  },
  // Harlequin diamonds
  (paint: Paint, width: number, height: number, ink: string) => {
    paint.fillStyle = ink;

    const wide = width * 0.08;
    const tall = wide * 1.5;

    for (let row = 0; row * tall < height + tall; row++) {
      for (let column = 0; column * wide < width + wide; column++) {
        if ((row + column) % 2 === 1) continue;

        const x = column * wide;
        const y = row * tall;

        paint.beginPath();
        paint.moveTo(x, y - tall / 2);
        paint.lineTo(x + wide / 2, y);
        paint.lineTo(x, y + tall / 2);
        paint.lineTo(x - wide / 2, y);
        paint.closePath();
        paint.fill();
      }
    }
  },
  // Fine ribbed lines, like kraft paper
  (paint: Paint, width: number, height: number, ink: string) => {
    paint.strokeStyle = ink;
    paint.lineWidth = width * 0.003;

    for (let down = 0; down < height; down += width * 0.012) {
      paint.beginPath();
      paint.moveTo(0, down);
      paint.lineTo(width, down);
      paint.stroke();
    }
  },
];

/** Paints a whole layer: its ground, its pattern, and a foil ribbon and bow. */
const paintLayer = (
  index: number,
  colours: Colours,
  width: number,
  height: number,
) => {
  const face = blankFace(width, height);
  const { colour, foil } = face;

  // Alternate grounds, so each layer torn shows a change
  const ground = index % 2 === 0 ? colours.accent : colours.paper;
  const ink = index % 2 === 0 ? colours.paper : colours.accent;

  colour.fillStyle = ground;
  colour.fillRect(0, 0, width, height);
  colour.globalAlpha = 0.55;
  patterns[index % patterns.length]?.(colour, width, height, ink);
  colour.globalAlpha = 1;

  // The ribbon, crossing a little off the middle, and its bow
  const ribbon = width * 0.05;
  const crossX = width * 0.58;
  const crossY = height * 0.5;

  for (const paint of [colour, foil]) {
    const tone = paint === foil ? "#fff" : colours.foil;

    paint.fillStyle = tone;
    paint.strokeStyle = tone;
    paint.fillRect(crossX - ribbon / 2, 0, ribbon, height);
    paint.fillRect(0, crossY - ribbon / 2, width, ribbon);

    // The bow: two loops of ribbon, a knot, and two tails hanging from it
    paint.lineWidth = ribbon * 0.42;
    paint.lineCap = "round";

    for (const side of [-1, 1]) {
      paint.beginPath();
      paint.ellipse(
        crossX + side * ribbon * 1.35,
        crossY - ribbon * 0.55,
        ribbon * 1.25,
        ribbon * 0.62,
        side * 0.45,
        0,
        Math.PI * 2,
      );
      paint.stroke();

      paint.beginPath();
      paint.moveTo(crossX + side * ribbon * 0.2, crossY + ribbon * 0.2);
      paint.lineTo(crossX + side * ribbon * 1.3, crossY + ribbon * 2.2);
      paint.stroke();
    }

    paint.beginPath();
    paint.roundRect(
      crossX - ribbon * 0.55,
      crossY - ribbon * 0.65,
      ribbon * 1.1,
      ribbon * 1.1,
      ribbon * 0.3,
    );
    paint.fill();
  }

  // A soft shadow under the knot, so the bow sits on the paper
  colour.globalAlpha = 0.25;
  colour.fillStyle = colours.ink;
  colour.beginPath();
  colour.ellipse(
    crossX,
    crossY + ribbon * 0.6,
    ribbon * 0.9,
    ribbon * 0.25,
    0,
    0,
    Math.PI * 2,
  );
  colour.fill();
  colour.globalAlpha = 1;

  return face;
};

/** The ragged line a layer tears along, top to bottom, near the middle. */
const tearLine = (index: number, width: number, height: number) => {
  const random = seeded(17 + index * 7);
  const points: [number, number][] = [];

  for (let down = 0; down <= height; down += height / 28) {
    points.push([width / 2 + (random() - 0.5) * width * 0.05, down]);
  }

  return points;
};

/** One half of a layer: what's on its side of the tear, cut along it. */
const halfOf = (
  whole: PaintedFace,
  points: readonly [number, number][],
  side: -1 | 1,
) => {
  const { width, height } = whole;
  const half = blankFace(width, height);

  for (const [from, to] of [
    [whole.colour, half.colour],
    [whole.foil, half.foil],
  ] as const) {
    to.save();
    to.beginPath();
    to.moveTo(side < 0 ? 0 : width, 0);

    // A few pixels past the tear, so the halves overlap and no seam shows
    // till it's torn
    for (const [x, y] of points) to.lineTo(x - side * 3, y);

    to.lineTo(side < 0 ? 0 : width, height);
    to.closePath();
    to.clip();
    to.drawImage(from.canvas, 0, 0);
    to.restore();
  }

  return half;
};

export const buildParcel = (
  lines: readonly string[],
  colours: Colours,
  paper: Paper,
  /** The envelope it wraps, and how far in front of it the wrapping sits. */
  around: {
    readonly width: number;
    readonly height: number;
    readonly depth: number;
  },
) => {
  const group = new Group();
  const materials: Material[] = [];
  const textures: Texture[] = [];
  const geometries: PlaneGeometry[] = [];
  const width = around.width + 0.02;
  const height = around.height + 0.02;
  const pixels = 1024;
  const tall = Math.round((pixels * height) / width);

  const layers = lines.map((line, index) => {
    const whole = paintLayer(index, colours, pixels, tall);
    const points = tearLine(index, pixels, tall);

    // Each half hangs from a hinge at its outer edge, so it swings away
    const halves = ([-1, 1] as const).map((side) => {
      const made = cutPaper(halfOf(whole, points, side), colours.foil, paper);
      const geometry = new PlaneGeometry(width, height);
      const mesh = new Mesh(geometry, made.material);
      const hinge = new Group();

      materials.push(made.material);
      textures.push(...made.textures);
      geometries.push(geometry);
      mesh.castShadow = true;
      mesh.position.x = (-side * width) / 2;
      hinge.position.x = (side * width) / 2;
      hinge.add(mesh);
      group.add(hinge);

      return { hinge, side };
    });

    // The outermost first, a little in front of the next
    for (const { hinge } of halves) {
      hinge.position.z = around.depth + (lines.length - index) * 0.004;
    }

    return { line, halves, tornAt: Number.NEGATIVE_INFINITY };
  });

  let torn = 0;
  let passedAt: number | undefined;
  let stoppedAt = Number.NEGATIVE_INFINITY;

  return {
    group,
    /** How many layers are still on. */
    left: () => layers.length - torn,
    /** Starts it shuffling about, as it's passed. */
    pass: (seconds: number) => {
      passedAt = seconds;
    },
    /** Lets it settle, as the music stops. */
    stop: (seconds: number) => {
      passedAt = undefined;
      stoppedAt = seconds;
    },
    /** Tears off the outer layer, and says the line that was on it. */
    tear: (seconds: number) => {
      const layer = layers[torn];

      if (layer === undefined) return undefined;

      layer.tornAt = seconds;
      torn += 1;

      return layer.line;
    },
    /** Takes every layer off at once, for a card shown past its envelope. */
    clear: () => {
      torn = layers.length;

      for (const layer of layers) {
        for (const { hinge } of layer.halves) hinge.visible = false;
      }
    },
    tick: (seconds: number) => {
      // Shuffled about while it's passed, settling once it stops, and still
      // before it's ever passed
      const sinceStop = seconds - stoppedAt;
      const settling = Number.isFinite(sinceStop) && sinceStop < 0.4;

      const settled = settling
        ? (1 - sinceStop / 0.4) * Math.sin(sinceStop * 30) * 0.3
        : 0;

      const shuffle =
        passedAt === undefined
          ? settled
          : Math.min((seconds - passedAt) / 0.2, 1);

      group.rotation.z = shuffle * Math.sin(seconds * 7.3) * 0.05;
      group.position.x = shuffle * Math.sin(seconds * 5.1) * 0.03;
      group.position.y = shuffle * Math.abs(Math.sin(seconds * 9.7)) * 0.02;

      for (const layer of layers) {
        const since = (seconds - layer.tornAt) / tearing;
        const gone = Math.min(Math.max(since, 0), 1);

        for (const { hinge, side } of layer.halves) {
          if (!Number.isFinite(layer.tornAt)) continue;

          hinge.visible = gone < 1;
          // Each half swings open from its outer edge and drops away
          hinge.rotation.y = side * gone * gone * 1.7;
          hinge.position.y = -gone * gone * height * 0.6;
        }
      }
    },
    dispose: () => {
      for (const geometry of geometries) geometry.dispose();

      for (const material of materials) material.dispose();

      for (const map of textures) map.dispose();
    },
  };
};

export type Parcel = ReturnType<typeof buildParcel>;
