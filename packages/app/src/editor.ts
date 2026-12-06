/**
 * The card page at `/cards/<id>`, and `/cards/new` for a new one: the
 * card's words, design and pictures beside a live 3D preview, Save, Delete,
 * and the card in a link. The form is in panels, one open at a time, by the
 * part of the card each changes. Its pictures, video and music come from web
 * addresses, and Save keeps it on this device alone; it goes out only as its
 * link, with the whole card sealed in it.
 */
import {
  Card,
  CardId,
  type CardSizeValue,
  cardSizes,
  decodeCard,
  sizeOf,
  type DesignIdValue,
  designIds,
  type EffectIdValue,
  effectIds,
  layersOf,
  type Media,
  type MediaId,
  missingMedia,
  newCardId,
  type OpeningValue,
  openings,
  hasCracker,
  newMediaId,
  openWholeCardUrl,
  PictureFit,
  type PicturePage,
  templateById,
  shuffleCard,
  webAddress,
  WebSource,
  wholeCardUrl,
  toneNames,
  tones,
  DesignId,
  artIds,
  artOf,
  type ArtIdValue,
  paletteIds,
  type PaletteIdValue,
  type InstrumentIdValue,
  instrumentIds,
  type Hidden,
  type HiddenIdValue,
  hiddenIds,
  type Ink,
  libraryTuneOf,
  type LightIdValue,
  lightIds,
  makeTune,
  type Mood,
  moods,
  type PlayIdValue,
  playIds,
  playedOn,
  type PopUpIdValue,
  popUpIds,
  readAbc,
  type SceneIdValue,
  sceneIds,
  type Tune,
  tuneFor,
  tuneLibrary,
} from "@timmo001/cardstock-card";
import {
  exportCard,
  type ExportKind,
  exportKinds,
  exportName,
  exportTypes,
} from "@timmo001/cardstock-card/export";
import {
  backdropOf,
  type CardRenderer,
  type CardStage,
  type CardView,
  coloursOf,
  designs,
  makeCardRenderer,
  type Picture,
  showBackdrop,
  stages,
} from "@timmo001/cardstock-card/render";
import { type SoundBoard, soundBoard } from "@timmo001/cardstock-card/sounds";
import {
  DirtyState,
  fadeIn,
  GwButton,
  GwCopy,
  GwDialog,
  GwInput,
  GwMenuButton,
  GwPopover,
  GwSegmented,
  GwSelect,
  GwSwitch,
  h,
  type MenuItem,
} from "@timmo001/groundwork-ui";
import { Effect, Exit, Match, Option, Result, Schema, Scope } from "effect";
import {
  cardMusic,
  cardPictures,
  deleteCard,
  findCard,
  saveCard,
} from "./card-store.ts";
import {
  phArrowDown,
  phArrowLeft,
  phArrowUp,
  phBird,
  phDiamond,
  phDownloadSimple,
  phEnvelopeSimple,
  phHeart,
  phImage,
  phKey,
  phLinkSimple,
  phMusicNotes,
  phPencilSimple,
  phPlus,
  phShuffle,
  phSparkle,
  phTrash,
} from "./icons.ts";
import { takeCopy } from "./copy.ts";
import { registerEditorTools } from "./editor-tools.ts";
import { startGifWorker } from "./gif-encoder.ts";
import { decodePicture, run, webBytes, webFile } from "./picture.ts";
import { playItIn } from "./play-in.ts";
import { playCard } from "./player.ts";
import { signIt } from "./sign.ts";
import { writeTune } from "./write-tune.ts";
import { readMuted } from "./sound.ts";

const page = document.querySelector("gw-stack.card");
const header = page?.querySelector("gw-page-header");
const problem = page?.querySelector(".card-problem");
const missing = page?.querySelector(".card-missing");
const editor = page?.querySelector(".card-editor");
const loadingBox = page?.querySelector(".card-loading");

// The editor's own stage, not the one its skeleton stands in with
const stageBox = editor?.querySelector(".card-stage");

const hintBox = page?.querySelector(".card-hint");
const stagePicker = page?.querySelector(".card-view");
const form = page?.querySelector("form.card-form");
const saveButton = form?.querySelector("gw-button[type='submit']");
const deleteButton = page?.querySelector(".card-delete");
const deleteDialog = page?.querySelector(".card-delete-dialog");
const wholeButton = page?.querySelector(".card-whole-new");
const wholeDialog = page?.querySelector(".card-whole-dialog");
const wholeCopy = wholeDialog?.querySelector(".card-whole-copy");
const exportMenu = page?.querySelector(".card-export");
const shuffleMenu = page?.querySelector(".card-shuffle");
const webPopover = page?.querySelector(".card-web-popover");
const webUse = webPopover?.querySelector(".card-web-use");
const webUrl = webPopover?.querySelector("gw-input[name='web-url']");
const backgroundAdd = page?.querySelector(".card-add-background");
const musicAdd = page?.querySelector(".card-add-music");
const abcPopover = page?.querySelector(".card-abc-popover");
const abcUse = abcPopover?.querySelector(".card-abc-use");
const abcInput = abcPopover?.querySelector("gw-input[name='abc']");

/** Whether the back lists the web addresses the card's files load from. */
const footnoteSwitch = () => {
  const found = form?.querySelector(".card-footnote");

  return found instanceof GwSwitch ? found : undefined;
};

/** Whether a cracker lies beside the envelope. */
const crackerSwitch = () => {
  const found = form?.querySelector(".card-cracker");

  return found instanceof GwSwitch ? found : undefined;
};

/** Whether the front arrives frosted over. */
const frostSwitch = () => {
  const found = form?.querySelector(".card-frost");

  return found instanceof GwSwitch ? found : undefined;
};

/** Shows the cracker slip's words only while there's a cracker to hold them. */
const showSlip = () => {
  field("joke")?.toggleAttribute("hidden", crackerSwitch()?.checked !== true);
};

/**
 * The editor's lists: the front's pictures, the inside's (on the left or
 * the right page), and the one background and track.
 */
type ListName = "front" | "inside" | "background" | "music";

/** The lists that hold any number of pictures, laid in order. */
type PictureList = "front" | "inside";

/** A picture or video on a page, as the editor holds it. */
interface Item {
  readonly media: Media;
  readonly on: PicturePage;
  readonly fit: PictureFit;
}

const pictures = { front: Array.of<Item>(), inside: Array.of<Item>() };
let background: Media | undefined;
let music: Media | undefined;

/** A tune the card plays itself, in place of a track: one or the other. */
let tune: Tune | undefined;

/** How the tune is played by hand, if it is: on baubles or a music box. */
let play: PlayIdValue | undefined;

/** Whether the music starts once the card's out of its envelope, not as it opens. */
let startsOut = false;

/** The sender's signature or small drawing, in place of their typed name. */
let ink: Ink | undefined;

/** Things tucked behind the pop-up, in the order they're found. */
let hidden: Hidden[] = [];

const laidItems = () => [...pictures.front, ...pictures.inside];

const isPictureList = (list: ListName): list is PictureList =>
  list === "front" || list === "inside";

const pictureTypes = new Map([
  ["png", "image/png"],
  ["jpg", "image/jpeg"],
  ["jpeg", "image/jpeg"],
  ["webp", "image/webp"],
  ["gif", "image/gif"],
  ["avif", "image/avif"],
  ["svg", "image/svg+xml"],
  ["mp4", "video/mp4"],
  ["webm", "video/webm"],
]);

/**
 * The files a card shows, by extension, as the CLI takes them. Browsers
 * disagree on some types, such as Ogg, so the extension decides, then the
 * type the site gives.
 */
const musicTypes = new Map([
  ["mp3", "audio/mpeg"],
  ["ogg", "audio/ogg"],
  ["oga", "audio/ogg"],
  ["opus", "audio/ogg"],
  ["m4a", "audio/mp4"],
  ["wav", "audio/wav"],
  ["flac", "audio/flac"],
]);

const designNames = {
  christmas: "Christmas",
  birthday: "Birthday",
  anniversary: "Anniversary",
  any: "Any occasion",
} satisfies { readonly [Id in DesignIdValue]: string };

const effectNames = {
  none: "None",
  snow: "Falling snow",
  confetti: "Confetti",
  hearts: "Rising hearts",
  sparkle: "Sparkle",
  leaves: "Falling leaves",
  petals: "Blossom petals",
  stars: "Falling stars",
  bubbles: "Rising bubbles",
  fireflies: "Fireflies",
  balloons: "Rising balloons",
  embers: "Embers",
  "shooting-stars": "Shooting stars",
  fireworks: "Fireworks",
} satisfies { readonly [Id in EffectIdValue]: string };

const sizeNames = {
  portrait: "Portrait",
  landscape: "Landscape",
  square: "Square",
  tall: "Tall",
} satisfies { readonly [Id in CardSizeValue]: string };

const openingNames = {
  card: "A card",
  grow: "A card, then full screen",
  letter: "Just the message, full screen",
  page: "Full screen only, no envelope",
  "pop-up": "A pop-up book",
  world: "A 3D world",
} satisfies { readonly [Id in OpeningValue]: string };

const popUpNames = {
  tree: "Christmas tree",
  village: "Snowy village",
  house: "House",
  cake: "Birthday cake",
  arch: "Wedding arch",
  heart: "Heart",
} satisfies { readonly [Id in PopUpIdValue]: string };

const lightNames = {
  string: "A string of bulbs",
  candles: "A pair of candles",
} satisfies { readonly [Id in LightIdValue]: string };

/** The 3D scenes, in the same list; one opens the card as a pop-up book. */
const sceneNames = {
  globe: "Snow globe (3D, opens as a book)",
  "winter-village": "Winter village (3D world you step into)",
} satisfies { readonly [Id in SceneIdValue]: string };

const paletteNames = {
  green: "Green",
  red: "Red",
  midnight: "Midnight",
  cream: "Cream",
  blush: "Blush",
  sage: "Sage",
  navy: "Navy",
  white: "White",
  kraft: "Kraft",
  sky: "Sky",
  ink: "Ink",
} satisfies { readonly [Id in PaletteIdValue]: string };

/** How a picture sits, as its menu offers it. */
const fitLabels = {
  fill: "Full",
  frame: "In a box",
  behind: "Behind",
} satisfies { readonly [Fit in PictureFit]: string };

/** Where a picture sits, as its row says it. */
const placeNames = {
  front: {
    fill: "Filling the front",
    frame: "In a box on the front",
    behind: "Behind the front's design",
  },
  left: {
    fill: "Filling the left page",
    frame: "In a box on the left page",
    behind: "Behind, on the left page",
  },
  right: {
    fill: "Filling the right page, under the message",
    frame: "In a box above the message",
    behind: "Behind the message",
  },
} satisfies {
  readonly [Page in PicturePage]: { readonly [Fit in PictureFit]: string };
};

const pageNames = {
  left: "Left page",
  right: "Right page",
} as const;

const instrumentNames = {
  "music-box": "Music box",
  celesta: "Celesta",
  handbells: "Handbells",
  glockenspiel: "Glockenspiel",
  marimba: "Marimba",
  kalimba: "Kalimba",
  "toy-piano": "Toy piano",
  harp: "Harp",
  choir: "Choir",
  chiptune: "Chiptune",
} satisfies { readonly [Id in InstrumentIdValue]: string };

const moodNames = {
  calm: "Calm",
  bright: "Bright",
  festive: "Festive",
  dreamy: "Dreamy",
  playful: "Playful",
  spooky: "Spooky",
} satisfies { readonly [M in Mood]: string };

/** The occasion a design is for, to pick a tune that suits it. */
const designOccasions = {
  christmas: "Christmas",
  birthday: "Birthday",
  anniversary: "Anniversary",
  any: "",
} satisfies { readonly [Id in DesignIdValue]: string };

/** Fills the Colours picker with the chosen design's colourways. */
const showPalettes = () => {
  const design = field("design")?.value ?? "";
  const picker = field("palette");

  if (!isDesignId(design) || !(picker instanceof GwSelect)) return;

  const ids: readonly PaletteIdValue[] = paletteIds[design];
  const kept = ids.find((id) => id === picker.value) ?? ids[0];

  picker.options = ids.map((id) => {
    const colours = coloursOf({ design, palette: id });

    return {
      value: id,
      label: paletteNames[id],
      swatches: [colours.paper, colours.accent, colours.foil],
    };
  });

  if (kept !== undefined) picker.value = kept;
};

const artNames = {
  wreath: "Wreath",
  tree: "Engraved tree",
  baubles: "Hanging baubles",
  star: "Star of rays",
  snowfall: "Snowfall",
  confetti: "Confetti",
  candles: "Candles",
  balloons: "Balloons",
  bunting: "Bunting",
  rings: "Linked rings",
  arch: "Arch of leaves",
  ampersand: "Ampersand",
  sprigs: "Sprigs",
  stems: "Tall stems",
  sun: "Rising sun",
  circles: "Rings of colour",
} satisfies { readonly [Id in ArtIdValue]: string };

/**
 * Fills the Artwork picker with the chosen design's artworks, keeping the
 * choice where the design has it, and hides it for a design with only one.
 */
const showArts = () => {
  const design = field("design")?.value ?? "";
  const picker = field("art");

  if (!isDesignId(design) || !(picker instanceof GwSelect)) return;

  const ids: readonly ArtIdValue[] = artIds[design];
  const kept = ids.find((id) => id === picker.value) ?? ids[0];

  picker.options = ids.map((id) => ({ value: id, label: artNames[id] }));

  if (kept !== undefined) picker.value = kept;

  picker.toggleAttribute("hidden", ids.length < 2);
};

interface Fields {
  readonly occasion: string;
  readonly design: string;
  readonly palette: string;
  /** The front's artwork, one of the design's. */
  readonly art: string;
  readonly effect: string;
  readonly size: string;
  readonly opening: string;
  /** `on` when a cracker lies beside the envelope. */
  readonly cracker: string;
  /** The pop-up scene's id, or empty for none. */
  readonly popUp: string;
  readonly title: string;
  readonly to: string;
  readonly message: string;
  readonly from: string;
  /** `on` when the back lists the web addresses the files load from. */
  readonly footnote: string;
  /** The words on the cracker's slip, or empty for a built-in joke. */
  readonly joke: string;
  /** The day it's for, as `YYYY-MM-DD`, or empty for any day. */
  readonly on: string;
  /** `on` when the front arrives frosted over. */
  readonly frost: string;
  /** The light round the card, or empty for none. */
  readonly light: string;
  /** The advent calendar's doors, a line each, or empty for none. */
  readonly advent: string;
  /** Pass the parcel's layers, a line each, or empty for none. */
  readonly parcel: string;
  /** Out of Order's strips, a line each, or empty for none. */
  readonly strips: string;
}

const fieldNames = [
  "occasion",
  "design",
  "palette",
  "art",
  "effect",
  "size",
  "opening",
  "popUp",
  "title",
  "to",
  "message",
  "from",
  "joke",
  "on",
  "light",
  "advent",
  "parcel",
  "strips",
] as const satisfies ReadonlyArray<keyof Fields>;

const field = (name: keyof Fields) => {
  const found = form?.querySelector(
    `gw-input[name='${name}'], gw-select[name='${name}']`,
  );

  return found instanceof GwInput || found instanceof GwSelect
    ? found
    : undefined;
};

const readFields = (): Fields => {
  const value = (name: keyof Fields) => field(name)?.value ?? "";

  return {
    occasion: value("occasion").trim(),
    design: value("design"),
    palette: value("palette"),
    art: value("art"),
    effect: value("effect"),
    size: value("size"),
    opening: value("opening"),
    cracker: crackerSwitch()?.checked === true ? "on" : "",
    frost: frostSwitch()?.checked === true ? "on" : "",
    popUp: value("popUp"),
    title: value("title"),
    to: value("to"),
    message: value("message"),
    from: value("from"),
    joke: value("joke"),
    on: value("on"),
    light: value("light"),
    advent: value("advent"),
    parcel: value("parcel"),
    strips: value("strips"),
    footnote: footnoteSwitch()?.checked === true ? "on" : "",
  };
};

const writeFields = (fields: Fields) => {
  for (const name of fieldNames) {
    const each = field(name);

    if (each !== undefined) each.value = fields[name];
  }

  const footnote = footnoteSwitch();

  if (footnote !== undefined) footnote.checked = fields.footnote === "on";

  const cracker = crackerSwitch();

  if (cracker !== undefined) cracker.checked = fields.cracker === "on";

  const frost = frostSwitch();

  if (frost !== undefined) frost.checked = fields.frost === "on";

  showSlip();

  // The colourways and artworks depend on the design, so they're filled
  // once it's set
  showPalettes();
  showArts();

  const picker = field("palette");

  if (picker !== undefined) picker.value = fields.palette;

  const artPicker = field("art");

  if (artPicker !== undefined) artPicker.value = fields.art;
};

const fieldsOf = (card: Card): Fields => ({
  occasion: card.occasion,
  design: card.design,
  palette: card.palette ?? paletteIds[card.design][0],
  art: artOf(card),
  effect: card.effect,
  size: sizeOf(card),
  opening:
    card.opening === undefined || card.opening === "cracker"
      ? openings[0]
      : card.opening,
  cracker: hasCracker(card) ? "on" : "",
  frost: card.frost === true ? "on" : "",
  popUp: card.scene ?? card.popUp ?? "",
  title: card.front.title,
  to: card.inside.to ?? "",
  message: card.inside.message,
  from: card.inside.from,
  footnote: card.footnote === true ? "on" : "",
  joke: card.joke ?? "",
  on: card.on ?? "",
  light: card.light ?? "",
  advent: (card.advent ?? []).join("\n"),
  parcel: (card.parcel ?? []).join("\n"),
  strips: (card.strips ?? []).join("\n"),
});

const toCard = Schema.decodeUnknownOption(Card);

const isDesignId = Schema.is(DesignId);

/**
 * The card the fields describe, with the pictures and music in the lists
 * now. `None` while they don't make a card yet. Every picture goes in
 * `pictures`, in the order it's laid.
 */
const cardOf = (fields: Fields, occasion?: string) => {
  const laid = laidItems();

  const words =
    fields.to.trim() === ""
      ? { message: fields.message, from: fields.from }
      : { message: fields.message, from: fields.from, to: fields.to };

  const spec = {
    version: 1,
    occasion: fields.occasion || occasion,
    design: fields.design,
    effect: fields.effect,
    front: { title: fields.title },
    inside: words,
    // The background can be one of the pictures, which is listed once
    media: [
      ...new Map(
        [...laid.map((item) => item.media), background, music].flatMap(
          (media) => (media === undefined ? [] : [[media.id, media] as const]),
        ),
      ).values(),
    ],
  };

  // A design's own colourway is left unnamed, as a card without one takes it
  const own = isDesignId(fields.design)
    ? paletteIds[fields.design][0]
    : undefined;

  const tinted =
    fields.palette === "" || fields.palette === own
      ? spec
      : { ...spec, palette: fields.palette };

  // So is its first artwork
  const ownArt = isDesignId(fields.design)
    ? artIds[fields.design][0]
    : undefined;

  const coloured =
    fields.art === "" || fields.art === ownArt
      ? tinted
      : { ...tinted, art: fields.art };

  // Portrait is how a card without a size shows, so it's left unnamed too
  const sized =
    fields.size === "" || fields.size === cardSizes[0]
      ? coloured
      : { ...coloured, size: fields.size };

  // And a card that opens as a card, with no cracker
  const opens =
    fields.opening === "" || fields.opening === openings[0]
      ? sized
      : { ...sized, opening: fields.opening };

  const cracked = fields.cracker === "on" ? { ...opens, cracker: true } : opens;

  const frosted = fields.frost === "on" ? { ...cracked, frost: true } : cracked;

  const lit =
    fields.light === "" ? frosted : { ...frosted, light: fields.light };

  // A card for any day leaves its date out, and its calendar with it
  const dated = fields.on === "" ? lit : { ...lit, on: fields.on };

  const doors = fields.advent
    .split("\n")
    .map((line) => line.trim().slice(0, 80))
    .filter((line) => line !== "")
    .slice(0, 25);

  const calendared =
    fields.on === "" || doors.length === 0
      ? dated
      : { ...dated, advent: doors };

  // A layer of wrapping a line, on anything with an envelope
  const layers = fields.parcel
    .split("\n")
    .map((line) => line.trim().slice(0, 80))
    .filter((line) => line !== "")
    .slice(0, 5);

  const opening =
    layers.length === 0 || fields.opening === "page"
      ? calendared
      : { ...calendared, parcel: layers };

  // The Pop-up list holds the 3D scenes too, which a card names as `scene`
  const isScene = sceneIds.some((id) => id === fields.popUp);
  const popKey = isScene ? "scene" : "popUp";

  const opened =
    fields.popUp === "" ? opening : { ...opening, [popKey]: fields.popUp };

  // Framed is how a picture without a fit sits, so it's left unnamed
  const pictured =
    laid.length === 0
      ? opened
      : {
          ...opened,
          pictures: laid.map((item) =>
            item.fit === "frame"
              ? { image: item.media.id, on: item.on }
              : { image: item.media.id, on: item.on, fit: item.fit },
          ),
        };

  const played =
    music !== undefined
      ? { ...pictured, music: music.id }
      : tune === undefined
        ? pictured
        : play === undefined
          ? { ...pictured, tune }
          : { ...pictured, tune, play };

  // Out of Order cuts the tune into strips, so only with a tune, three to six
  const strips = fields.strips
    .split("\n")
    .map((line) => line.trim().slice(0, 80))
    .filter((line) => line !== "")
    .slice(0, 6);

  const tuned =
    tune === undefined || music !== undefined || strips.length < 3
      ? played
      : { ...played, strips };

  // Music that starts as the card opens is how a card without the choice plays
  const scored =
    startsOut && tuned !== pictured && play === undefined
      ? { ...tuned, musicStarts: "out" }
      : tuned;

  // Off is how a card without a footnote shows
  const footed =
    fields.footnote === "on" ? { ...scored, footnote: true } : scored;

  // The slip's own words, kept with the cracker off, so they're there if
  // it's switched back on
  const noted =
    fields.joke.trim() === ""
      ? footed
      : { ...footed, joke: fields.joke.trim() };

  const inked = ink === undefined ? noted : { ...noted, ink };

  // Only while there's a small pop-up to hide them behind
  const signed =
    hidden.length > 0 && hidesBehind(fields) ? { ...inked, hidden } : inked;

  return toCard(
    background === undefined
      ? signed
      : { ...signed, background: background.id },
  );
};

const showProblem = (message: string | undefined) => {
  if (problem === null || problem === undefined) return;

  problem.textContent = message ?? "";
  problem.toggleAttribute("hidden", message === undefined);
};

const showMissing = (heading: string) => {
  loadingBox?.setAttribute("hidden", "");
  editor?.setAttribute("hidden", "");
  deleteButton?.setAttribute("hidden", "");
  missing?.setAttribute("heading", heading);
  missing?.removeAttribute("hidden");
};

// The preview: each change paints the card again on the same canvas and
// renderer, which keep their light and built shaders, so a repaint is quick.
// The last card draws on until the new one's ready, so it never blinks

let shown:
  | {
      readonly scope: Scope.Closeable;
      readonly view: CardView;
    }
  | undefined;

/** The preview's canvas and its renderer, made for the first preview and kept. */
let surface:
  | { readonly canvas: HTMLCanvasElement; readonly renderer: CardRenderer }
  | undefined;

let generation = 0;

/** The stage the preview is on, kept as it repaints; it starts as a link does. */
let wanted: CardStage | undefined;

let images: ReadonlyMap<string, Picture> = new Map();

const showStage = () => {
  if (stagePicker instanceof GwSegmented && wanted !== undefined) {
    stagePicker.value = wanted;
  }
};

/**
 * The preview's sounds and music, made once for each track rather than for
 * each repaint, so the music plays on while the words change.
 */
let board:
  | {
      readonly track: string;
      readonly sounds: SoundBoard | undefined;
      readonly scope: Scope.Closeable;
    }
  | undefined;

/** What the preview's board plays: its track, or its tune and how it's played. */
interface Playing {
  readonly music: Media | undefined;
  readonly tune: Tune | undefined;
  readonly play: PlayIdValue | undefined;
}

/**
 * Boards are made one at a time, each after the one before has been
 * swapped in, so two repaints in quick succession can't leave a board
 * playing that nothing will close.
 */
let making: Promise<SoundBoard | undefined> = Promise.resolve(undefined);

const soundsFor = () => {
  // A new board for each track or tune, so the words can change while it plays
  const track =
    music !== undefined
      ? music.id
      : tune === undefined
        ? ""
        : JSON.stringify({ tune, play });

  const wanted: Playing = { music, tune, play };

  making = making.then(() =>
    board?.track === track ? board.sounds : makeBoard(track, wanted),
  );

  return making;
};

const makeBoard = async (track: string, wanted: Playing) => {
  const old = board;
  const scope = Effect.runSync(Scope.make());

  const bytes =
    wanted.music === undefined
      ? undefined
      : await run(
          webBytes(webAddress(wanted.music)).pipe(
            Effect.map((loaded) => new Uint8Array(loaded).buffer),
            Effect.orElseSucceed(() => undefined),
          ),
        );

  const muted = await Effect.runPromise(readMuted);

  // Sound is a bonus: a browser without Web Audio still gets the preview
  const made = await Effect.runPromiseExit(
    Scope.provide(scope)(
      soundBoard({
        music: bytes,
        tune: wanted.tune,
        play: wanted.play,
        muted,
      }),
    ),
  );

  board = {
    track,
    sounds: Exit.isSuccess(made) ? made.value : undefined,
    scope,
  };

  if (old !== undefined) {
    await Effect.runPromise(Scope.close(old.scope, Exit.void));
  }

  // A new board starts silent until a tap on the preview; once the page has
  // been used, a new tune or track plays as soon as it's picked
  if (navigator.userActivation?.hasBeenActive === true) board.sounds?.wake();

  return board.sounds;
};

const stageNames = {
  cracker: "Cracker",
  sealed: "Envelope",
  out: "Front",
  open: "Inside",
  full: "Full screen",
} satisfies { readonly [Stage in CardStage]: string };

/** Offers the stages the card passes through, hidden when there's only the one. */
const showStages = (own: readonly CardStage[]) => {
  if (!(stagePicker instanceof GwSegmented)) return;

  stagePicker.options = own.map((stage) => ({
    value: stage,
    label: stageNames[stage],
  }));

  showStage();
  stagePicker.toggleAttribute("hidden", own.length < 2);
};

/** The background behind the preview now, and how to take it away. */
let pageBackground:
  { readonly picture: Picture; readonly remove: () => void } | undefined;

/** Shows the card's background behind the preview, swapping it only when it changes. */
const showPageBackground = (box: HTMLElement, picture: Picture | undefined) => {
  if (pageBackground?.picture === picture) return;

  pageBackground?.remove();
  pageBackground =
    picture === undefined
      ? undefined
      : { picture, remove: showBackdrop(box, picture) };
};

/**
 * Shows the ring on the preview while a repaint's coming, or takes it away.
 * Until the first preview has drawn, the card's skeleton stands in instead.
 */
const showBusy = (busy: boolean) => {
  const waitingForFirst =
    stageBox?.querySelector(".card-stage-skeleton") !== null;

  stageBox
    ?.querySelector(".card-stage-busy")
    ?.toggleAttribute("hidden", !busy || waitingForFirst);
};

/** Takes away the card standing in on the stage, once there's a preview or none to draw. */
const doneWaiting = () => {
  stageBox?.querySelector(".card-stage-skeleton")?.remove();
};

/**
 * The preview's canvas and renderer, made the first time and kept for the
 * page's life; none where this browser can't draw.
 */
const surfaceIn = async (box: HTMLElement) => {
  if (surface !== undefined) return surface;

  const canvas = h("canvas", {
    class: "card-canvas",
    tabindex: 0,
    "aria-label": "Preview. Tap it to open the card, and drag it to turn it.",
  });

  box.append(canvas);

  const scope = Effect.runSync(Scope.make());

  const made = await Effect.runPromiseExit(
    Scope.provide(scope)(makeCardRenderer(canvas)),
  );

  if (Exit.isFailure(made)) {
    await Effect.runPromise(Scope.close(scope, Exit.void));
    canvas.remove();

    return undefined;
  }

  surface = { canvas, renderer: made.value };

  return surface;
};

/** Shows that the preview can't draw, if `mine` is still the latest. */
const failPreview = (box: HTMLElement, mine: number) => {
  if (mine !== generation) return;

  box.dataset["failed"] = "";
  doneWaiting();
  showBusy(false);
};

const paint = async (box: HTMLElement, card: Card, mine: number) => {
  const drawOn = await surfaceIn(box);

  if (drawOn === undefined) {
    failPreview(box, mine);

    return;
  }

  const scope = Effect.runSync(Scope.make());
  const sounds = await soundsFor();

  // It plays as the card's link does, from where it was while it repaints
  const mounted = await Effect.runPromiseExit(
    Scope.provide(scope)(
      playCard(box, drawOn.canvas, card, {
        images,
        sounds,
        at: wanted,
        foot: hintBox instanceof HTMLElement ? hintBox : undefined,
        renderer: drawOn.renderer,
        onStage: (stage) => {
          wanted = stage;
          showStage();
        },
      }),
    ),
  );

  if (Exit.isFailure(mounted)) {
    await Effect.runPromise(Scope.close(scope, Exit.void));
    failPreview(box, mine);

    return;
  }

  // It's drawing now, so it stays even if a newer change is on its way: that
  // one takes over once it's ready
  delete box.dataset["failed"];
  doneWaiting();

  if (mine === generation) showBusy(false);

  // The first preview fades in where its skeleton stood; repaints land
  // straight over the last one, so they never blink
  if (shown === undefined) fadeIn(drawOn.canvas);

  // A stage this opening doesn't pass through gives way to its first
  wanted = mounted.value.stage();
  showStages(mounted.value.stages);
  showPageBackground(box, backdropOf(card, images));

  const old = shown;

  shown = { scope, view: mounted.value };

  if (old !== undefined) {
    await Effect.runPromise(Scope.close(old.scope, Exit.void));
  }
};

/**
 * Repaints run one at a time on the one renderer, each after the last has
 * swapped in; one that's been overtaken by a newer change before it starts
 * is skipped.
 */
let painting: Promise<void> = Promise.resolve();

const preview = (card: Card) => {
  if (!(stageBox instanceof HTMLElement)) return painting;

  const box = stageBox;
  const mine = ++generation;

  drawn = drawingOf(card);
  showBusy(true);

  // A repaint that throws says so on the preview, and the next still runs
  painting = painting
    .then(() => (mine === generation ? paint(box, card, mine) : undefined))
    .catch(() => {
      failPreview(box, mine);
    });

  return painting;
};

let pending: ReturnType<typeof setTimeout> | undefined;

/** Repaints once typing pauses, rather than on every key. */
const schedulePreview = () => {
  clearTimeout(pending);
  // The ring shows from the change, so a pause in typing never looks stuck
  showBusy(true);
  pending = setTimeout(() => {
    const card = cardOf(readFields(), "Card");

    // Nothing to draw yet, or nothing that would draw differently
    if (Option.isNone(card) || drawingOf(card.value) === drawn) {
      showBusy(false);

      return;
    }

    void preview(card.value);
  }, 350);
};

/**
 * What the preview would draw for `card`: the card and the pictures decoded
 * for it so far, so a change that alters neither skips the repaint.
 */
const drawingOf = (card: Card) =>
  `${JSON.stringify(card)}|${[...images.keys()].join(",")}`;

/** What the preview last drew. */
let drawn: string | undefined;

/** What changing the card does once the page is set up: Save, then the preview. */
let changed = () => {};

// Pictures, the background and music

const kindNames = {
  image: "picture",
  video: "video",
  audio: "track",
} satisfies { readonly [Kind in Media["kind"]]: string };

const isText = Schema.is(Schema.String);

/** What a row says about its file, crediting an Unsplash photo as the back does. */
const describeMedia = (media: Media) => {
  return Match.valueTags(media.source, {
    Unsplash: (photo) => `Photo by ${photo.photographer} on Unsplash`,
    Web: (found) =>
      `A ${kindNames[media.kind]} from ${new URL(found.url).host}`,
  });
};

/** Drops decoded pictures no list uses any more. */
const prunePictures = () => {
  const used = new Set<string>(laidItems().map((item) => item.media.id));

  if (background !== undefined) used.add(background.id);

  images = new Map([...images].filter(([id]) => used.has(id)));
};

/** Whether a page already plays a video, which it can only do once. */
const hasVideo = (on: PicturePage, except?: Item) =>
  laidItems().some(
    (item) => item !== except && item.on === on && item.media.kind === "video",
  );

const svgNamespace = "http://www.w3.org/2000/svg";

/** A Phosphor icon, as the rows draw it in place of a thumbnail. */
const iconOf = (path: string) => {
  const svg = document.createElementNS(svgNamespace, "svg");
  const drawn = document.createElementNS(svgNamespace, "path");

  svg.setAttribute("viewBox", "0 0 24 24");
  drawn.setAttribute("d", path);
  svg.append(drawn);

  return svg;
};

/** A small square of the picture, cropped to fill it, or an icon for music. */
const thumbOf = (media: Media) => {
  const box = h("span", { class: "card-thumb", "aria-hidden": "true" });
  const picture = images.get(media.id);

  if (media.kind === "audio" || picture === undefined) {
    box.append(iconOf(media.kind === "audio" ? phMusicNotes : phImage));

    return box;
  }

  const size = 96;
  const canvas = h("canvas", { width: size, height: size });
  const paint = canvas.getContext("2d");
  const scale = Math.max(size / picture.width, size / picture.height);
  const width = picture.width * scale;
  const height = picture.height * scale;

  paint?.drawImage(
    "video" in picture ? picture.video : picture,
    (size - width) / 2,
    (size - height) / 2,
    width,
    height,
  );
  box.append(canvas);

  return box;
};

/** One row of a list: the file's thumbnail, what it is and where, and its menu. */
/** What a row does: swap what it holds, remove it, and any controls of its own. */
interface RowActions {
  /** What a press on the row swaps, such as "Change the picture". */
  readonly swap: string;
  readonly onSwap: (row: HTMLElement) => void;
  /** What the remove button says, such as "Remove the picture". */
  readonly remove: string;
  readonly onRemove: () => void;
  /** Buttons beside remove, such as moving a picture up or down. */
  readonly tools?: readonly HTMLElement[];
  /** Settings under the row, such as how a picture sits. */
  readonly settings?: readonly HTMLElement[];
}

const rowOf = (media: Media, where: string, actions: RowActions) =>
  rowFor(describeMedia(media), thumbOf(media), where, actions);

/** A small icon button for a row, named for what it does. */
const rowButton = (label: string, icon: string, onPress: () => void) => {
  const button = h("gw-button", {
    class: "card-row-tool",
    label,
    icon,
    labels: "hide",
    appearance: "plain",
    variant: "neutral",
    size: "small",
  });

  button.addEventListener("click", onPress);

  return button;
};

/**
 * A row from its name, thumbnail and where it is. The whole row is a button
 * that swaps what it holds; remove and its own tools sit at its end, and its
 * settings under it.
 */
const rowFor = (
  name: string,
  thumb: HTMLElement,
  where: string,
  actions: RowActions,
) => {
  const main = h(
    "button",
    {
      type: "button",
      class: "card-row-main",
      "aria-label": `${name}. ${actions.swap}`,
      title: actions.swap,
    },
    thumb,
    h(
      "span",
      { class: "card-row-text" },
      h("span", { class: "card-row-name" }, name),
      h("span", { class: "card-row-where" }, where),
    ),
  );

  main.addEventListener("click", () => {
    actions.onSwap(main);
  });

  const row = h(
    "div",
    { class: "card-row", role: "listitem" },
    main,
    h(
      "span",
      { class: "card-row-tools" },
      ...(actions.tools ?? []),
      rowButton(actions.remove, phTrash, actions.onRemove),
    ),
  );

  return actions.settings === undefined || actions.settings.length === 0
    ? row
    : h(
        "div",
        { class: "card-row-group", role: "listitem" },
        row,
        h("div", { class: "card-row-settings" }, ...actions.settings),
      );
};

/** A setting under a row: its label and its control, side by side. */
const rowSetting = (label: string, control: HTMLElement) =>
  h(
    "label",
    { class: "card-row-setting" },
    h("span", { class: "card-row-setting-name" }, label),
    control,
  );

/**
 * A picture's row. The list shows the top one first: it lies over the ones
 * under it, so Bring forward moves it up the list and later in the card's
 * order.
 */
const pictureRow = (list: PictureList, item: Item, index: number) => {
  const items = pictures[list];

  /** Changes this picture, if it's still in the list, and shows it. */
  const update = (change: (at: number) => boolean) => {
    const at = items.indexOf(item);

    if (at === -1 || !change(at)) return;

    showProblem(undefined);
    showLists();
    changed();
  };

  // How it sits, and on which page inside
  const fit = h("gw-select", {
    class: "card-row-fit",
    label: "Sits",
    "label-hidden": "",
    size: "small",
  });

  if (fit instanceof GwSelect) {
    fit.options = PictureFit.literals.map((each) => ({
      value: each,
      label: fitLabels[each],
      description: placeNames[item.on][each],
    }));
    fit.value = item.fit;
  }

  fit.addEventListener("change", () => {
    const picked = PictureFit.literals.find(
      (each) => fit instanceof GwSelect && each === fit.value,
    );

    update((at) => {
      if (picked === undefined) return false;

      items[at] = { ...item, fit: picked };

      return true;
    });
  });

  const page = h("gw-segmented", {
    class: "card-row-page",
    label: "Page",
    size: "small",
  });

  if (page instanceof GwSegmented) {
    page.options = (["left", "right"] as const).map((on) => ({
      value: on,
      label: pageNames[on],
    }));
    page.value = item.on;
  }

  page.addEventListener("change", () => {
    const on =
      page instanceof GwSegmented && page.value === "right" ? "right" : "left";

    update((at) => {
      if (item.media.kind === "video" && hasVideo(on, item)) {
        showProblem(
          "That page already plays a video, and a page plays one at a time.",
        );

        return false;
      }

      items[at] = { ...item, on };

      return true;
    });
  });

  /** Swaps it with the one above or below, as it lies on the card. */
  const move = (by: number) => () => {
    update((at) => {
      const other = items[at + by];

      if (other === undefined) return false;

      items[at + by] = item;
      items[at] = other;

      return true;
    });
  };

  const order =
    items.length < 2
      ? []
      : [
          ...(index === items.length - 1
            ? []
            : [rowButton("Bring forward", phArrowUp, move(1))]),
          ...(index === 0
            ? []
            : [rowButton("Send back", phArrowDown, move(-1))]),
        ];

  return rowOf(item.media, placeNames[item.on][item.fit], {
    swap: "Change the picture",
    onSwap: (row) => {
      askAddress({ list, item }, row);
    },
    remove: "Remove the picture",
    onRemove: () => {
      // A background that shares this picture keeps it
      update((at) => {
        items.splice(at, 1);
        prunePictures();

        return true;
      });
    },
    tools: order,
    settings: [
      rowSetting("Sits", fit),
      ...(list === "inside" ? [rowSetting("Page", page)] : []),
    ],
  });
};

/** The background's or the music's row, which holds one file at most. */
const singleRow = (list: "background" | "music", media: Media) =>
  rowOf(
    media,
    list === "music"
      ? "Plays once the card is open"
      : laidItems().some((item) => item.media.id === media.id)
        ? "Behind the card, as on the card"
        : "Filling the page behind the card",
    {
      swap: list === "music" ? "Change the track" : "Change the background",
      onSwap: (row) => {
        askAddress({ list }, row);
      },
      remove: list === "music" ? "Remove the track" : "Remove the background",
      onRemove: () => {
        if (list === "music") music = undefined;
        else background = undefined;

        showLists();
        changed();
      },
    },
  );

/** A tune's name: the library's, or "Your own tune" for one made up or written. */
const tuneName = (playing: Tune) =>
  libraryTuneOf(playing)?.name ?? playing.name ?? "Your own tune";

/** The tunes, the instruments and the moods to make one up in, as menu items. */
const tuneItems = (playing: Tune | undefined): readonly MenuItem[] => [
  ...tuneLibrary.map((each): MenuItem => ({
    value: `tune:${each.id}`,
    label: each.name,
    checked: playing?.notes === each.tune.notes,
    group: "Tune",
  })),
  ...moods.map((mood): MenuItem => ({
    value: `make:${mood}`,
    label: moodNames[mood],
    icon: phSparkle,
    group: "Make one up",
  })),
];

const playNames = {
  baubles: "Tap the baubles",
  crank: "Turn a music box",
} satisfies { readonly [Play in PlayIdValue]: string };

/** How the tune's row says it's played by hand. */
const playWhere = {
  baubles: "played by tapping the baubles",
  crank: "played by turning its handle",
} satisfies { readonly [Play in PlayIdValue]: string };

const playDescriptions = {
  baubles: "Baubles inside the card, each tap the next note",
  crank: "A music box inside the card, as fast as its handle turns",
} satisfies { readonly [Play in PlayIdValue]: string };

// The music's settings, under its row: the tune and the mood to make one up
// in, what it's played on, who plays it, and when it starts
const musicSettings = page?.querySelector(".card-music-settings");
const tunePicker = musicSettings?.querySelector(".card-tune");
const instrumentPicker = musicSettings?.querySelector(".card-instrument");
const playPicker = musicSettings?.querySelector(".card-play");
const startsPicker = musicSettings?.querySelector(".card-starts");
const importAbcButton = musicSettings?.querySelector(".card-import-abc");
const handSetting = musicSettings?.querySelector(".card-hand-setting");
const handPlayButton = musicSettings?.querySelector(".card-hand-play");
const handWrittenButton = musicSettings?.querySelector(".card-hand-written");

/** The tune as written, before it was last played in by hand. */
let written: Tune | undefined;

/**
 * A tune as written: itself, or, for one played in by hand, what it was
 * played from, here or in the library, on the instrument it's on now.
 * `undefined` when that's not known, such as a card made elsewhere.
 */
const writtenOf = (playing: Tune) => {
  if (playing.hand !== true) return playing;

  const from =
    written ?? tuneLibrary.find((each) => each.name === playing.name)?.tune;

  return from === undefined ? undefined : playedOn(from, playing.instrument);
};

/** The tune picker's value for a tune not in the library. */
const ownTune = "own";

/** Shows the music's settings for what's playing: all of them for a tune, when it starts for a track. */
const showMusicSettings = () => {
  if (!(musicSettings instanceof HTMLElement)) return;

  musicSettings.toggleAttribute(
    "hidden",
    tune === undefined && music === undefined,
  );

  for (const row of musicSettings.querySelectorAll(".card-tune-setting")) {
    row.toggleAttribute("hidden", tune === undefined);
  }

  // A tune played by hand starts as it's played
  musicSettings
    .querySelector(".card-starts-setting")
    ?.toggleAttribute("hidden", tune !== undefined && play !== undefined);

  if (tunePicker instanceof GwSelect) {
    const known = tune === undefined ? undefined : libraryTuneOf(tune);

    tunePicker.options = [
      ...(tune !== undefined && known === undefined
        ? [{ value: ownTune, label: tuneName(tune), group: "Playing" }]
        : []),
      ...tuneLibrary.map((each) => ({
        value: `tune:${each.id}`,
        label: each.name,
        group: "Tunes",
      })),
      ...moods.map((mood) => ({
        value: `make:${mood}`,
        label: moodNames[mood],
        icon: phSparkle,
        description: "Makes up a new tune",
        group: "Make one up",
      })),
    ];
    tunePicker.value = known === undefined ? ownTune : `tune:${known.id}`;
  }

  // Once it's played in, it can be played again, or put back as written
  const byHand = tune?.hand === true;

  handSetting?.setAttribute(
    "description",
    byHand
      ? "Played in by you. Play it again, or put it back as it's written"
      : "Tap it in your own time, and it plays the way you played it",
  );
  handWrittenButton?.toggleAttribute(
    "hidden",
    !byHand || tune === undefined || writtenOf(tune) === undefined,
  );

  if (handPlayButton instanceof GwButton) {
    handPlayButton.textContent = byHand ? "Play it again" : "Play it in";
  }

  if (instrumentPicker instanceof GwSelect) {
    instrumentPicker.options = instrumentIds.map((id) => ({
      value: id,
      label: instrumentNames[id],
    }));
    instrumentPicker.value = tune?.instrument ?? "";
  }

  if (playPicker instanceof GwSelect) {
    playPicker.options = [
      {
        value: "itself",
        label: "The card, by itself",
        description: "Round and round once it's started",
      },
      ...playIds.map((id) => ({
        value: id,
        label: playNames[id],
        description: playDescriptions[id],
      })),
    ];
    playPicker.value = play ?? "itself";
  }

  if (startsPicker instanceof GwSegmented) {
    startsPicker.options = [
      { value: "open", label: "When it opens" },
      { value: "out", label: "Once it's out" },
    ];
    startsPicker.value = startsOut ? "out" : "open";
  }
};

/** A tune that suits the card: its occasion's, its design's, or the first. */
const suitingTune = () => {
  const fields = readFields();

  const design = isDesignId(fields.design)
    ? designOccasions[fields.design]
    : "";

  return (tuneFor(fields.occasion) ?? tuneFor(design) ?? tuneLibrary[0])?.tune;
};

/**
 * Plays a tune, from a menu's value: one from the library, one made up in
 * a mood, or the same tune on another instrument. A tune takes the place of
 * a track. `false` when the value isn't one of these.
 */
const chooseTune = (value: string) => {
  const [kind = "", id = ""] = value.split(":");
  const picked = tuneLibrary.find((each) => each.id === id);
  const mood = moods.find((each) => each === id);
  const instrument = instrumentIds.find((each) => each === id);

  if (kind === "mode") {
    play = playIds.find((each) => each === id);
    showLists();
    changed();

    return true;
  }

  const next = Match.value(kind).pipe(
    Match.when("tune", () => picked?.tune),
    Match.when("make", () =>
      mood === undefined
        ? undefined
        : makeTune({ mood, seed: String(Math.random()) }),
    ),
    Match.when("instrument", () =>
      tune === undefined || instrument === undefined
        ? undefined
        : playedOn(tune, instrument),
    ),
    Match.when("suit", () => suitingTune()),
    Match.orElse(() => undefined),
  );

  if (next === undefined) return false;

  tune = next;
  music = undefined;
  showLists();
  changed();

  return true;
};

const writeButton = musicSettings?.querySelector(".card-write-tune");

/**
 * Opens the keyboard to write a tune, carrying on from one written there
 * before, and plays what's written in place of the music.
 */
const openWriter = () => {
  void writeTune(tune).then((made) => {
    if (made === undefined) return;

    tune = made;
    music = undefined;
    written = undefined;
    showLists();
    changed();
  });
};

/** The item that imports a tune written in ABC. */
const importItem: MenuItem = {
  value: "abc",
  label: "Import a tune in ABC",
  description: "Pasted, or by its file's address",
  icon: phDownloadSimple,
  separator: true,
};

/** Opens the popover that takes a tune in ABC, beside what asked for it. */
const askAbc = (anchor: Element | null | undefined) => {
  if (!(abcPopover instanceof GwPopover)) return;

  if (abcInput instanceof GwInput) abcInput.error = "";

  abcPopover.show(anchor ?? undefined);
};

/**
 * Plays a tune written in ABC, pasted or loaded from the address of its
 * file, in place of the music. Answers with what went wrong, if anything.
 */
const importAbc = async (text: string) => {
  const given = text.trim();
  const address = /^https:\/\/\S+$/u.test(given) ? given : undefined;

  const written =
    address === undefined
      ? given
      : await run(
          webFile(address).pipe(
            Effect.map((file) => new TextDecoder().decode(file.bytes)),
            Effect.orElseSucceed(() => undefined),
          ),
        );

  if (written === undefined) {
    return "That address didn't load. Check it opens in a new tab, and that it's the .abc file itself.";
  }

  const read = readAbc(written, tune?.instrument ?? "music-box");

  if (Result.isFailure(read)) {
    return `${read.failure.reason}. Check it's a tune in ABC notation, starting with lines such as X:, T: and K:.`;
  }

  tune = read.success.tune;
  music = undefined;
  showLists();
  changed();
  showProblem(
    read.success.shortened
      ? "That tune was long, so the card plays its first part."
      : undefined,
  );

  return undefined;
};

/** The tune's row: its name and what it's played on; a press picks another. */
const tuneRow = (playing: Tune) => {
  const thumb = h("span", { class: "card-thumb", "aria-hidden": "true" });

  thumb.append(iconOf(phMusicNotes));

  return rowFor(
    tuneName(playing),
    thumb,
    `${playing.hand === true ? "Played in by you on" : "On"} the ${instrumentNames[
      playing.instrument
    ].toLowerCase()}, ${
      play === undefined ? "once the card is open" : playWhere[play]
    }`,
    {
      swap: "Pick another tune",
      onSwap: () => {
        if (tunePicker instanceof GwSelect) tunePicker.show();
      },
      remove: "Remove the tune",
      onRemove: () => {
        tune = undefined;
        play = undefined;
        showLists();
        changed();
      },
    },
  );
};

const inkSetting = page?.querySelector(".card-ink-setting");
const inkSign = page?.querySelector(".card-ink-sign");
const inkRemove = page?.querySelector(".card-ink-remove");

/** Says whether it's signed by hand, with Sign again and Remove once it is. */
const showInk = () => {
  const signed = ink !== undefined;

  inkSetting?.setAttribute(
    "description",
    signed
      ? "Signed in your hand, in place of your typed name"
      : "Sign it, or draw something small, in place of your name",
  );
  inkRemove?.toggleAttribute("hidden", !signed);

  if (inkSign instanceof GwButton) {
    inkSign.textContent = signed ? "Sign again" : "Sign it";
  }
};

const hiddenList = page?.querySelector(".card-hidden-list");
const hideMenu = hiddenList?.querySelector(".card-hide");

const hiddenNames = {
  heart: "A paper heart",
  star: "A star",
  key: "A key",
  bird: "A little bird",
  ring: "A ring",
  letter: "A little letter",
} satisfies { readonly [Thing in HiddenIdValue]: string };

const hiddenIcons = {
  heart: phHeart,
  star: phSparkle,
  key: phKey,
  bird: phBird,
  ring: phDiamond,
  letter: phEnvelopeSimple,
} satisfies { readonly [Thing in HiddenIdValue]: string };

const foundOrder = ["Found first", "Found second", "Found third"];

/** Whether the card has a small pop-up of its own to hide things behind. */
const hidesBehind = (fields: Fields) =>
  popUpIds.some((id) => id === fields.popUp) &&
  fields.opening !== "pop-up" &&
  fields.opening !== "world";

/** A hidden thing's row: what it is, when it's found, and its note under it. */
const hiddenRow = (each: Hidden, index: number) => {
  const thumb = h("span", { class: "card-thumb", "aria-hidden": "true" });

  thumb.append(iconOf(hiddenIcons[each.thing]));

  const note = h("gw-input", {
    class: "card-row-note",
    label: "Its note",
    "label-hidden": "",
    maxlength: "80",
    placeholder: "A line found with it, if you like",
  });

  if (note instanceof GwInput) note.value = each.note ?? "";

  // Kept as it's typed; the form hears the same input and repaints the card
  note.addEventListener("input", () => {
    const text = note instanceof GwInput ? note.value.trim() : "";

    hidden = hidden.map((thing, at) => {
      if (at !== index) return thing;

      return text === ""
        ? { thing: thing.thing }
        : { thing: thing.thing, note: text };
    });
  });

  return rowFor(hiddenNames[each.thing], thumb, foundOrder[index] ?? "", {
    swap: "Write its note",
    onSwap: () => {
      note.focus();
    },
    remove: "Take it out",
    onRemove: () => {
      hidden = hidden.filter((_, at) => at !== index);
      showLists();
      changed();
    },
    settings: [rowSetting("Note", note)],
  });
};

/** Shows what's hidden behind the pop-up, while there's a pop-up to hide it behind. */
const showHidden = () => {
  if (!(hiddenList instanceof HTMLElement)) return;

  hiddenList.toggleAttribute("hidden", !hidesBehind(readFields()));
  hiddenList
    .querySelector(".card-list-none")
    ?.toggleAttribute("hidden", hidden.length > 0);

  if (hideMenu instanceof GwMenuButton) {
    hideMenu.items = hiddenIds.map((id) => ({
      value: id,
      label: hiddenNames[id],
      icon: hiddenIcons[id],
    }));
    hideMenu.toggleAttribute("hidden", hidden.length >= 3);
  }

  hiddenList
    .querySelector(".card-rows")
    ?.replaceChildren(...hidden.map((each, index) => hiddenRow(each, index)));
};

/** Draws every list's rows, and shows Add where it can take another. */
const showLists = () => {
  showInk();
  showHidden();

  for (const list of ["front", "inside", "background", "music"] as const) {
    const box = page?.querySelector(`.card-list[data-list='${list}']`);
    const rows = box?.querySelector(".card-rows");
    const none = box?.querySelector(".card-list-none");
    const add = box?.querySelector(".card-add");

    if (!(rows instanceof HTMLElement)) continue;

    const single = list === "music" ? music : background;

    const made = isPictureList(list)
      ? pictures[list]
          .map((item, index) => pictureRow(list, item, index))
          .toReversed()
      : list === "music" && tune !== undefined
        ? [tuneRow(tune)]
        : single === undefined
          ? []
          : [singleRow(list, single)];

    rows.replaceChildren(...made);
    none?.toggleAttribute("hidden", made.length > 0);

    // The background and music take one file, so Add goes once there's one
    add?.toggleAttribute("hidden", !isPictureList(list) && made.length > 0);
  }

  showMusicSettings();

  if (backgroundAdd instanceof GwMenuButton) {
    const shared = new Map(
      laidItems()
        .filter((item) => item.media.kind !== "audio")
        .map((item) => [item.media.id, item] as const),
    );

    backgroundAdd.items = [
      { value: "web", label: "From a web address", icon: phLinkSimple },
      ...[...shared.values()].map((item): MenuItem => ({
        value: `use:${item.media.id}`,
        label:
          item.on === "front" ? "A picture on the front" : "A picture inside",
        description: describeMedia(item.media),
        icon: phImage,
      })),
    ];
  }

  if (musicAdd instanceof GwMenuButton) {
    const suits = suitingTune();
    const named = suits === undefined ? undefined : libraryTuneOf(suits)?.name;

    const suiting: MenuItem =
      named === undefined
        ? {
            value: "suit:",
            label: "A tune that suits the card",
            icon: phMusicNotes,
          }
        : {
            value: "suit:",
            label: "A tune that suits the card",
            description: named,
            icon: phMusicNotes,
          };

    musicAdd.items = [
      suiting,
      ...tuneItems(undefined),
      {
        value: "write",
        label: "Write a tune",
        description: "On a keyboard, a note at a time",
        icon: phPencilSimple,
        separator: true,
      },
      importItem,
      {
        value: "web",
        label: "A track from a web address",
        icon: phLinkSimple,
        separator: true,
      },
    ];
  }
};

/** What the web address popover fills: a list, and the picture it replaces. */
interface Asking {
  readonly list: ListName;
  readonly item?: Item;
  /** Where a new picture goes and how it sits, when an agent says. */
  readonly on?: PicturePage;
  readonly fit?: PictureFit;
}

let asking: Asking | undefined;

/**
 * Asks for a web address for a list, or to change one already there, in a
 * popover beside the button that asked.
 */
const askAddress = (target: Asking, anchor: Element | null | undefined) => {
  if (!(webPopover instanceof GwPopover)) return;

  asking = target;

  if (webUrl instanceof GwInput) {
    const singles = { music, background, front: undefined, inside: undefined };
    const media = target.item?.media ?? singles[target.list];

    webUrl.value = media === undefined ? "" : webAddress(media);
    webUrl.error = "";
  }

  webPopover.show(anchor ?? undefined);
};

/**
 * Puts a file from its web address in a list, or in place of the picture
 * it changes. The card loads it from there each time, so it travels in the
 * card's link. The address's extension decides its type, then the type the
 * site gives.
 */
const readWeb = async (target: Asking, address: string) => {
  const url = URL.parse(address.trim());

  if (url === null || url.protocol !== "https:") {
    return "Paste an address that starts with https://.";
  }

  const fetched = await run(webFile(url.href).pipe(Effect.exit));

  if (Exit.isFailure(fetched)) {
    return "That address didn't load. Check it opens in a new tab, and that it's a picture, video or track rather than a page.";
  }

  const extension = url.pathname.split(".").at(-1)?.toLowerCase() ?? "";
  const known = target.list === "music" ? musicTypes : pictureTypes;
  const types = new Set(known.values());

  const type =
    known.get(extension) ??
    (types.has(fetched.value.type) ? fetched.value.type : undefined);

  if (type === undefined) {
    return target.list === "music"
      ? "That isn't an MP3, Ogg, M4A, WAV or FLAC track."
      : "That isn't a PNG, JPEG, WebP, GIF, AVIF or SVG picture, or an MP4 or WebM video.";
  }

  const source = WebSource.make({ url: url.href });
  const id = Effect.runSync(newMediaId);

  if (target.list === "music") {
    music = { id, kind: "audio", type, source };
    tune = undefined;
    play = undefined;

    return undefined;
  }

  const kind = type.startsWith("video/") ? "video" : "image";
  const media: Media = { id, kind, type, source };
  const { list, item: old } = target;

  // A video can't be painted, so a page shows one at most
  const on: PicturePage =
    old?.on ??
    target.on ??
    (list === "front"
      ? "front"
      : kind === "video" && hasVideo("left") && !hasVideo("right")
        ? "right"
        : "left");

  if (isPictureList(list) && kind === "video" && hasVideo(on, old)) {
    return "That page already plays a video, and a page plays one at a time. Add a picture here, or remove the other video first.";
  }

  const decoded = await Effect.runPromiseExit(
    decodePicture(fetched.value.bytes, type),
  );

  if (Exit.isFailure(decoded)) {
    return `That ${kind === "video" ? "video" : "picture"} couldn't be read.`;
  }

  images = new Map([...images, [id, decoded.value]]);

  if (list === "background") {
    background = media;
  } else if (isPictureList(list)) {
    const items = pictures[list];
    const item: Item = { media, on, fit: old?.fit ?? target.fit ?? "frame" };
    const at = old === undefined ? -1 : items.indexOf(old);

    if (at === -1) items.push(item);
    else items[at] = item;

    // The background follows a picture it shared, when that picture changes
    if (old !== undefined && background?.id === old.media.id) {
      background = media;
    }
  }

  prunePictures();

  return undefined;
};

/** Puts a card's own files in the lists, in the order they're laid. */
const fillLists = (card: Card) => {
  const named = (id: MediaId | undefined) =>
    card.media.find((each) => each.id === id);

  pictures.front.length = 0;
  pictures.inside.length = 0;

  for (const layer of layersOf(card)) {
    const media = named(layer.image);

    if (media === undefined) continue;

    const item = { media, on: layer.on, fit: layer.fit ?? "frame" };

    if (layer.on === "front") pictures.front.push(item);
    else pictures.inside.push(item);
  }

  background = named(card.background);
  music = named(card.music);
  tune = card.tune;
  play = card.play;
  startsOut = card.musicStarts === "out";
  ink = card.ink;
  hidden = [...(card.hidden ?? [])];
};

/** Fills the lists from a card and loads its pictures for the preview. */
const startFrom = async (card: Card) => {
  fillLists(card);

  const loaded = await run(cardPictures(card).pipe(Effect.exit));

  if (Exit.isSuccess(loaded)) images = loaded.value;
};

/** Lets the page draw and answer input before the next part of the set-up. */
const nextTurn = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, 0);
  });

/** Opens one panel at a time: opening one closes the others. */
const panels = [...(form?.querySelectorAll("gw-expansion.card-panel") ?? [])];

for (const panel of panels) {
  panel.addEventListener("toggle", () => {
    if (!panel.hasAttribute("open")) return;

    for (const other of panels) {
      if (other !== panel) other.removeAttribute("open");
    }
  });
}

const program = async () => {
  const segment = location.pathname.split("/")[2] ?? "";
  const isNew = segment === "new";

  let cardId: CardId | undefined;
  let saved: Card | undefined;

  if (!isNew) {
    const id = Schema.decodeUnknownOption(CardId)(segment);

    const found = Option.isNone(id)
      ? Option.none()
      : await Effect.runPromise(findCard(id.value));

    if (Option.isNone(id) || Option.isNone(found)) {
      showMissing("This card isn't on this device");

      return;
    }

    cardId = id.value;
    saved = found.value.card;
    await startFrom(saved);
  }

  const search = new URLSearchParams(location.search);

  // Edit a copy starts from the card the viewer left, and an editor address
  // from the CLI from the card sealed in its fragment, which then leaves the
  // address bar so the card's key doesn't linger in it
  const sealed = isNew && location.hash.length > 1 ? location.hash : "";

  if (sealed !== "")
    history.replaceState(null, "", location.pathname + location.search);

  const copy = !isNew
    ? undefined
    : search.has("copy")
      ? Option.getOrUndefined(await Effect.runPromise(takeCopy))
      : sealed === ""
        ? undefined
        : Option.getOrUndefined(
            await Effect.runPromise(
              openWholeCardUrl(`${location.origin}/c${sealed}`),
            ),
          );

  if (copy !== undefined) await startFrom(copy);

  showLists();

  const blank: Fields = {
    occasion: "",
    design: "any",
    palette: paletteIds.any[0],
    art: artIds.any[0],
    effect: "sparkle",
    size: cardSizes[0],
    opening: openings[0],
    cracker: "",
    popUp: "",
    title: "",
    to: "",
    message: "",
    from: "",
    footnote: "",
    joke: "",
    on: "",
    frost: "",
    light: "",
    advent: "",
    parcel: "",
    strips: "",
  };

  // A card started from Browse begins with its template's words, or Shuffle's,
  // and one from a link's Edit a copy with that card
  const template = isNew
    ? (templateById(search.get("template") ?? "") ??
      (search.has("shuffle")
        ? { card: Effect.runSync(shuffleCard()).card }
        : copy === undefined
          ? undefined
          : { card: copy }))
    : undefined;

  const start: Fields =
    saved === undefined
      ? template === undefined
        ? blank
        : fieldsOf(template.card)
      : fieldsOf(saved);

  writeFields(start);

  // A ready-made card brings its tune; a saved card or a copy already has
  // its own from its lists
  if (saved === undefined && copy === undefined) {
    tune = template?.card.tune;
    play = template?.card.play;
    startsOut = template?.card.musicStarts === "out";
  }

  showLists();

  // The fields are filled; the page draws before Save and the preview start
  await nextTurn();

  /** Everything Save would send: the fields, and the files in each list. */
  const current = () => ({
    ...readFields(),
    pictures: JSON.stringify(
      laidItems().map((item) => [item.media.id, item.on, item.fit]),
    ),
    backgroundPicture: background?.id ?? "",
    track: music?.id ?? "",
    tune: tune === undefined ? "" : JSON.stringify({ tune, play }),
    starts: startsOut ? "out" : "",
    ink: ink === undefined ? "" : JSON.stringify(ink),
    hidden: JSON.stringify(hidden),
  });

  const dirty = new DirtyState<ReturnType<typeof current>>();

  // A template's words aren't saved yet, so Save starts on for them
  dirty.start(
    template === undefined
      ? current()
      : {
          ...blank,
          pictures: "[]",
          backgroundPicture: "",
          track: "",
          tune: "",
          starts: "",
          ink: "",
          hidden: "[]",
        },
  );
  dirty.subscribe((isDirty) => {
    saveButton?.toggleAttribute("disabled", !isDirty);
  });
  saveButton?.toggleAttribute("disabled", !dirty.dirty);
  dirty.update(current());

  const showSaved = () => {
    header?.setAttribute("heading", saved?.occasion ?? "New card");
    document.title = `${saved?.occasion ?? "New card"} · Cardstock`;
    deleteButton?.toggleAttribute("hidden", cardId === undefined);
  };

  showSaved();

  // The editor takes the place of its skeleton, fading in
  loadingBox?.setAttribute("hidden", "");
  editor?.removeAttribute("hidden");

  if (editor instanceof HTMLElement) fadeIn(editor);

  const first = cardOf(start, "Card");

  if (Option.isSome(first)) void preview(first.value);
  else doneWaiting();

  changed = () => {
    dirty.update(current());
    schedulePreview();
  };

  form?.addEventListener("input", changed);
  form?.addEventListener("change", changed);

  // The pop-up and how it opens decide whether there's anything to hide behind
  form?.addEventListener("change", showHidden);

  hideMenu?.addEventListener("select", (event) => {
    if (!(event instanceof CustomEvent)) return;

    const thing = hiddenIds.find((id) => id === event.detail?.value);

    if (thing === undefined || hidden.length >= 3) return;

    hidden = [...hidden, { thing }];
    showLists();
    changed();
  });
  crackerSwitch()?.addEventListener("change", showSlip);

  for (const add of page?.querySelectorAll("gw-button.card-add") ?? []) {
    add.addEventListener("click", () => {
      const list = ["front", "inside", "music"].find(
        (each): each is ListName => each === add.getAttribute("data-list"),
      );

      if (list !== undefined) askAddress({ list }, add);
    });
  }

  backgroundAdd?.addEventListener("select", (event) => {
    if (!(event instanceof CustomEvent)) return;

    const value: unknown = event.detail?.value;

    if (value === "web") {
      askAddress({ list: "background" }, backgroundAdd);

      return;
    }

    const shared = laidItems().find((item) => `use:${item.media.id}` === value);

    if (shared === undefined) return;

    background = shared.media;
    showLists();
    changed();
  });

  musicAdd?.addEventListener("select", (event) => {
    if (!(event instanceof CustomEvent)) return;

    const value: unknown = event.detail?.value;

    if (value === "web") {
      askAddress({ list: "music" }, musicAdd);

      return;
    }

    if (value === "abc") {
      askAbc(musicAdd);

      return;
    }

    if (value === "write") {
      openWriter();

      return;
    }

    if (isText(value)) chooseTune(value);
  });

  writeButton?.addEventListener("click", openWriter);

  // The music's settings change what's playing as they're picked
  tunePicker?.addEventListener("change", () => {
    if (tunePicker instanceof GwSelect && tunePicker.value !== ownTune) {
      chooseTune(tunePicker.value);
    }
  });

  instrumentPicker?.addEventListener("change", () => {
    if (instrumentPicker instanceof GwSelect) {
      chooseTune(`instrument:${instrumentPicker.value}`);
    }
  });

  playPicker?.addEventListener("change", () => {
    if (playPicker instanceof GwSelect) chooseTune(`mode:${playPicker.value}`);
  });

  startsPicker?.addEventListener("change", () => {
    if (!(startsPicker instanceof GwSegmented)) return;

    startsOut = startsPicker.value === "out";
    changed();
  });

  importAbcButton?.addEventListener("click", () => {
    askAbc(importAbcButton);
  });

  inkSign?.addEventListener("click", () => {
    void signIt(ink).then((signed) => {
      if (signed === undefined) return;

      ink = signed;
      showLists();
      changed();
    });
  });

  inkRemove?.addEventListener("click", () => {
    ink = undefined;
    showLists();
    changed();
  });

  // Played in from the tune as written, so a second go starts afresh
  handPlayButton?.addEventListener("click", () => {
    if (tune === undefined) return;

    const from = writtenOf(tune) ?? tune;

    void playItIn(from).then((played) => {
      if (played === undefined) return;

      written = from;
      tune = played;
      showLists();
      changed();
    });
  });

  handWrittenButton?.addEventListener("click", () => {
    const from = tune === undefined ? undefined : writtenOf(tune);

    if (from === undefined) return;

    tune = from;
    written = undefined;
    showLists();
    changed();
  });

  abcUse?.addEventListener("click", () => {
    if (!(abcInput instanceof GwInput) || !(abcPopover instanceof GwPopover)) {
      return;
    }

    const using = importAbc(abcInput.value).then((trouble) => {
      if (trouble !== undefined) {
        abcInput.error = trouble;
        abcInput.focus();

        return;
      }

      abcInput.value = "";
      abcPopover.close("used");
    });

    // Importing twice would add it twice, so the button takes no more presses
    if (abcUse instanceof GwButton) {
      abcUse.loading = true;
      void using.finally(() => {
        abcUse.loading = false;
      });
    }
  });

  webUse?.addEventListener("click", () => {
    const target = asking;

    if (
      !(webUrl instanceof GwInput) ||
      !(webPopover instanceof GwPopover) ||
      target === undefined
    ) {
      return;
    }

    const using = readWeb(target, webUrl.value).then((trouble) => {
      if (trouble !== undefined) {
        webUrl.error = trouble;
        webUrl.focus();

        return;
      }

      webPopover.close("used");
      showProblem(undefined);
      showLists();
      changed();
    });

    // Reading it twice would add it twice, so the button takes no more presses
    if (webUse instanceof GwButton) {
      webUse.loading = true;
      void using.finally(() => {
        webUse.loading = false;
      });
    }
  });

  // Shuffle keeps what's personal: the occasion typed, who it's to and from
  shuffleMenu?.addEventListener("select", (event) => {
    if (!(event instanceof CustomEvent)) return;

    const value: unknown = event.detail?.value;
    const tone = tones.find((each) => each === value);
    const now = readFields();

    const { card } = Effect.runSync(
      shuffleCard(
        tone === undefined
          ? { occasion: now.occasion }
          : { occasion: now.occasion, tone },
      ),
    );

    writeFields({
      ...fieldsOf(card),
      occasion: now.occasion === "" ? card.occasion : now.occasion,
      to: now.to,
      from: now.from,
    });
    changed();
  });

  stagePicker?.addEventListener("change", () => {
    if (!(stagePicker instanceof GwSegmented)) return;

    const stage = stages.find((each) => each === stagePicker.value);

    if (stage !== undefined) {
      wanted = stage;
      shown?.view.playTo(stage);
    }
  });

  /** Keeps the card on this device, answering with what went wrong. */
  const save = async () => {
    const fields = readFields();
    const occasionField = field("occasion");

    if (occasionField instanceof GwInput) occasionField.error = "";

    if (fields.occasion === "") {
      const trouble = "Say what it's for, such as Christmas.";

      if (occasionField instanceof GwInput) {
        occasionField.error = trouble;
        occasionField.focus();
      }

      return trouble;
    }

    const card = cardOf(fields);

    if (Option.isNone(card)) {
      const trouble = "Something in the card isn't right. Check each field.";

      showProblem(trouble);

      return trouble;
    }

    const savedNow = await Effect.runPromiseExit(
      Effect.gen(function* () {
        const id = cardId ?? (yield* newCardId);

        yield* saveCard(id, card.value);

        return id;
      }),
    );

    if (Exit.isFailure(savedNow)) {
      const trouble =
        "Couldn't keep the card on this device. Check the browser has room to store it.";

      showProblem(trouble);

      return trouble;
    }

    showProblem(undefined);

    const wasNew = cardId === undefined;

    cardId = savedNow.value;
    saved = card.value;
    dirty.markClean();
    showSaved();

    if (wasNew) history.replaceState(null, "", `/cards/${cardId}`);

    return undefined;
  };

  form?.addEventListener("submit", (event) => {
    event.preventDefault();

    // Saving mustn't run twice, so Save turns while it saves and takes no
    // more presses
    if (saveButton instanceof GwButton) saveButton.loading = true;

    void save().finally(() => {
      if (saveButton instanceof GwButton) saveButton.loading = false;
    });
  });

  deleteButton?.addEventListener("click", () => {
    if (deleteDialog instanceof GwDialog) deleteDialog.show();
  });

  deleteDialog?.addEventListener("close", () => {
    if (
      !(deleteDialog instanceof GwDialog) ||
      deleteDialog.returnValue !== "delete" ||
      cardId === undefined
    ) {
      return;
    }

    // Delete turns until the card's gone and the page moves to My cards
    if (deleteButton instanceof GwButton) deleteButton.loading = true;

    void Effect.runPromiseExit(deleteCard(cardId)).then((deleted) => {
      if (Exit.isFailure(deleted)) {
        if (deleteButton instanceof GwButton) deleteButton.loading = false;

        showProblem("Couldn't delete the card. Try again.");

        return;
      }

      dirty.dispose();
      location.assign("/cards");
    });
  });

  wholeButton?.addEventListener("click", () => {
    if (!(wholeDialog instanceof GwDialog) || !(wholeCopy instanceof GwCopy)) {
      return;
    }

    const card = cardOf(readFields());

    if (Option.isNone(card)) {
      showProblem("Something in the card isn't right. Check each field.");

      return;
    }

    // Sealing the card turns the button, which takes no more presses meanwhile
    if (wholeButton instanceof GwButton) wholeButton.loading = true;

    void Effect.runPromiseExit(wholeCardUrl(card.value, location.origin)).then(
      (made) => {
        if (wholeButton instanceof GwButton) wholeButton.loading = false;

        if (Exit.isFailure(made)) {
          showProblem("Couldn't put the card in a link. Try again.");

          return;
        }

        wholeCopy.value = made.value;
        wholeCopy.display = `${location.host}/c#…`;
        wholeDialog.show();
      },
    );
  });

  /** Shows what changed: the lists, Save and the preview. */
  const showChange = () => {
    showLists();
    changed();
  };

  registerEditorTools({
    read: async () => {
      const card = cardOf(readFields(), "Card");

      if (Option.isNone(card)) {
        return "Something in the card isn't right. Check each field.";
      }

      const link = await Effect.runPromiseExit(
        wholeCardUrl(card.value, location.origin),
      );

      return Exit.isSuccess(link)
        ? { spec: card.value, link: link.value }
        : "Couldn't put the card in a link.";
    },
    start: async (input) => {
      if (input.spec !== undefined) {
        if (input.template !== undefined) {
          return "Give a template or a spec, not both.";
        }

        const decoded = await Effect.runPromise(
          Effect.result(decodeCard(input.spec)),
        );

        if (Result.isFailure(decoded)) {
          return `That isn't a card spec: ${decoded.failure.message}`;
        }

        const missing = missingMedia(decoded.success);

        if (missing.length > 0) {
          return `The card names media it doesn't list: ${missing.join(", ")}.`;
        }

        images = new Map();
        await startFrom(decoded.success);

        const fields = fieldsOf(decoded.success);

        writeFields(
          input.occasion === undefined
            ? fields
            : { ...fields, occasion: input.occasion },
        );
        showChange();

        return undefined;
      }

      const from =
        input.template === undefined
          ? Effect.runSync(
              shuffleCard(
                input.tone === undefined
                  ? { occasion: input.occasion ?? "" }
                  : { occasion: input.occasion ?? "", tone: input.tone },
              ),
            ).card
          : templateById(input.template)?.card;

      if (from === undefined) return "There's no ready-made card with that id.";

      pictures.front.length = 0;
      pictures.inside.length = 0;
      background = undefined;
      music = undefined;
      tune = from.tune;
      play = from.play;
      startsOut = from.musicStarts === "out";
      images = new Map();

      const fields = fieldsOf(from);

      writeFields(
        input.occasion === undefined
          ? fields
          : { ...fields, occasion: input.occasion },
      );
      showChange();

      return undefined;
    },
    words: (input) => {
      writeFields({ ...readFields(), ...input });
      changed();

      return undefined;
    },
    design: (input) => {
      const now = readFields();
      const design = input.design ?? now.design;

      if (!isDesignId(design)) return "Pick a design first.";

      const own: readonly string[] = paletteIds[design];
      const keeps = input.design === undefined || input.design === now.design;
      const palette = input.palette ?? (keeps ? now.palette : own[0]) ?? "";

      if (!own.includes(palette)) {
        return `${palette} isn't one of ${design}'s colourways: ${own.join(", ")}.`;
      }

      writeFields({
        ...now,
        design,
        palette,
        effect: input.effect ?? now.effect,
        size: input.size ?? now.size,
        opening: input.opening ?? now.opening,
        cracker:
          input.cracker === undefined ? now.cracker : input.cracker ? "on" : "",
        popUp:
          input.popUp === undefined
            ? now.popUp
            : input.popUp === "none"
              ? ""
              : input.popUp,
      });
      changed();

      return undefined;
    },
    picture: async ({ url, on, fit }) => {
      const list = Match.value(on).pipe(
        Match.when("background", () => "background" as const),
        Match.when("front", () => "front" as const),
        Match.orElse(() => "inside" as const),
      );

      const page = on === "background" ? undefined : on;

      const target: Asking =
        page === undefined
          ? { list }
          : fit === undefined
            ? { list, on: page }
            : { list, on: page, fit };

      const trouble = await readWeb(target, url);

      if (trouble === undefined) showChange();

      return trouble;
    },
    music: async (url) => {
      const trouble = await readWeb({ list: "music" }, url);

      if (trouble === undefined) showChange();

      return trouble;
    },
    tune: async (input) => {
      const { abc, tune: id, mood, instrument } = input;

      if (abc !== undefined) {
        const trouble = await importAbc(abc);

        if (trouble !== undefined) return trouble;
      } else if (id !== undefined && !chooseTune(`tune:${id}`)) {
        return `There's no tune called ${id}. Tunes: ${tuneLibrary.map((each) => each.id).join(", ")}.`;
      }

      if (abc === undefined && id === undefined) {
        chooseTune(`make:${mood ?? "bright"}`);
      }

      if (instrument !== undefined) chooseTune(`instrument:${instrument}`);

      if (input.play !== undefined) chooseTune(`mode:${input.play}`);

      return undefined;
    },
    save,
    saveFor: saveForChat,
  });
};

// Saving for a chat: the card as it is now, shared where the device can
// share files, such as a phone, and downloaded otherwise

const isExportKind = Schema.is(Schema.Literals(exportKinds));

const deliver = async (file: File) => {
  if (navigator.canShare?.({ files: [file] }) === true) {
    const shared = await Effect.runPromiseExit(
      Effect.tryPromise(() => navigator.share({ files: [file] })),
    );

    // Closing the share sheet isn't a failure, only a change of mind
    if (Exit.isSuccess(shared)) return;
  }

  const url = URL.createObjectURL(file);

  h("a", { href: url, download: file.name }).click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 60_000);
};

/** Saves the card as it is now for a chat, answering with what went wrong. */
const saveForChat = async (kind: ExportKind) => {
  const card = cardOf(readFields(), "Card");

  if (Option.isNone(card)) {
    return "Something in the card isn't right. Check each field.";
  }

  if (exportMenu instanceof GwMenuButton) exportMenu.loading = true;

  showProblem(undefined);

  // Saved with its sound whatever this device's mute says, since it's for
  // someone else; the preview's sound board doesn't keep the track's bytes
  const music = kind === "mp4" ? await run(cardMusic(card.value)) : undefined;

  const made = await Effect.runPromiseExit(
    exportCard(card.value, kind, {
      images,
      music,
      gifWorker: startGifWorker,
    }),
  );

  if (exportMenu instanceof GwMenuButton) exportMenu.loading = false;

  if (Exit.isFailure(made)) {
    const error = Option.getOrUndefined(Exit.findErrorOption(made));
    const trouble = error?.message ?? "Couldn't save the card for a chat.";

    showProblem(trouble);

    return trouble;
  }

  await deliver(
    new File([made.value], exportName(card.value, kind), {
      type: exportTypes[kind].type,
    }),
  );

  return undefined;
};

exportMenu?.addEventListener("select", (event) => {
  if (!(event instanceof CustomEvent)) return;

  const kind: unknown = event.detail?.value;

  if (isExportKind(kind)) void saveForChat(kind);
});

for (const [element, icon] of [
  [header, phEnvelopeSimple],
  [exportMenu, phDownloadSimple],
  [shuffleMenu, phShuffle],
  [header?.querySelector(".card-back"), phArrowLeft],
  [deleteButton, phTrash],
  [wholeButton, phLinkSimple],
  ...[...(page?.querySelectorAll(".card-add") ?? [])].map(
    (add) => [add, phPlus] as const,
  ),
] as const) {
  element?.setAttribute("icon", icon);
}

if (shuffleMenu instanceof GwMenuButton) {
  shuffleMenu.items = [
    { value: "any", label: "Any", description: "Whatever suits the occasion" },
    ...tones.map((tone) => ({ value: tone, label: toneNames[tone] })),
  ];
}

for (const select of form?.querySelectorAll("gw-select") ?? []) {
  if (!(select instanceof GwSelect)) continue;

  if (select.name === "design") {
    select.options = designIds.map((id) => ({
      value: id,
      label: designNames[id],
      swatches: [
        designs[id].colours.paper,
        designs[id].colours.accent,
        designs[id].colours.foil,
      ],
    }));

    // The colourways and artworks follow the design, keeping the choice
    // where they can
    select.addEventListener("change", () => {
      showPalettes();
      showArts();
    });
  }

  if (select.name === "effect") {
    select.options = effectIds.map((id) => ({
      value: id,
      label: effectNames[id],
    }));
  }

  if (select.name === "size") {
    select.options = cardSizes.map((id) => ({
      value: id,
      label: sizeNames[id],
    }));
  }

  if (select.name === "opening") {
    select.options = openings.map((id) => ({
      value: id,
      label: openingNames[id],
    }));
  }

  if (select.name === "popUp") {
    select.options = [
      { value: "", label: "None" },
      ...popUpIds.map((id) => ({ value: id, label: popUpNames[id] })),
      ...sceneIds.map((id) => ({ value: id, label: sceneNames[id] })),
    ];
  }

  if (select.name === "light") {
    select.options = [
      { value: "", label: "None" },
      ...lightIds.map((id) => ({ value: id, label: lightNames[id] })),
    ];
  }
}

showPalettes();

showArts();

// Setting up the pickers and then the card are each a good deal of work for
// the page's components, so the page draws between them
await nextTurn();

await program();
