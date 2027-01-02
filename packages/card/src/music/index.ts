/**
 * The built-in tracks and where each one's audio is. Each is a static file
 * the bundler copies out, so a page downloads only the one its card plays.
 */
import type { TrackIdValue } from "../registry.ts";
import acousticHearthGuitar from "../sounds/tracks/acoustic-hearth-guitar.m4a";
import auldLangSynePiano from "../sounds/tracks/auld-lang-syne-piano.m4a";
import birthdayCelestaHarp from "../sounds/tracks/birthday-celesta-harp.m4a";
import birthdayMusicBox from "../sounds/tracks/birthday-music-box.m4a";
import canonHarpCelesta from "../sounds/tracks/canon-harp-celesta.m4a";
import jingleBellsChimes from "../sounds/tracks/jingle-bells-chimes.m4a";
import lullabyMusicBox from "../sounds/tracks/lullaby-music-box.m4a";
import silentNightHarp from "../sounds/tracks/silent-night-harp.m4a";
import sunnyKalimbaMarimba from "../sounds/tracks/sunny-kalimba-marimba.m4a";
import twinkleMusicBox from "../sounds/tracks/twinkle-music-box.m4a";
import warmFeltPiano from "../sounds/tracks/warm-felt-piano.m4a";
import winterCarolChoir from "../sounds/tracks/winter-carol-choir.m4a";
import { type TrackInfo, trackInfo } from "./catalog.ts";

export * from "./catalog.ts";

export interface Track extends TrackInfo {
  /** Where its audio is, relative to the page's bundle. */
  readonly url: string;
}

const urls = {
  "acoustic-hearth-guitar": acousticHearthGuitar,
  "auld-lang-syne-piano": auldLangSynePiano,
  "birthday-celesta-harp": birthdayCelestaHarp,
  "birthday-music-box": birthdayMusicBox,
  "canon-harp-celesta": canonHarpCelesta,
  "jingle-bells-chimes": jingleBellsChimes,
  "lullaby-music-box": lullabyMusicBox,
  "silent-night-harp": silentNightHarp,
  "sunny-kalimba-marimba": sunnyKalimbaMarimba,
  "twinkle-music-box": twinkleMusicBox,
  "warm-felt-piano": warmFeltPiano,
  "winter-carol-choir": winterCarolChoir,
} satisfies { readonly [Id in TrackIdValue]: string };

export const tracks: ReadonlyArray<Track> = trackInfo.map((each) => ({
  ...each,
  url: urls[each.id],
}));

export const trackById = (id: string) => tracks.find((each) => each.id === id);

export const trackUrl = (id: TrackIdValue) => urls[id];
