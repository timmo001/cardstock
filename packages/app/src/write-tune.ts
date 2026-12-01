/**
 * Writing a tune in the editor: a two-octave keyboard, each key adding its
 * note to the melody at the length picked, and playing it as it goes in.
 * Rests, Undo, Clear and a speed, Listen to hear it through, and Use it to
 * make it the card's tune, which can then be played in by hand like any.
 */
import { Tune, type InstrumentIdValue } from "@timmo001/cardstock-card";
import {
  type LiveTune,
  liveTune,
  renderTune,
} from "@timmo001/cardstock-card/tunes";
import { GwButton, GwDialog, GwSegmented, h } from "@timmo001/groundwork-ui";
import { Effect, Option, Schema } from "effect";

const dialog = document.querySelector(".card-write-dialog");
const keys = dialog?.querySelector(".write-keys");
const lengthPicker = dialog?.querySelector(".write-length");
const speedPicker = dialog?.querySelector(".write-speed");
const rest = dialog?.querySelector(".write-rest");
const undo = dialog?.querySelector(".write-undo");
const shown = dialog?.querySelector(".write-notes");
const clear = dialog?.querySelector(".write-clear");
const listen = dialog?.querySelector(".write-listen");
const use = dialog?.querySelector(".write-use");

/** What a tune the sender writes is called. */
export const writtenName = "Your own tune";

/** The keys, two octaves from middle C, as the tune's notes name them. */
const keyNotes = [
  "C4",
  "C#4",
  "D4",
  "D#4",
  "E4",
  "F4",
  "F#4",
  "G4",
  "G#4",
  "A4",
  "A#4",
  "B4",
  "C5",
  "C#5",
  "D5",
  "D#5",
  "E5",
  "F5",
  "F#5",
  "G5",
  "G#5",
  "A5",
  "A#5",
  "B5",
  "C6",
];

const lengths = [
  { value: ".5", label: "Short" },
  { value: "1", label: "A beat" },
  { value: "2", label: "Long" },
];

const speeds = [
  { value: "80", label: "Slow" },
  { value: "110", label: "Steady" },
  { value: "140", label: "Lively" },
];

/** The longest melody a card's tune holds, in characters. */
const longest = 1600;

const isTune = Schema.is(Tune);

/** The writing so far, and what it's played on. */
let written: string[] = [];
let instrument: InstrumentIdValue = "music-box";
let context: AudioContext | undefined;
let keyboard: LiveTune | undefined;
let playing: AudioBufferSourceNode | undefined;
let done: ((tune: Tune | undefined) => void) | undefined;

const length = () =>
  lengthPicker instanceof GwSegmented ? lengthPicker.value : "1";

const tempo = () =>
  Number(speedPicker instanceof GwSegmented ? speedPicker.value : "110");

/** The tune as written, if there's enough of it to be one. */
const tuneOf = (): Tune | undefined => {
  const tune = {
    name: writtenName,
    instrument,
    tempo: tempo(),
    notes: written.join(" "),
  };

  return written.some((token) => !token.startsWith("-")) && isTune(tune)
    ? tune
    : undefined;
};

/** Shows the notes so far, and lets it be used once there's a tune. */
const show = () => {
  if (shown instanceof HTMLElement) {
    shown.textContent =
      written.length === 0
        ? "No notes yet"
        : `${written.length} ${written.length === 1 ? "note" : "notes"}: ${written.join(" ")}`;
  }

  if (use instanceof GwButton) use.disabled = tuneOf() === undefined;

  if (undo instanceof GwButton) undo.disabled = written.length === 0;
};

/** Adds a note or a rest at the picked length, if there's room for it. */
const add = (body: string) => {
  const token = length() === "1" ? body : `${body}:${length()}`;

  if ([...written, token].join(" ").length > longest) return;

  written = [...written, token];
  show();
};

// The keyboard: white keys in a row, the black ones set over their gaps
if (keys instanceof HTMLElement) {
  const whites = keyNotes.filter((note) => !note.includes("#")).length;
  let whitesBefore = 0;

  for (const [index, note] of keyNotes.entries()) {
    const black = note.includes("#");

    const key = h(
      "button",
      {
        type: "button",
        class: black ? "write-key write-key-black" : "write-key",
        "aria-label": note.replace("#", " sharp "),
        "data-note": note,
      },
      black ? "" : note.replace(/\d/u, ""),
    );

    // Over the line between the white key before it and the one after
    if (black) {
      key.style.left = `calc(100% / ${whites} * (${whitesBefore} - 0.31))`;
    } else {
      whitesBefore += 1;
    }

    // A pointer sounds the note as it goes down, without waiting for the
    // click; a key pressed from the keyboard sounds with its click
    let pressed = false;

    const sound = () => {
      if (context?.state === "suspended") void context.resume();

      keyboard?.strike(index);
    };

    key.addEventListener("pointerdown", (event) => {
      if (event instanceof PointerEvent && event.button !== 0) return;

      pressed = true;
      sound();
    });

    key.addEventListener("click", () => {
      if (!pressed) sound();

      pressed = false;
      add(note);
    });

    keys.append(key);
  }
}

if (lengthPicker instanceof GwSegmented) {
  lengthPicker.options = lengths;
  lengthPicker.value = "1";
}

if (speedPicker instanceof GwSegmented) {
  speedPicker.options = speeds;
  speedPicker.value = "110";
  speedPicker.addEventListener("change", show);
}

rest?.addEventListener("click", () => {
  add("-");
});

undo?.addEventListener("click", () => {
  written = written.slice(0, -1);
  show();
});

clear?.addEventListener("click", () => {
  written = [];
  show();
});

listen?.addEventListener("click", () => {
  const tune = tuneOf();

  if (tune === undefined || context === undefined) return;

  const into = context;

  void Effect.runPromise(renderTune(tune).pipe(Effect.option)).then((made) => {
    if (Option.isNone(made)) return;

    playing?.stop();
    playing = into.createBufferSource();
    playing.buffer = made.value;
    playing.connect(into.destination);
    playing.start();
  });
});

use?.addEventListener("click", () => {
  const tune = tuneOf();

  if (tune === undefined || !(dialog instanceof GwDialog)) return;

  done?.(tune);
  done = undefined;
  dialog.close("use");
});

dialog?.addEventListener("close", () => {
  playing?.stop();
  playing = undefined;
  void context?.close();
  context = undefined;
  keyboard = undefined;
  done?.(undefined);
  done = undefined;
});

/**
 * Opens the writer, carrying on from `from` when it's a tune written here,
 * on its instrument. Answers with the tune, or nothing when it's closed.
 */
export const writeTune = (from: Tune | undefined) =>
  new Promise<Tune | undefined>((resolve) => {
    if (!(dialog instanceof GwDialog)) {
      resolve(undefined);

      return;
    }

    instrument = from?.instrument ?? "music-box";
    written =
      from?.name === writtenName && from.hand !== true
        ? from.notes.split(" ")
        : [];

    if (speedPicker instanceof GwSegmented && from?.name === writtenName) {
      speedPicker.value = String(from.tempo);
    }

    context = new AudioContext();
    keyboard = liveTune(context, context.destination, {
      instrument,
      tempo: 120,
      notes: keyNotes.join(" "),
    });
    done = resolve;
    show();
    dialog.show();
  });
