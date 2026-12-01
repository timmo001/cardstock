/**
 * A Christmas cracker lying beside a card's envelope: a paper tube with
 * gathered necks and flared ends in the card's own stock, tone on tone, with
 * a fine foil line at each neck. A pull snaps it in two: the halves fly
 * apart, confetti bursts out, a paper crown springs out and floats away,
 * a little brass top spins out and drops away, and a creased slip with the
 * card's joke or line on it flutters down beside the envelope, to be thrown
 * away with a tap. Everything follows `crack`, how far it's gone from pulled to its
 * halves gone, so a saved video shows it too.
 */
import {
  BackSide,
  CanvasTexture,
  CylinderGeometry,
  DoubleSide,
  FrontSide,
  Group,
  LatheGeometry,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  type Raycaster,
  SRGBColorSpace,
  type Texture,
  Vector2,
} from "three/webgpu";
import type { Colours, Paper } from "../designs/define.ts";
import { blankFace } from "../designs/faces.ts";
import { wrap } from "../designs/paint.ts";
import { facePaper } from "./paper.ts";
import { mixed } from "./pop-up.ts";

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

/** Where the slip comes to rest in the scene, beside the card's lower left. */
const slipRests = { x: -0.92, y: -0.6, z: 0.4 };

/** Where the slip's held up to read, in the middle and in front of the card. */
const slipReads = { x: 0, y: 0.05, z: 0.9 };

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

  if (along < 0.8) return 0.08 * Math.sin(((along - 0.5) / 0.3) * Math.PI);

  return 0.015;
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

  // Tone on tone, as the card is: the body in its stock, the gathered necks
  // a shade deeper, the flared ends a shade lighter, and one fine foil
  // line where the body meets each neck
  band(0, 1, colours.paper, false);
  band(0.52, 0.8, mixed(colours.paper, "#000000", 0.12), false);
  band(0.8, 1, mixed(colours.paper, colours.inside, 0.14), false);
  band(0.49, 0.505, colours.foil, true);

  return face;
};

/**
 * A tissue paper crown, folded flat in the cracker: an open band whose top
 * edge rises to `points` points, crinkled a little round its middle.
 */
const crownGeometry = (points = 7) => {
  const radius = 0.16;
  const band = 0.1;
  const tips = 0.075;

  const geometry = new CylinderGeometry(
    radius,
    radius,
    band,
    points * 8,
    2,
    true,
  );

  const position = geometry.getAttribute("position");

  for (let index = 0; index < position.count; index++) {
    const x = position.getX(index);
    const y = position.getY(index);
    const z = position.getZ(index);
    const angle = Math.atan2(z, x);

    // Up to a point and down again between each, on the top edge only
    const along = ((((angle / (Math.PI * 2)) * points) % 1) + 1) % 1;
    const rise = y > band / 4 ? tips * (1 - Math.abs(along * 2 - 1)) : 0;
    const crinkle = 1 + Math.sin(angle * points * 4) * 0.012;

    position.setXYZ(index, x * crinkle, y + rise, z * crinkle);
  }

  geometry.computeVertexNormals();

  return geometry;
};

/** A little spinning top, turned from brass: a point, a body and a stem. */
const topGeometry = () => {
  const profile = [
    [0, -0.07],
    [0.012, -0.06],
    [0.05, -0.02],
    [0.062, 0.004],
    [0.05, 0.018],
    [0.014, 0.028],
    [0.008, 0.07],
    [0, 0.074],
  ].map(([x = 0, y = 0]) => new Vector2(x, y));

  const geometry = new LatheGeometry(profile, 48);

  geometry.computeVertexNormals();

  return geometry;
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

    // The crease where it was folded: the left half a touch in shadow up
    // to the fold, the right catching the light just past it, and the fold
    // itself a fine line
    const middle = canvas.width / 2;
    const shade = paint.createLinearGradient(0, 0, canvas.width, 0);

    shade.addColorStop(0, "rgb(0 0 0 / 0)");
    shade.addColorStop(0.47, "rgb(0 0 0 / 0.09)");
    shade.addColorStop(0.5, "rgb(0 0 0 / 0.16)");
    shade.addColorStop(0.505, "rgb(255 255 255 / 0.22)");
    shade.addColorStop(0.56, "rgb(255 255 255 / 0)");
    shade.addColorStop(1, "rgb(0 0 0 / 0.04)");
    paint.fillStyle = shade;
    paint.fillRect(0, 0, canvas.width, canvas.height);
    paint.strokeStyle = "rgb(0 0 0 / 0.18)";
    paint.lineWidth = 1.5;
    paint.beginPath();
    paint.moveTo(middle, 0);
    paint.lineTo(middle, canvas.height);
    paint.stroke();
  }

  const map = new CanvasTexture(canvas);

  map.colorSpace = SRGBColorSpace;

  return map;
};

export interface Cracker {
  readonly group: Group;
  /** Moves it to `crack` (0 whole to 1 its halves gone), at `seconds`. */
  readonly set: (crack: number, seconds: number) => void;
  /**
   * Opens the folded slip to read, or throws it away once it's been read,
   * if a ray through a press meets it, at `seconds`.
   */
  readonly tapSlip: (ray: Raycaster, seconds: number) => boolean;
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

  // Paper confetti in the card's own colours, bursting out of the middle
  const bitGeometry = new PlaneGeometry(0.032, 0.018);
  const tints = [colours.inside, colours.foil, colours.paper];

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

  // The paper hat, a shade lighter than the cracker's own stock, and the
  // toy, a little brass top in the card's foil
  const crown = crownGeometry();

  const hatMaterial = new MeshStandardMaterial({
    color: mixed(colours.paper, colours.inside, 0.3),
    roughness: 0.95,
    side: DoubleSide,
  });

  const hat = new Mesh(crown, hatMaterial);
  const spinner = topGeometry();

  const toyMaterial = new MeshStandardMaterial({
    color: colours.foil,
    metalness: 0.85,
    roughness: 0.28,
  });

  const toy = new Mesh(spinner, toyMaterial);

  materials.push(hatMaterial, toyMaterial);

  for (const piece of [hat, toy]) {
    piece.castShadow = true;
    piece.visible = false;
    group.add(piece);
  }

  // The joke's slip, which flutters out folded, opens to read and can be
  // thrown away; its words are on its front only
  const slipMap = paintSlip(joke, colours, hand);

  const slipMaterial = new MeshBasicMaterial({
    map: slipMap,
    side: FrontSide,
  });

  // Folded in half, words in, to fit in the cracker: its right half turns
  // over onto its left about the crease down its middle, which stands a
  // little proud once it's opened out
  const slipGeometry = new PlaneGeometry(1.1, 0.226, 2, 1);
  const corners = slipGeometry.getAttribute("position");
  const crease = 0.05;
  const indices = Array.from({ length: corners.count }, (_, index) => index);
  const rightEdge = indices.filter((index) => corners.getX(index) > 1e-6);

  for (const index of indices) {
    if (Math.abs(corners.getX(index)) < 1e-6) corners.setZ(index, crease);
  }

  /** Folds the slip, from 0 (open) to 1 (shut, the halves almost together). */
  const foldSlip = (amount: number) => {
    const angle = amount * (Math.PI - 0.08);

    // The right half turns over about the crease, towards you
    for (const index of rightEdge) {
      corners.setX(index, 0.55 * Math.cos(angle));
      corners.setZ(index, crease * (1 - amount) + 0.55 * Math.sin(angle));
    }

    corners.needsUpdate = true;
    slipGeometry.computeVertexNormals();
    slipGeometry.computeBoundingSphere();
  };

  // Its back is plain paper, which is what shows while it's folded
  const backMaterial = new MeshBasicMaterial({
    color: colours.inside,
    side: BackSide,
  });

  const slip = new Mesh(slipGeometry, slipMaterial);

  slip.add(new Mesh(slipGeometry, backMaterial));
  materials.push(slipMaterial, backMaterial);
  textures.push(slipMap);
  slip.visible = false;
  group.add(slip);

  /** When the slip was opened to read, and thrown away, if they have been. */
  let readAt: number | undefined;
  let tossedAt: number | undefined;

  /** How far folded the slip is drawn now, so it's only bent again when it moves. */
  let folded = -1;

  const set = (crack: number, seconds: number) => {
    // Pulled again, as going back and on again does, it's a new slip
    if (crack <= snapsAt) {
      readAt = undefined;
      tossedAt = undefined;
    }

    // Before the pull, it rocks a little in the hands, then tugs
    const tug = smooth(crack / snapsAt);
    const since = Math.max(crack - snapsAt, 0) * cracking;
    const snapped = crack > snapsAt;

    // The half nearer the envelope drops away where it is, so it never
    // crosses it, while the other flies off
    for (const { holder, side } of halves) {
      holder.visible = since < 2;
      holder.position.set(
        side * (0.02 + tug * 0.05) + since * (side > 0 ? 1.7 : -0.25),
        -since * since * (side > 0 ? 1.1 : 1.8),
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

    // The hat springs out folded flat, opens into its crown, hangs a
    // moment, then floats up out of view
    const opens = smooth((since - 0.05) / 0.5);
    const floats = Math.max(since - 1.1, 0);

    hat.visible = snapped && since < 2.3;
    hat.scale.set(1, 1, 0.12 + opens * 0.88);
    hat.position.set(
      -0.12 * opens + Math.sin(since * 2.2) * 0.03,
      0.62 * opens + floats * floats * 3.2,
      0.12 + opens * 0.18,
    );
    hat.rotation.set(
      0.35 + Math.sin(since * 2.6) * 0.12,
      since * 0.8,
      -0.25 * (1 - opens) + floats * 0.6,
    );

    // The toy pops out spinning, arcs over and drops away out of view
    toy.visible = snapped && since > 0.04 && since < 2.1;
    toy.position.set(
      0.1 + since * 0.55,
      since * 1.05 - since * since * 1.5,
      0.16 + since * 0.15,
    );
    toy.rotation.set(0.4 + since * 1.6, since * 22, since * 0.9);

    // The slip flutters out folded and settles in the lower left of the
    // view, beside the envelope, wherever the cracker lay; a tap brings it
    // up to the middle, large, and opens it out to read
    const fall = smooth((since - 0.2) / 1.3);
    const across = group.scale.x;

    const reading = readAt === undefined ? 0 : smooth((seconds - readAt) / 0.6);

    const opened =
      readAt === undefined ? 0 : smooth((seconds - readAt - 0.15) / 0.55);

    /** Where along `axis` the slip is in the cracker's group, between resting and read. */
    const at = (axis: "x" | "y" | "z") => {
      const rests = (slipRests[axis] - group.position[axis]) / across;
      const reads = (slipReads[axis] - group.position[axis]) / across;

      return rests * fall * (1 - reading) + reads * reading;
    };

    slip.visible = since > 0.2;
    slip.scale.setScalar((0.3 + fall * 0.4 + reading * 0.5) / across);
    slip.position.set(
      at("x") + Math.sin(since * 3) * 0.12 * (1 - fall),
      at("y"),
      at("z") + 0.12 * (1 - fall),
    );
    slip.rotation.set(
      0,
      0,
      (0.1 + Math.sin(since * 4) * 0.4 * (1 - fall)) * (1 - reading),
    );

    const fold = 1 - opened;

    if (fold !== folded) {
      folded = fold;
      foldSlip(fold);
    }

    // Thrown away: it spins off up and out of view, and stays gone
    if (tossedAt !== undefined) {
      const flying = Math.max(seconds - tossedAt, 0);

      slip.visible = flying < 1.2;
      slip.position.x += flying * 2.4;
      slip.position.y += flying * 1.1 + flying * flying * 0.6;
      slip.position.z += flying * 0.6;
      slip.rotation.z += flying * 9;
      slip.rotation.x = flying * 4;
    }
  };

  set(0, 0);

  return {
    group,
    set,
    tapSlip: (ray, seconds) => {
      if (
        !slip.visible ||
        tossedAt !== undefined ||
        ray.intersectObject(slip, true).length === 0
      ) {
        return false;
      }

      // The first tap opens it to read, the next throws it away
      if (readAt === undefined) readAt = seconds;
      else tossedAt = seconds;

      return true;
    },
    dispose: () => {
      tube.dispose();
      crown.dispose();
      spinner.dispose();
      bitGeometry.dispose();
      slipGeometry.dispose();

      for (const material of materials) material.dispose();

      for (const map of textures) map.dispose();
    },
  };
};
