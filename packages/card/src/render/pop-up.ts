/**
 * A pop-up scene: three layers of die-cut paper, tone on tone in the
 * design's colours with foil details, that stand up from the fold as the
 * card opens, like a paper diorama, or rise at the foot of a full view. A
 * tap brings it to life: the tree's lights come on, the village's windows
 * light one by one, the cake's candles blow out (and light again), petals
 * fall through the arch, and the heart beats. Everything is worked out from
 * how far it's risen and when it was tapped, so a saved video shows it too.
 */
import {
  AdditiveBlending,
  CanvasTexture,
  CircleGeometry,
  Group,
  type Material,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
  PlaneGeometry,
  type Raycaster,
  SRGBColorSpace,
  type Texture,
} from "three/webgpu";
import type { Colours, Paint, Paper } from "../designs/define.ts";
import { blankFace, type PaintedFace } from "../designs/faces.ts";
import type { PopUpIdValue } from "../registry.ts";
import type { Hidden } from "../schema.ts";
import type { Dimensions } from "../size.ts";
import { buildHidden } from "./hidden.ts";
import { cutPaper } from "./paper.ts";

/** Mixes two `#rrggbb` colours, `amount` of the way from `from` to `to`. */
export const mixed = (from: string, to: string, amount: number) => {
  const channels = (hex: string) =>
    [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16));

  const [a, b] = [channels(from), channels(to)];

  return `#${a
    .map((value, index) =>
      Math.round(value + ((b[index] ?? value) - value) * amount)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
};

/** A spot on a layer that comes to life when tapped, from its foot, in fractions. */
interface Feature {
  readonly kind: "light" | "window" | "flame";
  readonly x: number;
  readonly y: number;
  readonly size: number;
}

/** A layer's painting and the spots on it that light or flicker. */
interface Layer {
  readonly paint: (face: PaintedFace, width: number, height: number) => void;
  readonly features?: readonly Feature[];
}

/** How a whole scene comes to life when tapped. */
type Life = "lights" | "windows" | "candles" | "petals" | "beat";

interface Scene {
  readonly layers: readonly [Layer, Layer, Layer];
  readonly life: Life;
}

/** Fills a path in colour, and in foil too when `foiled`. */
export const fillBoth = (
  face: PaintedFace,
  path: Path2D,
  colour: string,
  foiled = false,
) => {
  face.colour.fillStyle = colour;
  face.colour.fill(path);

  if (foiled) {
    face.foil.fillStyle = "#fff";
    face.foil.fill(path);
  }
};

export const starPath = (x: number, y: number, radius: number) => {
  const path = new Path2D();

  for (let point = 0; point < 10; point++) {
    const reach = point % 2 === 0 ? radius : radius * 0.45;
    const angle = (point * Math.PI) / 5 - Math.PI / 2;

    path.lineTo(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach);
  }

  path.closePath();

  return path;
};

export const heartPath = (x: number, y: number, size: number) => {
  const s = size / 32;
  const left = x - 16 * s;
  const top = y - 16 * s;
  const path = new Path2D();

  path.moveTo(left + 16 * s, top + 29 * s);
  path.bezierCurveTo(
    left + 2 * s,
    top + 19 * s,
    left + 1 * s,
    top + 7 * s,
    left + 9 * s,
    top + 4 * s,
  );
  path.bezierCurveTo(
    left + 12 * s,
    top + 3 * s,
    left + 15 * s,
    top + 5 * s,
    left + 16 * s,
    top + 8 * s,
  );
  path.bezierCurveTo(
    left + 17 * s,
    top + 5 * s,
    left + 20 * s,
    top + 3 * s,
    left + 23 * s,
    top + 4 * s,
  );
  path.bezierCurveTo(
    left + 31 * s,
    top + 7 * s,
    left + 30 * s,
    top + 19 * s,
    left + 16 * s,
    top + 29 * s,
  );

  return path;
};

export const circlePath = (x: number, y: number, radius: number) => {
  const path = new Path2D();

  path.arc(x, y, radius, 0, Math.PI * 2);

  return path;
};

/** Rolling ground along the bottom, its crest at `crest` of the height. */
const groundPath = (width: number, height: number, crest: number) => {
  const path = new Path2D();

  path.moveTo(0, height);
  path.lineTo(0, height * (crest + 0.08));
  path.bezierCurveTo(
    width * 0.2,
    height * (crest - 0.06),
    width * 0.4,
    height * (crest + 0.1),
    width * 0.6,
    height * (crest + 0.02),
  );
  path.bezierCurveTo(
    width * 0.8,
    height * (crest - 0.05),
    width * 0.9,
    height * (crest + 0.04),
    width,
    height * crest,
  );
  path.lineTo(width, height);
  path.closePath();

  return path;
};

/** A slim fir, its foot at `foot`. */
export const firPath = (
  x: number,
  foot: number,
  tall: number,
  wide: number,
) => {
  const path = new Path2D();
  const tiers = 4;

  path.moveTo(x - wide * 0.05, foot);
  path.lineTo(x - wide * 0.05, foot - tall * 0.08);

  for (let tier = 0; tier < tiers; tier++) {
    const base = foot - tall * (0.08 + (tier * 0.84) / tiers);
    const span = wide * (1 - tier / (tiers + 0.6)) * 0.5;

    path.lineTo(x - span, base);
    path.lineTo(x - span * 0.45, base - tall * 0.12);
  }

  path.lineTo(x, foot - tall);

  for (let tier = tiers - 1; tier >= 0; tier--) {
    const base = foot - tall * (0.08 + (tier * 0.84) / tiers);
    const span = wide * (1 - tier / (tiers + 0.6)) * 0.5;

    path.lineTo(x + span * 0.45, base - tall * 0.12);
    path.lineTo(x + span, base);
  }

  path.lineTo(x + wide * 0.05, foot - tall * 0.08);
  path.lineTo(x + wide * 0.05, foot);
  path.closePath();

  return path;
};

/** A house's outline with a pitched roof and chimney. */
const housePath = (x: number, foot: number, wide: number, tall: number) => {
  const path = new Path2D();

  path.moveTo(x - wide / 2, foot);
  path.lineTo(x - wide / 2, foot - tall);
  path.lineTo(x - wide * 0.58, foot - tall);
  path.lineTo(x, foot - tall - wide * 0.46);
  path.lineTo(x + wide * 0.22, foot - tall - wide * 0.27);
  path.lineTo(x + wide * 0.22, foot - tall - wide * 0.42);
  path.lineTo(x + wide * 0.34, foot - tall - wide * 0.42);
  path.lineTo(x + wide * 0.34, foot - tall - wide * 0.17);
  path.lineTo(x + wide * 0.58, foot - tall);
  path.lineTo(x + wide / 2, foot - tall);
  path.lineTo(x + wide / 2, foot);
  path.closePath();

  return path;
};

/** Cuts windows out of whatever's painted, so the layer behind shows through. */
const cutWindows = (
  face: PaintedFace,
  windows: readonly Feature[],
  width: number,
  height: number,
) => {
  face.colour.save();
  face.colour.globalCompositeOperation = "destination-out";

  for (const spot of windows) {
    const side = spot.size * width;

    face.colour.fillRect(
      spot.x * width - side / 2,
      (1 - spot.y) * height - side * 0.6,
      side,
      side * 1.2,
    );
  }

  face.colour.restore();
};

const scenesFor = (colours: Colours) => {
  // Tone on tone: the back the palest, the middle the card's own stock, the
  // front the cream of the inside, with foil and the accent for details
  const back = mixed(colours.paper, colours.inside, 0.6);
  const middle = colours.paper;
  const front = colours.inside;

  const treeLights: Feature[] = Array.from({ length: 14 }, (_, index) => {
    const row = Math.floor(index / 3.5);
    const along = (index % 4) / 3 - 0.5;

    return {
      kind: "light",
      x: 0.5 + along * (0.26 - row * 0.05) + (row % 2) * 0.02,
      y: 0.2 + row * 0.17 + ((index * 7) % 3) * 0.02,
      size: 0.012,
    };
  });

  const villageWindows: Feature[] = [0.16, 0.34, 0.52, 0.7, 0.86].flatMap(
    (x, index) => [
      {
        kind: "window" as const,
        x: x - 0.025,
        y: 0.22 + (index % 2) * 0.06,
        size: 0.022,
      },
      {
        kind: "window" as const,
        x: x + 0.025,
        y: 0.22 + (index % 2) * 0.06,
        size: 0.022,
      },
    ],
  );

  const houseWindows: Feature[] = [
    { kind: "window", x: 0.4, y: 0.42, size: 0.045 },
    { kind: "window", x: 0.6, y: 0.42, size: 0.045 },
    { kind: "window", x: 0.4, y: 0.2, size: 0.045 },
    { kind: "window", x: 0.6, y: 0.2, size: 0.045 },
  ];

  const candles: Feature[] = [0.42, 0.47, 0.52, 0.57].map((x) => ({
    kind: "flame",
    x,
    y: 0.72,
    size: 0.024,
  }));

  return {
    tree: {
      life: "lights",
      layers: [
        {
          paint: (face, width, height) => {
            fillBoth(face, groundPath(width, height, 0.62), back);

            for (let index = 0; index < 8; index++) {
              fillBoth(
                face,
                starPath(
                  width * (0.08 + index * 0.12),
                  height * (0.1 + ((index * 5) % 4) * 0.08),
                  height * 0.025,
                ),
                colours.foil,
                true,
              );
            }
          },
        },
        {
          paint: (face, width, height) => {
            fillBoth(
              face,
              firPath(width / 2, height * 0.98, height * 0.86, width * 0.42),
              middle,
            );
            fillBoth(
              face,
              starPath(width / 2, height * 0.1, height * 0.05),
              colours.foil,
              true,
            );

            // Foil garlands across the tree
            face.foil.strokeStyle = "#fff";
            face.colour.strokeStyle = colours.foil;

            for (const paint of [face.colour, face.foil]) {
              paint.lineWidth = height * 0.008;

              for (let row = 0; row < 3; row++) {
                const y = height * (0.42 + row * 0.17);
                const half = width * (0.06 + row * 0.04);

                paint.beginPath();
                paint.moveTo(width / 2 - half, y - height * 0.04);
                paint.quadraticCurveTo(
                  width / 2,
                  y + height * 0.04,
                  width / 2 + half,
                  y - height * 0.06,
                );
                paint.stroke();
              }
            }
          },
          features: treeLights,
        },
        {
          paint: (face, width, height) => {
            fillBoth(face, groundPath(width, height, 0.84), front);

            for (const [x, size, box] of [
              [0.2, 0.15, colours.accent],
              [0.3, 0.1, colours.paper],
              [0.76, 0.13, colours.accent],
            ] as const) {
              const side = height * size;
              const path = new Path2D();

              path.rect(width * x - side / 2, height * 0.97 - side, side, side);
              fillBoth(face, path, box);

              const ribbon = new Path2D();

              ribbon.rect(
                width * x - side * 0.07,
                height * 0.97 - side,
                side * 0.14,
                side,
              );
              ribbon.rect(
                width * x - side / 2,
                height * 0.97 - side * 0.57,
                side,
                side * 0.14,
              );
              fillBoth(face, ribbon, colours.foil, true);
            }

            fillBoth(
              face,
              firPath(width * 0.07, height * 0.98, height * 0.4, width * 0.1),
              middle,
            );
            fillBoth(
              face,
              firPath(width * 0.93, height * 0.98, height * 0.34, width * 0.09),
              middle,
            );
          },
        },
      ],
    },
    village: {
      life: "windows",
      layers: [
        {
          paint: (face, width, height) => {
            fillBoth(face, groundPath(width, height, 0.56), back);
            fillBoth(
              face,
              circlePath(width * 0.8, height * 0.18, height * 0.08),
              colours.foil,
              true,
            );
          },
        },
        {
          paint: (face, width, height) => {
            for (const [index, x] of [0.16, 0.34, 0.52, 0.7, 0.86].entries()) {
              fillBoth(
                face,
                housePath(
                  width * x,
                  height * 0.97,
                  width * 0.14,
                  height * (0.3 + (index % 2) * 0.1),
                ),
                middle,
              );
            }

            cutWindows(face, villageWindows, width, height);
          },
          features: villageWindows,
        },
        {
          paint: (face, width, height) => {
            fillBoth(face, groundPath(width, height, 0.86), front);
            fillBoth(
              face,
              firPath(width * 0.06, height * 0.98, height * 0.38, width * 0.1),
              middle,
            );
            fillBoth(
              face,
              firPath(width * 0.94, height * 0.98, height * 0.44, width * 0.11),
              middle,
            );
          },
        },
      ],
    },
    house: {
      life: "windows",
      layers: [
        {
          paint: (face, width, height) => {
            fillBoth(face, groundPath(width, height, 0.6), back);

            for (let index = 0; index < 6; index++) {
              fillBoth(
                face,
                starPath(
                  width * (0.12 + index * 0.15),
                  height * (0.1 + (index % 3) * 0.07),
                  height * 0.022,
                ),
                colours.foil,
                true,
              );
            }
          },
        },
        {
          paint: (face, width, height) => {
            fillBoth(
              face,
              housePath(width / 2, height * 0.97, width * 0.42, height * 0.5),
              middle,
            );
            cutWindows(face, houseWindows, width, height);

            const door = new Path2D();

            door.roundRect(
              width * 0.47,
              height * 0.97 - height * 0.2,
              width * 0.06,
              height * 0.2,
              [width * 0.03, width * 0.03, 0, 0],
            );
            fillBoth(face, door, colours.accent);
            fillBoth(
              face,
              circlePath(width / 2, height * 0.84, height * 0.025),
              colours.foil,
              true,
            );
          },
          features: houseWindows,
        },
        {
          paint: (face, width, height) => {
            fillBoth(face, groundPath(width, height, 0.86), front);
            fillBoth(
              face,
              firPath(width * 0.15, height * 0.98, height * 0.52, width * 0.16),
              middle,
            );
            fillBoth(
              face,
              firPath(width * 0.85, height * 0.98, height * 0.46, width * 0.14),
              middle,
            );
          },
        },
      ],
    },
    cake: {
      life: "candles",
      layers: [
        {
          paint: (face, width, height) => {
            face.colour.strokeStyle = colours.foil;
            face.foil.strokeStyle = "#fff";

            for (const paint of [face.colour, face.foil]) {
              paint.lineWidth = height * 0.008;
              paint.beginPath();
              paint.moveTo(width * 0.04, height * 0.1);
              paint.quadraticCurveTo(
                width / 2,
                height * 0.3,
                width * 0.96,
                height * 0.1,
              );
              paint.stroke();
            }

            for (let index = 0; index < 11; index++) {
              const across = 0.08 + index * 0.084;
              const x = width * across;
              const y = height * (0.1 + Math.sin(across * Math.PI) * 0.1);
              const flag = new Path2D();

              flag.moveTo(x - width * 0.028, y);
              flag.lineTo(x + width * 0.028, y);
              flag.lineTo(x, y + height * 0.1);
              flag.closePath();
              fillBoth(face, flag, index % 2 === 0 ? colours.accent : back);
            }
          },
        },
        {
          paint: (face, width, height) => {
            const foot = height * 0.97;
            const tiers = new Path2D();

            tiers.roundRect(
              width * 0.28,
              foot - height * 0.3,
              width * 0.44,
              height * 0.3,
              height * 0.02,
            );
            tiers.roundRect(
              width * 0.36,
              foot - height * 0.52,
              width * 0.28,
              height * 0.23,
              height * 0.02,
            );
            fillBoth(face, tiers, middle);

            for (const [top, left, right] of [
              [foot - height * 0.3, 0.28, 0.72],
              [foot - height * 0.52, 0.36, 0.64],
            ] as const) {
              const icing = new Path2D();

              icing.rect(
                width * left,
                top,
                width * (right - left),
                height * 0.03,
              );

              for (let drip = left + 0.02; drip < right; drip += 0.045) {
                icing.moveTo(
                  width * drip + height * 0.016,
                  top + height * 0.03,
                );
                icing.arc(
                  width * drip,
                  top + height * 0.03,
                  height * 0.016,
                  0,
                  Math.PI,
                );
              }

              fillBoth(face, icing, front);
            }

            for (const spot of candles) {
              const candle = new Path2D();

              candle.rect(
                spot.x * width - width * 0.006,
                foot - height * 0.66,
                width * 0.012,
                height * 0.14,
              );
              fillBoth(face, candle, colours.foil, true);
            }
          },
          features: candles,
        },
        {
          paint: (face, width, height) => {
            const plate = new Path2D();

            plate.ellipse(
              width / 2,
              height * 0.95,
              width * 0.32,
              height * 0.05,
              0,
              0,
              Math.PI * 2,
            );
            fillBoth(face, plate, colours.foil, true);
          },
        },
      ],
    },
    arch: {
      life: "petals",
      layers: [
        {
          paint: (face, width, height) => {
            fillBoth(face, groundPath(width, height, 0.68), back);
          },
        },
        {
          paint: (face, width, height) => {
            const foot = height * 0.98;
            const outer = Math.min(width * 0.34, height * 0.84);
            const inner = outer * 0.86;
            const arch = new Path2D();

            arch.moveTo(width / 2 - outer, foot);
            arch.arc(width / 2, foot, outer, Math.PI, 0);
            arch.lineTo(width / 2 + inner, foot);
            arch.arc(width / 2, foot, inner, 0, Math.PI, true);
            arch.closePath();
            fillBoth(face, arch, middle);

            for (let index = 0; index <= 14; index++) {
              const angle = Math.PI + (index / 14) * Math.PI;
              const reach = (outer + inner) / 2;

              fillBoth(
                face,
                circlePath(
                  width / 2 + Math.cos(angle) * reach,
                  foot + Math.sin(angle) * reach,
                  height * 0.035,
                ),
                index % 2 === 0 ? colours.accent : front,
                index % 4 === 0,
              );
            }
          },
        },
        {
          paint: (face, width, height) => {
            fillBoth(face, groundPath(width, height, 0.9), front);
            fillBoth(
              face,
              heartPath(width * 0.46, height * 0.82, height * 0.16),
              colours.accent,
            );
            fillBoth(
              face,
              heartPath(width * 0.55, height * 0.84, height * 0.13),
              colours.foil,
              true,
            );
          },
        },
      ],
    },
    heart: {
      life: "beat",
      layers: [
        {
          paint: (face, width, height) => {
            for (let index = 0; index < 10; index++) {
              fillBoth(
                face,
                heartPath(
                  width * (((index * 0.31) % 1) * 0.86 + 0.07),
                  height * (0.14 + ((index * 0.53) % 1) * 0.5),
                  height * 0.06,
                ),
                back,
                index % 3 === 0,
              );
            }
          },
        },
        {
          paint: (face, width, height) => {
            fillBoth(
              face,
              heartPath(width / 2, height * 0.55, height * 0.84),
              colours.accent,
            );
            fillBoth(
              face,
              heartPath(width / 2, height * 0.52, height * 0.5),
              colours.foil,
              true,
            );
            fillBoth(
              face,
              heartPath(width / 2, height * 0.5, height * 0.38),
              colours.accent,
            );
          },
        },
        {
          paint: (face, width, height) => {
            fillBoth(face, groundPath(width, height, 0.9), front);
          },
        },
      ],
    },
  } satisfies { readonly [Id in PopUpIdValue]: Scene };
};

export interface PopUp {
  /** Everything, standing on its foot at the group's origin. */
  readonly group: Group;
  /** What a tap on it brings to life, so the viewer can say. */
  readonly life: Life;
  /**
   * Sets how far up it is, from 0 (flat) to 1 (standing), and how far the
   * left page leans towards you, in radians, which its left halves meet.
   */
  readonly rise: (amount: number, lean: number) => void;
  /** Whether a ray through a press meets it. */
  readonly hit: (ray: Raycaster) => boolean;
  /** Brings it to life, or back, as a tap `seconds` since the card was shown does. */
  readonly tap: (seconds: number) => void;
  /** Draws out the next thing hidden behind it, if any's left, and says which. */
  readonly reveal: (seconds: number) => Hidden | undefined;
  /** How many hidden things are still tucked behind it. */
  readonly hiddenLeft: () => number;
  /** Moves everything on to `seconds`. */
  readonly tick: (seconds: number) => void;
  readonly dispose: () => void;
}

/** The layer's canvas width, in pixels. */
const resolution = 1024;

/** A soft round glow, for lights and windows. */
export const glowTexture = () => {
  const canvas = new OffscreenCanvas(64, 64);
  const paint = canvas.getContext("2d");

  if (paint !== null) {
    const glow = paint.createRadialGradient(32, 32, 0, 32, 32, 32);

    glow.addColorStop(0, "rgba(255, 236, 190, 1)");
    glow.addColorStop(0.35, "rgba(255, 210, 130, 0.45)");
    glow.addColorStop(1, "rgba(255, 200, 120, 0)");
    paint.fillStyle = glow;
    paint.fillRect(0, 0, 64, 64);
  }

  const map = new CanvasTexture(canvas);

  map.colorSpace = SRGBColorSpace;

  return map;
};

/** A candle flame: a soft teardrop. */
export const flameTexture = () => {
  const canvas = new OffscreenCanvas(32, 64);
  const paint: Paint | null = canvas.getContext("2d");

  if (paint !== null) {
    const glow = paint.createRadialGradient(16, 44, 0, 16, 40, 22);

    glow.addColorStop(0, "rgba(255, 250, 220, 1)");
    glow.addColorStop(0.4, "rgba(255, 190, 80, 0.95)");
    glow.addColorStop(1, "rgba(255, 140, 40, 0)");
    paint.fillStyle = glow;
    paint.beginPath();
    paint.moveTo(16, 4);
    paint.bezierCurveTo(30, 30, 28, 60, 16, 60);
    paint.bezierCurveTo(4, 60, 2, 30, 16, 4);
    paint.fill();
  }

  const map = new CanvasTexture(canvas);

  map.colorSpace = SRGBColorSpace;

  return map;
};

export const buildPopUp = (
  kind: PopUpIdValue,
  colours: Colours,
  paper: Paper,
  size: Dimensions,
  hidden: readonly Hidden[] = [],
): PopUp => {
  const group = new Group();
  const scene: Scene = scenesFor(colours)[kind];
  const geometries: (PlaneGeometry | CircleGeometry)[] = [];
  const materials: Material[] = [];
  const textures: Texture[] = [];
  const layers: Object3D[] = [];

  /** Each layer half's painting, to tell paper from the clear around it. */
  const paintings = new WeakMap<Object3D, Paint>();

  const pivots: {
    pivot: Group;
    depth: number;
    half: number;
    left: Group | undefined;
    right: Group | undefined;
  }[] = [];

  const glows: {
    mesh: Mesh;
    material: MeshBasicMaterial;
    order: number;
    flame: boolean;
  }[] = [];

  const glow = glowTexture();
  const flame = flameTexture();

  const petals: { mesh: Mesh; drift: number; delay: number }[] = [];

  textures.push(glow, flame);

  let tappedAt = Number.NEGATIVE_INFINITY;
  let taps = 0;

  for (const [index, layer] of scene.layers.entries()) {
    const wide =
      Math.min(size.width * 1.45, size.height * 1.2) * (0.92 + index * 0.04);

    // Low enough to leave the message and the sign-off clear above it
    const tall = Math.min(size.height * 0.44, wide * 0.5);
    const face = blankFace(resolution, Math.round((resolution * tall) / wide));

    layer.paint(face, face.width, face.height);

    const made = cutPaper(face, colours.foil, paper);
    const pivot = new Group();

    // A V-fold: the layer's two halves are fixed to the left and right
    // pages at their outer edges and meet in a ridge at the fold, which
    // comes towards you as the card opens. Each half hinges at the ridge.
    const halves = ([-1, 1] as const).map((side) => {
      const geometry = new PlaneGeometry(wide / 2, tall);
      const uv = geometry.getAttribute("uv");

      for (let corner = 0; corner < uv.count; corner++) {
        uv.setX(corner, uv.getX(corner) * 0.5 + (side > 0 ? 0.5 : 0));
      }

      const mesh = new Mesh(geometry, made.material);
      const hinge = new Group();

      paintings.set(mesh, face.colour);
      mesh.position.set((side * wide) / 4, tall / 2, 0);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      hinge.add(mesh);
      pivot.add(hinge);
      layers.push(mesh);
      geometries.push(geometry);

      return hinge;
    });

    const [leftHalf, rightHalf] = halves;

    // The spots that light up or flicker, on whichever half they're on, just
    // in front of it, or behind it for windows cut through it
    for (const [order, spot] of (layer.features ?? []).entries()) {
      const isFlame = spot.kind === "flame";
      const side = spot.size * wide;

      const outline = isFlame
        ? new PlaneGeometry(side, side * 2.2)
        : new CircleGeometry(side * (spot.kind === "window" ? 1.6 : 1.5), 16);

      const material = new MeshBasicMaterial({
        map: isFlame ? flame : glow,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        opacity: 0,
      });

      const light = new Mesh(outline, material);
      const across = spot.x * wide - wide / 2;

      light.position.set(
        across,
        spot.y * tall + (isFlame ? side * 0.9 : 0),
        spot.kind === "window" ? -0.003 : 0.004,
      );
      (across < 0 ? leftHalf : rightHalf)?.add(light);
      glows.push({ mesh: light, material, order, flame: isFlame });
      geometries.push(outline);
      materials.push(material);
    }

    // Each ridge further forward than the one behind it
    group.add(pivot);
    pivots.push({
      pivot,
      depth: 0.2 + index * 0.07,
      half: wide / 2,
      left: leftHalf,
      right: rightHalf,
    });
    materials.push(made.material);
    textures.push(...made.textures);
  }

  // Petals that fall through the arch when it's tapped
  if (scene.life === "petals") {
    const back = pivots[1]?.pivot;

    const petalColours = [colours.foil, colours.accent, colours.inside];

    for (let index = 0; index < 24; index++) {
      const disc = new CircleGeometry(size.width * 0.012, 8);

      const material = new MeshBasicMaterial({
        color: petalColours[index % petalColours.length] ?? colours.accent,
        transparent: true,
      });

      const petal = new Mesh(disc, material);

      petal.visible = false;
      back?.add(petal);
      petals.push({
        mesh: petal,
        drift: ((index * 0.37) % 1) - 0.5,
        delay: (index * 0.13) % 1.4,
      });
      geometries.push(disc);
      materials.push(material);
    }
  }

  // Keepsakes the sender tucked behind the middle layer
  const frontWide = (pivots[2]?.half ?? size.width / 2) * 2;

  const things =
    hidden.length === 0
      ? undefined
      : buildHidden(hidden, colours, paper, {
          wide: frontWide,
          tall: Math.min(size.height * 0.44, frontWide * 0.5),
          back: pivots[0]?.depth ?? 0.2,
          middle: pivots[1]?.depth ?? 0.27,
          front: pivots[2]?.depth ?? 0.34,
        });

  if (things !== undefined) group.add(things.group);

  // Lights, windows and candle flames all draw after the full view's sheet
  group.traverse((part) => {
    part.renderOrder = 3;
  });

  const rise = (amount: number, lean: number) => {
    const up = Math.min(Math.max(amount, 0), 1);
    const eased = up * up * (3 - 2 * up);

    things?.rise(eased);

    for (const { pivot, depth, half, left, right } of pivots) {
      const ridge = depth * eased;

      // The left page leans a little towards you on an open card, so the
      // left half's edge meets it further forward than the right's
      const leftEdge = Math.min(half * Math.tan(Math.max(lean, 0)), ridge);

      pivot.visible = eased > 0.002;
      pivot.scale.y = Math.max(eased, 0.002);
      pivot.position.z = ridge;
      left?.rotation.set(
        0,
        -Math.asin(Math.min((ridge - leftEdge) / half, 0.95)),
        0,
      );
      right?.rotation.set(0, Math.asin(Math.min(ridge / half, 0.95)), 0);
    }
  };

  rise(0, 0);

  const tick = (seconds: number) => {
    const since = seconds - tappedAt;

    // Lights and windows come on with an odd number of taps; candles start lit
    const awake = taps % 2 === 1;

    for (const { material, order, flame: isFlame, mesh } of glows) {
      if (isFlame) {
        const lit = !awake;

        const flicker =
          0.85 +
          Math.sin(seconds * 13 + order * 2.1) * 0.08 +
          Math.sin(seconds * 23 + order) * 0.05;

        material.opacity = lit ? flicker : Math.max(0, 1 - since * 6);
        mesh.scale.set(1, lit ? flicker : Math.max(0.2, 1 - since * 4), 1);

        continue;
      }

      const delay = scene.life === "windows" ? order * 0.16 : order * 0.05;
      const on = awake ? Math.min(Math.max((since - delay) / 0.25, 0), 1) : 0;

      const twinkle =
        scene.life === "lights"
          ? 0.75 + Math.sin(seconds * 3 + order * 1.7) * 0.25
          : 1;

      material.opacity = on * twinkle;
    }

    // Petals fall for a few seconds after a tap
    for (const { mesh, drift, delay } of petals) {
      const falling = since - delay;

      mesh.visible = falling > 0 && falling < 3.2;

      if (mesh.visible) {
        const across =
          size.width * (drift * 1.1 + Math.sin(falling * 2 + drift * 9) * 0.06);

        mesh.position.set(across, size.height * (0.6 - falling * 0.2), 0.01);
      }
    }

    // The heart beats when tapped
    if (scene.life === "beat") {
      const beat =
        since >= 0 && since < 2
          ? 1 + 0.08 * Math.exp(-2 * since) * Math.abs(Math.sin(since * 8))
          : 1;

      const heart = pivots[1]?.pivot;

      // After `rise`, which set its height, so it beats as it stands
      if (heart !== undefined) {
        heart.scale.x = beat;
        heart.scale.y *= beat;
      }
    }
  };

  return {
    group,
    life: scene.life,
    rise,
    // Only the paper counts, not the clear around a cut-out, so a press
    // beside the scene still turns the card
    hit: (ray) =>
      ray.intersectObjects(layers, false).some((met) => {
        const paint = paintings.get(met.object);

        if (met.uv === undefined || paint === undefined) return false;

        const { width, height } = paint.canvas;

        const alpha = paint.getImageData(
          Math.min(Math.floor(met.uv.x * width), width - 1),
          Math.min(Math.floor((1 - met.uv.y) * height), height - 1),
          1,
          1,
        ).data[3];

        return (alpha ?? 0) > 128;
      }),
    tap: (seconds) => {
      tappedAt = seconds;
      taps += scene.life === "petals" || scene.life === "beat" ? 0 : 1;
    },
    reveal: (seconds) => things?.reveal(seconds),
    hiddenLeft: () => things?.left() ?? 0,
    tick: (seconds) => {
      tick(seconds);
      things?.tick(seconds);
    },
    dispose: () => {
      things?.dispose();

      for (const geometry of geometries) geometry.dispose();

      for (const material of materials) material.dispose();

      for (const map of textures) map.dispose();
    },
  };
};
