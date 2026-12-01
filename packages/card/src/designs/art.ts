/**
 * What a design's front artwork is: a drawing of the front that says where
 * its title goes, so the words sit with the picture rather than in one
 * place for every artwork. Each design keeps its artworks in its own
 * module, keyed by the ids the registry lists for it.
 */
import type { Build, Face, Paint } from "./define.ts";

/** Where an artwork sets the title: its band's top, as a share of the face's height, and its largest size, as a share of the measure. */
export interface TitlePlace {
  readonly top: number;
  readonly size: number;
  /** Whether a fine rule with a diamond sits under it. */
  readonly flourish: boolean;
  /** How wide its lines may run, as a share of the face's width, for a title inside the artwork; the usual width without it. */
  readonly width?: number;
}

export type Artwork = (front: Face, build: Build) => TitlePlace;

/** A small round dot, filled. */
export const dot = (paint: Paint, x: number, y: number, radius: number) => {
  paint.beginPath();
  paint.arc(x, y, radius, 0, Math.PI * 2);
  paint.fill();
};
