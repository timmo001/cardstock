/**
 * What each built-in track is called, what plays it and when it suits,
 * without its audio, so code with no use for that, such as the CLI, can list
 * them. `index.ts` adds where each one's audio is.
 */
import type { TrackIdValue } from "../registry.ts";

export interface TrackInfo {
  readonly id: TrackIdValue;
  readonly name: string;
  /** What plays it. */
  readonly instruments: string;
  /** What it's for: occasions, or `any`. */
  readonly occasion: ReadonlyArray<
    "birthday" | "baby" | "christmas" | "anniversary" | "any"
  >;
  readonly mood: string;
}

export const trackInfo: ReadonlyArray<TrackInfo> = [
  {
    id: "birthday-music-box",
    name: "Birthday Music Box",
    instruments: "music box",
    occasion: ["birthday"],
    mood: "keepsake",
  },
  {
    id: "birthday-celesta-harp",
    name: "Birthday Celesta & Harp",
    instruments: "celesta and harp",
    occasion: ["birthday"],
    mood: "celebration",
  },
  {
    id: "twinkle-music-box",
    name: "Twinkle Music Box",
    instruments: "music box",
    occasion: ["birthday", "baby"],
    mood: "calm",
  },
  {
    id: "jingle-bells-chimes",
    name: "Jingle Bells Chimes",
    instruments: "hand chimes and glockenspiel",
    occasion: ["christmas"],
    mood: "festive",
  },
  {
    id: "silent-night-harp",
    name: "Silent Night Harp",
    instruments: "harp and celesta",
    occasion: ["christmas"],
    mood: "peaceful",
  },
  {
    id: "winter-carol-choir",
    name: "Winter Carol Choir",
    instruments: "choir and felt piano",
    occasion: ["christmas"],
    mood: "warm",
  },
  {
    id: "auld-lang-syne-piano",
    name: "Auld Lang Syne Piano",
    instruments: "felt piano",
    occasion: ["any"],
    mood: "heartfelt",
  },
  {
    id: "canon-harp-celesta",
    name: "Canon in D Harp & Celesta",
    instruments: "harp and celesta",
    occasion: ["anniversary"],
    mood: "romantic",
  },
  {
    id: "lullaby-music-box",
    name: "Lullaby Music Box",
    instruments: "music box and folk harp",
    occasion: ["any"],
    mood: "calm",
  },
  {
    id: "warm-felt-piano",
    name: "Warm Felt Piano",
    instruments: "felt grand piano",
    occasion: ["any"],
    mood: "heartfelt",
  },
  {
    id: "sunny-kalimba-marimba",
    name: "Sunny Kalimba & Marimba",
    instruments: "kalimba and marimba",
    occasion: ["any"],
    mood: "playful",
  },
  {
    id: "acoustic-hearth-guitar",
    name: "Acoustic Hearth Guitar",
    instruments: "nylon guitar",
    occasion: ["any"],
    mood: "warm",
  },
];
