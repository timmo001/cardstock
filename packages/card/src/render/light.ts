/**
 * Light round the card, from small bulbs or flames only: a string of warm
 * bulbs draped across above it on a dark wire, or a pair of slim candles
 * standing either side of it. Both stay dark until the reader opens the
 * envelope, then come on: the bulbs one after another along the string,
 * the candles one then the other. Bulbs glow a little brighter and dimmer
 * in their own time, slower than once a second, and flames flicker.
 */
import {
  AdditiveBlending,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  PointLight,
  SphereGeometry,
  TubeGeometry,
  Vector3,
} from "three/webgpu";
import type { LightIdValue } from "../registry.ts";
import type { Dimensions } from "../size.ts";
import { flameTexture, glowTexture } from "./pop-up.ts";

/** How long the string takes to come on from end to end, in seconds. */
const lightingUp = 1.6;

const warm = new Color("#ffd38a");
const unlit = new Color("#4a4034");

export const buildLight = (kind: LightIdValue, size: Dimensions) => {
  const group = new Group();
  const glowMap = glowTexture();
  const flameMap = flameTexture();

  const disposers: (() => void)[] = [
    glowMap.dispose.bind(glowMap),
    flameMap.dispose.bind(flameMap),
  ];

  /** A soft glow in front of a light, added to what's behind it. */
  const halo = (width: number, height: number, map = glowMap) => {
    const geometry = new PlaneGeometry(width, height);

    const material = new MeshBasicMaterial({
      map,
      transparent: true,
      opacity: 0,
      blending: AdditiveBlending,
      depthWrite: false,
    });

    disposers.push(
      geometry.dispose.bind(geometry),
      material.dispose.bind(material),
    );

    return new Mesh(geometry, material);
  };

  const bulbs: {
    readonly material: MeshBasicMaterial;
    readonly glow: Mesh<PlaneGeometry, MeshBasicMaterial>;
    readonly order: number;
  }[] = [];

  const flames: {
    readonly flame: Mesh<PlaneGeometry, MeshBasicMaterial>;
    readonly glow: Mesh<PlaneGeometry, MeshBasicMaterial>;
    readonly warmth: PointLight;
    readonly order: number;
  }[] = [];

  if (kind === "string") {
    // Draped from beyond one edge of the open card to the other, sagging
    // twice, just above it and a little behind it
    const span = size.width + 0.22;
    const top = size.height / 2 + 0.17;

    const points = Array.from({ length: 33 }, (_, index) => {
      const along = index / 32;
      const sag = Math.abs(Math.sin(along * Math.PI * 2)) * 0.08;

      return new Vector3(-span + along * span * 2, top - sag, -0.08);
    });

    const curve = new CatmullRomCurve3(points);
    const wireGeometry = new TubeGeometry(curve, 160, 0.0025, 6, false);

    const wireMaterial = new MeshStandardMaterial({
      color: "#1f2a22",
      roughness: 0.6,
    });

    disposers.push(
      wireGeometry.dispose.bind(wireGeometry),
      wireMaterial.dispose.bind(wireMaterial),
    );
    group.add(new Mesh(wireGeometry, wireMaterial));

    const bulbGeometry = new SphereGeometry(0.011, 12, 8);

    disposers.push(bulbGeometry.dispose.bind(bulbGeometry));

    const count = 22;

    for (let index = 0; index < count; index++) {
      const at = curve.getPointAt((index + 0.5) / count);
      const material = new MeshBasicMaterial({ color: unlit.clone() });
      const bulb = new Mesh(bulbGeometry, material);
      const glow = halo(0.12, 0.12);

      disposers.push(material.dispose.bind(material));
      bulb.scale.y = 1.4;
      bulb.position.set(at.x, at.y - 0.014, at.z);
      glow.position.set(at.x, at.y - 0.014, at.z + 0.01);
      group.add(bulb, glow);
      bulbs.push({ material, glow, order: index / count });
    }
  } else {
    // A slim candle either side of the open card, standing at its foot
    const height = size.height * 0.36;
    const foot = -size.height / 2 - 0.02;

    const waxGeometry = new CylinderGeometry(0.02, 0.022, height, 24);

    const waxMaterial = new MeshStandardMaterial({
      color: "#f3ead8",
      roughness: 0.55,
    });

    disposers.push(
      waxGeometry.dispose.bind(waxGeometry),
      waxMaterial.dispose.bind(waxMaterial),
    );

    for (const [index, side] of ([-1, 1] as const).entries()) {
      // Clear of the open pages, which lean towards the reader at the sides
      const x = side * (size.width + 0.17);
      const wax = new Mesh(waxGeometry, waxMaterial);
      const flame = halo(0.03, 0.065, flameMap);
      const glow = halo(0.2, 0.2);
      const tip = foot + height;

      // Each flame's own warm light, falling softly on the page beside it
      const warmth = new PointLight("#ffb866", 0, 1.4, 2);

      wax.position.set(x, foot + height / 2, 0.02);
      wax.castShadow = true;
      flame.position.set(x, tip + 0.028, 0.03);
      glow.position.set(x, tip + 0.03, 0.035);
      warmth.position.set(x, tip + 0.04, 0.12);
      group.add(wax, flame, glow, warmth);
      flames.push({ flame, glow, warmth, order: index / 2 });
    }
  }

  /** When the light was switched on, in seconds, or never. */
  let since: number | undefined;

  return {
    group,
    /** Switches it on, starting at `seconds`; at once, all of it, without one. */
    switchOn: (seconds?: number) => {
      if (since !== undefined) return;

      since = seconds ?? -lightingUp;
    },
    /** Moves the glow and flicker on to `seconds`. */
    tick: (seconds: number) => {
      const lit = (order: number) =>
        since === undefined
          ? 0
          : Math.min(
              1,
              Math.max(0, (seconds - since - order * lightingUp) / 0.25),
            );

      for (const [index, bulb] of bulbs.entries()) {
        const on = lit(bulb.order);
        // Each in its own slow time, never brighter and dimmer faster than once a second
        const breathe = 0.82 + 0.18 * Math.sin(seconds * 0.9 + index * 2.3);

        bulb.material.color.copy(unlit).lerp(warm, on);
        bulb.glow.material.opacity = on * breathe * 0.85;
      }

      for (const [index, candle] of flames.entries()) {
        const on = lit(candle.order);

        const flicker =
          1 +
          Math.sin(seconds * 9 + index * 4) * 0.05 +
          Math.sin(seconds * 23 + index) * 0.03;

        candle.flame.material.opacity = on;
        candle.flame.scale.set(1, flicker, 1);
        candle.glow.material.opacity = on * 0.6 * flicker;
        candle.warmth.intensity = on * flicker * 0.35;
      }
    },
    dispose: () => {
      for (const dispose of disposers) dispose();
    },
  };
};

export type Light = ReturnType<typeof buildLight>;
