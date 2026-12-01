/**
 * Playing a tune in by hand, in the editor: each tap on the pad, or press of
 * Space or Enter, plays the tune's next note and notes when it was played.
 * Keep it, and the card's tune takes the sender's timing, so the person who
 * opens it hears it as it was played. Its own audio, opened with the dialog
 * and closed with it, so it doesn't wait on the card's sound settings.
 */
import { notesToPlay, playedBy, type Tune } from "@timmo001/cardstock-card";
import { type LiveTune, liveTune } from "@timmo001/cardstock-card/tunes";
import { GwButton, GwDialog } from "@timmo001/groundwork-ui";
import { Result } from "effect";

const dialog = document.querySelector(".card-hand-dialog");
const pad = dialog?.querySelector(".card-hand-pad");
const count = dialog?.querySelector(".card-hand-count");
const again = dialog?.querySelector(".card-hand-again");
const keep = dialog?.querySelector(".card-hand-keep");

/** The tune being played in, and how far it's got. */
interface Playing {
  readonly tune: Tune;
  readonly context: AudioContext;
  readonly total: number;
  live: LiveTune;
  taps: number[];
  readonly done: (tune: Tune | undefined) => void;
}

let playing: Playing | undefined;

/** What the count says, from the first tap to the last note. */
const progress = (played: number, total: number) => {
  if (played === 0) return `${total} notes to play`;

  if (played >= total) return `All ${total} played. Keep it, or start again.`;

  return `${played} of ${total} notes`;
};

/** Says how far it's got, and lets it be kept once there's a speed to hear. */
const showCount = (text?: string) => {
  if (playing === undefined) return;

  const { taps, total } = playing;

  if (count instanceof HTMLElement) {
    count.textContent = text ?? progress(taps.length, total);
  }

  if (keep instanceof GwButton) keep.disabled = taps.length < 2;
};

/** Plays the next note, and notes when, in seconds. */
const tap = (seconds: number) => {
  if (playing === undefined || playing.taps.length >= playing.total) return;

  if (playing.context.state === "suspended") void playing.context.resume();

  playing.live.next();
  playing.taps.push(seconds);
  showCount();
};

pad?.addEventListener("pointerdown", (event) => {
  if (!(event instanceof PointerEvent) || event.button !== 0) return;

  tap(event.timeStamp / 1000);
});

// Space or Enter play the next note too, unless they're pressing a button
dialog?.addEventListener("keydown", (event) => {
  if (!(event instanceof KeyboardEvent) || event.repeat) return;

  if (event.key !== " " && event.key !== "Enter") return;

  if (event.target === again || event.target === keep) return;

  event.preventDefault();
  tap(event.timeStamp / 1000);
});

again?.addEventListener("click", () => {
  if (playing === undefined) return;

  playing.live = liveTune(
    playing.context,
    playing.context.destination,
    playing.tune,
  );
  playing.taps = [];
  showCount();
});

keep?.addEventListener("click", () => {
  if (playing === undefined || !(dialog instanceof GwDialog)) return;

  const kept = playedBy(playing.tune, playing.taps);

  if (Result.isFailure(kept)) {
    showCount(`${kept.failure.reason}.`);

    return;
  }

  playing.done(kept.success);
  dialog.close("keep");
});

dialog?.addEventListener("close", () => {
  if (playing === undefined) return;

  void playing.context.close();
  playing.done(undefined);
  playing = undefined;
});

/**
 * Opens the dialog to play `tune` in, as written. Answers with the tune as
 * it was played, or nothing when it's closed without keeping it.
 */
export const playItIn = (tune: Tune) =>
  new Promise<Tune | undefined>((resolve) => {
    if (!(dialog instanceof GwDialog)) {
      resolve(undefined);

      return;
    }

    const context = new AudioContext();
    let answered = false;

    playing = {
      tune,
      context,
      total: notesToPlay(tune),
      live: liveTune(context, context.destination, tune),
      taps: [],
      done: (played) => {
        if (answered) return;

        answered = true;
        resolve(played);
      },
    };
    showCount();
    dialog.show();

    if (pad instanceof HTMLElement) pad.focus();
  });
