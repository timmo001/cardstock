/**
 * Small paper keepsakes the sender tucks behind a pop-up: a heart, a star, a
 * key, a bird, a ring or a little letter, die-cut from the card's own paper
 * in its accent colour and foil. They wait out of sight, and each tap on the
 * pop-up draws the next one out: up from behind its middle layer, peeking
 * over the top, then forward to stand in front of it. Every movement is
 * worked out from when it was drawn out, so a saved video can show it too.
 */
import {
  Group,
  type Material,
  Mesh,
  PlaneGeometry,
  type Texture,
} from "three/webgpu";
import type { Colours, Paint, Paper } from "../designs/define.ts";
import { blankFace } from "../designs/faces.ts";
import { star } from "../designs/ornaments.ts";
import type { HiddenIdValue } from "../registry.ts";
import type { Hidden } from "../schema.ts";
import { cutPaper } from "./paper.ts";
import { heartPath } from "./pop-up.ts";

/** How long one takes to come out, in seconds. */
const comingOut = 1.3;

/** Paints a keepsake on `paint` in `colour`, filling a `size` square. */
const cutOut = {
  heart: (paint: Paint, size: number) => {
    paint.fill(heartPath(size / 2, size / 2, size * 0.9));
  },
  star: (paint: Paint, size: number) => {
    star(paint, size / 2, size / 2, size * 0.46);
  },
  key: (paint: Paint, size: number) => {
    // A round bow with a hole, a shaft and two teeth
    paint.beginPath();
    paint.arc(size * 0.28, size * 0.5, size * 0.17, 0, Math.PI * 2);
    paint.arc(size * 0.28, size * 0.5, size * 0.08, 0, Math.PI * 2, true);
    paint.fill("evenodd");
    paint.fillRect(size * 0.42, size * 0.46, size * 0.48, size * 0.08);
    paint.fillRect(size * 0.74, size * 0.5, size * 0.06, size * 0.14);
    paint.fillRect(size * 0.84, size * 0.5, size * 0.06, size * 0.11);
  },
  bird: (paint: Paint, size: number) => {
    // A round little bird: body, head, tail and beak, in one cut
    paint.beginPath();
    paint.ellipse(
      size * 0.46,
      size * 0.56,
      size * 0.26,
      size * 0.19,
      0,
      0,
      Math.PI * 2,
    );
    paint.arc(size * 0.66, size * 0.4, size * 0.12, 0, Math.PI * 2);
    paint.moveTo(size * 0.24, size * 0.52);
    paint.lineTo(size * 0.06, size * 0.36);
    paint.lineTo(size * 0.12, size * 0.6);
    paint.closePath();
    paint.moveTo(size * 0.76, size * 0.37);
    paint.lineTo(size * 0.9, size * 0.41);
    paint.lineTo(size * 0.76, size * 0.45);
    paint.closePath();
    paint.fill();
  },
  ring: (paint: Paint, size: number) => {
    // A band with a small stone set on top
    paint.beginPath();
    paint.arc(size * 0.5, size * 0.58, size * 0.3, 0, Math.PI * 2);
    paint.arc(size * 0.5, size * 0.58, size * 0.22, 0, Math.PI * 2, true);
    paint.fill("evenodd");
    paint.beginPath();
    paint.moveTo(size * 0.5, size * 0.12);
    paint.lineTo(size * 0.62, size * 0.24);
    paint.lineTo(size * 0.5, size * 0.34);
    paint.lineTo(size * 0.38, size * 0.24);
    paint.closePath();
    paint.fill();
  },
  letter: (paint: Paint, size: number) => {
    paint.fillRect(size * 0.08, size * 0.24, size * 0.84, size * 0.54);
  },
} satisfies {
  readonly [Thing in HiddenIdValue]: (paint: Paint, size: number) => void;
};

/** Paints one keepsake: the accent colour, foil over it, and a letter's flap. */
const paintThing = (thing: HiddenIdValue, colours: Colours) => {
  const size = 256;
  const face = blankFace(size, size);
  const { colour, foil } = face;

  // The letter is the card's paper, with a foil edge; the rest are accent
  colour.fillStyle = thing === "letter" ? colours.paper : colours.accent;
  cutOut[thing](colour, size);

  foil.fillStyle = "#fff";
  foil.strokeStyle = "#fff";

  if (thing === "star" || thing === "ring" || thing === "key") {
    // Small things all in foil
    cutOut[thing](foil, size);
  } else if (thing === "letter") {
    foil.lineWidth = size * 0.02;
    foil.strokeRect(size * 0.09, size * 0.25, size * 0.82, size * 0.52);
    colour.strokeStyle = colours.ink;
    colour.globalAlpha = 0.5;
    colour.lineWidth = size * 0.012;
    colour.beginPath();
    colour.moveTo(size * 0.08, size * 0.24);
    colour.lineTo(size * 0.5, size * 0.54);
    colour.lineTo(size * 0.92, size * 0.24);
    colour.stroke();
    colour.globalAlpha = 1;
    colour.fillStyle = colours.accent;
    colour.fill(heartPath(size * 0.5, size * 0.55, size * 0.14));
  } else {
    // A foil glint along the top
    foil.save();
    foil.beginPath();
    foil.rect(0, 0, size, size * 0.42);
    foil.clip();
    foil.globalAlpha = 0.9;
    cutOut[thing](foil, size);
    foil.restore();
  }

  return face;
};

export const buildHidden = (
  things: readonly Hidden[],
  colours: Colours,
  paper: Paper,
  /** The pop-up's width and height, and how far forward each layer's ridge stands. */
  around: {
    readonly wide: number;
    readonly tall: number;
    readonly back: number;
    readonly middle: number;
    readonly front: number;
  },
) => {
  const group = new Group();
  const materials: Material[] = [];
  const textures: Texture[] = [];
  const side = Math.min(around.wide * 0.11, around.tall * 0.3);
  const geometry = new PlaneGeometry(side, side);

  const pieces = things.map((hidden, index) => {
    const made = cutPaper(
      paintThing(hidden.thing, colours),
      colours.foil,
      paper,
    );

    const mesh = new Mesh(geometry, made.material);

    materials.push(made.material);
    textures.push(...made.textures);
    mesh.castShadow = true;
    mesh.renderOrder = 3;
    group.add(mesh);

    // Tucked near the middle, where the layers stand furthest apart, and
    // laid out side by side once they're out
    const across = (index - (things.length - 1) / 2) * side * 1.25;

    return { hidden, mesh, across, outAt: Number.NEGATIVE_INFINITY };
  });

  let found = 0;
  let risen = 0;

  return {
    group,
    /** How many are still tucked away. */
    left: () => pieces.length - found,
    /** Draws the next one out, as a tap `seconds` in does, and says which. */
    reveal: (seconds: number) => {
      const next = pieces[found];

      if (next === undefined) return undefined;

      next.outAt = seconds;
      found += 1;

      return next.hidden;
    },
    /** How far the pop-up has risen, from 0 to 1, as it's eased. */
    rise: (amount: number) => {
      risen = amount;
    },
    tick: (seconds: number) => {
      const smooth = (amount: number) => {
        const clamped = Math.min(Math.max(amount, 0), 1);

        return clamped * clamped * (3 - 2 * clamped);
      };

      // Behind the middle layer, where the scene's broadest piece hides it;
      // over its top; then forward, to stand before the front layer
      const behind = {
        y: around.tall * 0.45,
        z: ((around.back + around.middle) / 2) * risen,
      };

      const over = { y: around.tall * 1.02, z: behind.z };

      const shown = {
        y: around.tall * 0.22 + side * 0.5,
        z: around.front * risen + 0.03,
      };

      for (const piece of pieces) {
        const out = (seconds - piece.outAt) / comingOut;

        // Out of sight till it's found
        piece.mesh.visible =
          Number.isFinite(piece.outAt) && out >= 0 && risen > 0.05;
        piece.mesh.scale.setScalar(Math.max(risen, 0.01));

        // Up from behind it, peeking over the top, then down in front
        const up = smooth(out / 0.45);
        const forward = smooth((out - 0.45) / 0.55);
        const y = behind.y + (over.y - behind.y) * up;

        piece.mesh.position.set(
          piece.across,
          y + (shown.y - y) * forward,
          over.z + (shown.z - over.z) * forward,
        );
        // A little wobble as it comes, and a slow sway once it's out
        piece.mesh.rotation.z =
          out < 1
            ? Math.sin(out * Math.PI * 3) * 0.22 * (1 - Math.min(out, 1))
            : Math.sin(seconds * 1.2 + piece.across * 9) * 0.04;
      }
    },
    dispose: () => {
      geometry.dispose();

      for (const material of materials) material.dispose();

      for (const map of textures) map.dispose();
    },
  };
};

export type HiddenThings = ReturnType<typeof buildHidden>;
