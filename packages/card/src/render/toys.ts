/**
 * The things inside a card that play its music: die-cut paper baubles on
 * foil thread, each tap the next note, or a paper music box with a foil
 * handle to turn. They're made of the card's own paper, printed in its
 * design's colours with foil that catches the light, and hang off the
 * cover's inside, so they open with it. Every movement is worked out from
 * the time it was struck or turned, so a saved video can play them too.
 */
import {
  CylinderGeometry,
  Group,
  type Material,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  PlaneGeometry,
  type Raycaster,
  type Texture,
  Vector3,
} from "three/webgpu";
import type { Colours, Paint, Paper } from "../designs/define.ts";
import { blankFace } from "../designs/faces.ts";
import type { PlayIdValue } from "../registry.ts";
import type { Dimensions } from "../size.ts";
import { cutPaper } from "./paper.ts";
import { thickness } from "./stage.ts";

/** What a press on the cover found: a bauble by its place, or the handle. */
export type ToyHit =
  | { readonly toy: "bauble"; readonly index: number }
  | { readonly toy: "crank" };

export interface Toys {
  /** Everything, to add to the cover. */
  readonly group: Group;
  readonly play: PlayIdValue;
  /** What a ray through the press meets first, if it's one of them. */
  readonly hit: (ray: Raycaster) => ToyHit | undefined;
  /** Swings a bauble, as if tapped `seconds` since the card was shown. */
  readonly strike: (index: number, seconds: number) => void;
  /** How many baubles hang, so taps can go round them. */
  readonly count: number;
  /** Turns the handle by `radians`. */
  readonly turn: (radians: number) => void;
  /** Sets the handle's angle, as a saved video turns it steadily. */
  readonly turnTo: (radians: number) => void;
  /** Where the handle turns about, in the world, for a drag to turn it round. */
  readonly centre: () => Vector3;
  /** Moves everything on to `seconds`. */
  readonly tick: (seconds: number) => void;
  readonly dispose: () => void;
}

/** Beats the music moves on for each whole turn of the handle. */
export const beatsPerTurn = 4;

/** How a struck bauble swings: out, back and settling within a second or two. */
const swing = (since: number) =>
  since < 0 || since > 3
    ? 0
    : 0.38 * Math.exp(-2.4 * since) * Math.sin(9 * since);

/** A bauble's print: its body, then a pattern over it in ink and foil. */
const patterns = [
  // A band of zigzag foil round its middle
  (paint: Paint, foil: Paint, size: number, ink: string) => {
    foil.strokeStyle = "#fff";
    foil.lineWidth = size * 0.035;
    foil.beginPath();

    for (let step = 0; step <= 10; step++) {
      foil.lineTo(
        size * (0.12 + step * 0.076),
        size * (step % 2 === 0 ? 0.47 : 0.57),
      );
    }

    foil.stroke();
    paint.fillStyle = ink;
    paint.fillRect(size * 0.1, size * 0.36, size * 0.8, size * 0.04);
    paint.fillRect(size * 0.1, size * 0.64, size * 0.8, size * 0.04);
  },
  // Dots in ink, ringed in foil
  (paint: Paint, foil: Paint, size: number, ink: string) => {
    paint.fillStyle = ink;
    foil.fillStyle = "#fff";

    for (const [x, y] of [
      [0.32, 0.4],
      [0.68, 0.4],
      [0.5, 0.56],
      [0.34, 0.7],
      [0.66, 0.7],
      [0.5, 0.3],
    ] as const) {
      paint.beginPath();
      paint.arc(size * x, size * y, size * 0.05, 0, Math.PI * 2);
      paint.fill();
      foil.beginPath();
      foil.arc(size * x, size * y, size * 0.025, 0, Math.PI * 2);
      foil.fill();
    }
  },
  // A foil snowflake
  (_paint: Paint, foil: Paint, size: number) => {
    foil.strokeStyle = "#fff";
    foil.lineWidth = size * 0.03;
    foil.lineCap = "round";

    for (let arm = 0; arm < 6; arm++) {
      const angle = (arm * Math.PI) / 3;
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);

      foil.beginPath();
      foil.moveTo(size * 0.5, size * 0.5);
      foil.lineTo(size * (0.5 + dx * 0.3), size * (0.5 + dy * 0.3));
      foil.moveTo(size * (0.5 + dx * 0.18), size * (0.5 + dy * 0.18));
      foil.lineTo(
        size * (0.5 + dx * 0.24 - dy * 0.07),
        size * (0.5 + dy * 0.24 + dx * 0.07),
      );
      foil.moveTo(size * (0.5 + dx * 0.18), size * (0.5 + dy * 0.18));
      foil.lineTo(
        size * (0.5 + dx * 0.24 + dy * 0.07),
        size * (0.5 + dy * 0.24 - dx * 0.07),
      );
      foil.stroke();
    }
  },
  // Fine ink stripes
  (paint: Paint, _foil: Paint, size: number, ink: string) => {
    paint.fillStyle = ink;

    for (let stripe = 0; stripe < 7; stripe++) {
      paint.fillRect(
        size * (0.14 + stripe * 0.11),
        size * 0.12,
        size * 0.035,
        size * 0.76,
      );
    }
  },
  // A foil star
  (_paint: Paint, foil: Paint, size: number) => {
    foil.fillStyle = "#fff";
    foil.beginPath();

    for (let point = 0; point < 10; point++) {
      const reach = size * (point % 2 === 0 ? 0.24 : 0.1);
      const angle = (point * Math.PI) / 5 - Math.PI / 2;

      foil.lineTo(
        size * 0.5 + Math.cos(angle) * reach,
        size * 0.52 + Math.sin(angle) * reach,
      );
    }

    foil.fill();
  },
];

/** Paints a bauble: a disc in `body` with a foil cap, cut out round it. */
const paintBauble = (index: number, body: string, ink: string) => {
  const size = 256;
  const face = blankFace(size, Math.round(size * 1.18));
  const { colour, foil } = face;
  const top = size * 0.18;

  colour.save();
  colour.translate(0, top);
  foil.save();
  foil.translate(0, top);

  // The disc, its pattern kept inside it
  colour.fillStyle = body;
  colour.beginPath();
  colour.arc(size / 2, size / 2, size * 0.46, 0, Math.PI * 2);
  colour.fill();
  colour.save();
  colour.clip();
  foil.save();
  foil.beginPath();
  foil.arc(size / 2, size / 2, size * 0.46, 0, Math.PI * 2);
  foil.clip();
  patterns[index % patterns.length]?.(colour, foil, size, ink);
  foil.restore();
  colour.restore();

  // A thin foil rim
  foil.strokeStyle = "#fff";
  foil.lineWidth = size * 0.02;
  foil.beginPath();
  foil.arc(size / 2, size / 2, size * 0.45, 0, Math.PI * 2);
  foil.stroke();
  colour.restore();
  foil.restore();

  // The cap and its loop, all foil
  for (const paint of [colour, foil]) {
    paint.fillStyle = paint === foil ? "#fff" : body;
    paint.fillRect(size * 0.4, top - size * 0.06, size * 0.2, size * 0.1);
    paint.strokeStyle = paint === foil ? "#fff" : body;
    paint.lineWidth = size * 0.025;
    paint.beginPath();
    paint.arc(size / 2, top - size * 0.1, size * 0.05, 0, Math.PI * 2);
    paint.stroke();
  }

  return face;
};

/** Paints the music box: a paper case with a foil border and a window on its comb. */
const paintCase = (colours: Colours) => {
  const width = 640;
  const height = 300;
  const face = blankFace(width, height);
  const { colour, foil } = face;
  const round = height * 0.08;

  for (const paint of [colour, foil]) {
    paint.beginPath();
    paint.roundRect(
      width * 0.02,
      height * 0.06,
      width * 0.96,
      height * 0.88,
      round,
    );
    paint.fillStyle = paint === foil ? "#000" : colours.paper;
    paint.fill();
  }

  // A lid line and a foil border
  colour.fillStyle = colours.ink;
  colour.globalAlpha = 0.5;
  colour.fillRect(width * 0.04, height * 0.28, width * 0.92, height * 0.012);
  colour.globalAlpha = 1;
  foil.strokeStyle = "#fff";
  foil.lineWidth = height * 0.02;
  foil.beginPath();
  foil.roundRect(
    width * 0.05,
    height * 0.1,
    width * 0.9,
    height * 0.8,
    round * 0.7,
  );
  foil.stroke();

  // The comb under the drum, in foil
  foil.fillStyle = "#fff";

  for (let tooth = 0; tooth < 18; tooth++) {
    foil.fillRect(
      width * (0.2 + tooth * 0.034),
      height * 0.66,
      width * 0.018,
      height * 0.16,
    );
  }

  // A little printed flourish on the lid
  colour.fillStyle = colours.accent;

  for (const across of [0.3, 0.5, 0.7]) {
    colour.beginPath();
    colour.arc(width * across, height * 0.18, height * 0.03, 0, Math.PI * 2);
    colour.fill();
  }

  return face;
};

/** Paints the drum's skin: foil with the pins standing on it. */
const paintDrum = (colours: Colours) => {
  const face = blankFace(512, 128);
  const { colour, foil } = face;

  colour.fillStyle = colours.foil;
  colour.fillRect(0, 0, 512, 128);
  foil.fillStyle = "#fff";
  foil.fillRect(0, 0, 512, 128);
  colour.fillStyle = colours.ink;

  for (let pin = 0; pin < 60; pin++) {
    colour.beginPath();
    colour.arc((pin * 97) % 512, (pin * 41) % 128, 3.5, 0, Math.PI * 2);
    colour.fill();
  }

  return face;
};

/** Paints the handle: a foil arm from the axle to a knob in the accent colour. */
const paintHandle = (colours: Colours) => {
  const width = 256;
  const height = 96;
  const face = blankFace(width, height);
  const { colour, foil } = face;

  for (const paint of [colour, foil]) {
    paint.fillStyle = paint === foil ? "#fff" : colours.foil;
    paint.beginPath();
    paint.roundRect(
      height * 0.3,
      height * 0.38,
      width - height * 0.8,
      height * 0.24,
      height * 0.12,
    );
    paint.fill();
    paint.beginPath();
    paint.arc(height * 0.5, height / 2, height * 0.32, 0, Math.PI * 2);
    paint.fill();
  }

  colour.fillStyle = colours.accent;
  colour.beginPath();
  colour.arc(width - height * 0.5, height / 2, height * 0.36, 0, Math.PI * 2);
  colour.fill();
  foil.fillStyle = "#000";
  foil.beginPath();
  foil.arc(width - height * 0.5, height / 2, height * 0.36, 0, Math.PI * 2);
  foil.fill();

  return face;
};

export const buildToys = (
  play: PlayIdValue,
  colours: Colours,
  paper: Paper,
  size: Dimensions,
): Toys => {
  const group = new Group();
  const geometries: (PlaneGeometry | CylinderGeometry)[] = [];
  const materials: Material[] = [];
  const textures: Texture[] = [];
  const { width, height } = size;

  // The cover's inside faces away from its front, so things on it sit
  // behind the cover's middle, on the -z side
  const surface = -(thickness / 2);

  /** What each mesh a press can meet plays. */
  const hits = new WeakMap<Object3D, ToyHit>();

  const cut = (
    face: ReturnType<typeof blankFace>,
    wide: number,
    tall: number,
  ) => {
    const made = cutPaper(face, colours.foil, paper);
    const geometry = new PlaneGeometry(wide, tall);
    const mesh = new Mesh(geometry, made.material);

    materials.push(made.material);
    textures.push(...made.textures);
    geometries.push(geometry);
    mesh.castShadow = true;
    // The inside cover is seen from behind, so each piece turns to face it
    mesh.rotation.y = Math.PI;

    return mesh;
  };

  const thread = new MeshStandardMaterial({
    color: colours.foil,
    metalness: 0.8,
    roughness: 0.4,
  });

  materials.push(thread);

  const pivots: Group[] = [];
  const struckAt: number[] = [];
  let crank: Group | undefined;
  let drum: Mesh | undefined;
  let angle = 0;

  if (play === "baubles") {
    const drops = [0.1, 0.18, 0.06, 0.15, 0.09];
    const wide = width * 0.15;
    const span = width * 0.66;
    const top = height * 0.42;

    for (const [index, fall] of drops.entries()) {
      const across = index / (drops.length - 1);
      const drop = height * (0.08 + fall * 1.2);
      const body = index % 2 === 0 ? colours.accent : colours.paper;

      const pivot = new Group();

      const string = new Mesh(
        new CylinderGeometry(0.0014, 0.0014, drop, 4),
        thread,
      );

      geometries.push(string.geometry);

      const ball = cut(
        paintBauble(index, body, colours.ink),
        wide,
        wide * 1.18,
      );

      hits.set(ball, { toy: "bauble", index });
      pivot.position.set(-span / 2 + across * span, top, surface - 0.006);
      string.position.y = -drop / 2;
      ball.position.y = -drop - wide * 0.5;
      pivot.add(string, ball);
      group.add(pivot);
      pivots.push(pivot);
      struckAt.push(Number.NEGATIVE_INFINITY);
    }
  } else {
    // The paper case low on the page, a foil drum turning in front of it,
    // and the handle to its right
    const caseWidth = width * 0.56;
    const caseHeight = caseWidth * (300 / 640);
    const middle = -height * 0.2;

    // Seen from behind, so x runs right to left: the case a little left of the middle
    const left = width * 0.06;
    const box = cut(paintCase(colours), caseWidth, caseHeight);

    box.position.set(left, middle, surface - 0.004);
    group.add(box);

    const drumFace = cutPaper(paintDrum(colours), colours.foil, paper);

    const barrel = new CylinderGeometry(
      caseHeight * 0.14,
      caseHeight * 0.14,
      caseWidth * 0.62,
      32,
    );

    drum = new Mesh(barrel, drumFace.material);
    drum.rotation.z = Math.PI / 2;
    drum.position.set(
      left,
      middle + caseHeight * 0.02,
      surface - 0.004 - caseHeight * 0.15,
    );
    drum.castShadow = true;
    geometries.push(barrel);
    materials.push(drumFace.material);
    textures.push(...drumFace.textures);
    group.add(drum);

    crank = new Group();

    const reach = caseHeight * 0.62;
    const handleWidth = reach;

    const handle = cut(
      paintHandle(colours),
      handleWidth,
      handleWidth * (96 / 256),
    );

    // The axle is 48 of the picture's 256 pixels in from its left; the piece
    // turns to face the inside, which flips it, so it's moved to sit on it
    handle.position.set(-handleWidth * (0.5 - 48 / 256), 0, -0.012);

    // A disc you can't see, wider than the handle, so it's easy to catch
    const grip = new Mesh(
      new CylinderGeometry(reach * 1.3, reach * 1.3, 0.004, 16),
      thread,
    );

    grip.visible = false;
    grip.rotation.x = Math.PI / 2;
    geometries.push(grip.geometry);
    hits.set(handle, { toy: "crank" });
    hits.set(grip, { toy: "crank" });
    crank.add(handle, grip);
    crank.position.set(
      left - caseWidth / 2 - reach * 0.25,
      middle,
      surface - 0.01,
    );
    group.add(crank);
  }

  // Drawn after the full view's sheet, which is see-through and drawn over
  // everything before it, so they show on a card that's only a full view too
  group.traverse((part) => {
    part.renderOrder = 3;
  });

  thread.transparent = true;

  return {
    group,
    play,
    count: pivots.length,
    hit: (ray) => {
      for (const met of ray.intersectObject(group, true)) {
        const found = hits.get(met.object);

        if (found !== undefined) return found;
      }

      return undefined;
    },
    strike: (index, seconds) => {
      if (index < struckAt.length) struckAt[index] = seconds;
    },
    turn: (radians) => {
      angle += radians;
    },
    turnTo: (radians) => {
      angle = radians;
    },
    centre: () => {
      const point = new Vector3();

      crank?.getWorldPosition(point);

      return point;
    },
    tick: (seconds) => {
      for (const [index, pivot] of pivots.entries()) {
        pivot.rotation.z = swing(seconds - (struckAt[index] ?? 0));
      }

      if (crank !== undefined) crank.rotation.z = -angle;

      if (drum !== undefined) drum.rotation.x = angle * 0.5;
    },
    dispose: () => {
      for (const geometry of geometries) geometry.dispose();

      for (const material of materials) material.dispose();

      for (const map of textures) map.dispose();
    },
  };
};
