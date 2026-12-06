/**
 * The card in 3D, as its own entry so only the app and the exports load
 * three.js: `mountCard` with its stages, a renderer to share between the
 * cards drawn one after another on a canvas, and the designs and effects it
 * draws with.
 */
export * from "../designs/index.ts";

export * from "../effects/index.ts";

export {
  type CardView,
  type MountOptions,
  mountCard,
  type PlayEvent,
  RenderError,
  type StageDirection,
} from "./mount.ts";

export {
  type CardStage,
  nextStage,
  stages,
  stagesFor,
  stagesOf,
} from "./timeline.ts";

export { type CardRenderer, makeCardRenderer } from "./scene.ts";

export { loadVideo } from "./video.ts";

export { backdropOf, showBackdrop } from "./backdrop.ts";
