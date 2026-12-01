/**
 * The tunes the app knows by heart: carols, and tunes for birthdays, new
 * babies, weddings, the new year and more, each the melody with chords
 * under it. A card that picks one copies its notes, so changing this list
 * never changes a card already sent. Each tune ends on a short rest so it
 * breathes before it loops.
 */
import type { InstrumentIdValue } from "../registry.ts";
import type { Tune } from "../schema.ts";

export interface LibraryTune {
  readonly id: string;
  readonly name: string;
  /** The occasions it suits, as the templates name them, such as `Christmas`. */
  readonly suits: readonly string[];
  readonly tune: Tune;
}

export const tuneLibrary: readonly LibraryTune[] = [
  {
    id: "jingle-bells",
    name: "Jingle Bells",
    suits: ["Christmas"],
    tune: {
      instrument: "music-box",
      tempo: 132,
      notes:
        "E5 E5 E5:2 E5 E5 E5:2 E5 G5 C5:1.5 D5:.5 E5:4 F5 F5 F5:1.5 F5:.5 F5 E5 E5 E5:.5 E5:.5 E5 D5 D5 E5 D5:2 G5:2 E5 E5 E5:2 E5 E5 E5:2 E5 G5 C5:1.5 D5:.5 E5:4 F5 F5 F5 F5 F5 E5 E5 E5:.5 E5:.5 G5 G5 F5 D5 C5:4 -:4",
      chords:
        "C:4 C:4 C:4 C:4 F:4 C:4 D7:4 G7:4 C:4 C:4 C:4 C:4 F:4 C:4 G7:4 C:4 -:4",
    },
  },
  {
    id: "we-wish-you",
    name: "We Wish You a Merry Christmas",
    suits: ["Christmas"],
    tune: {
      instrument: "handbells",
      tempo: 132,
      notes:
        "-:2 D4 G4 G4:.5 A4:.5 G4:.5 F#4:.5 E4 E4 E4 A4 A4:.5 B4:.5 A4:.5 G4:.5 F#4 D4 D4 B4 B4:.5 C5:.5 B4:.5 A4:.5 G4 E4 D4:.5 D4:.5 E4 A4 F#4 G4:2 D4 G4 G4 G4 F#4:2 F#4 G4 F#4 E4 D4:2 A4 B4 A4 G4 D5 D4 D4:.5 D4:.5 E4 A4 F#4 G4:2 -",
      chords:
        "-:2 D G:3 C:3 A7:3 D:3 B7:3 Em:3 C D7:2 G:3 G:3 D:3 A7:3 D:3 G:3 D:3 C D7:2 G:3",
    },
  },
  {
    id: "deck-the-halls",
    name: "Deck the Halls",
    suits: ["Christmas"],
    tune: {
      instrument: "celesta",
      tempo: 120,
      notes:
        "G5:1.5 F5:.5 E5 D5 C5 D5 E5 C5 D5:.5 E5:.5 F5:.5 D5:.5 E5:1.5 D5:.5 C5 B4 C5:2 G5:1.5 F5:.5 E5 D5 C5 D5 E5 C5 D5:.5 E5:.5 F5:.5 D5:.5 E5:1.5 D5:.5 C5 B4 C5:2 D5:1.5 E5:.5 F5 D5 E5:1.5 F5:.5 G5 D5 E5:.5 F#5:.5 G5 A5:.5 B5:.5 C6 B5 A5 G5:2 G5:1.5 F5:.5 E5 D5 C5 D5 E5 C5 A5:.5 A5:.5 A5:.5 A5:.5 G5:1.5 F5:.5 E5 D5 C5:2 -:4",
      chords:
        "C:4 C:4 G7:2 C:2 G7:2 C:2 C:4 C:4 G7:2 C:2 G7:2 C:2 G7:4 C:2 G:2 D7:2 G:2 D7:2 G:2 C:4 C:4 F:2 G7:2 G7:2 C:2 -:4",
    },
  },
  {
    id: "silent-night",
    name: "Silent Night",
    suits: ["Christmas"],
    tune: {
      instrument: "harp",
      tempo: 84,
      notes:
        "G4:1.5 A4:.5 G4 E4:3 G4:1.5 A4:.5 G4 E4:3 D5:2 D5 B4:3 C5:2 C5 G4:3 A4:2 A4 C5:1.5 B4:.5 A4 G4:1.5 A4:.5 G4 E4:3 A4:2 A4 C5:1.5 B4:.5 A4 G4:1.5 A4:.5 G4 E4:3 D5:2 D5 F5:1.5 D5:.5 B4 C5:3 E5:3 C5:1.5 G4:.5 E4 G4:1.5 F4:.5 D4 C4:3 -:3",
      chords:
        "C:3 C:3 C:3 C:3 G:3 G:3 C:3 C:3 F:3 F:3 C:3 C:3 F:3 F:3 C:3 C:3 G:3 G7:3 C:3 C:3 C:3 G7:3 C:3 -:3",
    },
  },
  {
    id: "joy-to-the-world",
    name: "Joy to the World",
    suits: ["Christmas"],
    tune: {
      instrument: "handbells",
      tempo: 100,
      notes:
        "C6:2 B5:1.5 A5:.5 G5:3 F5 E5:2 D5:2 C5:3 G5 A5:3 A5 B5:3 B5 C6:3 C6 C6 B5 A5 G5 G5:1.5 F5:.5 E5 C6 C6 B5 A5 G5 G5:1.5 F5:.5 E5 E5 E5 E5 E5 E5:.5 F5:.5 G5:3 F5:.5 E5:.5 D5 D5 D5 D5:.5 E5:.5 F5:3 E5:.5 D5:.5 C5 C6:2 A5 G5:1.5 F5:.5 E5 F5 E5:2 D5:2 C5:4 -:4",
      chords:
        "C:4 C:3 G7 C:2 G:2 C:4 F:4 G:4 C:4 C:4 C:4 C:4 C:4 C:4 C:4 G:4 G7:4 C:2 F:2 C:2 G7:2 C:2 G7:2 C:4 -:4",
    },
  },
  {
    id: "carol-of-the-bells",
    name: "Carol of the Bells",
    suits: ["Christmas"],
    tune: {
      instrument: "music-box",
      tempo: 168,
      notes:
        "Bb4 A4:.5 Bb4:.5 G4 Bb4 A4:.5 Bb4:.5 G4 Bb4 A4:.5 Bb4:.5 G4 Bb4 A4:.5 Bb4:.5 G4 D5 C5:.5 D5:.5 Bb4 D5 C5:.5 D5:.5 Bb4 D5 C5:.5 D5:.5 Bb4 D5 C5:.5 D5:.5 Bb4 G5 F5:.5 Eb5:.5 D5 C5 Bb4:.5 A4:.5 G4 G5 F5:.5 Eb5:.5 D5 C5 Bb4:.5 A4:.5 G4 Bb4 A4:.5 Bb4:.5 G4 Bb4 A4:.5 Bb4:.5 G4 -:3",
      chords:
        "Gm:3 Gm:3 Gm:3 Gm:3 Gm:3 Gm:3 Gm:3 Gm:3 Eb:3 D:3 Eb:3 D:3 Gm:3 Gm:3 -:3",
    },
  },
  {
    id: "auld-lang-syne",
    name: "Auld Lang Syne",
    suits: ["New Year", "Leaving", "Retirement"],
    tune: {
      instrument: "harp",
      tempo: 84,
      notes:
        "-:3 G4 C5:1.5 C5:.5 C5 E5 D5:1.5 C5:.5 D5 E5:.5 D5:.5 C5:1.5 C5:.5 E5 G5 A5:3 A5 G5:1.5 E5:.5 E5 C5 D5:1.5 C5:.5 D5 E5:.5 D5:.5 C5:1.5 A4:.5 A4 G4 C5:3 A5 G5:1.5 E5:.5 E5 C5 D5:1.5 C5:.5 D5 A5 G5:1.5 E5:.5 E5 G5 A5:3 C6 G5:1.5 E5:.5 E5 C5 D5:1.5 C5:.5 D5 E5:.5 D5:.5 C5:1.5 A4:.5 A4 G4 C5:3 -",
      chords:
        "-:3 G C:4 G7:4 C:4 F:4 C:4 G7:4 F:2 G7:2 C:3 F C:4 G7:3 F C:4 F:4 C:4 G7:4 F:2 G7:2 C:4",
    },
  },
  {
    id: "happy-birthday",
    name: "Happy Birthday",
    suits: ["Birthday"],
    tune: {
      instrument: "toy-piano",
      tempo: 108,
      notes:
        "G4:.75 G4:.25 A4 G4 C5 B4:2 G4:.75 G4:.25 A4 G4 D5 C5:2 G4:.75 G4:.25 G5 E5 C5 B4 A4 F5:.75 F5:.25 E5 C5 D5 C5:2 - -:3",
      chords: "- C:3 G7:3 G7:3 C:3 C:3 F:3 C:2 G7 C:3 -:3",
    },
  },
  {
    id: "twinkle-twinkle",
    name: "Twinkle Twinkle Little Star",
    suits: ["New baby", "Birthday"],
    tune: {
      instrument: "music-box",
      tempo: 100,
      notes:
        "C5 C5 G5 G5 A5 A5 G5:2 F5 F5 E5 E5 D5 D5 C5:2 G5 G5 F5 F5 E5 E5 D5:2 G5 G5 F5 F5 E5 E5 D5:2 C5 C5 G5 G5 A5 A5 G5:2 F5 F5 E5 E5 D5 D5 C5:2 -:4",
      chords:
        "C:4 F:2 C:2 F:2 C:2 G7:2 C:2 C:2 F:2 C:2 G:2 C:2 F:2 C:2 G:2 C:4 F:2 C:2 F:2 C:2 G7:2 C:2 -:4",
    },
  },
  {
    id: "brahms-lullaby",
    name: "Brahms' Lullaby",
    suits: ["New baby"],
    tune: {
      instrument: "music-box",
      tempo: 92,
      notes:
        "-:2 E4:.5 E4:.5 G4:2 E4:.5 E4:.5 G4:2 E4:.5 G4:.5 C5 B4:1.5 A4:.5 A4 G4 D4:.5 E4:.5 F4 D4 D4:.5 E4:.5 F4:2 D4:.5 F4:.5 B4:.5 A4:.5 G4 B4 C5:2 C4:.5 C4:.5 C5:2 A4:.5 F4:.5 G4:2 E4:.5 C4:.5 F4 G4 A4 G4:2 C4:.5 C4:.5 C5:2 A4:.5 F4:.5 G4:2 E4:.5 C4:.5 F4 E4 D4 C4:2 -",
      chords:
        "-:2 C C:3 C:3 G7:3 G7:3 G7:3 G7:3 G7:3 C:3 F:3 C:3 G7:3 C:3 F:3 C:3 G7:3 C:3",
    },
  },
  {
    id: "ode-to-joy",
    name: "Ode to Joy",
    suits: ["Congratulations", "Thank you", "Graduation", "Exams", "New job"],
    tune: {
      instrument: "celesta",
      tempo: 108,
      notes:
        "E5 E5 F5 G5 G5 F5 E5 D5 C5 C5 D5 E5 E5:1.5 D5:.5 D5:2 E5 E5 F5 G5 G5 F5 E5 D5 C5 C5 D5 E5 D5:1.5 C5:.5 C5:2 D5 D5 E5 C5 D5 E5:.5 F5:.5 E5 C5 D5 E5:.5 F5:.5 E5 D5 C5 D5 G4:2 E5 E5 F5 G5 G5 F5 E5 D5 C5 C5 D5 E5 D5:1.5 C5:.5 C5:2 -:4",
      chords:
        "C:4 G:4 C:4 G:4 C:4 G:4 C:4 G:2 C:2 G:2 C:2 G:2 C:2 G:2 C:2 C:2 G:2 C:4 G:4 C:4 G:2 C:2 -:4",
    },
  },
  {
    id: "canon-in-d",
    name: "Canon in D",
    suits: ["Wedding", "Engagement", "Anniversary"],
    tune: {
      instrument: "harp",
      tempo: 66,
      notes:
        "F#5:2 E5:2 D5:2 C#5:2 B4:2 A4:2 B4:2 C#5:2 D5 C#5 B4 A4 G4 F#4 G4 E4 D5 C#5 B4 A4 G4 F#4 G4 E4 D4:.5 F#4:.5 A4:.5 G4:.5 F#4:.5 D4:.5 F#4:.5 E4:.5 D4:.5 B3:.5 D4:.5 A4:.5 G4:.5 B4:.5 A4:.5 G4:.5 D4:.5 F#4:.5 A4:.5 G4:.5 F#4:.5 D4:.5 F#4:.5 E4:.5 D4:.5 B3:.5 D4:.5 A4:.5 G4:.5 B4:.5 A4:.5 G4:.5",
      chords:
        "D:2 A:2 Bm:2 F#m:2 G:2 D:2 G:2 A:2 D:2 A:2 Bm:2 F#m:2 G:2 D:2 G:2 A:2 D:2 A:2 Bm:2 F#m:2 G:2 D:2 G:2 A:2",
    },
  },
  {
    id: "greensleeves",
    name: "Greensleeves",
    suits: ["Valentine's Day", "Anniversary"],
    tune: {
      instrument: "harp",
      tempo: 120,
      notes:
        "-:2 A4 C5:2 D5 E5:1.5 F5:.5 E5 D5:2 B4 G4:1.5 A4:.5 B4 C5:2 A4 A4:1.5 G#4:.5 A4 B4:2 G#4 E4:2 A4 C5:2 D5 E5:1.5 F5:.5 E5 D5:2 B4 G4:1.5 A4:.5 B4 C5:1.5 B4:.5 A4 G#4:1.5 F#4:.5 G#4 A4:3 -:3 G5:3 G5:1.5 F#5:.5 E5 D5:2 B4 G4:1.5 A4:.5 B4 C5:2 A4 A4:1.5 G#4:.5 A4 B4:2 G#4 E4:3 G5:3 G5:1.5 F#5:.5 E5 D5:2 B4 G4:1.5 A4:.5 B4 C5:1.5 B4:.5 A4 G#4:1.5 F#4:.5 G#4 A4:3 -:3",
      chords:
        "-:2 Am Am:3 Am:3 G:3 G:3 Am:3 Am:3 E:3 E:3 Am:3 Am:3 G:3 G:3 Am:3 E:3 Am:3 -:3 C:3 Em:3 G:3 G:3 Am:3 Am:3 E:3 E:3 C:3 Em:3 G:3 G:3 Am:3 E:3 Am:3 -:3",
    },
  },
  {
    id: "fur-elise",
    name: "Für Elise",
    suits: [],
    tune: {
      instrument: "celesta",
      tempo: 132,
      notes:
        "-:2 E5:.5 D#5:.5 E5:.5 D#5:.5 E5:.5 B4:.5 D5:.5 C5:.5 A4 -:.5 C4:.5 E4:.5 A4:.5 B4 -:.5 E4:.5 G#4:.5 B4:.5 C5 -:.5 E4:.5 E5:.5 D#5:.5 E5:.5 D#5:.5 E5:.5 B4:.5 D5:.5 C5:.5 A4 -:.5 C4:.5 E4:.5 A4:.5 B4 -:.5 E4:.5 C5:.5 B4:.5 A4:2 -",
      chords: "-:2 - -:3 Am:3 E:3 Am:3 -:3 Am:3 E:3 Am:3",
    },
  },
  {
    id: "mountain-king",
    name: "In the Hall of the Mountain King",
    suits: ["Halloween"],
    tune: {
      instrument: "marimba",
      tempo: 120,
      notes:
        "A4:.5 B4:.5 C5:.5 D5:.5 E5:.5 C5:.5 E5 D#5:.5 B4:.5 D#5 D5:.5 Bb4:.5 D5 A4:.5 B4:.5 C5:.5 D5:.5 E5:.5 C5:.5 E5:.5 A5:.5 G5:.5 E5:.5 C5:.5 E5:.5 G5:2 A4:.5 B4:.5 C5:.5 D5:.5 E5:.5 C5:.5 E5 D#5:.5 B4:.5 D#5 D5:.5 Bb4:.5 D5 A4:.5 B4:.5 C5:.5 D5:.5 E5:.5 C5:.5 E5:.5 A5:.5 G5:.5 E5:.5 C5:.5 E5:.5 A5:2 -:4",
      chords: "Am:4 B7:2 Gm:2 Am:4 C:4 Am:4 B7:2 Gm:2 Am:4 Am:4 -:4",
    },
  },
];

/** The same tune on another instrument. */
export const playedOn = (tune: Tune, instrument: InstrumentIdValue): Tune => {
  const { tempo, notes, chords } = tune;

  return chords === undefined
    ? { instrument, tempo, notes }
    : { instrument, tempo, notes, chords };
};

/** The tune in the library with the same notes as `tune`, if there is one. */
export const libraryTuneOf = (tune: Tune) =>
  tuneLibrary.find((each) => each.tune.notes === tune.notes);

/** The first tune in the library for an occasion, such as `Christmas`. */
export const tuneFor = (occasion: string) =>
  tuneLibrary.find((each) =>
    each.suits.some((suit) => suit.toLowerCase() === occasion.toLowerCase()),
  );
