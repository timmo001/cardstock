/**
 * Frost over the card's front: a pane of it lying just in front of the
 * cover, feathered with fern-like crystals and brighter at its edges, that
 * a finger wipes clear where it drags, or a tap or a key clears a patch at a
 * time. Once most of it's gone, the rest melts away. It's its own canvas,
 * erased as it's wiped, so the printed front shows through untouched.
 */
import {
  CanvasTexture,
  Mesh,
  MeshStandardNodeMaterial,
  PlaneGeometry,
  type Raycaster,
  SRGBColorSpace,
} from "three/webgpu";
import { float, texture, uniform } from "three/tsl";
import { seeded } from "../designs/ornaments.ts";
import type { Dimensions } from "../size.ts";

/** How far in front of the cover's face the frost lies, in scene units. */
const lift = 0.0015;

/** How much of the front has to be clear before the rest melts. */
const enough = 0.45;

/** The cells the frost is counted in, across and up, to know how much is clear. */
const cells = { across: 10, up: 14 } as const;

/** Paints the frost: a milky pane, fern crystals feathering in from its edges, and glints. */
const paintFrost = (canvas: OffscreenCanvas) => {
  const paint = canvas.getContext("2d");

  if (paint === null) return;

  const { width, height } = canvas;
  const random = seeded(1712);

  paint.clearRect(0, 0, width, height);
  // Milky enough to hide the front's detail, thin enough that its colour
  // and shapes show through, as through a frosted pane
  paint.fillStyle = "rgba(222, 233, 245, 0.66)";
  paint.fillRect(0, 0, width, height);

  // Thicker towards the edges, as frost gathers in a pane's corners
  const edge = paint.createRadialGradient(
    width / 2,
    height / 2,
    Math.min(width, height) * 0.2,
    width / 2,
    height / 2,
    Math.max(width, height) * 0.72,
  );

  edge.addColorStop(0, "rgba(255, 255, 255, 0)");
  edge.addColorStop(1, "rgba(255, 255, 255, 0.4)");
  paint.fillStyle = edge;
  paint.fillRect(0, 0, width, height);

  /** A fern of frost: a stem with shorter branches off it, each a fern of its own. */
  const fern = (
    x: number,
    y: number,
    angle: number,
    length: number,
    depth: number,
  ) => {
    const endX = x + Math.cos(angle) * length;
    const endY = y + Math.sin(angle) * length;

    paint.lineWidth = Math.max(0.6, depth * 0.7);
    paint.beginPath();
    paint.moveTo(x, y);
    paint.lineTo(endX, endY);
    paint.stroke();

    if (depth <= 0) return;

    for (let branch = 1; branch <= 4; branch++) {
      const along = branch / 5;
      const side = branch % 2 === 0 ? 1 : -1;

      fern(
        x + (endX - x) * along,
        y + (endY - y) * along,
        angle + side * (0.7 + random() * 0.3),
        length * (0.4 - along * 0.15),
        depth - 1,
      );
    }
  };

  paint.strokeStyle = "rgba(255, 255, 255, 0.5)";
  paint.lineCap = "round";

  for (let index = 0; index < 46; index++) {
    // Each grows in from a point on the edge, towards the middle
    const side = Math.floor(random() * 4);
    const along = random();

    const starts = [
      [along * width, 0],
      [width, along * height],
      [along * width, height],
      [0, along * height],
    ] as const;

    const [x, y] = starts[side] ?? starts[0];
    const towards = Math.atan2(height / 2 - y, width / 2 - x);

    fern(
      x,
      y,
      towards + (random() - 0.5) * 1.2,
      width * (0.12 + random() * 0.16),
      3,
    );
  }

  paint.fillStyle = "rgba(255, 255, 255, 0.8)";

  for (let glint = 0; glint < 220; glint++) {
    paint.beginPath();
    paint.arc(
      random() * width,
      random() * height,
      0.6 + random() * 1.4,
      0,
      Math.PI * 2,
    );
    paint.fill();
  }
};

export const frostPane = (size: Dimensions) => {
  const canvas = new OffscreenCanvas(
    512,
    Math.round((512 * size.height) / size.width),
  );

  paintFrost(canvas);

  const map = new CanvasTexture(canvas);

  map.colorSpace = SRGBColorSpace;

  const fade = uniform(1);
  const material = new MeshStandardNodeMaterial();
  const sampled = texture(map);

  material.colorNode = sampled.rgb;
  material.opacityNode = sampled.a.mul(fade);
  material.roughnessNode = float(0.55);
  material.metalnessNode = float(0);
  material.transparent = true;
  material.depthWrite = false;

  const geometry = new PlaneGeometry(size.width, size.height);
  const mesh = new Mesh(geometry, material);

  mesh.renderOrder = 2;

  const clear = new Set<number>();
  let melting = false;

  /** Rubs the frost away round a point on the pane, from 0 to 1 across and up, `reach` of its width wide. */
  const rub = (u: number, v: number, reach: number) => {
    const paint = canvas.getContext("2d");

    if (paint === null || melting) return;

    const x = u * canvas.width;
    const y = (1 - v) * canvas.height;
    const radius = reach * canvas.width;
    const brush = paint.createRadialGradient(x, y, radius * 0.5, x, y, radius);

    brush.addColorStop(0, "rgba(0, 0, 0, 1)");
    brush.addColorStop(1, "rgba(0, 0, 0, 0)");
    paint.save();
    paint.globalCompositeOperation = "destination-out";
    paint.fillStyle = brush;
    paint.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    paint.restore();
    map.needsUpdate = true;

    // Each cell whose middle the brush's solid part reached counts as clear
    for (let row = 0; row < cells.up; row++) {
      for (let column = 0; column < cells.across; column++) {
        const middleX = ((column + 0.5) / cells.across) * canvas.width;
        const middleY = ((row + 0.5) / cells.up) * canvas.height;

        if (Math.hypot(middleX - x, middleY - y) < radius * 0.85) {
          clear.add(row * cells.across + column);
        }
      }
    }

    if (clear.size / (cells.across * cells.up) >= enough) melting = true;
  };

  return {
    mesh,
    /** Where a ray meets the frost, from 0 to 1 across and up, while there's frost to wipe. */
    hit: (ray: Raycaster) => {
      if (!mesh.visible || melting) return undefined;

      const [met] = ray.intersectObject(mesh, false);

      return met?.uv === undefined ? undefined : { u: met.uv.x, v: met.uv.y };
    },
    /** A finger's width of frost wiped away, as a drag goes. */
    wipe: (u: number, v: number) => {
      rub(u, v, 0.09);
    },
    /** A large patch cleared at once, as a tap or a key does. */
    clearPatch: (u: number, v: number) => {
      rub(u, v, 0.32);
    },
    /** Whether it's clear enough to open, melting or gone. */
    cleared: () => melting || !mesh.visible,
    /** Melts what's left once it's clear enough, over about half a second. */
    update: (step: number) => {
      if (!melting || !mesh.visible) return;

      fade.value = Math.max(0, fade.value - step * 2);

      if (fade.value === 0) mesh.visible = false;
    },
    /** Puts the frost back, as before anyone touched it. */
    reset: () => {
      clear.clear();
      melting = false;
      fade.value = 1;
      mesh.visible = true;
      paintFrost(canvas);
      map.needsUpdate = true;
    },
    position: (thickness: number) => {
      mesh.position.z = thickness / 2 + lift;
    },
    dispose: () => {
      geometry.dispose();
      material.dispose();
      map.dispose();
    },
  };
};

export type Frost = ReturnType<typeof frostPane>;
