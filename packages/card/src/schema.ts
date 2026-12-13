/**
 * The card format: what a card is, as data and never code. The CLI and the
 * app both decode a card through `Card`, so neither can be handed anything
 * the renderer doesn't know. Every picture, video and track loads from a web
 * address, and the back's credits come from each file's source, so they
 * can't be left off.
 */
import { Effect, Match, Schema } from "effect";
import * as Base64Url from "effect/encoding/Base64Url";
import {
  artIds,
  cardSizes,
  designIds,
  effectIds,
  hiddenIds,
  instrumentIds,
  lightIds,
  openings,
  paletteIds,
  playIds,
  popUpIds,
  sceneIds,
  worldIds,
} from "./registry.ts";

/** A random id: 16 bytes in base64url, as `randomId` makes. */
const idPattern = /^[\w-]{22}$/u;

export const CardId = Schema.String.check(Schema.isPattern(idPattern)).pipe(
  Schema.brand("CardId"),
);

export type CardId = typeof CardId.Type;

export const MediaId = Schema.String.check(Schema.isPattern(idPattern)).pipe(
  Schema.brand("MediaId"),
);

export type MediaId = typeof MediaId.Type;

export const DesignId = Schema.Literals(designIds);

export type DesignId = typeof DesignId.Type;

export const EffectId = Schema.Literals(effectIds);

export type EffectId = typeof EffectId.Type;

export const CardSize = Schema.Literals(cardSizes);

export type CardSize = typeof CardSize.Type;

export const Opening = Schema.Literals(openings);

export type Opening = typeof Opening.Type;

/**
 * A day as `YYYY-MM-DD`, such as `2026-12-25`, and one the calendar has: not
 * a 31st of February, which would land in March.
 */
export const CalendarDay = Schema.String.check(
  Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/u),
  Schema.makeFilter((day) => {
    const [year = 0, month = 0, date = 0] = day.split("-").map(Number);
    const read = new Date(Date.UTC(year, month - 1, date));

    return read.getUTCFullYear() === year &&
      read.getUTCMonth() === month - 1 &&
      read.getUTCDate() === date
      ? undefined
      : `${day} isn't a day on the calendar`;
  }),
);

const HttpsUrl = Schema.String.check(Schema.isPattern(/^https:\/\/\S+$/u));

/**
 * A picture, video or track loaded from its own public web address. Every
 * file a card shows loads from the web, so nothing is stored beside the card
 * and the whole card travels in its link.
 */
export const WebSource = Schema.TaggedStruct("Web", { url: HttpsUrl });

// A photo an older card took from Unsplash, which Unsplash's rules have
// loaded from Unsplash, so it's a web address too, with its credit
export const UnsplashSource = Schema.TaggedStruct("Unsplash", {
  url: HttpsUrl,
  photographer: Schema.String,
  profileUrl: HttpsUrl,
  downloadLocation: HttpsUrl,
});

/** Where a picture or a track loads from. */
export const MediaSource = Schema.Union([WebSource, UnsplashSource]);

export type MediaSource = typeof MediaSource.Type;

export const Media = Schema.Struct({
  id: MediaId,
  /** A video shows where a picture would, looping, as a moving picture. */
  kind: Schema.Literals(["image", "video", "audio"]),
  /** The file's MIME type, such as `image/webp`, `video/mp4` or `audio/ogg`. */
  type: Schema.String.check(
    Schema.isPattern(/^(?:image|video|audio)\/[\w.+-]+$/u),
  ),
  source: MediaSource,
});

export interface Media extends Schema.Schema.Type<typeof Media> {}

/**
 * Where the front's picture sits: in the design's frame, filling the front
 * edge to edge with the title over it, or washed into the paper behind the
 * design and its title.
 */
export const PictureFit = Schema.Literals(["frame", "fill", "behind"]);

export type PictureFit = typeof PictureFit.Type;

/**
 * The page a picture is on: the front, the inside left (the inside of the
 * front cover) or the inside right (the page with the message).
 */
export const PicturePage = Schema.Literals(["front", "left", "right"]);

export type PicturePage = typeof PicturePage.Type;

/**
 * One picture or video on a page, laid over the ones before it. `fill` covers
 * the page edge to edge, `frame` sets it in a box (boxes on one page share
 * the room) and `behind` washes it pale into the paper, under the words.
 */
export const Layer = Schema.Struct({
  image: MediaId,
  on: PicturePage,
  /** How it sits; `frame` without it. */
  fit: Schema.optionalKey(PictureFit),
});

export interface Layer extends Schema.Schema.Type<typeof Layer> {}

export const InstrumentId = Schema.Literals(instrumentIds);

export type InstrumentId = typeof InstrumentId.Type;

/** A length in beats after a colon, such as `:2` or `:.5`; one beat without it. */
const beats = String.raw`(?::\d*\.?\d+)?`;

/** A pitch and its octave, such as `E5`, `F#4` or `Bb3`, or `-` for a rest. */
const noteToken = String.raw`(?:[A-G](?:#|b)?[1-7]|-)${beats}`;

/** A chord's root and kind, such as `C`, `Am`, `G7`, `Fmaj7` or `Bdim`, or `-`. */
const chordToken = String.raw`(?:[A-G](?:#|b)?(?:maj7|m7|m|7|dim|sus2|sus4)?|-)${beats}`;

const tokens = (token: string) => new RegExp(`^${token}(?: ${token})*$`, "u");

/**
 * A tune the app plays itself, from notes in the card rather than a file, so
 * it travels in the link. `notes` is the melody as space-separated tokens,
 * each a pitch or a rest with an optional length in beats, and `chords`, if
 * it has them, plays softly under it on the same instrument.
 */
export const Tune = Schema.Struct({
  /** What it's called, such as an imported tune's title. */
  name: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(80))),
  instrument: InstrumentId,
  /** Beats a minute. */
  tempo: Schema.Int.check(Schema.isBetween({ minimum: 30, maximum: 260 })),
  notes: Schema.String.check(
    Schema.isPattern(tokens(noteToken)),
    Schema.isMaxLength(1600),
  ),
  chords: Schema.optionalKey(
    Schema.String.check(
      Schema.isPattern(tokens(chordToken)),
      Schema.isMaxLength(800),
    ),
  ),
  /**
   * Whether its timing is the sender's own, tapped in by hand, rather than as
   * written. Its notes' lengths already hold that timing.
   */
  hand: Schema.optionalKey(Schema.Boolean),
});

export interface Tune extends Schema.Schema.Type<typeof Tune> {}

/**
 * The sender's signature, or a small doodle, in their own hand: strokes as
 * `ink.ts` packs them, drawn where the card's signed off, in its pen or in foil.
 */
export const Ink = Schema.Struct({
  strokes: Schema.Array(
    Schema.String.check(
      Schema.isPattern(/^[A-Za-z0-9_-]{2,}$/u),
      Schema.isMaxLength(1100),
    ),
  ).check(Schema.isMinLength(1), Schema.isMaxLength(80)),
  /** Whether it's laid in foil, rather than the design's pen. */
  foil: Schema.optionalKey(Schema.Boolean),
});

export interface Ink extends Schema.Schema.Type<typeof Ink> {}

/** A small paper keepsake tucked behind the pop-up, and a line found with it. */
export const Hidden = Schema.Struct({
  thing: Schema.Literals(hiddenIds),
  note: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(80))),
});

export interface Hidden extends Schema.Schema.Type<typeof Hidden> {}

/**
 * One line of an advent calendar, a parcel or Out of Order: up to 80
 * characters, with no line break, as the editor keeps each on a line of its
 * own and would split one with a break in two.
 */
const Line = Schema.String.check(
  Schema.isMinLength(1),
  Schema.isMaxLength(80),
  Schema.isPattern(/^[^\n\r]*$/u),
);

export const Card = Schema.Struct({
  version: Schema.Literal(1),
  /** What it's for, in a word or two, such as `Christmas` or `Mum's 60th`. */
  occasion: Schema.NonEmptyString,
  design: DesignId,
  /** One of the design's colourways, such as `red` for Christmas; its first without it. */
  palette: Schema.optionalKey(Schema.String),
  /** The artwork on its front, one of the design's, such as `tree` for Christmas; its first without it. */
  art: Schema.optionalKey(Schema.String),
  /**
   * The day it's for, as `YYYY-MM-DD`, such as `2026-12-25`: its envelope
   * wears a foil postmark with the date. Without it, the card is for any day.
   */
  on: Schema.optionalKey(CalendarDay),
  /**
   * An advent calendar counting down to `on`: a paper door for each line,
   * the last opening the day before it, each opening on its own day to show
   * its line. Up to 25 doors.
   */
  advent: Schema.optionalKey(
    Schema.Array(Line).check(Schema.isMinLength(1), Schema.isMaxLength(25)),
  ),
  /**
   * Pass the parcel: the envelope comes wrapped in a layer of paper for each
   * line, up to five. The music plays as it's passed and stops by itself,
   * then a tap tears off a layer to show its line. A page has no envelope.
   */
  parcel: Schema.optionalKey(
    Schema.Array(Line).check(Schema.isMinLength(1), Schema.isMaxLength(5)),
  ),
  /**
   * Out of Order: the card's tune cut into a strip for each line, three to
   * six, laid out of order to put back together by ear. Each strip carries
   * its line on its back, read in order once the tune's whole again.
   */
  strips: Schema.optionalKey(
    Schema.Array(Line).check(Schema.isMinLength(3), Schema.isMaxLength(6)),
  ),
  /** The card's size: portrait, landscape, square or tall; `portrait` without it. */
  size: Schema.optionalKey(CardSize),
  /**
   * How it opens: `card` (out, then open; without it), `grow` (then into a
   * full view of its message), `letter` (straight into the full view, with
   * no card), `page` (the full view, with no card or envelope), `pop-up` (a
   * pop-up book) or `world` (into a 3D scene). `cracker` is how the first
   * cracker cards said `"cracker": true`, and opens as `card`.
   */
  opening: Schema.optionalKey(Schema.Literals([...openings, "cracker"])),
  /**
   * A Christmas cracker lying beside the envelope, pulled first with a bang
   * for the slip inside; the card stays in its envelope. A page has none.
   */
  cracker: Schema.optionalKey(Schema.Boolean),
  /**
   * Whether the front arrives frosted over, wiped clear with a finger, or a
   * patch at a time with taps or keys, before it opens.
   */
  frost: Schema.optionalKey(Schema.Boolean),
  /**
   * The sender's signature or a small doodle, drawn by hand in the editor,
   * in place of their typed name where the card's signed off.
   */
  ink: Schema.optionalKey(Ink),
  /**
   * Up to three small paper keepsakes tucked behind its `popUp`, each drawn
   * out by a tap on the pop-up, with an optional line found with it.
   */
  hidden: Schema.optionalKey(
    Schema.Array(Hidden).check(Schema.isMinLength(1), Schema.isMaxLength(3)),
  ),
  /**
   * Light round the card, which comes on as the envelope's opened: `string`,
   * a string of small warm bulbs draped above it, or `candles`, a slim
   * candle either side of it. None without it.
   */
  light: Schema.optionalKey(Schema.Literals(lightIds)),
  /** How cracker cards said `"cracker": true` for a while: `"cracker"` is one. */
  arrives: Schema.optionalKey(Schema.Literals(["envelope", "cracker"])),
  effect: EffectId,
  /**
   * A pop-up scene in paper layers that stands up from the fold as the card
   * opens: a tree, village, house, cake, wedding arch or heart.
   */
  popUp: Schema.optionalKey(Schema.Literals(popUpIds)),
  /**
   * A 3D scene: a snow globe sitting on the open card on the table, which
   * opens it as a pop-up book, or a village the card opens into as a world.
   */
  scene: Schema.optionalKey(Schema.Literals(sceneIds)),
  /**
   * The words on the slip that falls out of the card's cracker, its own and
   * apart from the message: a joke, or a line of the sender's; one of the
   * built-in jokes without it.
   */
  joke: Schema.optionalKey(Schema.String),
  front: Schema.Struct({
    title: Schema.String,
    image: Schema.optionalKey(MediaId),
    /** Where the picture sits; `frame` without it. */
    fit: Schema.optionalKey(PictureFit),
  }),
  inside: Schema.Struct({
    message: Schema.String,
    from: Schema.String,
    to: Schema.optionalKey(Schema.String),
    /** A picture inside: on the inside cover, or behind the message. */
    image: Schema.optionalKey(MediaId),
    /**
     * Where it sits: `frame` (framed on the inside cover; without a fit),
     * `fill` (the whole inside cover) or `behind` (washed under the message).
     */
    fit: Schema.optionalKey(PictureFit),
  }),
  /**
   * More pictures and videos, in the order they're laid, each on the front
   * or a page inside, after the front's and the inside's own `image`.
   */
  pictures: Schema.optionalKey(Schema.Array(Layer)),
  music: Schema.optionalKey(MediaId),
  /** A tune the app plays itself, instead of `music`. */
  tune: Schema.optionalKey(Tune),
  /**
   * How the person who opens it plays the tune themselves, on the inside
   * cover: `baubles` to tap, each the next note, or a music box's `crank`
   * to turn. The tune plays by itself without it.
   */
  play: Schema.optionalKey(Schema.Literals(playIds)),
  /**
   * When the music or tune starts: `open` as the card opens (without it), or
   * `out` once it's out of the envelope, over its front. It's always silent
   * in the envelope.
   */
  musicStarts: Schema.optionalKey(Schema.Literals(["open", "out"])),
  /**
   * A picture or looping video filling the page behind the card, as well as
   * or instead of on it: it can name the front's or the inside's own file.
   */
  background: Schema.optionalKey(MediaId),
  /** Whether the back lists the web addresses its files load from; off without it. */
  footnote: Schema.optionalKey(Schema.Boolean),
  media: Schema.Array(Media),
}).check(
  Schema.makeFilter((card) =>
    card.palette === undefined ||
    paletteIds[card.design].some((id) => id === card.palette)
      ? undefined
      : {
          path: ["palette"],
          issue: `The ${card.design} design comes in ${paletteIds[card.design].join(", ")}`,
        },
  ),
  Schema.makeFilter((card) =>
    card.art === undefined || artIds[card.design].some((id) => id === card.art)
      ? undefined
      : {
          path: ["art"],
          issue: `The ${card.design} design's artworks are ${artIds[card.design].join(", ")}`,
        },
  ),
  Schema.makeFilter((card) =>
    card.media.some(
      (media) => media.id === card.background && media.kind === "audio",
    )
      ? { path: ["background"], issue: "The background is a picture or video" }
      : undefined,
  ),
  Schema.makeFilter((card) =>
    (card.pictures ?? []).some((layer) =>
      card.media.some(
        (media) => media.id === layer.image && media.kind === "audio",
      ),
    )
      ? { path: ["pictures"], issue: "Each of pictures is a picture or video" }
      : undefined,
  ),
  Schema.makeFilter((card) =>
    card.music !== undefined && card.tune !== undefined
      ? { path: ["tune"], issue: "A card plays its music or a tune, not both" }
      : undefined,
  ),
  Schema.makeFilter((card) =>
    card.play !== undefined && card.tune === undefined
      ? { path: ["play"], issue: "Playing it needs a tune to play" }
      : undefined,
  ),
  Schema.makeFilter((card) =>
    card.strips !== undefined && card.tune === undefined
      ? {
          path: ["strips"],
          issue: "Out of Order needs a tune to cut into strips",
        }
      : undefined,
  ),
  Schema.makeFilter((card) =>
    card.parcel !== undefined && card.opening === "page"
      ? {
          path: ["parcel"],
          issue: "A page has no envelope to wrap as a parcel",
        }
      : undefined,
  ),
  Schema.makeFilter((card) =>
    card.advent !== undefined && card.on === undefined
      ? {
          path: ["advent"],
          issue: "An advent calendar needs the day it counts down to, in on",
        }
      : undefined,
  ),
  Schema.makeFilter((card) =>
    card.hidden !== undefined && card.popUp === undefined
      ? {
          path: ["hidden"],
          issue: "Hiding things needs a pop-up to hide them behind",
        }
      : undefined,
  ),
);

export interface Card extends Schema.Schema.Type<typeof Card> {}

/**
 * How `card` opens: into its world when its 3D scene is one, as a pop-up
 * book when it's one that sits on the table, or as it says.
 */
export const openingOf = (card: Card): Opening => {
  if (card.scene !== undefined) {
    return worldIds.some((id) => id === card.scene) ? "world" : "pop-up";
  }

  return card.opening === undefined || card.opening === "cracker"
    ? "card"
    : card.opening;
};

/**
 * Whether `card` has a cracker beside its envelope, however it said so; a
 * page, with no envelope, never does.
 */
export const hasCracker = (card: Card) =>
  openingOf(card) !== "page" &&
  (card.cracker === true ||
    card.arrives === "cracker" ||
    card.opening === "cracker");

/**
 * What someone reuses from card to card, such as how they sign off or the
 * design they pick for a sister's birthday, saved under a name. It's kept
 * on the device that saved it, and never sent anywhere.
 */
export const Preset = Schema.Struct({
  version: Schema.Literal(1),
  /** What it's for, such as `Family birthdays` or `Work Christmas`. */
  name: Schema.NonEmptyString,
  design: Schema.optionalKey(DesignId),
  effect: Schema.optionalKey(EffectId),
  /** The sign-off, such as `Love, Sam x`. */
  from: Schema.optionalKey(Schema.String),
  /** How the words should read, such as `warm, a little cheeky, no religion`. */
  tone: Schema.optionalKey(Schema.String),
});

export interface Preset extends Schema.Schema.Type<typeof Preset> {}

/** The preset as the JSON text that's sealed. */
export const PresetJson = Schema.fromJsonString(Preset);

/** Reads a preset's JSON text, failing on anything that isn't one. */
export const decodePreset = Schema.decodeUnknownEffect(PresetJson);

/** Writes a preset as JSON text. */
export const encodePreset = Schema.encodeEffect(PresetJson);

/** The card as the JSON text that's sealed. */
export const CardJson = Schema.fromJsonString(Card);

/** Reads a card's JSON text, failing on anything that isn't a card. */
export const decodeCard = Schema.decodeUnknownEffect(CardJson);

/** Writes a card as JSON text. */
export const encodeCard = Schema.encodeEffect(CardJson);

/** Makes a card from an agent's or editor's spec, checking it as it goes. */
export const makeCard = Schema.decodeUnknownEffect(Card);

/** The media ids a card names as a picture or its music without listing them in `media`. */
export const missingMedia = (card: Card): readonly MediaId[] => {
  const known = new Set(card.media.map((media) => media.id));

  return [
    ...layersOf(card).map((layer) => layer.image),
    card.music,
    card.background,
  ].filter((id): id is MediaId => id !== undefined && !known.has(id));
};

/**
 * Every picture on the card, in the order it's laid: the front's own
 * `image`, the inside's, then `pictures`. The inside's own picture is on the
 * inside left, unless it sits behind the message, on the right.
 */
export const layersOf = (card: Card): readonly Layer[] => [
  ...(card.front.image === undefined
    ? []
    : [
        {
          image: card.front.image,
          on: "front" as const,
          fit: card.front.fit ?? "frame",
        },
      ]),
  ...(card.inside.image === undefined
    ? []
    : [
        {
          image: card.inside.image,
          on:
            card.inside.fit === "behind"
              ? ("right" as const)
              : ("left" as const),
          fit: card.inside.fit ?? "frame",
        },
      ]),
  ...(card.pictures ?? []),
];

/**
 * The pictures and videos a card shows, on its front, inside and behind it,
 * without its music.
 */
export const pictureMedia = (card: Card): readonly Media[] => {
  const shown = new Set<MediaId | undefined>([
    ...layersOf(card).map((layer) => layer.image),
    card.background,
  ]);

  return card.media.filter(
    (media) => media.kind !== "audio" && shown.has(media.id),
  );
};

/** One line on the back of the card, crediting where a file came from. */
export interface Credit {
  readonly text: string;
  readonly url?: string;
}

/**
 * The credits for the back of the card, from each file's source. A file
 * from a web address is credited only when the card's footnote is on.
 */
export const credits = (card: Card): readonly Credit[] =>
  card.media.flatMap(({ source }) =>
    Match.valueTags(source, {
      Unsplash: (photo): readonly Credit[] => [
        {
          text: `Photo by ${photo.photographer} on Unsplash`,
          url: photo.profileUrl,
        },
      ],
      Web: (found): readonly Credit[] =>
        card.footnote === true
          ? [{ text: shortAddress(found.url), url: found.url }]
          : [],
    }),
  );

/** An address short enough for a line on the back: its host and path, cut at 56 characters. */
const shortAddress = (url: string) => {
  const parsed = URL.parse(url);

  const shown =
    parsed === null
      ? url.replace(/^https:\/\//u, "")
      : `${parsed.host}${parsed.pathname === "/" ? "" : parsed.pathname}`;

  return shown.length > 56 ? `${shown.slice(0, 55)}…` : shown;
};

/** The web address a file loads from. */
export const webAddress = (media: Media): string =>
  Match.valueTags(media.source, {
    Unsplash: (photo) => photo.url,
    Web: (found) => found.url,
  });

/** A new random id for a card or a media file. */
export const randomId = (): string =>
  Base64Url.encode(crypto.getRandomValues(new Uint8Array(16)));

export const newCardId = Effect.sync(() => CardId.make(randomId()));

export const newMediaId = Effect.sync(() => MediaId.make(randomId()));
