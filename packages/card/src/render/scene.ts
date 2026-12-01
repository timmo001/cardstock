/**
 * A card's scene, ready to draw: its faces painted with its design, the
 * paper and envelope, the light, its effect's particles and a camera, on
 * three's WebGPURenderer, which falls back to WebGL 2 by itself. The live
 * card and the exports both draw with it: the live card from its animation
 * loop, the exports one fixed step at a time. Everything is released when
 * the scope closes.
 */
import { Effect, Schema } from "effect";
import {
  Group,
  NeutralToneMapping,
  PerspectiveCamera,
  Raycaster,
  Vector2,
  VSMShadowMap,
  WebGPURenderer,
} from "three/webgpu";
import {
  buildFor,
  coloursOf,
  designs,
  type Picture,
} from "../designs/index.ts";
import { blankFaces } from "../designs/faces.ts";
import { effects } from "../effects/index.ts";
import type { Card } from "../schema.ts";
import { type Dimensions, dimensionsOf } from "../size.ts";
import { backdropOf } from "./backdrop.ts";
import { roomLight } from "./environment.ts";
import { loadCardFonts } from "./fonts.ts";
import { buildFullView } from "./full-view.ts";
import { particlesFor } from "./particles.ts";
import { buildStage } from "./stage.ts";
import { buildTimeline, type FullView } from "./timeline.ts";
import { beatsPerTurn, buildToys } from "./toys.ts";
import { holdVideo } from "./video.ts";
import { readNotes } from "../tunes/notes.ts";

export class RenderError extends Schema.TaggedError<RenderError>()(
  "RenderError",
  {
    reason: Schema.String,
  },
) {}

export interface SceneOptions {
  /** The card's pictures, decoded, by media id. */
  readonly images?: ReadonlyMap<string, Picture> | undefined;
  /** Draws with WebGL 2 even where WebGPU is there, to check the fallback. */
  readonly forceWebGL?: boolean;
}

/** What the camera keeps in view, in the scene's units. */
export interface Framing {
  readonly width: number;
  readonly height: number;
}

/** The open card, with room around it: 2.5 by 1.9 for the portrait card. */
export const wholeCard = (size: Dimensions): Framing => ({
  width: size.width * 2 + 0.5,
  height: size.height + 0.5,
});

/** The closed card alone, filling the frame, for a still of its front. */
export const frontOnly = (size: Dimensions): Framing => ({
  width: size.width * 1.12,
  height: size.height * 1.12,
});

export const buildCardScene = Effect.fnUntraced(function* (
  canvas: HTMLCanvasElement,
  card: Card,
  options: SceneOptions = {},
) {
  const design = designs[card.design];
  const size = dimensionsOf(card);
  const backdrop = backdropOf(card, options.images);

  yield* loadCardFonts;

  const faces = blankFaces(size);
  const colours = coloursOf(card);
  const build = buildFor(card, options.images);
  const opening = card.opening ?? "card";

  design.build(faces, build);

  const renderer = new WebGPURenderer({
    canvas,
    antialias: true,
    alpha: true,
    forceWebGL: options.forceWebGL ?? false,
  });

  yield* Effect.tryPromise({
    try: () => renderer.init(),
    catch: (cause) =>
      new RenderError({ reason: `No GPU to draw with: ${String(cause)}` }),
  });

  renderer.toneMapping = NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = VSMShadowMap;

  const stage = buildStage(design, colours, faces, size);
  const environment = roomLight(renderer);

  stage.scene.environment = environment.texture;
  stage.scene.environmentIntensity = 0.75;

  // The baubles or music box a tune is played on, on the cover's inside
  const toys =
    card.play === undefined || card.tune === undefined
      ? undefined
      : buildToys(card.play, colours, size);

  if (toys !== undefined) stage.cover.add(toys.group);

  // On a card shown as its full view, they hang in front of it instead,
  // turned to face you as they would on the open cover, and scaled from the
  // card's height to the view's
  const fullToys = new Group();
  const toyDepth = 0.45;

  fullToys.position.set(0, 0, -toyDepth);
  fullToys.rotation.y = Math.PI;

  const notes = card.tune === undefined ? [] : readNotes(card.tune.notes);
  const beat = card.tune === undefined ? 0.5 : 60 / card.tune.tempo;
  const ray = new Raycaster();

  const particles = particlesFor(effects[card.effect]);

  if (particles !== undefined) {
    // Drawn after the full view, so it falls in front of that too
    particles.sprite.renderOrder = 2;
    stage.scene.add(particles.sprite);
  }

  const camera = new PerspectiveCamera(30, 1, 0.1, 50);
  const full: FullView = { progress: 0 };
  const timeline = buildTimeline({ ...stage, full }, size, opening);
  const sheet = opening === "card" ? undefined : buildFullView(camera, build);

  // The full view hangs in front of the camera, so the camera joins the scene
  stage.scene.add(camera);
  camera.add(fullToys);

  // Clear of the words in the middle: the baubles smaller, hanging from the
  // top edge, and the music box low down
  const viewHeight = 2 * toyDepth * Math.tan((camera.fov * Math.PI) / 360);

  const toyScale =
    (viewHeight / size.height) * (card.play === "baubles" ? 0.58 : 0.75);

  fullToys.scale.setScalar(toyScale);
  fullToys.position.y =
    card.play === "baubles"
      ? viewHeight / 2 - size.height * 0.47 * toyScale
      : -viewHeight * 0.2;

  let distance = 5;

  yield* Effect.addFinalizer(() =>
    Effect.sync(() => {
      void renderer.setAnimationLoop(null);
      timeline.kill();
      particles?.dispose();
      toys?.dispose();
      sheet?.dispose();
      environment.dispose();
      stage.dispose();
      void renderer.dispose();
    }),
  );

  /** Sizes the drawing to `width` by `height` CSS pixels, keeping `framing` in view. */
  const fit = (
    width: number,
    height: number,
    framing: Framing = wholeCard(size),
    pixelRatio = Math.min(devicePixelRatio, 2),
  ) => {
    const slope = Math.tan((camera.fov * Math.PI) / 360);

    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    distance = Math.max(
      framing.height / 2 / slope,
      framing.width / 2 / (slope * camera.aspect),
    );
    camera.updateProjectionMatrix();
    sheet?.fit(width, height, pixelRatio);
  };

  /**
   * Moves the card on into its full view, by how far the timeline has it:
   * the card comes towards the camera as the full view fades in over it,
   * and it's gone, envelope and all, once that's all there is.
   */
  const grow = () => {
    if (sheet === undefined) return;

    const { progress } = full;
    const there = progress >= 1;

    // The toys move to the full view once it's mostly in, and back
    if (toys !== undefined) {
      const home = progress >= 0.6 ? fullToys : stage.cover;

      if (toys.group.parent !== home) home.add(toys.group);
    }

    stage.card.position.z = progress * progress * distance * 0.55;
    stage.turn.visible = !there;
    stage.envelope.visible = !there;
    sheet.show(Math.min(Math.max((progress - 0.15) / 0.6, 0), 1));
  };

  /**
   * Draws a frame at `seconds` since the card was shown, with the particles
   * moved on by `step` seconds since the last one.
   */
  const draw = (seconds: number, step: number) => {
    // The camera drifts a little, so the paper and foil catch the light as
    // they would in a hand; the whole scene moves together, so nothing clips
    camera.position.set(
      Math.sin((seconds * 1000) / 1900) * distance * 0.05,
      Math.cos((seconds * 1000) / 2700) * distance * 0.025,
      distance,
    );
    camera.lookAt(0, 0, 0);
    grow();
    toys?.tick(seconds);

    if (particles !== undefined) {
      particles.tick(step);
      void renderer.compute(particles.step);
    }

    renderer.render(stage.scene, camera);
  };

  /** Builds every shader before the first frame, so none is drawn half made. */
  const ready = Effect.promise(() =>
    renderer.compileAsync(stage.scene, camera),
  );

  /**
   * Holds every video on the frame `seconds` in, the background's too, so an
   * export draws the same card each time, however fast the device decodes.
   */
  const holdVideos = (seconds: number) =>
    Effect.promise(async () => {
      const moving = backdrop !== undefined && "video" in backdrop;

      await Promise.all(
        stage.videos.map(async (map) => {
          await holdVideo(map.image, seconds);
          map.needsUpdate = true;
        }),
      );

      if (sheet?.videoMap !== undefined) sheet.videoMap.needsUpdate = true;

      if (moving) await holdVideo(backdrop.video, seconds);
    });

  /** What's under a point on the drawing, from -1 to 1 across and up. */
  const pick = (across: number, up: number) => {
    if (toys === undefined) return undefined;

    camera.updateMatrixWorld();
    ray.setFromCamera(new Vector2(across, up), camera);

    return toys.hit(ray);
  };

  /** Where the music box's handle turns about, from -1 to 1 across and up. */
  const crankOnScreen = () => {
    const point = toys?.centre().project(camera);

    return point === undefined ? undefined : { across: point.x, up: point.y };
  };

  /**
   * Plays the toys as if someone played the tune at its tempo, `playing`
   * seconds in, for a saved video drawn at `seconds`: each note swings the
   * next bauble, and the handle turns steadily.
   */
  const autoplay = (playing: number, seconds: number) => {
    if (toys === undefined || playing < 0) return;

    if (toys.play === "crank") {
      toys.turnTo(
        ((playing / beat / beatsPerTurn) * Math.PI * 2) % (Math.PI * 64),
      );

      return;
    }

    let at = 0;
    let struck = 0;

    for (const note of notes) {
      if (at > playing) break;

      if (note.midi !== undefined) {
        toys.strike(struck % toys.count, seconds - (playing - at));
        struck += 1;
      }

      at += note.beats * beat;
    }
  };

  const backend: "webgpu" | "webgl" =
    "isWebGPUBackend" in renderer.backend ? "webgpu" : "webgl";

  return {
    backend,
    renderer,
    stage,
    timeline,
    size,
    /** How the card opens, so a viewer knows its stages. */
    opening,
    fit,
    draw,
    ready,
    holdVideos,
    /** The picture or video behind the card, if it has one. */
    backdrop,
    /** The baubles or music box the tune is played on, if it's played by hand. */
    toys,
    pick,
    crankOnScreen,
    autoplay,
  };
});

export type CardScene = Effect.Success<ReturnType<typeof buildCardScene>>;
