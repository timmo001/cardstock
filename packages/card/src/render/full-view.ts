/**
 * The full view in the scene: a sheet that fills the camera's view, hung just
 * in front of it and drawn over the card, so it fades in over the card as the
 * card comes towards you. The effect's particles are drawn after it, so they
 * still fall in front. It's painted with `paintFullView` at the size it's
 * drawn; a video shows wherever the painting leaves room for it, as it does
 * on the paper.
 */
import { mix, texture, uniform, uv } from "three/tsl";
import {
  CanvasTexture,
  Mesh,
  MeshBasicNodeMaterial,
  type PerspectiveCamera,
  PlaneGeometry,
  type Raycaster,
  SRGBColorSpace,
  Vector2,
  VideoTexture,
} from "three/webgpu";
import type { Build } from "../designs/define.ts";
import { measureWords, paintFullView } from "../designs/full.ts";
import { leadPicture, placedVideo } from "../designs/paint.ts";

/** How far in front of the camera the sheet hangs. */
const depth = 0.5;

/** The longest side the sheet is painted at, in pixels. */
const largest = 2560;

/** A texture on a new canvas, since a texture keeps the size it's made at. */
const fresh = (width: number, height: number) => {
  const map = new CanvasTexture(new OffscreenCanvas(width, height));

  map.colorSpace = SRGBColorSpace;

  return map;
};

/** Room kept clear under a popover for the hint and buttons, in CSS pixels. */
const footRoom = 120;

/** How far a popover keeps from the view's edges, in CSS pixels. */
const margin = 24;

/** How many lines a note's message takes before its words are set smaller. */
const noteLines = 16;

/** A canvas only for measuring words, never drawn. */
const measuring = new OffscreenCanvas(1, 1).getContext("2d");

/**
 * Where a popover's note sits on a `width` by `height` view, in the same
 * units, its middle from the view's middle: low down, out of the scene's
 * way, across a phone and on the right of a wider screen. Its words stay
 * one easy size, and it grows upwards as tall as they need; only a message
 * too long for the whole view is set smaller.
 */
const panelFor = (width: number, height: number, build: Build) => {
  const wide = Math.min(width - margin * 2, 480);

  const words =
    measuring === null
      ? undefined
      : measureWords(measuring, build, wide, wide * 0.9, noteLines);

  const room = height - footRoom - margin * 2;
  const needs = words === undefined ? wide * 0.78 : words.blockHeight / 0.82;
  const tall = Math.min(Math.max(needs, wide * 0.45), room);
  const roomy = width >= 760;

  return {
    wide,
    tall,
    x: roomy ? width / 2 - margin - wide / 2 : 0,
    y: -(height / 2 - footRoom - tall / 2),
  };
};

/** How solid a popover's paper is, so the scene shows through it a little. */
const popoverBacking = 0.9;

/**
 * The full view, filling the screen, or as a `popover`: a small note low in
 * the view, its paper see-through, which rises a little as it comes in, as a
 * pop-up book's message does, so the book stays in sight.
 */
export const buildFullView = (
  camera: PerspectiveCamera,
  build: Build,
  popover = false,
) => {
  let colourMap = fresh(2, 2);

  const painted = texture(colourMap);
  const fade = uniform(0);
  const videoScale = uniform(new Vector2(1, 1));
  const videoOffset = uniform(new Vector2(0, 0));
  const picture = leadPicture(build);

  const videoMap =
    picture !== undefined && "video" in picture
      ? new VideoTexture(picture.video)
      : undefined;

  const material = new MeshBasicNodeMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });

  material.toneMapped = false;

  if (videoMap === undefined) {
    material.colorNode = painted.rgb;
    material.opacityNode = painted.a.mul(fade);
  } else {
    videoMap.colorSpace = SRGBColorSpace;

    const frame = texture(videoMap, uv().mul(videoScale).add(videoOffset));

    material.colorNode = mix(frame.rgb, painted.rgb, painted.a);
    material.opacityNode = fade;
  }

  const geometry = new PlaneGeometry(1, 1);
  const sheet = new Mesh(geometry, material);

  sheet.visible = false;
  // A popover goes over everything in the scene, a globe's glass included
  sheet.renderOrder = popover ? 5 : 1;
  sheet.position.set(0, 0, -depth);
  camera.add(sheet);

  /** Paints it for a `width` by `height` CSS pixel view, and sizes it to fill it. */
  let tall = 1;

  /** Where the popover rests, in the camera's units. */
  let rest = { x: 0, y: 0 };

  const fit = (width: number, height: number, pixelRatio: number) => {
    const panel = popover
      ? panelFor(width, height, build)
      : { wide: width, tall: height, x: 0, y: 0 };

    const scale = Math.min(
      pixelRatio,
      largest / Math.max(panel.wide * pixelRatio, panel.tall * pixelRatio, 1),
    );

    const next = fresh(
      Math.max(Math.round(panel.wide * scale), 2),
      Math.max(Math.round(panel.tall * scale), 2),
    );

    const canvas = next.image;
    const paint = canvas.getContext("2d");

    if (paint === null) return;

    // A popover's corners are rounded off, clear to the scene behind
    if (popover) {
      paint.beginPath();
      paint.roundRect(0, 0, canvas.width, canvas.height, 16 * scale);
      paint.clip();
    }

    // A note's words are sized from its width, so they stay easy to read
    paintFullView(
      paint,
      build,
      canvas.width,
      canvas.height,
      popover
        ? {
            backing: popoverBacking,
            unit: canvas.width * 0.9,
            lines: noteLines,
          }
        : {},
    );
    colourMap.dispose();
    colourMap = next;
    painted.value = next;

    const placed = placedVideo(canvas);

    if (placed !== undefined) {
      videoScale.value.set(placed.scale[0], placed.scale[1]);
      videoOffset.value.set(placed.offset[0], placed.offset[1]);
    }

    tall = 2 * depth * Math.tan((camera.fov * Math.PI) / 360);

    sheet.scale.set(
      tall * (panel.wide / height),
      tall * (panel.tall / height),
      1,
    );
    rest = { x: tall * (panel.x / height), y: tall * (panel.y / height) };
    sheet.position.x = rest.x;
  };

  /** Shows it `amount` of the way in, from 0 (hidden) to 1. */
  const show = (amount: number) => {
    fade.value = amount;
    sheet.visible = amount > 0;

    // A popover rises into place as it fades in
    if (popover) sheet.position.y = rest.y - (1 - amount) * tall * 0.06;
  };

  const dispose = () => {
    camera.remove(sheet);
    geometry.dispose();
    material.dispose();
    colourMap.dispose();
    videoMap?.dispose();
  };

  /** Whether a ray through a press meets it while it shows. */
  const hit = (ray: Raycaster) =>
    sheet.visible && ray.intersectObject(sheet, false).length > 0;

  return { fit, show, hit, videoMap, dispose };
};
