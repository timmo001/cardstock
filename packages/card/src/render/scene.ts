/**
 * A card's scene, ready to draw: its faces painted with its design, the
 * paper and envelope, the light, its effect's particles and a camera, on
 * three's WebGPURenderer, which falls back to WebGL 2 by itself, and is
 * told to use it on a GPU whose WebGPU drawing is known to be broken. The live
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
import { particlesFor } from "@timmo001/particles";
import {
  effects,
  particleBox,
  particleFarOpacity,
  particleScale,
} from "../effects/index.ts";
import { type Card, hasCracker, openingOf } from "../schema.ts";
import { type Dimensions, dimensionsOf } from "../size.ts";
import { backdropOf } from "./backdrop.ts";
import { roomLight } from "./environment.ts";
import { loadCardFonts } from "./fonts.ts";
import { buildFullView } from "./full-view.ts";
import { buildStage, envelopeFor, flapDepth, thickness } from "./stage.ts";
import {
  buildTimeline,
  cracking,
  envelopeRest,
  type FullView,
  openAngle,
} from "./timeline.ts";
import { buildPopUp } from "./pop-up.ts";
import { buildPopUpBook, paintGround } from "./pop-up-book.ts";
import type { DesignIdValue, PopUpIdValue } from "../registry.ts";
import { beatsPerTurn, buildToys, type ToyHit } from "./toys.ts";
import { holdVideo } from "./video.ts";
import { loadWorld } from "./world.ts";
import { buildCracker } from "./cracker.ts";
import { frostPane } from "./frost.ts";
import { buildLight } from "./light.ts";
import { buildParcel } from "./parcel.ts";
import { jokeOf } from "../jokes.ts";
import { readNotes } from "../tunes/notes.ts";

/**
 * How long after a world's card starts to open it's dived all the way in, in
 * seconds: the cover's turn and the dive, as the timeline has them.
 */
const worldArrives = 4.4;

/**
 * What a press on the drawing found that plays or comes to life: a toy, or
 * the pop-up, and which of a pop-up book's pieces.
 */
export type Picked =
  | ToyHit
  | { readonly toy: "popUp" }
  | { readonly toy: "popUp"; readonly piece: number };

/** The pop-up book a card without its own `popUp` opens into, by design. */
const bookFor = {
  christmas: "village",
  birthday: "cake",
  anniversary: "heart",
  any: "house",
} as const satisfies { readonly [Id in DesignIdValue]: PopUpIdValue };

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
  /**
   * Whether the envelope wears a paper band with the card's day on it, as a
   * card for a day does until then.
   */
  readonly wrapped?: boolean;
  /**
   * A renderer on the canvas that outlives the card, from
   * `makeCardRenderer`, such as an editor's preview repainting the card as
   * it changes; without one, the card makes its own and lets it go with it.
   */
  readonly renderer?: CardRenderer | undefined;
}

/** A renderer cards draw with, one at a time. */
export type CardRenderer = WebGPURenderer;

/** The room's light, made once for each renderer, as it's the same for every card. */
const rooms = new WeakMap<WebGPURenderer, ReturnType<typeof roomLight>>();

const roomFor = (renderer: WebGPURenderer) => {
  const known = rooms.get(renderer);

  if (known !== undefined) return known;

  const made = roomLight(renderer);

  rooms.set(renderer, made);

  return made;
};

/**
 * Lets the page draw and answer input before going on, between parts of a
 * card that each take a while to build, so none holds it up for long.
 */
const yieldToPage = Effect.promise(
  () =>
    new Promise<void>((resolve) => {
      setTimeout(resolve, 0);
    }),
);

/**
 * Which card is drawing on each renderer, so a card that goes stops its own
 * drawing, and not that of the card that took its place.
 */
const drawing = new WeakMap<WebGPURenderer, object>();

/** What the camera keeps in view, in the scene's units. */
export interface Framing {
  readonly width: number;
  readonly height: number;
}

/** How large a cracker lies beside the envelope; at 1 it's 2 long. */
const crackerScale = 0.8;

/** Smooth in and out, from 0 to 1. */
const smoothly = (amount: number) => {
  const clamped = Math.min(Math.max(amount, 0), 1);

  return clamped * clamped * (3 - 2 * clamped);
};

/**
 * GPUs whose WebGPU drawing comes out garbled on Linux, as sheared blocks at
 * most canvas sizes, while WebGL 2 draws them right: Intel's Xe3 (Panther
 * Lake) under Mesa, as of Chrome 158. A bare three.js scene shows it too, so
 * it's the driver's or the browser's; take an entry out once it's fixed.
 */
const garbledWebGpu = [{ vendor: "intel", architecture: "xe-3lpg" }] as const;

let shunning: Promise<boolean> | undefined;

/**
 * Whether this device should draw with WebGL 2 though it has WebGPU, asked
 * once: one of the GPUs above, or Linux with two GPUs, such as a laptop's Intel
 * and NVIDIA. There Chromium makes a WebGPU canvas's memory on one and draws
 * with the other, so the device is lost at the first frame and the canvas stays
 * white, as of Chrome 159 (https://issues.chromium.org/issues/549860943).
 * It's asked first as each loss counts against the page: after a few, Chromium
 * blocks WebGL there too for a while.
 */
const shunsWebGpu = Effect.promise(() => {
  shunning ??= (async () => {
    const { gpu } = navigator;

    const linux =
      navigator.userAgent.includes("Linux") &&
      !navigator.userAgent.includes("Android");

    if (!linux || gpu === undefined) return false;

    // With one GPU, both are the same one
    const adapters = await Promise.all(
      (["low-power", "high-performance"] as const).map((powerPreference) =>
        gpu.requestAdapter({ powerPreference }).catch(() => null),
      ),
    );

    const infos = adapters.flatMap((adapter) =>
      adapter === null ? [] : [adapter.info],
    );

    const kinds = new Set(
      infos.map((info) => `${info.vendor} ${info.architecture}`),
    );

    return (
      kinds.size > 1 ||
      infos.some((info) =>
        garbledWebGpu.some(
          (garbled) =>
            info.vendor === garbled.vendor &&
            info.architecture === garbled.architecture,
        ),
      )
    );
  })();

  return shunning;
});

/**
 * Lets go of `canvas`'s WebGL context at once, rather than whenever it's
 * collected. A canvas drawn with WebGPU has none to give back.
 */
const releaseContext = (canvas: HTMLCanvasElement) => {
  canvas
    .getContext("webgl2")
    ?.getExtension("WEBGL_lose_context")
    ?.loseContext();
};

/** The most pixels a drawing is rendered at, so a big screen stays smooth. */
const pixelBudget = 9_000_000;

/**
 * How many drawn pixels to a CSS pixel for a drawing `width` by `height`:
 * half as many again as the screen has, and at least two, so the card's long,
 * nearly level edges don't step on a screen near 1x even with multisampling;
 * at most three, and within the budget.
 */
const drawingRatio = (width: number, height: number) => {
  const wanted = Math.min(Math.max(devicePixelRatio * 1.5, 2), 3);
  const fits = Math.sqrt(pixelBudget / Math.max(width * height, 1));

  return Math.max(Math.min(wanted, fits), 1);
};

/** The room `wholeCard` leaves round the open card, across and down. */
export const roomRound = 0.5;

/** The open card, with room around it: 2.5 by 1.9 for the portrait card. */
export const wholeCard = (size: Dimensions): Framing => ({
  width: size.width * 2 + roomRound,
  height: size.height + roomRound,
});

/** The closed card alone, filling the frame, for a still of its front. */
export const frontOnly = (size: Dimensions): Framing => ({
  width: size.width * 1.12,
  height: size.height * 1.12,
});

/**
 * A renderer on `canvas`, ready to draw cards one at a time, released with
 * its scope. Drawing each new card on the same one keeps its light and its
 * built shaders, so a repaint is quick.
 */
export const makeCardRenderer = Effect.fnUntraced(function* (
  canvas: HTMLCanvasElement,
  options: Pick<SceneOptions, "forceWebGL"> = {},
) {
  const forceWebGL = options.forceWebGL === true || (yield* shunsWebGpu);

  const renderer = new WebGPURenderer({
    canvas,
    antialias: true,
    alpha: true,
    forceWebGL,
  });

  // The renderer goes with the scope, even when it fails to start, and takes
  // its WebGL context with it: three only lets go of a context on a canvas
  // it made itself, so they'd pile up until the browser dropped the oldest
  yield* Effect.addFinalizer(() =>
    Effect.sync(() => {
      rooms.get(renderer)?.dispose();
      rooms.delete(renderer);
      void renderer
        .dispose()
        .catch(() => undefined)
        .then(() => {
          releaseContext(canvas);
        });
    }),
  );

  yield* Effect.tryPromise({
    try: () => renderer.init(),
    catch: (cause) =>
      new RenderError({ reason: `No GPU to draw with: ${String(cause)}` }),
  });

  renderer.toneMapping = NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = VSMShadowMap;

  // The room's light is the slowest part of a first card to build, and the
  // same for every card, so it's built here, in a task of its own, rather
  // than in the same breath as the card
  yield* yieldToPage;
  roomFor(renderer);
  yield* yieldToPage;

  return renderer;
});

export const buildCardScene = Effect.fnUntraced(function* (
  canvas: HTMLCanvasElement,
  card: Card,
  options: SceneOptions = {},
) {
  const design = designs[card.design];
  const size = dimensionsOf(card);
  const backdrop = backdropOf(card, options.images);

  yield* loadCardFonts(card);

  const faces = blankFaces(size);
  const colours = coloursOf(card);
  const build = buildFor(card, options.images);
  const opening = openingOf(card);

  design.build(faces, build);

  // A pop-up book's inside pages are the ground its scene stands on, and its
  // message comes after it, in the full view
  const bookKind =
    card.scene === "globe" ? "globe" : (card.popUp ?? bookFor[card.design]);

  const look = {
    colours,
    paper: design.paper,
    wintry:
      bookKind === "village" ||
      bookKind === "tree" ||
      bookKind === "globe" ||
      card.design === "christmas",
  };

  if (opening === "pop-up") {
    paintGround(faces.insideLeft, faces.insideRight, look, bookKind);
  }

  // The paint's done; the scene is built in a task of its own
  yield* yieldToPage;

  // A renderer of its own, gone with the scene, unless it's drawn on one
  // that outlives it
  const renderer =
    options.renderer ?? (yield* makeCardRenderer(canvas, options));

  const stage = buildStage(
    design,
    colours,
    faces,
    size,
    card.on,
    options.wrapped === true,
  );

  const environment = roomFor(renderer);

  // Frost over the front, lying on the cover so it opens with it
  const frost = card.frost === true ? frostPane(size) : undefined;

  if (frost !== undefined) {
    frost.position(thickness);
    stage.cover.add(frost.mesh);
  }

  // Bulbs or candles round the card, dark till the envelope's opened
  const light =
    card.light === undefined ? undefined : buildLight(card.light, size);

  if (light !== undefined) stage.scene.add(light.group);

  // The envelope wrapped as a parcel, a layer a line, over everything on it
  const parcel =
    card.parcel === undefined || opening === "page"
      ? undefined
      : buildParcel(card.parcel, colours, design.paper, {
          ...envelopeFor(size),
          depth: flapDepth.closed + 0.014,
        });

  if (parcel !== undefined) stage.envelope.add(parcel.group);

  stage.scene.environment = environment.texture;
  stage.scene.environmentIntensity = 0.75;

  // The baubles or music box a tune is played on, on the cover's inside
  const toys =
    card.play === undefined || card.tune === undefined
      ? undefined
      : buildToys(card.play, colours, design.paper, size);

  if (toys !== undefined) stage.cover.add(toys.group);

  // On a card shown as its full view, they hang in front of it instead,
  // turned to face you as they would on the open cover, and scaled from the
  // card's height to the view's
  const fullToys = new Group();
  const toyDepth = 0.45;

  fullToys.position.set(0, 0, -toyDepth);
  fullToys.rotation.y = Math.PI;

  // A pop-up scene stands on the fold, its foot low on the pages, rising as
  // the cover opens; on a full view it rises at the foot of the view instead
  const popUp =
    card.popUp === undefined || opening === "pop-up" || opening === "world"
      ? undefined
      : buildPopUp(card.popUp, colours, design.paper, size, card.hidden);

  // A pop-up book stands across the whole spread, from the spine, sized
  // from the portrait card's
  const book =
    opening === "pop-up"
      ? buildPopUpBook(bookKind, look, Math.min(size.width, size.height / 1.4))
      : undefined;

  if (book !== undefined) {
    book.group.position.set(-size.width / 2, 0, thickness / 2 + 0.001);
    stage.card.add(book.group);
  }

  const fold = new Group();

  fold.position.set(
    -size.width / 2,
    -size.height * 0.47,
    thickness / 2 + 0.002,
  );
  stage.card.add(fold);

  if (popUp !== undefined) fold.add(popUp.group);

  const notes = card.tune === undefined ? [] : readNotes(card.tune.notes);
  const beat = card.tune === undefined ? 0.5 : 60 / card.tune.tempo;
  const ray = new Raycaster();

  const effect = effects[card.effect];

  const particles =
    effect === undefined
      ? undefined
      : particlesFor(effect, {
          box: particleBox,
          scale: particleScale,
          farOpacity: particleFarOpacity,
        });

  if (particles !== undefined) {
    // Drawn after the full view, so it falls in front of that too
    particles.sprite.renderOrder = 2;
    stage.scene.add(particles.sprite);
  }

  const camera = new PerspectiveCamera(30, 1, 0.1, 50);
  const full: FullView = { progress: 0 };
  const dive: FullView = { progress: 0 };
  const crack: FullView = { progress: 0 };
  const fall: FullView = { progress: 0 };

  // Holds the envelope, to take it on past a view the timeline's drop doesn't
  // clear; the flap stands above it once open
  const beyond = new Group();
  const { height: envelopeHeight, flap: flapHeight } = envelopeFor(size);
  const envelopeTop = envelopeHeight / 2 + flapHeight;

  beyond.add(stage.envelope);
  stage.scene.add(beyond);

  const withCracker = hasCracker(card);

  const timeline = buildTimeline(
    { ...stage, full, dive, crack, fall },
    size,
    opening,
    withCracker,
  );

  // A cracker lying beside the envelope, pulled before it's opened
  const cracker = withCracker
    ? buildCracker(
        colours,
        design.paper,
        jokeOf(card),
        build.fonts.hand,
        cracking,
      )
    : undefined;

  /**
   * Where the envelope and the cracker beside it sit together, across: the
   * whole width they take and its middle, which the view frames until the
   * pull.
   */
  const together = (() => {
    const half = envelopeFor(size).width / 2;
    const reach = crackerScale * 1.05;
    const middle = half + 0.18 + reach;

    return {
      middle,
      width: half + middle + reach,
      centre: (middle + reach - half) / 2,
    };
  })();

  if (cracker !== undefined) {
    cracker.group.scale.setScalar(crackerScale);
    cracker.group.position.set(together.middle, -0.1, 0.15);
    stage.scene.add(cracker.group);
  }

  // A world the card opens into, its own scene loaded from its model
  const world =
    opening === "world"
      ? yield* loadWorld(colours, environment.texture)
      : undefined;

  // A pop-up book's or a world's message is a note over it, so it stays in
  // sight round it
  const sheet =
    opening === "card"
      ? undefined
      : buildFullView(
          camera,
          build,
          opening === "pop-up" || opening === "world",
        );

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

  // The pop-up's layers rise from the foot of the full view, under the words
  const fullPop = new Group();

  camera.add(fullPop);
  fullPop.position.set(0, -viewHeight / 2, -toyDepth - 0.02);
  fullPop.scale.setScalar((viewHeight * 0.4) / (size.height * 0.44));

  let distance = 5;

  /** This card, as the one drawing on its renderer. */
  const drawer = {};

  yield* Effect.addFinalizer(() =>
    Effect.sync(() => {
      if (drawing.get(renderer) === drawer) {
        drawing.delete(renderer);
        void renderer.setAnimationLoop(null);
      }

      timeline.kill();
      particles?.dispose();
      toys?.dispose();
      popUp?.dispose();
      book?.dispose();
      world?.dispose();
      cracker?.dispose();
      sheet?.dispose();
      frost?.dispose();
      light?.dispose();
      parcel?.dispose();
      stage.dispose();
    }),
  );

  /** Sizes the drawing to `width` by `height` CSS pixels, keeping `framing` in view. */
  const fit = (
    width: number,
    height: number,
    framing: Framing = wholeCard(size),
    pixelRatio = drawingRatio(width, height),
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
    world?.fit(width / height);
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

    // The toys move to the full view once it's mostly in, and back; on a
    // pop-up book, whose cover is its ground, they're only on the full view
    if (toys !== undefined) {
      const home = progress >= 0.6 ? fullToys : stage.cover;

      if (toys.group.parent !== home) home.add(toys.group);

      toys.group.visible = book === undefined || progress >= 0.6;
    }

    // The message comes over the book where it lies, or the world
    if (book !== undefined || world !== undefined) {
      sheet.show(progress);

      return;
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
  /** When the first frame was drawn, for a full view that's there from the start. */
  let firstFrame: number | undefined;

  /** Whether a saved video has tapped the pop-up yet. */
  let autoTapped = false;

  /**
   * Stands the pop-up up: on the fold, as far as the cover has opened, the
   * rise starting once the cover's well clear; or on the full view, as it
   * comes in, or over the first moments of a card that's only a full view.
   */
  const raise = (seconds: number) => {
    // A pop-up book stands up as its cover opens past halfway
    book?.rise((stage.hinge.rotation.y / -Math.PI - 0.35) / 0.65);

    if (popUp === undefined) return;

    firstFrame ??= seconds;

    const onView = sheet !== undefined && full.progress >= 0.6;
    const home = onView ? fullPop : fold;

    if (popUp.group.parent !== home) home.add(popUp.group);

    if (!onView) {
      const opened = stage.hinge.rotation.y / openAngle;

      // The cover stops short of flat, leaning back towards you this much
      popUp.rise((opened - 0.4) / 0.6, Math.PI + stage.hinge.rotation.y);

      return;
    }

    popUp.rise(
      opening === "page"
        ? (seconds - firstFrame - 0.4) / 1.4
        : (full.progress - 0.6) / 0.4,
      0,
    );
  };

  const calm = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)");

  /**
   * Moves everything on to `seconds`, then draws it unless `visible` is
   * false, as for a preview scrolled out of view: it keeps time without the
   * GPU.
   */
  const draw = (seconds: number, step: number, visible = true) => {
    const quiet = calm?.matches === true;

    frost?.update(step);
    light?.tick(seconds);
    parcel?.tick(seconds);

    // The camera drifts a little, so the paper and foil catch the light as
    // they would in a hand; the whole scene moves together, so nothing clips.
    // Round a pop-up book it sways further, to show off its depth.
    const opened = book === undefined ? 0 : stage.hinge.rotation.y / -Math.PI;
    const sway = 0.05 + opened * 0.05;

    // With a cracker beside the envelope, the view stands back to take in
    // both, and comes in on the envelope once the cracker's pulled
    const aside =
      cracker === undefined ? 0 : 1 - smoothly((crack.progress - 0.3) / 0.55);

    const seen =
      2 * distance * Math.tan((camera.fov * Math.PI) / 360) * camera.aspect;

    const back = Math.max((together.width * 1.12) / seen, 1);
    const far = distance * (1 + (back - 1) * aside);
    const lookX = together.centre * aside;

    camera.position.set(
      lookX + (quiet ? 0 : Math.sin((seconds * 1000) / 1900) * far * sway),
      quiet ? 0 : Math.cos((seconds * 1000) / 2700) * far * 0.025,
      far,
    );
    camera.lookAt(lookX, 0, 0);

    // The foot of the view behind the envelope: further down on a tall, narrow
    // screen, where the camera stands back to fit the card's width
    const foot = (far + 0.1) * Math.tan((camera.fov * Math.PI) / 360);

    beyond.position.y =
      -fall.progress *
      Math.max(foot + envelopeTop + 0.15 + envelopeRest(size), 0);

    // The page behind the card steps back from a book lying on the table
    stage.backdrop.position.z = -0.22 - opened * 2;
    grow();
    raise(seconds);
    popUp?.tick(seconds);
    book?.tick(seconds);

    cracker?.set(crack.progress, seconds);

    toys?.tick(seconds);

    if (particles !== undefined) {
      particles.sprite.visible = !quiet;

      if (!quiet) {
        particles.tick(step);

        if (visible) void renderer.compute(particles.step);
      }
    }

    // Diving into a world: the open card rushes past you as the village
    // comes up from below; once it's past, only the world, the snow and the
    // note are left
    const into = dive.progress;

    if (world === undefined || into <= 0.45) {
      if (visible) renderer.render(stage.scene, camera);

      return;
    }

    stage.card.position.z = into ** 3 * distance * 1.1;
    stage.turn.visible = into < 0.98;
    stage.envelope.visible = false;
    stage.backdrop.visible = false;
    world.look(
      seconds,
      stage.turn.rotation.y,
      stage.turn.rotation.x,
      (into - 0.45) / 0.55,
    );
    world.tick(seconds);

    if (!visible) return;

    renderer.render(world.scene, world.camera);
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(stage.scene, camera);
    renderer.autoClear = true;
  };

  /**
   * Builds every shader before the first frame, so none is drawn half made,
   * the particles' too: they're worked out rather than drawn, so the scene's
   * compile leaves them, and the first frame would stop to build them.
   */
  const ready = Effect.promise(async () => {
    await renderer.compileAsync(stage.scene, camera);

    if (particles !== undefined) {
      await renderer.compileComputeAsync(particles.step);
    }

    if (world !== undefined) {
      await renderer.compileAsync(world.scene, world.camera);
    }
  });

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

  /**
   * What's under a point on the drawing, from -1 to 1 across and up: a
   * bauble, the music box's handle, or the pop-up.
   */
  const pick = (across: number, up: number): Picked | undefined => {
    camera.updateMatrixWorld();
    ray.setFromCamera(new Vector2(across, up), camera);

    const toy = toys?.group.visible === false ? undefined : toys?.hit(ray);

    if (toy !== undefined) return toy;

    // A pop-up book's pieces, or a world's, stay playable round its
    // message's note, but not through it
    if (sheet?.hit(ray) === true) return undefined;

    if (world !== undefined) {
      if (dive.progress < 1) return undefined;

      world.camera.updateMatrixWorld();
      ray.setFromCamera(new Vector2(across, up), world.camera);

      const spot = world.hit(ray);

      return spot === undefined ? undefined : { toy: "popUp", piece: spot };
    }

    const piece = book?.hit(ray);

    if (piece !== undefined) return { toy: "popUp", piece };

    return popUp?.hit(ray) === true ? { toy: "popUp" } : undefined;
  };

  /**
   * Opens a cracker's folded slip to read, or throws it away once read, if
   * a press at a point on the drawing, from -1 to 1 across and up, is on
   * it, at `seconds`.
   */
  const tapJoke = (across: number, up: number, seconds: number) => {
    if (cracker === undefined) return false;

    camera.updateMatrixWorld();
    ray.setFromCamera(new Vector2(across, up), camera);

    return cracker.tapSlip(ray, seconds);
  };

  /**
   * Where a point on the drawing, from -1 to 1 across and up, meets the
   * frost on the front, from 0 to 1 across and up, while there's frost.
   */
  const frostAt = (across: number, up: number) => {
    if (frost === undefined) return undefined;

    camera.updateMatrixWorld();
    ray.setFromCamera(new Vector2(across, up), camera);

    return frost.hit(ray);
  };

  /**
   * Brings the pop-up, or one of the book's pieces, to life, as a tap on it
   * does, and draws out the next thing hidden behind the pop-up: which, if any.
   */
  const tapPopUp = (picked: Picked, seconds: number) => {
    if ("piece" in picked) {
      book?.tap(picked.piece, seconds);
      world?.tap(picked.piece, seconds);

      return undefined;
    }

    popUp?.tap(seconds);

    return popUp?.reveal(seconds);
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
    // A saved video shows the card, not the game of unwrapping it
    if (parcel !== undefined && parcel.left() > 0) parcel.clear();

    // A saved video taps the pop-up once it's up, to show it come to life
    if (popUp !== undefined && !autoTapped && playing >= 2) {
      autoTapped = true;
      popUp.tap(seconds);
    }

    // And draws out what's hidden behind it, one every second and a half
    const hiddenCount = card.hidden?.length ?? 0;

    if (
      popUp !== undefined &&
      popUp.hiddenLeft() > 0 &&
      playing >= 2 + (hiddenCount - popUp.hiddenLeft()) * 1.5
    ) {
      popUp.reveal(seconds);
    }

    book?.autoplay(playing, seconds);
    // A world's pieces once the card's dived all the way in
    world?.autoplay(playing - worldArrives, seconds);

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

  /**
   * Draws this card on its renderer every frame with `loop`, taking over
   * from whichever card drew there before.
   */
  const play = (loop: (now: number) => void) => {
    drawing.set(renderer, drawer);

    return renderer.setAnimationLoop(loop);
  };

  return {
    backend,
    renderer,
    play,
    stage,
    timeline,
    size,
    /** How the card opens, so a viewer knows its stages. */
    opening,
    /** Whether a cracker lies beside the envelope, pulled at its own stage first. */
    withCracker,
    fit,
    draw,
    ready,
    holdVideos,
    /** The picture or video behind the card, if it has one. */
    backdrop,
    /** The baubles or music box the tune is played on, if it's played by hand. */
    toys,
    /** What a tap on the pop-up brings to life, if it has one. */
    popUpLife: popUp?.life,
    pick,
    tapJoke,
    tapPopUp,
    crankOnScreen,
    autoplay,
    /** The frost over the front, if it arrives frosted. */
    frost,
    frostAt,
    /** The bulbs or candles round the card, if it has them. */
    light,
    /** The envelope's wrapping, for pass the parcel, if it has any. */
    parcel,
    /** Draws out the next thing hidden behind the pop-up, without aiming at it. */
    revealHidden: (seconds: number) => popUp?.reveal(seconds),
    /** How many things are still hidden behind the pop-up. */
    hiddenLeft: () => popUp?.hiddenLeft() ?? 0,
  };
});

export type CardScene = Effect.Success<ReturnType<typeof buildCardScene>>;
