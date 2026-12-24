/**
 * The demo's side of `../sound.ts`, swapped in by its build: the demo shares
 * the docs site's storage, so it keeps the choice under its own key.
 */
import { Effect } from "effect";
import type * as Sound from "../sound.ts";

const mutedKey = "cardstock-demo:muted";

export const readMuted = Effect.try(
  () => localStorage.getItem(mutedKey) === "true",
).pipe(Effect.orElseSucceed(() => false)) satisfies typeof Sound.readMuted;

export const saveMuted = ((muted: boolean) =>
  Effect.try(() => localStorage.setItem(mutedKey, String(muted))).pipe(
    Effect.ignore,
  )) satisfies typeof Sound.saveMuted;
