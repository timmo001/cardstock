/**
 * The demo's 3D card and its sounds, in a chunk of their own, so the docs home
 * page loads neither before the first press.
 */
import type { Card } from "@timmo001/cardstock-card";
import { makeCardRenderer } from "@timmo001/cardstock-card/render";
import { soundBoard } from "@timmo001/cardstock-card/sounds";
import { Effect, Exit } from "effect";
import { playCard, type PlayOptions } from "../player.ts";
import { readMuted } from "./sound.ts";

/** A renderer that always draws with WebGL 2, as the docs home page does. */
export const webGlRenderer = (canvas: HTMLCanvasElement) =>
  makeCardRenderer(canvas, { forceWebGL: true });

export const playDemo = Effect.fnUntraced(function* (
  page: HTMLElement,
  canvas: HTMLCanvasElement,
  card: Card,
  options: Pick<PlayOptions, "renderer" | "at"> = {},
) {
  const muted = yield* readMuted;

  // Sound is a bonus: a browser without Web Audio still gets the card
  const sounds = yield* soundBoard({
    tune: card.tune,
    play: card.play,
    muted,
  }).pipe(
    Effect.exit,
    Effect.map((exit) => (Exit.isSuccess(exit) ? exit.value : undefined)),
  );

  const view = yield* playCard(page, canvas, card, {
    ...options,
    images: new Map(),
    sounds,
  });

  return { view, sounds };
});
