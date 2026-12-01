/**
 * The things on a card's inside cover that play its tune: baubles hanging
 * from a garland, each tap the next note, or a music box with a handle to
 * turn. They hang off the cover, on its inside, so they open with it. Every
 * movement is worked out from the time it was struck or turned, so a saved
 * video can play them the same way, struck in time with the tune.
 */
import {
  BoxGeometry,
  type BufferGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  Group,
  type Material,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  type Object3D,
  type Raycaster,
  SphereGeometry,
  TubeGeometry,
  Vector3,
} from "three/webgpu";
import type { Colours } from "../designs/define.ts";
import type { PlayIdValue } from "../registry.ts";
import type { Dimensions } from "../size.ts";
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

/** Beats the tune moves on for each whole turn of the handle. */
export const beatsPerTurn = 4;

/** How a struck bauble swings: out, back and settling within a second or two. */
const swing = (since: number) =>
  since < 0 || since > 3
    ? 0
    : 0.42 * Math.exp(-2.6 * since) * Math.sin(10 * since);

/** Bauble colours: the design's own first, then a festive run. */
const baubleColours = (colours: Colours) => [
  colours.accent,
  colours.foil,
  "#c0392b",
  "#2e7d5b",
  "#d4af37",
  "#3b5ba5",
  "#e9e4f2",
];

export const buildToys = (
  play: PlayIdValue,
  colours: Colours,
  size: Dimensions,
): Toys => {
  const group = new Group();
  const geometries: BufferGeometry[] = [];
  const materials: Material[] = [];
  const { width, height } = size;

  // The cover's inside faces away from its front, so things on it sit
  // behind the cover's middle, on the -z side
  const surface = -(thickness / 2);

  const keep = <G extends BufferGeometry>(geometry: G) => {
    geometries.push(geometry);

    return geometry;
  };

  const shine = (colour: string, metalness = 0.55) => {
    const material = new MeshPhysicalMaterial({
      color: colour,
      metalness,
      roughness: 0.22,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
    });

    materials.push(material);

    return material;
  };

  const matte = (colour: string, roughness = 0.65) => {
    const material = new MeshStandardMaterial({ color: colour, roughness });

    materials.push(material);

    return material;
  };

  /** What each mesh a press can meet plays. */
  const hits = new WeakMap<Object3D, ToyHit>();

  const tagged = (mesh: Mesh, hit: ToyHit) => {
    hits.set(mesh, hit);
    mesh.castShadow = true;

    return mesh;
  };

  const pivots: Group[] = [];
  const struckAt: number[] = [];
  let crank: Group | undefined;
  let drum: Group | undefined;
  let angle = 0;

  if (play === "baubles") {
    const count = 7;
    const radius = width * 0.055;
    const span = width * 0.78;
    const top = height * 0.4;
    const gold = shine(colours.foil, 0.9);
    const colourList = baubleColours(colours);

    // A garland across the top, sagging in the middle
    const garland = new CatmullRomCurve3(
      Array.from({ length: 9 }, (_, step) => {
        const across = step / 8;

        return new Vector3(
          -span / 2 + across * span,
          top - Math.sin(across * Math.PI) * height * 0.05,
          surface - 0.012,
        );
      }),
    );

    group.add(new Mesh(keep(new TubeGeometry(garland, 64, 0.006, 6)), gold));

    for (let index = 0; index < count; index++) {
      const across = (index + 0.5) / count;
      const point = garland.getPoint(across);
      const drop = height * (0.1 + ((index * 37) % 5) * 0.035);
      const pivot = new Group();

      const string = new Mesh(
        keep(new CylinderGeometry(0.0018, 0.0018, drop, 4)),
        gold,
      );

      const cap = new Mesh(
        keep(
          new CylinderGeometry(radius * 0.28, radius * 0.32, radius * 0.3, 12),
        ),
        gold,
      );

      const ball = tagged(
        new Mesh(
          keep(new SphereGeometry(radius, 32, 20)),
          shine(colourList[index % colourList.length] ?? colours.accent),
        ),
        { toy: "bauble", index },
      );

      pivot.position.set(point.x, point.y, surface - radius - 0.012);
      string.position.y = -drop / 2;
      cap.position.y = -drop;
      ball.position.y = -drop - radius * 0.95;
      pivot.add(string, cap, ball);
      group.add(pivot);
      pivots.push(pivot);
      struckAt.push(Number.NEGATIVE_INFINITY);
    }
  } else {
    // A music box in the lower half: a wooden case, a brass drum with pins,
    // and a handle on its right that turns about an axle facing out
    const wood = matte("#7a4a2a");
    const brass = shine("#d4a84b", 0.9);
    const caseWidth = width * 0.5;
    const caseHeight = height * 0.16;
    const depth = 0.05;
    const middle = -height * 0.2;

    const box = new Mesh(
      keep(new BoxGeometry(caseWidth, caseHeight, depth)),
      wood,
    );

    // The inside cover is seen from behind, so its x runs right to left:
    // the box sits a little left of the middle, leaving room for the handle
    box.position.set(width * 0.06, middle, surface - depth / 2 - 0.002);
    box.castShadow = true;
    group.add(box);

    drum = new Group();

    const barrel = new Mesh(
      keep(
        new CylinderGeometry(
          caseHeight * 0.26,
          caseHeight * 0.26,
          caseWidth * 0.8,
          24,
        ),
      ),
      brass,
    );

    barrel.rotation.z = Math.PI / 2;
    drum.add(barrel);

    // Pins round the drum, so it's plain to see it turning
    const pin = keep(new SphereGeometry(caseHeight * 0.03, 6, 4));

    for (let index = 0; index < 28; index++) {
      const round = (index * 2.4) % (Math.PI * 2);
      const along = ((index * 0.37) % 1) - 0.5;
      const stud = new Mesh(pin, brass);

      stud.position.set(
        along * caseWidth * 0.75,
        Math.cos(round) * caseHeight * 0.26,
        Math.sin(round) * caseHeight * 0.26,
      );
      drum.add(stud);
    }

    drum.position.set(
      box.position.x,
      middle + caseHeight * 0.05,
      surface - depth - caseHeight * 0.2,
    );
    group.add(drum);

    crank = new Group();

    const reach = caseHeight * 0.55;

    const axle = new Mesh(
      keep(new CylinderGeometry(reach * 0.22, reach * 0.22, 0.02, 16)),
      brass,
    );

    const arm = new Mesh(
      keep(new BoxGeometry(reach, reach * 0.16, 0.008)),
      brass,
    );

    const knob = new Mesh(
      keep(new CylinderGeometry(reach * 0.14, reach * 0.14, 0.05, 12)),
      wood,
    );

    // A disc you can't see, wider than the handle, so it's easy to catch
    const grip = tagged(
      new Mesh(
        keep(new CylinderGeometry(reach * 1.6, reach * 1.6, 0.02, 16)),
        matte("#000000"),
      ),
      { toy: "crank" },
    );

    grip.visible = false;

    for (const part of [axle, grip, knob]) part.rotation.x = Math.PI / 2;

    arm.position.x = reach / 2;
    knob.position.set(reach, 0, -0.025);
    crank.add(axle, arm, knob, grip);
    tagged(knob, { toy: "crank" });
    tagged(arm, { toy: "crank" });
    crank.position.set(
      box.position.x - caseWidth / 2 - reach * 0.9,
      middle,
      surface - depth / 2 - 0.02,
    );
    group.add(crank);
  }

  // Drawn after the full view's sheet, which is see-through and drawn over
  // everything before it, so they show on a card that's only a full view too
  group.traverse((part) => {
    part.renderOrder = 3;
  });

  for (const material of materials) material.transparent = true;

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
    },
  };
};
