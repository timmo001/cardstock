/**
 * Every effect a card can name, by its id: the shared ones from
 * @timmo001/particles, or none. Typed against the registry's ids, so an id
 * without an effect doesn't compile. The shared effects are sized in screen
 * pixels, so the card scales them into its own scene units.
 */
import { effects as shared, type Effect } from "@timmo001/particles";
import type { EffectIdValue } from "../registry.ts";

/** The space the particles move through, around the open card. */
export const particleBox = { width: 4.2, height: 3, depth: 0.9 } as const;

/** Scene units, where the card is 1 wide, in a screen pixel of an effect. */
export const particleScale = 1 / 360;

/** How faint the furthest particles are, so they frame the card from behind. */
export const particleFarOpacity = 0.35;

export const effects = {
  none: undefined,
  snow: shared.snow,
  confetti: shared.confetti,
  hearts: shared.hearts,
  sparkle: shared.sparkle,
  leaves: shared.leaves,
  petals: shared.petals,
  stars: shared.stars,
  bubbles: shared.bubbles,
  fireflies: shared.fireflies,
  balloons: shared.balloons,
  embers: shared.embers,
  "shooting-stars": shared.shootingStars,
  fireworks: shared.fireworks,
} satisfies { readonly [Id in EffectIdValue]: Effect | undefined };
