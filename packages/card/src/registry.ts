/**
 * Every design and effect a card can name. The schema's `DesignId` and
 * `EffectId` are built from these lists, so a card can only name one that
 * exists. The renderer adds each one's drawing code under `designs/` and
 * `effects/`, keyed by the same ids.
 */
export const designIds = [
  "christmas",
  "birthday",
  "anniversary",
  "any",
] as const;

export type DesignIdValue = (typeof designIds)[number];

/**
 * Each design's colourways, the first its own. A card names one with
 * `palette`, or takes the first without it.
 */
export const paletteIds = {
  christmas: ["green", "red", "midnight"],
  birthday: ["cream", "blush", "midnight"],
  anniversary: ["blush", "sage", "navy"],
  any: ["white", "kraft", "sky", "ink"],
} as const satisfies {
  readonly [Id in DesignIdValue]: readonly [string, ...string[]];
};

export type PaletteIdValue<Id extends DesignIdValue = DesignIdValue> =
  (typeof paletteIds)[Id][number];

/** The card's size, the first the one a card without `size` takes. */
export const cardSizes = ["portrait", "landscape", "square", "tall"] as const;

export type CardSizeValue = (typeof cardSizes)[number];

/**
 * How a card opens, the first the one a card without `opening` takes: as a
 * card from its envelope; as a card that then grows into a full view of its
 * message; straight from the envelope into the full view, as a letter; as
 * the full view from the start, with no card at all; or as a pop-up book,
 * the card laid open on the table with its pop-up scene standing across the
 * spread, and the message after it.
 */
export const openings = ["card", "grow", "letter", "page", "pop-up"] as const;

export type OpeningValue = (typeof openings)[number];

/** `none` is a card without particles, such as one for a sad occasion. */
export const effectIds = [
  "none",
  "snow",
  "confetti",
  "hearts",
  "sparkle",
] as const;

export type EffectIdValue = (typeof effectIds)[number];

/**
 * What a card's tune is played on, each built from plain Web Audio with no
 * samples: struck and plucked ones that ring and fade, and the choir and
 * chiptune, which hold each note for as long as it lasts.
 */
export const instrumentIds = [
  "music-box",
  "celesta",
  "handbells",
  "glockenspiel",
  "marimba",
  "kalimba",
  "toy-piano",
  "harp",
  "choir",
  "chiptune",
] as const;

export type InstrumentIdValue = (typeof instrumentIds)[number];

/**
 * How someone plays a card's tune themselves, on its inside cover: by
 * tapping baubles, each the next note, or by turning a music box's handle,
 * the tune going at the speed it turns.
 */
export const playIds = ["baubles", "crank"] as const;

export type PlayIdValue = (typeof playIds)[number];

/**
 * Pop-up scenes: paper cut-outs in layers that stand up from the fold as the
 * card opens, or rise at the foot of a full view.
 */
export const popUpIds = [
  "tree",
  "village",
  "house",
  "cake",
  "arch",
  "heart",
] as const;

export type PopUpIdValue = (typeof popUpIds)[number];

/**
 * 3D scenes, modelled rather than cut from paper, that sit on the open card
 * as it lies on the table, as a pop-up book's scene does: a snow globe with a
 * village inside.
 */
export const sceneIds = ["globe"] as const;

export type SceneIdValue = (typeof sceneIds)[number];
