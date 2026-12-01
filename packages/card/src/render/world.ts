/**
 * A 3D world a card opens into, modelled in Blender (models/*.py) and loaded
 * from its glTF file: a snowy village at night, its square round a big tree.
 * Its materials are named for the card's colours, so each palette paints it:
 * roofs and trees in the stock, walls in the inside's cream, doors in the
 * accent, trims in foil. Every house, the church, the tree, the lamps and
 * the snowman come to life when tapped. It has its own scene and camera,
 * which circles the square and turns as the card's dragged, and it's worked
 * out from the time and each tap, so a saved video shows it too.
 */
import { Effect } from "effect";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  type Material,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  PerspectiveCamera,
  PointLight,
  type Raycaster,
  Scene,
  type Texture,
  Vector3,
} from "three/webgpu";
import type { Colours } from "../designs/define.ts";
import { mixed } from "./pop-up.ts";
import villageUrl from "./models/village.glb";

/** The night sky behind it all. */
const sky = "#121829";

/** A warm lamplight, for windows, bulbs and lanterns. */
const lamplight = "#ffc46b";

/** Smooth in and out, from 0 to 1. */
const smooth = (amount: number) => {
  const clamped = Math.min(Math.max(amount, 0), 1);

  return clamped * clamped * (3 - 2 * clamped);
};

/** Something in the world that comes to life when tapped. */
interface Piece {
  readonly root: Object3D;
  /** Moves it on, `since` seconds after its last tap, its `taps`th. */
  readonly tick: (seconds: number, since: number, taps: number) => void;
}

export interface World {
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  /** Sets the camera's shape for a view `aspect` wide to its height. */
  readonly fit: (aspect: number) => void;
  /**
   * Places the camera `seconds` in, turned by `turn` and tipped by `tip`
   * radians as the card's dragged, and `arrived` of the way in from high
   * above as the card dives into it.
   */
  readonly look: (
    seconds: number,
    turn: number,
    tip: number,
    arrived: number,
  ) => void;
  /** Which piece a ray from its camera meets, if any. */
  readonly hit: (ray: Raycaster) => number | undefined;
  readonly tap: (piece: number, seconds: number) => void;
  /** Taps its pieces in turn for a saved video, `playing` seconds after it opened. */
  readonly autoplay: (playing: number, seconds: number) => void;
  readonly tick: (seconds: number) => void;
  readonly dispose: () => void;
}

/**
 * Loads the village and paints it in `colours`, its foil reflecting
 * `environment`, the room light the card's own foil catches.
 */
export const loadWorld = Effect.fnUntraced(function* (
  colours: Colours,
  environment: Texture,
) {
  const gltf = yield* Effect.promise(() =>
    new GLTFLoader().loadAsync(villageUrl),
  );

  const scene = new Scene();
  const root = gltf.scene;
  const materials: Material[] = [];

  scene.background = new Color(sky);
  // The snow and woods fade into the night well before the land runs out
  scene.fog = new Fog(sky, 30, 120);
  scene.environment = environment;
  scene.environmentIntensity = 0.35;

  // Moonlight from high on one side, the night sky above and the snow's
  // glow from below, and every lit window adds its own
  const moon = new DirectionalLight("#c4d4ff", 1.4);

  moon.position.set(-30, 45, 20);
  moon.castShadow = true;
  moon.shadow.mapSize.set(2048, 2048);
  moon.shadow.bias = -0.0008;
  Object.assign(moon.shadow.camera, {
    left: -32,
    right: 32,
    top: 32,
    bottom: -32,
    near: 1,
    far: 120,
  });
  scene.add(moon, new HemisphereLight("#5f6f9c", "#d9dcef", 0.9), root);

  // The model carries no normals, so everything's shaded flat from its faces
  const painted = (colour: string, metal = false) => {
    const made = new MeshStandardMaterial({
      color: colour,
      roughness: metal ? 0.35 : 0.88,
      metalness: metal ? 1 : 0,
      flatShading: true,
    });

    materials.push(made);

    return made;
  };

  const snow = mixed(colours.inside, "#ffffff", 0.55);

  // The shared paint, by the material names the model uses
  const paints = new Map([
    ["paper", painted(colours.paper)],
    ["inside", painted(colours.inside)],
    ["accent", painted(colours.accent)],
    ["foil", painted(colours.foil, true)],
    ["snow", painted(snow)],
    ["wood", painted("#4a3222")],
    ["stone", painted(mixed("#8c8f99", colours.inside, 0.25))],
    ["trim", painted(mixed(colours.inside, colours.paper, 0.35))],
    ["coal", painted("#1d1b20")],
    ["carrot", painted("#e07b2f")],
  ]);

  /** A glass that glows warm when lit, apart for each thing that lights. */
  const glass = () => {
    const made = new MeshStandardMaterial({
      color: "#2a2633",
      emissive: lamplight,
      emissiveIntensity: 0,
      roughness: 0.4,
      flatShading: true,
    });

    materials.push(made);

    return made;
  };

  /** Each glowing object's own glass, by the object's name. */
  const glows = new Map<string, MeshStandardMaterial>();

  root.traverse((part) => {
    if (!(part instanceof Mesh) || Array.isArray(part.material)) return;

    const name = part.material.name;

    part.castShadow = true;
    part.receiveShadow = true;

    // Windows and bulbs glow apart for whatever they belong to: the object
    // itself, or its node when the exporter split it into parts
    if (name === "window" || name === "bulb") {
      const owner = /_(windows|glass|lights)$/u.test(part.name)
        ? part.name
        : (part.parent?.name ?? part.name);

      const shared = glows.get(owner) ?? glass();

      glows.set(owner, shared);
      part.material = shared;
      part.castShadow = false;

      return;
    }

    const paint = paints.get(name);

    if (paint !== undefined) part.material = paint;
  });

  const glowOf = (name: string) => glows.get(name);

  // The pines, fences and benches come once in the file, with a spot for
  // each other copy: each spot gets one, sharing its mesh and paint
  const spots: Object3D[] = [];

  root.traverse((part) => {
    if (/_spot_\d+$/u.test(part.name)) spots.push(part);
  });

  for (const marker of spots) {
    const kind = marker.name.replace(/_spot_\d+$/u, "");
    const original = root.getObjectByName(`${kind}_0`);

    if (original === undefined) continue;

    const copy = original.clone();

    copy.position.copy(marker.position);
    copy.quaternion.copy(marker.quaternion);
    copy.scale.copy(marker.scale);
    marker.parent?.add(copy);
  }

  const pieces: Piece[] = [];

  /** A warm light at `at`, off until it's lit. */
  const lampLight = (at: Vector3, reach: number) => {
    const light = new PointLight(lamplight, 0, reach, 1.6);

    light.position.copy(at);
    scene.add(light);

    return light;
  };

  // Houses and the church: their windows light, or go dark, when tapped;
  // some start lit, so the village is lived in when you arrive
  const buildings = [
    ...Array.from({ length: 8 }, (_, index) => `house_${index}`),
    "church",
  ];

  for (const [index, name] of buildings.entries()) {
    const building = root.getObjectByName(name);
    const windows = glowOf(`${name}_windows`);

    if (building === undefined || windows === undefined) continue;

    const startsLit = index % 3 !== 1;
    const inside = new Vector3();

    building.getWorldPosition(inside);
    inside.y += 2;

    const light = lampLight(inside, 9);

    pieces.push({
      root: building,
      tick: (_seconds, since, taps) => {
        const lit = (taps % 2 === 0) === startsLit;
        const amount = lit ? smooth(since / 0.5) : 1 - smooth(since / 0.35);
        const level = taps === 0 ? Number(startsLit) : amount;

        windows.emissiveIntensity = level * 2.4;
        light.intensity = level * 14;
      },
    });
  }

  // The tree: its lights come on, twinkling, and the star spins and shines
  const tree = root.getObjectByName("tree");
  const bulbs = glowOf("tree_lights");
  const star = root.getObjectByName("tree_star");

  if (tree !== undefined && bulbs !== undefined) {
    const light = lampLight(new Vector3(0, 5, 0), 18);

    pieces.push({
      root: tree,
      tick: (seconds, since, taps) => {
        const on = taps % 2 === 1;
        const level = on ? smooth(since / 0.8) : 1 - smooth(since / 0.4);
        const shown = taps === 0 ? 0 : level;

        bulbs.emissiveIntensity = shown * (2.2 + Math.sin(seconds * 3) * 0.8);
        light.intensity = shown * 40;

        if (star !== undefined) {
          star.rotation.y =
            taps > 0
              ? (taps - 1) * Math.PI * 2 + smooth(since / 1.6) * Math.PI * 2
              : 0;
        }
      },
    });
  }

  // The lamps, lit to start with, go out and on again
  for (let index = 0; index < 6; index++) {
    const lamp = root.getObjectByName(`lamp_${index}`);
    const lantern = glowOf(`lamp_${index}_glass`);

    if (lamp === undefined || lantern === undefined) continue;

    const at = new Vector3();

    lamp.getWorldPosition(at);
    at.y += 4;

    const light = lampLight(at, 10);

    pieces.push({
      root: lamp,
      tick: (_seconds, since, taps) => {
        const lit = taps % 2 === 0;
        const level = lit ? smooth(since / 0.3) : 1 - smooth(since / 0.3);
        const shown = taps === 0 ? 1 : level;

        lantern.emissiveIntensity = shown * 3;
        light.intensity = shown * 18;
      },
    });
  }

  // The snowman hops and turns
  const snowman = root.getObjectByName("snowman");

  if (snowman !== undefined) {
    const home = snowman.position.clone();
    const facing = snowman.rotation.y;

    pieces.push({
      root: snowman,
      tick: (_seconds, since, taps) => {
        const hopping = taps > 0 && since < 1.4;

        snowman.position.y =
          home.y +
          (hopping
            ? Math.abs(Math.sin(since * Math.PI * 2.1)) *
              0.9 *
              (1 - since / 1.4)
            : 0);
        snowman.rotation.y =
          facing +
          (taps > 0 ? (taps - 1) * Math.PI + smooth(since / 1.2) * Math.PI : 0);
      },
    });
  }

  const owners = new Map<Object3D, number>();

  for (const [index, piece] of pieces.entries()) {
    piece.root.traverse((part) => {
      owners.set(part, index);
    });
  }

  const tappedAt = pieces.map(() => -1000);
  const taps = pieces.map(() => 0);
  const camera = new PerspectiveCamera(40, 1, 0.5, 200);
  const middle = new Vector3(0, 3.5, 0);

  const tap = (piece: number, seconds: number) => {
    if (piece < 0 || piece >= pieces.length) return;

    tappedAt[piece] = seconds;
    taps[piece] = (taps[piece] ?? 0) + 1;
  };

  // A saved video lights the tree first, then calls at the houses in turn
  const showcase = [
    pieces.findIndex((piece) => piece.root === tree),
    ...pieces.flatMap((piece, index) => (piece.root === tree ? [] : [index])),
  ].filter((index) => index >= 0);

  let autoTapped = 0;

  return {
    scene,
    camera,
    fit: (aspect) => {
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    },
    look: (seconds, turn, tip, arrived) => {
      // In from high above as the card dives into it, then slowly round
      const near = smooth(arrived);
      const angle = seconds * 0.035 + turn - Math.PI / 2;
      const reach = 74 - near * 38;
      const high = 48 - near * 31 + tip * 14;

      camera.position.set(
        Math.cos(angle) * reach,
        Math.max(high, 2.5),
        Math.sin(angle) * reach,
      );
      camera.lookAt(middle);
    },
    hit: (ray) => {
      for (const met of ray.intersectObject(root, true)) {
        const piece = owners.get(met.object);

        if (piece !== undefined) return piece;
      }

      return undefined;
    },
    tap,
    autoplay: (playing, seconds) => {
      const due = Math.floor((playing - 1) / 0.6) + 1;

      while (autoTapped < Math.min(due, showcase.length)) {
        tap(showcase[autoTapped] ?? 0, seconds);
        autoTapped += 1;
      }
    },
    tick: (seconds) => {
      for (const [index, piece] of pieces.entries()) {
        piece.tick(seconds, seconds - (tappedAt[index] ?? 0), taps[index] ?? 0);
      }
    },
    dispose: () => {
      for (const material of materials) material.dispose();

      root.traverse((part) => {
        if (part instanceof Mesh) part.geometry.dispose();
      });
    },
  } satisfies World;
});
