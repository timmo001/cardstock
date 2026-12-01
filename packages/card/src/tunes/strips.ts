/**
 * Cutting a tune into strips for Out of Order: as near equal lengths as its
 * notes allow, each cut at the start of a note, so every strip is a tune of
 * its own that plays on its own. Chords are left out of the strips, so each
 * is the melody alone and easy to tell apart by ear. Pure, with no Web Audio.
 */
import type { Tune } from "../schema.ts";
import { readNotes } from "./notes.ts";

/** `tune` cut into `count` strips, in order; fewer if it has fewer notes. */
export const stripsOf = (tune: Tune, count: number): readonly Tune[] => {
  const tokens = tune.notes.split(" ");
  const notes = readNotes(tune.notes);
  const total = notes.reduce((sum, note) => sum + note.beats, 0);

  // Where each note starts, in beats
  const starts: number[] = [];
  let counted = 0;

  for (const note of notes) {
    starts.push(counted);
    counted += note.beats;
  }

  // The note nearest each even cut, never the same one twice
  const cuts = [0];

  for (let strip = 1; strip < count; strip++) {
    const wanted = (total * strip) / count;
    const after = cuts.at(-1) ?? 0;
    let best = -1;

    for (let index = after + 1; index < notes.length; index++) {
      const distance = Math.abs((starts[index] ?? 0) - wanted);

      if (best === -1 || distance < Math.abs((starts[best] ?? 0) - wanted)) {
        best = index;
      }
    }

    if (best !== -1) cuts.push(best);
  }

  return cuts.map((from, index) => ({
    instrument: tune.instrument,
    tempo: tune.tempo,
    notes: tokens.slice(from, cuts[index + 1] ?? tokens.length).join(" "),
  }));
};
