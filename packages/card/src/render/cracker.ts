/**
 * A Christmas cracker a card comes out of: a paper tube with crimped,
 * pleated necks and flared ends, printed in the design's colours with foil
 * bands and stars. A pull snaps it in two: the halves fly apart, confetti
 * bursts out, and a slip with a joke on it flutters down below the card,
 * which grows out of the middle. Everything follows `crack`, how far it's
 * gone from pulled to the card being out, so a saved video shows it too.
 */
import {
  CanvasTexture,
  DoubleSide,
  Group,
  LatheGeometry,
  type Material,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  type Texture,
  Vector2,
} from "three/webgpu";
import type { Colours, Paper } from "../designs/define.ts";
import { blankFace } from "../designs/faces.ts";
import { wrap } from "../designs/paint.ts";
import { facePaper } from "./paper.ts";
import { starPath } from "./pop-up.ts";

/** Smooth in and out, from 0 to 1. */
const smooth = (amount: number) => {
  const clamped = Math.min(Math.max(amount, 0), 1);

  return clamped * clamped * (3 - 2 * clamped);
};

/** A fraction that's the same every time for the same `seed`, from 0 to 1. */
const settled = (seed: number) => {
  const value = Math.sin(seed * 12.9898 + 78.233) * 43_758.5453;

  return value - Math.floor(value);
};

/** Where along a half the pull snaps it, as a share of `crack`. */
const snapsAt = 0.12;

/** The radius of one half at `along`, from the middle (0) to its end (1). */
const radiusAt = (along: number) => {
  const body = 0.2;
  const neck = 0.085;
  const flare = 0.19;

  if (along < 0.5) return body;

  if (along < 0.6) return body + (neck - body) * smooth((along - 0.5) / 0.1);

  if (along < 0.7) return neck;

  if (along < 0.8) return neck + (0.15 - neck) * smooth((along - 0.7) / 0.1);

  return 0.15 + (flare - 0.15) * ((along - 0.8) / 0.2) ** 1.4;
};

/** How deeply the paper's pleated at `along`: deep in the neck, fluted at the end. */
const pleatAt = (along: number) => {
  if (along < 0.5) return 0;

  if (along < 0.8) return 0.14 * Math.sin(((along - 0.5) / 0.3) * Math.PI);

  return 0.04;
};

/** One half's tube, lying along +x from the middle, about 1 long. */
const halfGeometry = () => {
  const steps = 64;

  const profile = Array.from(
    { length: steps + 1 },
    (_, step) => new Vector2(radiusAt(step / steps), step / steps),
  );

  const geometry = new LatheGeometry(profile, 72);
  const position = geometry.getAttribute("position");

  // The paper gathers into pleats round the neck and flutes at the end
  for (let index = 0; index < position.count; index++) {
    const x = position.getX(index);
    const along = position.getY(index);
    const z = position.getZ(index);
    const angle = Math.atan2(z, x);
    const pleat = 1 + pleatAt(along) * Math.sin(angle * 22);

    position.setXYZ(index, x * pleat, along, z * pleat);
  }

  geometry.computeVertexNormals();
  // Lying along +x, as the cracker's held
  geometry.rotateZ(-Math.PI / 2);

  return geometry;
};

/**
 * The cracker's printed paper, round its tube (across) and along a half
 * from the middle (up the canvas, the middle at the foot).
 */
const paintTube = (colours: Colours) => {
  const face = blankFace(1024, 512);
  const { colour, foil, width, height } = face;

  /** The canvas row at `along`, from the middle (0) to the end (1). */
  const row = (along: number) => (1 - along) * height;

  const band = (from: number, to: number, fill: string, foiled: boolean) => {
    colour.fillStyle = fill;
    colour.fillRect(0, row(to), width, row(from) - row(to));

    if (foiled) {
      foil.fillStyle = "#fff";
      foil.fillRect(0, row(to), width, row(from) - row(to));
    }
  };

  band(0, 1, colours.paper, false);
  // A band of the accent across the middle, edged in foil
  band(0, 0.1, colours.accent, false);
  band(0.1, 0.12, colours.foil, true);
  // Foil round the necks, and the accent on the flared ends with a foil hem
  band(0.52, 0.78, colours.foil, true);
  band(0.8, 1, colours.accent, false);
  band(0.95, 0.98, colours.foil, true);

  // Foil stars scattered over the body
  for (let star = 0; star < 26; star++) {
    const x = settled(star * 1.7) * width;
    const y = row(0.15 + settled(star * 3.1) * 0.32);
    const path = starPath(x, y, 10 + settled(star * 5.3) * 8);

    colour.fillStyle = colours.foil;
    colour.fill(path);
    foil.fillStyle = "#fff";
    foil.fill(path);
  }

  return face;
};

/** A slip of paper with `joke` written on it in the card's hand. */
const paintSlip = (joke: string, colours: Colours, hand: string) => {
  const canvas = new OffscreenCanvas(1024, 210);
  const paint = canvas.getContext("2d");

  if (paint !== null) {
    paint.fillStyle = colours.inside;
    paint.fillRect(0, 0, canvas.width, canvas.height);
    paint.fillStyle = colours.pen;
    paint.textAlign = "center";
    paint.textBaseline = "middle";

    // As large as fits on two lines
    let size = 64;
    let lines: string[] = [];

    for (; size > 24; size -= 4) {
      paint.font = `500 ${size}px ${hand}`;
      lines = wrap(paint, joke, canvas.width * 0.9);

      if (lines.length <= 2) break;
    }

    for (const [index, line] of lines.slice(0, 3).entries()) {
      const offset =
        (index - (Math.min(lines.length, 3) - 1) / 2) * size * 1.15;

      paint.fillText(line, canvas.width / 2, canvas.height / 2 + offset);
    }
  }

  const map = new CanvasTexture(canvas);

  map.colorSpace = SRGBColorSpace;

  return map;
};

export interface Cracker {
  readonly group: Group;
  /** Moves it to `crack` (0 pulled to 1 the card out), at `seconds`. */
  readonly set: (crack: number, seconds: number) => void;
  /** How large the card is as it comes out, from 0 to 1. */
  readonly cardScale: (crack: number) => number;
  readonly dispose: () => void;
}

export const buildCracker = (
  colours: Colours,
  paper: Paper,
  joke: string,
  hand: string,
  cracking: number,
): Cracker => {
  const group = new Group();
  const materials: Material[] = [];
  const textures: Texture[] = [];
  const tube = halfGeometry();

  const made = facePaper(paintTube(colours), colours.foil, {
    paper,
    side: DoubleSide,
  });

  materials.push(made.material);
  textures.push(...made.textures);

  const halves = ([-1, 1] as const).map((side) => {
    const mesh = new Mesh(tube, made.material);
    const holder = new Group();

    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.scale.x = side;
    holder.add(mesh);
    group.add(holder);

    return { holder, side };
  });

  // Confetti, in the design's colours, bursting out of the middle
  const bitGeometry = new PlaneGeometry(0.032, 0.018);
  const tints = [colours.accent, colours.foil, colours.inside, colours.paper];

  const bitMaterials = tints.map((tint) => {
    const material = new MeshBasicMaterial({ color: tint, side: DoubleSide });

    materials.push(material);

    return material;
  });

  const bits = Array.from({ length: 80 }, (_, index) => {
    const mesh = new Mesh(
      bitGeometry,
      bitMaterials[index % bitMaterials.length],
    );

    const angle = settled(index * 2.3) * Math.PI * 2;
    const speed = 1.1 + settled(index * 4.1) * 1.5;

    mesh.visible = false;
    group.add(mesh);

    return {
      mesh,
      velocity: {
        x: Math.cos(angle) * speed,
        y: Math.sin(angle) * speed * 0.8 + 0.6,
        z: 0.3 + settled(index * 7.7) * 0.9,
      },
      spin: settled(index * 9.1) * 12 - 6,
    };
  });

  // The joke's slip, which flutters down below where the card will be
  const slipMap = paintSlip(joke, colours, hand);

  const slipMaterial = new MeshBasicMaterial({
    map: slipMap,
    side: DoubleSide,
  });

  const slipGeometry = new PlaneGeometry(1.1, 0.226);
  const slip = new Mesh(slipGeometry, slipMaterial);

  materials.push(slipMaterial);
  textures.push(slipMap);
  slip.visible = false;
  group.add(slip);

  const set = (crack: number, seconds: number) => {
    // Before the pull, it rocks a little in the hands, then tugs
    const tug = smooth(crack / snapsAt);
    const since = Math.max(crack - snapsAt, 0) * cracking;
    const snapped = crack > snapsAt;

    for (const { holder, side } of halves) {
      holder.visible = since < 2;
      holder.position.set(
        side * (0.02 + tug * 0.05 + since * 1.7),
        -since * since * 1.1,
        0,
      );
      holder.rotation.set(
        since * 2.2,
        0,
        snapped ? side * since * 1.3 : Math.sin(seconds * 1.4) * 0.04,
      );
    }

    for (const { mesh, velocity, spin } of bits) {
      const out = since - 0.02;

      mesh.visible = snapped && out > 0 && out < 2.2;

      if (!mesh.visible) continue;

      mesh.position.set(
        velocity.x * out,
        velocity.y * out - 1.4 * out * out,
        velocity.z * out,
      );
      mesh.rotation.set(spin * out, spin * 0.7 * out, spin * 0.4 * out);
    }

    // The slip falls out and settles across the card's lower left corner,
    // as if it landed on it
    const fall = smooth((since - 0.2) / 1.3);

    slip.visible = since > 0.2;
    slip.scale.setScalar(0.3 + fall * 0.5);
    slip.position.set(
      -0.5 * fall + Math.sin(since * 3) * 0.12 * (1 - fall),
      -0.58 * fall,
      0.12 + fall * 0.1,
    );
    slip.rotation.set(0, 0, 0.1 + Math.sin(since * 4) * 0.4 * (1 - fall));
  };

  set(0, 0);

  return {
    group,
    set,
    cardScale: (crack) => Math.max(smooth((crack - snapsAt) / 0.45), 0.0001),
    dispose: () => {
      tube.dispose();
      bitGeometry.dispose();
      slipGeometry.dispose();

      for (const material of materials) material.dispose();

      for (const map of textures) map.dispose();
    },
  };
};
