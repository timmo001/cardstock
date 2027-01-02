/**
 * Ready-made cards to start from, each a whole card, words and all, without
 * pictures, and with a built-in track where one suits the occasion.
 * Each has a category, as a card shop sorts its racks, an
 * occasion and a tone, which Browse filters by, and most categories have
 * funny ones beside the heartfelt ones. The app's Browse page and the CLI
 * share them, and a card made from one is an ordinary card, so changing a
 * template later changes no one's card.
 */
import {
  artIds,
  type ArtIdValue,
  type CardSizeValue,
  type DesignIdValue,
  type EffectIdValue,
  type OpeningValue,
  type PaletteIdValue,
  type PlayIdValue,
  type PopUpIdValue,
  type SceneIdValue,
  type TrackIdValue,
} from "./registry.ts";
import type { Card } from "./schema.ts";
import type { Tone } from "./shuffle.ts";

export const categories = [
  "Seasonal",
  "Birthdays",
  "Love",
  "Life events",
  "Well done",
  "Thank you",
  "Thinking of you",
  "Just because",
] as const;

export type Category = (typeof categories)[number];

export interface Template {
  /** A short, stable name for agents and links, such as `birthday-confetti`. */
  readonly id: string;
  /** What Browse calls it. */
  readonly name: string;
  readonly category: Category;
  /** How the words read. */
  readonly tone: Tone;
  /**
   * What makes it more than a card, in a line, for one Browse features
   * first: a pop-up book, a cracker, a world to look round. A plain card,
   * one of the basic templates, has none.
   */
  readonly featured?: string;
  readonly card: Card;
}

interface Words<Id extends DesignIdValue> {
  readonly occasion: string;
  /** Heartfelt without one. */
  readonly tone?: Tone;
  readonly design: Id;
  readonly palette?: PaletteIdValue<Id>;
  /** The artwork on its front; one picked steadily from the template's id without it. */
  readonly art?: ArtIdValue<Id>;
  readonly effect: EffectIdValue;
  readonly title: string;
  readonly message: string;
  /** A built-in track; the occasion's own without one, if it has one. */
  readonly track?: TrackIdValue;
  /** How whoever opens it plays the music by hand, if they do. */
  readonly play?: PlayIdValue;
  /** A pop-up scene that stands up as it opens, if it has one. */
  readonly popUp?: PopUpIdValue;
  /** Its size, if not portrait. */
  readonly size?: CardSizeValue;
  /** Whether its music starts once it's out of the envelope, not as it opens. */
  readonly musicStarts?: "out";
  /** How it opens, if not as a card. */
  readonly opening?: OpeningValue;
  /** A 3D scene, if it has one. */
  readonly scene?: SceneIdValue;
  /** Whether a cracker lies beside its envelope. */
  readonly cracker?: boolean;
  /** The words on the cracker's slip; a built-in joke without them. */
  readonly joke?: string;
  /** What makes it more than a card, for one Browse features. */
  readonly featured?: string;
}

/** What a template adds to a plain card, each only when it has it. */
type Extras = {
  -readonly [
    Key in
      | "size"
      | "musicStarts"
      | "popUp"
      | "opening"
      | "scene"
      | "cracker"
      | "joke"
      | "palette"
      | "art"
  ]?: Card[Key];
};

/** The track a card gets for its occasion, when its template names none. */
const occasionTracks: ReadonlyArray<readonly [string, TrackIdValue]> = [
  ["Christmas", "jingle-bells-chimes"],
  ["Birthday", "birthday-music-box"],
  ["New baby", "lullaby-music-box"],
  ["New Year", "auld-lang-syne-piano"],
  ["Leaving", "auld-lang-syne-piano"],
  ["Retirement", "auld-lang-syne-piano"],
  ["Wedding", "canon-harp-celesta"],
  ["Engagement", "canon-harp-celesta"],
  ["Anniversary", "canon-harp-celesta"],
  ["Valentine's Day", "canon-harp-celesta"],
  ["Congratulations", "sunny-kalimba-marimba"],
  ["Thank you", "sunny-kalimba-marimba"],
  ["Graduation", "sunny-kalimba-marimba"],
  ["Exams", "sunny-kalimba-marimba"],
  ["New job", "sunny-kalimba-marimba"],
];

/** The built-in track that suits an occasion, if one does. */
export const trackFor = (occasion: string) =>
  occasionTracks.find(
    ([name]) => name.toLowerCase() === occasion.toLowerCase(),
  )?.[1];

/** Artworks that only suit one occasion, which a template for another never picks. */
const artOccasions = new Map<string, string>([["candles", "Birthday"]]);

/**
 * An artwork for a template that doesn't name one, picked from its id so
 * it's the same every time, and the design's racks vary along their length.
 */
const artFor = (id: string, design: DesignIdValue, occasion: string) => {
  const own = artIds[design].filter(
    (art) => (artOccasions.get(art) ?? occasion) === occasion,
  );

  // Ids are plain ASCII, so each character code is one letter
  let sum = 0;

  for (let index = 0; index < id.length; index++) sum += id.charCodeAt(index);

  return own.length < 2 ? undefined : own[sum % own.length];
};

const template = <Id extends DesignIdValue>(
  id: string,
  name: string,
  category: Category,
  words: Words<Id>,
): Template => {
  const track = words.track ?? trackFor(words.occasion);

  const card = {
    version: 1 as const,
    occasion: words.occasion,
    design: words.design,
    effect: words.effect,
    front: { title: words.title },
    inside: { message: words.message, from: "" },
    media: [],
  };

  const scored =
    track === undefined
      ? card
      : words.play === undefined
        ? { ...card, track }
        : { ...card, track, play: words.play };

  // Only what it has, so each is an ordinary card with nothing left empty
  const extras: Extras = {};

  if (words.size !== undefined) extras.size = words.size;

  if (words.musicStarts !== undefined && track !== undefined) {
    extras.musicStarts = words.musicStarts;
  }

  if (words.popUp !== undefined) extras.popUp = words.popUp;

  if (words.opening !== undefined) extras.opening = words.opening;

  if (words.scene !== undefined) extras.scene = words.scene;

  if (words.cracker === true) extras.cracker = true;

  if (words.joke !== undefined) extras.joke = words.joke;

  if (words.palette !== undefined) extras.palette = words.palette;

  const art = words.art ?? artFor(id, words.design, words.occasion);

  if (art !== undefined) extras.art = art;

  const made = {
    id,
    name,
    category,
    tone: words.tone ?? "heartfelt",
    card: { ...scored, ...extras },
  };

  return words.featured === undefined
    ? made
    : { ...made, featured: words.featured };
};

export const templates: readonly Template[] = [
  template("christmas-wreath", "Wreath", "Seasonal", {
    occasion: "Christmas",
    design: "christmas",
    art: "wreath",
    effect: "snow",
    title: "Merry Christmas",
    message:
      "Wishing you a warm and happy Christmas, with good food, good company and a bit of peace and quiet. Here's to the year ahead.",
    track: "silent-night-harp",
  }),
  template("christmas-greetings", "Season's greetings", "Seasonal", {
    occasion: "Christmas",
    design: "christmas",
    palette: "red",
    effect: "sparkle",
    title: "Season's Greetings",
    message:
      "Thinking of you all this Christmas, and sending love for the New Year.",
    track: "winter-carol-choir",
  }),
  template("christmas-cosy", "Cosy Christmas", "Seasonal", {
    occasion: "Christmas",
    design: "any",
    palette: "kraft",
    effect: "snow",
    title: "Happy Christmas",
    message: "Hope this Christmas is a cosy one. Lots of love to you all.",
    track: "jingle-bells-chimes",
  }),
  template("christmas-sprouts", "Hold the sprouts", "Seasonal", {
    occasion: "Christmas",
    tone: "funny",
    design: "christmas",
    palette: "red",
    effect: "snow",
    title: "Ho Ho Hold the Sprouts",
    message:
      "Wishing you more presents than sprouts and a paper hat that actually fits. Save me a mince pie.",
  }),
  template("christmas-yule", "Yule love this", "Seasonal", {
    occasion: "Christmas",
    tone: "punny",
    design: "christmas",
    palette: "midnight",
    effect: "sparkle",
    title: "Yule Love This",
    message:
      "Sorry, I've been saving that one all year. Snow much love to you all.",
    track: "winter-carol-choir",
  }),
  template("christmas-board-game", "Board game", "Seasonal", {
    occasion: "Christmas",
    tone: "dry",
    design: "any",
    palette: "white",
    effect: "snow",
    title: "It's Christmas Again",
    message:
      "Another year, another argument about the rules of the board game. Merry Christmas, all the same.",
    track: "jingle-bells-chimes",
  }),
  template("christmas-baubles", "Ring the baubles", "Seasonal", {
    occasion: "Christmas",
    tone: "sweet",
    design: "christmas",
    palette: "midnight",
    effect: "snow",
    title: "Merry Christmas",
    message:
      "Go on, give the baubles a tap. Wishing you a very merry Christmas and a bright New Year.",
    track: "jingle-bells-chimes",
    play: "baubles",
    featured:
      "Baubles hang inside the cover. Each tap plays a few more notes of Jingle Bells, so they play it themselves.",
  }),
  template("christmas-music-box", "Music box", "Seasonal", {
    occasion: "Christmas",
    design: "christmas",
    effect: "sparkle",
    title: "Season's Greetings",
    message:
      "Turn the handle and let it play. Sending you all our love this Christmas.",
    track: "jingle-bells-chimes",
    play: "crank",
    featured:
      "A music box inside the cover. Turn its handle and the music plays as it's wound, coasting to a stop.",
  }),
  template("christmas-pop-up-tree", "Pop-up tree", "Seasonal", {
    occasion: "Christmas",
    tone: "sweet",
    design: "christmas",
    effect: "snow",
    title: "Merry Christmas",
    message:
      "Tap the tree and it'll light up, which is more than I can say for ours. Wishing you a lovely Christmas.",
    track: "jingle-bells-chimes",
    popUp: "tree",
    featured:
      "A paper tree stands up from the fold as it opens. Tap it and its lights come on.",
  }),
  template("christmas-pop-up-village", "Snowy village", "Seasonal", {
    occasion: "Christmas",
    design: "christmas",
    palette: "midnight",
    effect: "snow",
    title: "Season's Greetings",
    message:
      "Wishing you warm windows, good company and a quiet moment or two this Christmas.",
    track: "silent-night-harp",
    popUp: "village",
    featured:
      "A snowy paper village stands up in layers as it opens. Tap it to light the windows.",
  }),
  template("christmas-village-book", "Village pop-up book", "Seasonal", {
    occasion: "Christmas",
    design: "christmas",
    palette: "midnight",
    effect: "snow",
    title: "Season's Greetings",
    message:
      "A little village for you, lights on and kettle boiling. Wishing you a peaceful Christmas.",
    track: "silent-night-harp",
    opening: "pop-up",
    popUp: "village",
    featured:
      "Opens flat on the table as a pop-up book. The village unfolds across both pages, every piece comes to life when tapped, and the message follows.",
  }),
  template("christmas-tree-book", "Tree pop-up book", "Seasonal", {
    occasion: "Christmas",
    tone: "sweet",
    design: "christmas",
    palette: "red",
    effect: "snow",
    title: "Merry Christmas",
    message:
      "Give everything a tap, there's more in there than you'd think. Have a wonderful Christmas.",
    track: "jingle-bells-chimes",
    opening: "pop-up",
    popUp: "tree",
    featured:
      "A pop-up book with the Christmas tree scene across the spread, each piece lighting up or moving when it's tapped.",
  }),
  template("christmas-snow-globe", "Snow globe", "Seasonal", {
    occasion: "Christmas",
    design: "christmas",
    effect: "snow",
    title: "Merry Christmas",
    message:
      "Give it a shake. Wishing you a calm, snowy and very merry Christmas.",
    track: "jingle-bells-chimes",
    scene: "globe",
    featured:
      "A 3D snow globe sits on the open book. Tap the glass to shake the snow, or a cottage to light it.",
  }),
  template("christmas-winter-village", "Winter village", "Seasonal", {
    occasion: "Christmas",
    design: "christmas",
    palette: "midnight",
    effect: "snow",
    title: "Season's Greetings",
    message:
      "Have a wander round. Wishing you a warm Christmas and a bright New Year.",
    track: "silent-night-harp",
    scene: "winter-village",
    featured:
      "The card opens and the view dives through it into a 3D village at night. Look round, and tap the houses, the tree and the lamps to light them.",
  }),
  template("christmas-cracker", "Cracker", "Seasonal", {
    occasion: "Christmas",
    tone: "funny",
    design: "christmas",
    palette: "red",
    effect: "snow",
    title: "Merry Christmas",
    message:
      "Hope the hat fits and the joke's no worse than usual. Have a cracking Christmas.",
    track: "winter-carol-choir",
    cracker: true,
    featured:
      "A cracker lies beside the envelope. Pull it for a bang, a paper hat, a little brass top and a joke, then open the card.",
  }),
  template("christmas-cracker-book", "Cracker and pop-up book", "Seasonal", {
    occasion: "Christmas",
    tone: "sweet",
    design: "christmas",
    effect: "snow",
    title: "Merry Christmas",
    message:
      "Cracker first, then the good bit. Wishing you a very merry Christmas.",
    track: "jingle-bells-chimes",
    cracker: true,
    joke: "Open the envelope next. There's a village in it.",
    opening: "pop-up",
    popUp: "village",
    featured:
      "Pull the cracker first, for a slip that says what's coming, then the card opens as a pop-up book with the village across it.",
  }),
  template("christmas-cracker-world", "Cracker and village", "Seasonal", {
    occasion: "Christmas",
    tone: "cheeky",
    design: "christmas",
    palette: "midnight",
    effect: "snow",
    title: "Season's Greetings",
    message:
      "Bang, hat, joke, village. That's Christmas sorted. Have a lovely one.",
    track: "winter-carol-choir",
    cracker: true,
    scene: "winter-village",
    featured:
      "A cracker to pull, then a card that dives into the 3D village to look round.",
  }),
  template("christmas-letter", "Christmas letter", "Seasonal", {
    occasion: "Christmas",
    design: "any",
    palette: "ink",
    effect: "snow",
    title: "Happy Christmas",
    message:
      "A proper letter this year, because a card never has enough room. It's been a big year, and I'm so glad you were part of it. Here's to a quiet Christmas, a long lie-in and a better one to come.",
    track: "acoustic-hearth-guitar",
    opening: "letter",
    featured:
      "No card to turn: from the envelope straight to the whole message, full screen, like a letter. Room for a long one.",
  }),
  template("christmas-wide", "Wide and full screen", "Seasonal", {
    occasion: "Christmas",
    design: "any",
    palette: "kraft",
    effect: "snow",
    title: "Merry Christmas",
    message:
      "Wishing you all the best this Christmas, from all of us here. Have a good rest.",
    track: "winter-carol-choir",
    size: "landscape",
    opening: "grow",
    featured:
      "A wide, landscape card that opens, then grows to fill the screen with its message.",
  }),
  template("christmas-straight-out", "Music from the start", "Seasonal", {
    occasion: "Christmas",
    design: "christmas",
    palette: "red",
    effect: "sparkle",
    title: "Season's Greetings",
    message: "Turn it up. Wishing you a joyful Christmas.",
    track: "winter-carol-choir",
    musicStarts: "out",
    featured:
      "The carol starts the moment the card's out of its envelope, rather than when it opens.",
  }),
  template("new-year", "New Year", "Seasonal", {
    occasion: "New Year",
    design: "any",
    palette: "ink",
    effect: "sparkle",
    title: "Happy New Year",
    message:
      "Here's to a year of good things. Thank you for being part of the last one.",
  }),
  template("new-year-page", "Midnight", "Seasonal", {
    occasion: "New Year",
    design: "any",
    palette: "ink",
    effect: "sparkle",
    title: "Happy New Year",
    message:
      "Here's to the one coming. Thank you for being in the last one. See you on the other side.",
    track: "auld-lang-syne-piano",
    opening: "page",
    featured:
      "No envelope at all: the message is there from the start, full screen, under falling sparkle.",
  }),
  template("new-year-resolutions", "Resolutions", "Seasonal", {
    occasion: "New Year",
    tone: "funny",
    design: "birthday",
    palette: "midnight",
    effect: "confetti",
    title: "New Year, Same Me",
    message:
      "Here's to a year of good intentions, at least until February. Cheers to the next one.",
  }),
  template("easter-sunshine", "Sunshine", "Seasonal", {
    occasion: "Easter",
    tone: "sweet",
    design: "any",
    palette: "sky",
    effect: "sparkle",
    title: "Happy Easter",
    message:
      "Wishing you a lovely Easter, full of sunshine and far too much chocolate.",
  }),
  template("easter-egg", "Egg-cellent", "Seasonal", {
    occasion: "Easter",
    tone: "punny",
    design: "birthday",
    effect: "confetti",
    title: "Have an Egg-cellent Easter",
    message:
      "Hope the Easter bunny is good to you. Don't eat it all at once. Or do.",
  }),
  template("halloween-treats", "Treats", "Seasonal", {
    occasion: "Halloween",
    tone: "funny",
    design: "any",
    palette: "ink",
    effect: "sparkle",
    title: "Happy Halloween",
    message:
      "Wishing you more treats than tricks, and a costume nobody can guess.",
  }),
  template("halloween-fang", "Fang-tastic", "Seasonal", {
    occasion: "Halloween",
    tone: "punny",
    design: "christmas",
    palette: "midnight",
    effect: "sparkle",
    title: "Have a Fang-tastic Halloween",
    message: "Hope it's a scream. Sorry, I had to.",
  }),
  template("mothers-day", "For Mum", "Seasonal", {
    occasion: "Mother's Day",
    design: "anniversary",
    effect: "hearts",
    title: "Happy Mother's Day",
    message:
      "Thank you for everything you do, and everything you've done. Love you, Mum.",
  }),
  template("mothers-day-best", "Best Mum", "Seasonal", {
    occasion: "Mother's Day",
    tone: "funny",
    design: "birthday",
    palette: "blush",
    effect: "confetti",
    title: "World's Best Mum",
    message:
      "Thanks for putting up with me. I know it wasn't always easy. Mostly my fault.",
  }),
  template("fathers-day", "For Dad", "Seasonal", {
    occasion: "Father's Day",
    design: "any",
    palette: "ink",
    effect: "sparkle",
    title: "Happy Father's Day",
    message:
      "Thank you for always being there, and for all the terrible jokes. Love you, Dad.",
  }),
  template("fathers-day-jokes", "Dad jokes", "Seasonal", {
    occasion: "Father's Day",
    tone: "punny",
    design: "any",
    palette: "kraft",
    effect: "confetti",
    title: "Happy Father's Day",
    message:
      "I'd tell you a dad joke, but you've heard them all. You told them to me.",
  }),
  template("birthday-confetti", "Confetti", "Birthdays", {
    occasion: "Birthday",
    design: "birthday",
    effect: "confetti",
    title: "Happy Birthday!",
    message: "Have the best day. You deserve all the cake.",
  }),
  template("birthday-here-is-to-you", "Here's to you", "Birthdays", {
    occasion: "Birthday",
    design: "birthday",
    palette: "midnight",
    effect: "sparkle",
    title: "Here's to You",
    message:
      "Another year older and somehow still getting better. Have a brilliant birthday.",
  }),
  template("birthday-classic", "Classic", "Birthdays", {
    occasion: "Birthday",
    design: "any",
    palette: "sky",
    effect: "confetti",
    title: "Happy Birthday",
    message: "Wishing you a wonderful day and a year full of good things.",
  }),
  template("birthday-belated", "Belated", "Birthdays", {
    occasion: "Birthday",
    design: "birthday",
    palette: "blush",
    effect: "confetti",
    title: "Happy Belated Birthday",
    message:
      "Late, but no less meant. I hope it was a great day and the celebrations are still going.",
  }),
  template("birthday-vintage", "Not old, vintage", "Birthdays", {
    occasion: "Birthday",
    tone: "funny",
    design: "birthday",
    effect: "confetti",
    title: "Not Old, Vintage",
    message:
      "You're not getting older, you're becoming a classic. Eat the cake. All of it. It's the law today.",
  }),
  template("birthday-candles", "Fire brigade", "Birthdays", {
    occasion: "Birthday",
    tone: "cheeky",
    design: "birthday",
    palette: "midnight",
    effect: "confetti",
    title: "Look Who's Older",
    message:
      "Don't worry about the candles, the fire brigade's on standby. Have a great day, and act your age tomorrow.",
    popUp: "cake",
    featured:
      "A paper cake rises from the fold with its candles lit. Tap it to blow them out.",
  }),
  template("birthday-cake-book", "Cake pop-up book", "Birthdays", {
    occasion: "Birthday",
    tone: "sweet",
    design: "birthday",
    effect: "confetti",
    title: "Happy Birthday",
    message: "Make a wish and blow. Hope your day's as lovely as you are.",
    opening: "pop-up",
    popUp: "cake",
    featured:
      "A pop-up book with the cake across both pages. Tap the candles to blow them out, and the message follows.",
  }),
  template("birthday-play-it", "Play it yourself", "Birthdays", {
    occasion: "Birthday",
    tone: "cheeky",
    design: "birthday",
    palette: "midnight",
    effect: "confetti",
    title: "Happy Birthday",
    message:
      "I'm not singing it, so you'll have to play it yourself. Have a brilliant day.",
    track: "birthday-celesta-harp",
    play: "baubles",
    featured:
      "Baubles inside the cover play Happy Birthday a few notes at a time, as fast or as slow as they're tapped.",
  }),
  template("birthday-music-box", "Birthday music box", "Birthdays", {
    occasion: "Birthday",
    design: "birthday",
    palette: "blush",
    effect: "sparkle",
    title: "Happy Birthday",
    message: "Wind it up and let it play. Have the loveliest day.",
    track: "birthday-music-box",
    play: "crank",
    featured:
      "A music box inside the cover plays Happy Birthday as its handle's turned.",
  }),
  template("birthday-tall", "Tall and full screen", "Birthdays", {
    occasion: "Birthday",
    design: "any",
    palette: "sky",
    effect: "confetti",
    title: "Happy Birthday",
    message:
      "A tall card for a tall order: have the best day, and a better year.",
    size: "tall",
    opening: "grow",
    featured:
      "A tall, slim card that opens, then grows to fill the screen with its message.",
  }),
  template("birthday-melon", "One in a melon", "Birthdays", {
    occasion: "Birthday",
    tone: "punny",
    design: "any",
    palette: "sky",
    effect: "sparkle",
    title: "You're One in a Melon",
    message: "Sorry, I couldn't resist. Have a berry happy day.",
  }),
  template("birthday-again", "Again", "Birthdays", {
    occasion: "Birthday",
    tone: "dry",
    design: "any",
    palette: "white",
    effect: "sparkle",
    title: "Happy Birthday, I Suppose",
    message:
      "Another year has passed, as they tend to. Have a reasonably good day.",
  }),
  template("anniversary-rings", "Rings", "Love", {
    occasion: "Anniversary",
    design: "anniversary",
    palette: "navy",
    effect: "hearts",
    title: "Happy Anniversary",
    message: "Another year of you and me. I'd choose you all over again.",
    popUp: "heart",
    featured:
      "A layered paper heart stands up as it opens, and beats when it's tapped.",
  }),
  template("anniversary-stuck", "Stuck with me", "Love", {
    occasion: "Anniversary",
    tone: "cheeky",
    design: "anniversary",
    effect: "hearts",
    title: "Still Not Sick of You",
    message:
      "Another year and you still laugh at my jokes. Mostly. Love you, even when you steal the duvet.",
  }),
  template("valentine", "Valentine", "Love", {
    occasion: "Valentine's Day",
    design: "anniversary",
    effect: "hearts",
    title: "Be Mine",
    message: "You make every ordinary day better. Happy Valentine's Day.",
  }),
  template("valentine-latte", "A latte", "Love", {
    occasion: "Valentine's Day",
    tone: "punny",
    design: "birthday",
    palette: "blush",
    effect: "hearts",
    title: "I Love You a Latte",
    message: "You make my heart skip a beet. Happy Valentine's Day.",
  }),
  template("engagement", "Engagement", "Love", {
    occasion: "Engagement",
    design: "anniversary",
    palette: "sage",
    effect: "sparkle",
    title: "Congratulations on Your Engagement",
    message:
      "What wonderful news. Wishing you both all the happiness in the world.",
  }),
  template("wedding", "Wedding", "Love", {
    occasion: "Wedding",
    design: "anniversary",
    palette: "sage",
    effect: "sparkle",
    title: "Congratulations on Your Wedding",
    message:
      "Wishing you both a lifetime of love, laughter and adventures together.",
    popUp: "arch",
    featured:
      "A paper wedding arch stands up as it opens. Tap it and petals fall through it.",
  }),
  template("wedding-arch-book", "Arch pop-up book", "Love", {
    occasion: "Wedding",
    design: "anniversary",
    palette: "blush",
    effect: "sparkle",
    title: "To the Happy Couple",
    message:
      "What a day. Wishing you both every happiness, today and all the days after.",
    opening: "pop-up",
    popUp: "arch",
    featured:
      "A pop-up book with the wedding arch across the spread. Tap it for falling petals, and the message follows.",
  }),
  template("valentine-heart-book", "Heart pop-up book", "Love", {
    occasion: "Valentine's Day",
    tone: "sweet",
    design: "anniversary",
    palette: "blush",
    effect: "hearts",
    title: "Be Mine",
    message: "Tap it. That's what you do to mine. Happy Valentine's Day.",
    opening: "pop-up",
    popUp: "heart",
    featured:
      "A pop-up book with the heart across both pages, beating when it's tapped.",
  }),
  template("anniversary-square", "Square", "Love", {
    occasion: "Anniversary",
    design: "anniversary",
    palette: "sage",
    effect: "hearts",
    title: "Happy Anniversary",
    message: "Here's to us, and to however many more years you'll have me.",
    size: "square",
    featured:
      "A square card, the shape of a framed print, that opens like any other.",
  }),
  template("wedding-remote", "The remote", "Love", {
    occasion: "Wedding",
    tone: "funny",
    design: "any",
    palette: "white",
    effect: "hearts",
    title: "Happily Ever After",
    message:
      "Congratulations on finding someone who'll put up with you forever. Here's to fair turns with the remote.",
  }),
  template("new-home", "New home", "Life events", {
    occasion: "New home",
    design: "any",
    palette: "kraft",
    effect: "sparkle",
    title: "Welcome Home",
    message: "Congratulations on your new home. May it be full of happy times.",
    popUp: "house",
    featured:
      "A little paper house stands up as it opens. Tap it to light its windows.",
  }),
  template("new-home-book", "House pop-up book", "Life events", {
    occasion: "New home",
    tone: "sweet",
    design: "any",
    palette: "white",
    effect: "sparkle",
    title: "Welcome Home",
    message:
      "Keys, kettle, and a house full of good times to come. Congratulations.",
    opening: "pop-up",
    popUp: "house",
    featured:
      "A pop-up book with the house across the spread, its windows lighting when tapped.",
  }),
  template("new-baby-lullaby", "Lullaby", "Life events", {
    occasion: "New baby",
    tone: "sweet",
    design: "any",
    palette: "sky",
    effect: "sparkle",
    title: "Hello, Little One",
    message:
      "Something to wind up at bedtime. Congratulations, and lots of love to you all.",
    track: "lullaby-music-box",
    play: "crank",
    featured:
      "A music box inside the cover plays a lullaby as its handle's turned, slowing as it winds down.",
  }),
  template("new-home-boxes", "Boxes", "Life events", {
    occasion: "New home",
    tone: "funny",
    design: "any",
    palette: "white",
    effect: "confetti",
    title: "New Pad, Who Dis?",
    message:
      "May the boxes unpack themselves and the Wi-Fi reach every room. When's the housewarming?",
  }),
  template("new-baby", "New baby", "Life events", {
    occasion: "New baby",
    design: "any",
    palette: "sky",
    effect: "sparkle",
    title: "Hello, Little One",
    message:
      "Congratulations on your beautiful new arrival. Wishing you all lots of love, and some sleep.",
  }),
  template("new-baby-boss", "Tiny boss", "Life events", {
    occasion: "New baby",
    tone: "funny",
    design: "birthday",
    palette: "blush",
    effect: "confetti",
    title: "Welcome to the World",
    message:
      "Congratulations on your new tiny boss. Say goodbye to sleep, and hello to the best thing ever.",
  }),
  template("new-job", "New job", "Life events", {
    occasion: "New job",
    tone: "funny",
    design: "any",
    palette: "sky",
    effect: "confetti",
    title: "Good Luck in the New Job",
    message:
      "They don't know how lucky they are. Try not to eat all the biscuits on day one.",
  }),
  template("leaving", "Leaving", "Life events", {
    occasion: "Leaving",
    tone: "funny",
    design: "any",
    palette: "ink",
    effect: "confetti",
    title: "Sorry You're Leaving",
    message:
      "Who's going to laugh at our jokes now? Good luck with everything, and stay in touch.",
  }),
  template("graduation", "Graduate", "Life events", {
    occasion: "Graduation",
    design: "birthday",
    palette: "midnight",
    effect: "confetti",
    title: "Congratulations, Graduate",
    message: "All that hard work has paid off. So proud of you.",
  }),
  template("retirement", "Gone fishing", "Life events", {
    occasion: "Retirement",
    tone: "funny",
    design: "any",
    palette: "kraft",
    effect: "confetti",
    title: "Gone Fishing",
    message:
      "No more alarms, no more meetings, no more pretending to like spreadsheets. Enjoy every minute.",
  }),
  template("retirement-next", "What's next", "Life events", {
    occasion: "Retirement",
    design: "anniversary",
    palette: "navy",
    effect: "sparkle",
    title: "Happy Retirement",
    message:
      "Congratulations on a wonderful career. Enjoy everything that comes next.",
  }),
  template("congratulations", "Well done", "Well done", {
    occasion: "Congratulations",
    design: "birthday",
    palette: "midnight",
    effect: "confetti",
    title: "Congratulations!",
    message: "You did it! So proud of you. Time to celebrate.",
  }),
  template("congratulations-did-a-thing", "Did a thing", "Well done", {
    occasion: "Congratulations",
    tone: "funny",
    design: "birthday",
    effect: "confetti",
    title: "You Did a Thing!",
    message:
      "Look at you, being all impressive. Time to celebrate. Drinks are on you.",
  }),
  template("congratulations-annoying", "Annoyingly good", "Well done", {
    occasion: "Congratulations",
    tone: "dry",
    design: "any",
    palette: "white",
    effect: "sparkle",
    title: "Not Bad at All",
    message:
      "You've done rather well, which is very annoying. Well done. I'm proud of you, don't tell anyone.",
  }),
  template("exams", "Exams", "Well done", {
    occasion: "Exams",
    tone: "cheeky",
    design: "birthday",
    effect: "confetti",
    title: "You Passed!",
    message:
      "I never doubted you for a second. Well, maybe a second. Congratulations!",
  }),
  template("good-luck", "Good luck", "Well done", {
    occasion: "Good luck",
    design: "any",
    palette: "sky",
    effect: "sparkle",
    title: "Good Luck",
    message: "You've got this. Thinking of you and keeping everything crossed.",
  }),
  template("thank-you", "Thank you", "Thank you", {
    occasion: "Thank you",
    design: "any",
    effect: "sparkle",
    title: "Thank You",
    message: "Thank you so much. It really meant a lot, and I won't forget it.",
  }),
  template("thank-you-everything", "For everything", "Thank you", {
    occasion: "Thank you",
    design: "birthday",
    palette: "blush",
    effect: "confetti",
    title: "Thank You for Everything",
    message:
      "Thank you for all your patience, help and encouragement. It made all the difference.",
  }),
  template("thank-you-latte", "Thanks a latte", "Thank you", {
    occasion: "Thank you",
    tone: "punny",
    design: "any",
    palette: "kraft",
    effect: "sparkle",
    title: "Thanks a Latte",
    message: "You really bean there for me. Thank you so much.",
  }),
  template("thank-you-biscuit", "A biscuit", "Thank you", {
    occasion: "Thank you",
    tone: "funny",
    design: "birthday",
    effect: "confetti",
    title: "You're a Legend",
    message:
      "Thank you. I owe you one, and possibly a biscuit. Cheers, you star.",
  }),
  template("thank-you-teacher", "Teacher", "Thank you", {
    occasion: "Thank you teacher",
    tone: "sweet",
    design: "any",
    palette: "sky",
    effect: "sparkle",
    title: "Thank You, Teacher",
    message:
      "Thank you for a brilliant year, and for all your patience. You made learning fun.",
  }),
  template("get-well", "Get well", "Thinking of you", {
    occasion: "Get well",
    design: "any",
    palette: "sky",
    effect: "sparkle",
    title: "Get Well Soon",
    message:
      "Sorry to hear you're under the weather. Rest up, and I hope you're feeling better very soon.",
  }),
  template("get-well-biscuits", "Biscuits", "Thinking of you", {
    occasion: "Get well",
    tone: "funny",
    design: "any",
    palette: "sky",
    effect: "sparkle",
    title: "Feel Better Soon",
    message:
      "I hear the best medicine is laughter, but biscuits are a close second. Hurry up and get better, we miss you.",
  }),
  template("thinking-of-you", "Thinking of you", "Thinking of you", {
    occasion: "Thinking of you",
    design: "anniversary",
    palette: "sage",
    effect: "none",
    title: "Thinking of You",
    message: "Just a little note to say I'm thinking of you.",
  }),
  template("sending-a-hug", "A hug", "Thinking of you", {
    occasion: "Thinking of you",
    tone: "sweet",
    design: "anniversary",
    palette: "blush",
    effect: "hearts",
    title: "Sending a Hug",
    message: "Here's a hug in card form. Hope you're doing OK. Lots of love.",
  }),
  template("sorry", "Sorry", "Thinking of you", {
    occasion: "Sorry",
    tone: "sweet",
    design: "anniversary",
    palette: "blush",
    effect: "hearts",
    title: "I'm Sorry",
    message: "I got it wrong, and I'm sorry. Can we start again?",
  }),
  template("sympathy", "With sympathy", "Thinking of you", {
    occasion: "Sympathy",
    design: "any",
    effect: "none",
    title: "With Sympathy",
    message:
      "Thinking of you and sending all my love. I'm here whenever you need me.",
  }),
  template("sympathy-quiet", "A quiet one", "Thinking of you", {
    occasion: "Sympathy",
    design: "anniversary",
    palette: "sage",
    effect: "none",
    title: "With Love",
    message:
      "There aren't any right words, so I'll just say I'm thinking of you, and I'm here. No need to reply.",
    opening: "page",
    featured:
      "Nothing to open and nothing falling: just the words, quietly, full screen.",
  }),
  template("just-because", "Just because", "Just because", {
    occasion: "Just because",
    tone: "sweet",
    design: "any",
    effect: "sparkle",
    title: "Just Because",
    message: "No special reason. Just wanted to say you're brilliant.",
  }),
  template("just-because-post", "Not a bill", "Just because", {
    occasion: "Just because",
    tone: "funny",
    design: "birthday",
    palette: "blush",
    effect: "confetti",
    title: "Hello, You",
    message:
      "No reason. I just thought you'd like some post that isn't a bill. Have a lovely day.",
  }),
  template("just-because-friend", "Friend", "Just because", {
    occasion: "Friendship",
    design: "any",
    palette: "kraft",
    effect: "sparkle",
    title: "Thanks for Being You",
    message:
      "Just wanted to say how glad I am to have you around. Here's to many more years of nonsense.",
  }),
  // Christmas, for the ones that don't fit the usual card
  template("christmas-across-the-miles", "Across the miles", "Seasonal", {
    occasion: "Christmas",
    design: "christmas",
    palette: "midnight",
    effect: "snow",
    title: "Thinking of You This Christmas",
    message:
      "Too far away to pull a cracker with, but not too far to think of you. Merry Christmas from over here.",
  }),
  template("christmas-first-here", "First Christmas here", "Seasonal", {
    occasion: "Christmas",
    tone: "sweet",
    design: "christmas",
    effect: "snow",
    title: "Your First Christmas Here",
    message:
      "New place, same you. Hope your first Christmas in it is a cosy one.",
  }),
  template("christmas-secret-santa", "Secret Santa", "Seasonal", {
    occasion: "Christmas",
    tone: "cheeky",
    design: "christmas",
    palette: "red",
    effect: "snow",
    title: "From Your Secret Santa",
    message:
      "I'll never tell. Just know I put at least four minutes of thought into it. Merry Christmas.",
  }),
  template("christmas-in-between", "The in-between days", "Seasonal", {
    occasion: "Christmas",
    tone: "dry",
    design: "any",
    palette: "kraft",
    effect: "snow",
    title: "Happy Whatever Day It Is",
    message:
      "Hope you're deep in the days between Christmas and New Year, eating cheese and not knowing what day it is.",
  }),
  template("christmas-quiet", "A quiet Christmas", "Seasonal", {
    occasion: "Christmas",
    design: "any",
    palette: "ink",
    effect: "snow",
    title: "Thinking of You",
    message:
      "I know this one's hard. Thinking of you this Christmas, and here if you want company or quiet.",
    track: "silent-night-harp",
  }),
  template("christmas-teacher", "For a teacher", "Seasonal", {
    art: "star",
    occasion: "Christmas",
    tone: "sweet",
    design: "christmas",
    palette: "red",
    effect: "snow",
    title: "Merry Christmas",
    message:
      "Thank you for a brilliant term. Have a lovely, restful Christmas, you've earned it.",
  }),
  // Festivals through the year
  template("diwali", "Diwali", "Seasonal", {
    occasion: "Diwali",
    design: "birthday",
    palette: "midnight",
    effect: "sparkle",
    title: "Happy Diwali",
    message:
      "Wishing you and your family a Diwali full of light, sweets and good company.",
  }),
  template("hanukkah", "Hanukkah", "Seasonal", {
    occasion: "Hanukkah",
    design: "anniversary",
    palette: "navy",
    effect: "sparkle",
    title: "Happy Hanukkah",
    message: "Wishing you eight bright nights, and plenty of latkes.",
  }),
  template("eid", "Eid Mubarak", "Seasonal", {
    occasion: "Eid",
    design: "anniversary",
    palette: "sage",
    effect: "sparkle",
    title: "Eid Mubarak",
    message:
      "Wishing you and your family a joyful Eid, and a happy time together.",
  }),
  template("lunar-new-year", "Lunar New Year", "Seasonal", {
    occasion: "Lunar New Year",
    design: "christmas",
    palette: "red",
    effect: "sparkle",
    title: "Happy Lunar New Year",
    message: "Wishing you good health, good luck and a happy year ahead.",
  }),
  template("thanksgiving", "Thanksgiving", "Seasonal", {
    occasion: "Thanksgiving",
    design: "any",
    palette: "kraft",
    effect: "none",
    title: "Happy Thanksgiving",
    message: "Grateful for you, this year and every year. Save me some pie.",
  }),
  template("bonfire-night", "Bonfire Night", "Seasonal", {
    occasion: "Bonfire Night",
    tone: "funny",
    design: "any",
    palette: "ink",
    effect: "sparkle",
    title: "Remember, Remember",
    message:
      "Wrap up warm, stand well back and don't hold the sparkler by the wrong end.",
  }),
  template("burns-night", "Burns Night", "Seasonal", {
    occasion: "Burns Night",
    tone: "funny",
    design: "anniversary",
    palette: "navy",
    effect: "none",
    title: "Happy Burns Night",
    message:
      "Here's to haggis, neeps, tatties and someone else doing the poem.",
  }),
  template("st-patricks", "St Patrick's Day", "Seasonal", {
    occasion: "St Patrick's Day",
    design: "christmas",
    effect: "confetti",
    title: "Happy St Patrick's Day",
    message: "Wishing you luck, laughter and a good night out.",
  }),
  template("solstice", "Solstice", "Seasonal", {
    occasion: "Winter solstice",
    design: "any",
    palette: "ink",
    effect: "snow",
    title: "The Light's Coming Back",
    message: "Shortest day done. From here on, a little more light every day.",
  }),
  template("easter-quiet", "Spring", "Seasonal", {
    occasion: "Easter",
    design: "anniversary",
    palette: "sage",
    effect: "sparkle",
    title: "Happy Easter",
    message: "Wishing you a peaceful Easter and a lovely spring.",
  }),
  template("halloween-dry", "Mildly spooky", "Seasonal", {
    occasion: "Halloween",
    tone: "dry",
    design: "any",
    palette: "ink",
    effect: "none",
    title: "Boo, I Suppose",
    message: "Happy Halloween. I've eaten the sweets meant for the door.",
  }),
  template("mothers-day-second-mum", "Second mum", "Seasonal", {
    occasion: "Mother's Day",
    tone: "sweet",
    design: "anniversary",
    palette: "blush",
    effect: "hearts",
    title: "For My Second Mum",
    message:
      "You didn't have to look out for me, but you always have. Thank you, and happy Mother's Day.",
  }),
  template("fathers-day-first", "First Father's Day", "Seasonal", {
    occasion: "Father's Day",
    tone: "sweet",
    design: "any",
    palette: "sky",
    effect: "sparkle",
    title: "Happy First Father's Day",
    message:
      "You're doing brilliantly. Happy first Father's Day, from your littlest fan.",
  }),
  // Birthdays by the number
  template("birthday-18", "Eighteen", "Birthdays", {
    occasion: "Birthday",
    tone: "cheeky",
    design: "birthday",
    palette: "midnight",
    effect: "confetti",
    title: "Happy 18th",
    message:
      "Officially a grown-up. Don't let it go to your head. Have a brilliant one.",
  }),
  template("birthday-30", "Thirty", "Birthdays", {
    occasion: "Birthday",
    tone: "funny",
    design: "birthday",
    effect: "confetti",
    title: "Happy 30th",
    message:
      "Thirty: old enough to know better, young enough to do it anyway. Have a great day.",
  }),
  template("birthday-40", "Forty", "Birthdays", {
    occasion: "Birthday",
    tone: "dry",
    design: "any",
    palette: "ink",
    effect: "sparkle",
    title: "Happy 40th",
    message:
      "Forty. Your back will make noises now. That's normal. Happy birthday.",
  }),
  template("birthday-50", "Fifty", "Birthdays", {
    occasion: "Birthday",
    design: "anniversary",
    palette: "navy",
    effect: "sparkle",
    title: "Happy 50th",
    message:
      "Half a century of being brilliant. Here's to the next fifty. Have a wonderful day.",
  }),
  template("birthday-milestone", "Big one", "Birthdays", {
    occasion: "Birthday",
    design: "birthday",
    palette: "blush",
    effect: "confetti",
    title: "A Very Happy Birthday",
    message:
      "A big one deserves a big day. Wishing you all the love and cake in the world.",
  }),
  template("birthday-pet", "Pet's birthday", "Birthdays", {
    occasion: "Birthday",
    tone: "funny",
    design: "any",
    palette: "kraft",
    effect: "confetti",
    title: "Happy Birthday, Good Dog",
    message:
      "Another year of being the best. Extra treats today, and the good spot on the sofa.",
  }),
  // Love and friendship
  template("long-distance", "Long distance", "Love", {
    occasion: "Thinking of you",
    tone: "sweet",
    design: "anniversary",
    palette: "navy",
    effect: "hearts",
    title: "Missing You",
    message:
      "Too many miles, not enough visits. Counting down till I see you again.",
  }),
  template("galentine", "Galentine's", "Love", {
    occasion: "Galentine's Day",
    tone: "funny",
    design: "birthday",
    palette: "blush",
    effect: "hearts",
    title: "Happy Galentine's",
    message:
      "To the one who answers the phone at midnight and always brings snacks. Love you.",
  }),
  template("old-friend", "Old friend", "Just because", {
    occasion: "Friendship",
    design: "any",
    palette: "kraft",
    effect: "sparkle",
    title: "It's Been Too Long",
    message:
      "Thought of you today and realised it's been ages. Coffee soon? My treat.",
  }),
  template("chosen-family", "Chosen family", "Just because", {
    occasion: "Friendship",
    tone: "sweet",
    design: "anniversary",
    palette: "blush",
    effect: "hearts",
    title: "Family, by Choice",
    message:
      "Not related, but you're family all the same. Thank you for being mine.",
  }),
  template("pride", "Pride", "Just because", {
    occasion: "Pride",
    design: "birthday",
    effect: "confetti",
    title: "Happy Pride",
    message: "Be loud, be proud, be exactly who you are. Love you.",
  }),
  // Life events and milestones
  template("promotion", "Promotion", "Well done", {
    occasion: "Congratulations",
    design: "anniversary",
    palette: "navy",
    effect: "confetti",
    title: "Congratulations on the Promotion",
    message:
      "About time they noticed. So pleased for you. Drinks on the new pay rise?",
  }),
  template("driving-test", "Driving test", "Well done", {
    occasion: "Congratulations",
    tone: "funny",
    design: "any",
    palette: "sky",
    effect: "confetti",
    title: "You Passed!",
    message:
      "Licence in hand. The roads will never be the same. Mine's a lift to the shops.",
  }),
  template("first-day-at-school", "First day at school", "Well done", {
    occasion: "Good luck",
    tone: "sweet",
    design: "any",
    palette: "sky",
    effect: "sparkle",
    title: "Have a Brilliant First Day",
    message:
      "New shoes, new bag, new friends. You're going to love it. So proud of you.",
  }),
  template("off-to-uni", "Off to uni", "Well done", {
    occasion: "Good luck",
    tone: "cheeky",
    design: "birthday",
    palette: "midnight",
    effect: "confetti",
    title: "Good Luck at Uni",
    message:
      "Learn lots, call home, and eat a vegetable now and then. You'll be brilliant.",
  }),
  template("citizenship", "Citizenship", "Well done", {
    occasion: "Congratulations",
    design: "anniversary",
    palette: "sage",
    effect: "sparkle",
    title: "Congratulations",
    message:
      "It's official. Congratulations on becoming a citizen, and welcome.",
  }),
  template("sober", "Sober milestone", "Well done", {
    occasion: "Congratulations",
    design: "any",
    palette: "white",
    effect: "sparkle",
    title: "One Year",
    message:
      "A whole year, a day at a time. So proud of you, and here for the next one.",
  }),
  template("moving-abroad", "Moving abroad", "Life events", {
    occasion: "Leaving",
    tone: "sweet",
    design: "any",
    palette: "sky",
    effect: "confetti",
    title: "Bon Voyage",
    message:
      "Off on your big adventure. We'll miss you loads. Send pictures, and come back to visit.",
  }),
  template("first-home", "First home", "Life events", {
    occasion: "New home",
    tone: "cheeky",
    design: "birthday",
    effect: "confetti",
    title: "Your First Home!",
    message:
      "All yours, mortgage and all. Congratulations. I'll bring the biscuits.",
  }),
  template("adoption", "Adoption", "Life events", {
    occasion: "New baby",
    tone: "sweet",
    design: "anniversary",
    palette: "blush",
    effect: "hearts",
    title: "Welcome Home",
    message:
      "Your family's grown, and what a lucky one they've joined. Congratulations, with all our love.",
  }),
  template("new-sibling", "Big brother or sister", "Life events", {
    occasion: "New baby",
    tone: "funny",
    design: "any",
    palette: "sky",
    effect: "confetti",
    title: "Promoted to Big Sibling",
    message:
      "Congratulations on your new job. Pay's terrible, but the cuddles make up for it.",
  }),
  template("new-puppy", "New puppy", "Life events", {
    occasion: "New pet",
    tone: "funny",
    design: "any",
    palette: "kraft",
    effect: "confetti",
    title: "Congratulations on the New Puppy",
    message:
      "Say goodbye to your slippers and hello to the best friend you'll ever have.",
  }),
  template("gotcha-day", "Gotcha day", "Life events", {
    occasion: "New pet",
    tone: "sweet",
    design: "anniversary",
    palette: "sage",
    effect: "hearts",
    title: "Happy Gotcha Day",
    message:
      "A year since you came home, and it's hard to remember life before you.",
  }),
  template("grandparents", "Grandparents", "Life events", {
    occasion: "New baby",
    tone: "sweet",
    design: "anniversary",
    palette: "navy",
    effect: "sparkle",
    title: "Congratulations, Grandparents",
    message:
      "A whole new person to spoil. Congratulations on becoming grandparents.",
  }),
  // Thanks
  template("thank-you-carer", "Carer", "Thank you", {
    occasion: "Thank you",
    design: "anniversary",
    palette: "sage",
    effect: "sparkle",
    title: "Thank You",
    message:
      "For all the care, the patience and the kindness, every single day. Thank you.",
  }),
  template("thank-you-neighbour", "Neighbour", "Thank you", {
    occasion: "Thank you",
    tone: "funny",
    design: "any",
    palette: "kraft",
    effect: "sparkle",
    title: "Thanks, Neighbour",
    message:
      "For the parcels, the bins and the borrowed ladder. Best neighbours going.",
  }),
  template("thank-you-hosts", "For having us", "Thank you", {
    occasion: "Thank you",
    tone: "sweet",
    design: "anniversary",
    palette: "blush",
    effect: "sparkle",
    title: "Thank You for Having Us",
    message:
      "What a lovely time. Thank you for the food, the beds and the company. Your turn next.",
  }),
  template("thank-you-colleague", "Colleague", "Thank you", {
    occasion: "Thank you",
    tone: "dry",
    design: "any",
    palette: "white",
    effect: "none",
    title: "Thanks for the Help",
    message:
      "You saved me from a spreadsheet I'd rather not talk about. Thank you, genuinely.",
  }),
  // Hard times
  template("get-well-surgery", "After surgery", "Thinking of you", {
    occasion: "Get well",
    design: "anniversary",
    palette: "sage",
    effect: "none",
    title: "Thinking of You",
    message:
      "Hope it all went well and you're being looked after. Take it slow, and shout if you need anything.",
  }),
  template("end-of-treatment", "End of treatment", "Thinking of you", {
    occasion: "Congratulations",
    design: "anniversary",
    palette: "blush",
    effect: "sparkle",
    title: "You Did It",
    message:
      "Last one done. You've been so strong. Here's to rest, and better days ahead.",
  }),
  template("checking-in", "Checking in", "Thinking of you", {
    occasion: "Thinking of you",
    design: "any",
    palette: "sky",
    effect: "none",
    title: "Just Checking In",
    message:
      "No need to reply. Just wanted you to know I'm thinking of you, and I'm around.",
  }),
  template("pet-loss", "Pet loss", "Thinking of you", {
    occasion: "Sympathy",
    design: "anniversary",
    palette: "sage",
    effect: "none",
    title: "So Sorry",
    message:
      "They were so loved, and they knew it. Thinking of you, and sending a big hug.",
  }),
  template("remembering", "Remembering", "Thinking of you", {
    occasion: "Sympathy",
    design: "any",
    palette: "ink",
    effect: "none",
    title: "Remembering Them With You",
    message: "Thinking of you today, a year on, and remembering them with you.",
  }),
  template("break-up", "Break-up", "Thinking of you", {
    occasion: "Thinking of you",
    tone: "cheeky",
    design: "birthday",
    palette: "blush",
    effect: "hearts",
    title: "Their Loss",
    message:
      "Honestly, their loss. Ice cream, films and me, whenever you want.",
  }),
  template("redundancy", "Redundancy", "Thinking of you", {
    occasion: "Thinking of you",
    design: "any",
    palette: "kraft",
    effect: "none",
    title: "Onwards",
    message:
      "That's rubbish, and you deserved better. Whatever comes next will be lucky to have you.",
  }),
];

/** The template with this id, if there is one. */
export const templateById = (id: string) =>
  templates.find((each) => each.id === id);
