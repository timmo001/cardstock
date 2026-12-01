/**
 * The wax seal on the envelope's flap, modelled in Blender (models/seal.py)
 * and loaded from its glTF file. It's broken in two along a crack: the top
 * half sits on the flap's point and lifts with it, and the bottom half stays
 * on the envelope, so the seal breaks as the flap opens. Its wax is the
 * design's accent, or its stock when the accent's too pale to read as wax.
 */
import { Effect } from "effect";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  type Group,
  Mesh,
  MeshPhysicalMaterial,
  type Object3D,
} from "three/webgpu";
import type { Colours } from "../designs/define.ts";
import sealUrl from "./models/seal.glb";

/** How bright a `#rrggbb` colour is, from 0 to 1. */
const brightness = (hex: string) => {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map(
    (start) => Number.parseInt(hex.slice(start, start + 2), 16) / 255,
  );

  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

export interface SealPlace {
  /** The flap's hinge, which the top half rides on. */
  readonly flap: Group;
  /** The envelope, which the bottom half stays on. */
  readonly envelope: Group;
  /** The flap's hinge's place, along the envelope's top edge, while it's shut. */
  readonly hinge: { readonly y: number; readonly z: number };
  /** How far down from the hinge the seal's middle sits, on the flap's point. */
  readonly drop: number;
  /** How far in front of the hinge the flap's outside is, while it's shut. */
  readonly outside: number;
}

/** Loads the seal, paints it in `colours` and puts it on the envelope. */
export const loadSeal = Effect.fnUntraced(function* (
  colours: Colours,
  place: SealPlace,
) {
  const gltf = yield* Effect.promise(() => new GLTFLoader().loadAsync(sealUrl));

  const colour =
    brightness(colours.accent) > 0.55 ? colours.paper : colours.accent;

  // Wax is glossy and a little translucent-looking: a clear coat over it
  const wax = new MeshPhysicalMaterial({
    color: colour,
    roughness: 0.42,
    clearcoat: 0.6,
    clearcoatRoughness: 0.25,
  });

  const found = (name: string): Object3D | undefined =>
    gltf.scene.getObjectByName(name);

  const top = found("seal_top");
  const bottom = found("seal_bottom");

  for (const half of [top, bottom]) {
    half?.traverse((part) => {
      if (!(part instanceof Mesh)) return;

      part.material = wax;
      part.castShadow = true;
      part.receiveShadow = true;
    });
  }

  // The bottom half faces you on the envelope, below the flap's point. The
  // model lies face up, its top half towards -z, which this turns to +y
  if (bottom !== undefined) {
    bottom.position.set(
      0,
      place.hinge.y - place.drop,
      place.hinge.z + place.outside,
    );
    bottom.rotation.set(Math.PI / 2, 0, 0);
    place.envelope.add(bottom);
  }

  // The top half rides on the flap: the flap's hinge is turned over while
  // it's shut, so the same spot and facing, seen from the hinge, are flipped
  if (top !== undefined) {
    top.position.set(0, place.drop, -place.outside);
    top.rotation.set(-Math.PI / 2, 0, 0);
    place.flap.add(top);
  }

  return {
    dispose: () => {
      top?.removeFromParent();
      bottom?.removeFromParent();
      wax.dispose();
      gltf.scene.traverse((part) => {
        if (part instanceof Mesh) part.geometry.dispose();
      });
    },
  };
});
