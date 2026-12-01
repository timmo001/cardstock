/**
 * Out of Order, a game over the envelope: the card's tune cut into strips of
 * its paper, each printed with its notes, laid out of order. A tap on a strip
 * plays its bit of the tune and picks it up; a tap on another swaps the two.
 * No timer, no score and no losing: once they're in order the whole tune
 * plays and each strip turns over to show its line. Skip the game is there
 * from the start, so the card's never more than a tap away.
 */
import {
  type Card,
  readNotes,
  stripsOf,
  type Tune,
} from "@timmo001/cardstock-card";
import { coloursOf, designs } from "@timmo001/cardstock-card/render";
import { renderTune } from "@timmo001/cardstock-card/tunes";
import { h } from "@timmo001/groundwork-ui";
import { Effect, Option } from "effect";

const svgSpace = "http://www.w3.org/2000/svg";

/** A strip's notes as heads on a fine stave, higher notes higher. */
const staveOf = (strip: Tune, low: number, high: number) => {
  const notes = readNotes(strip.notes);

  const beats = Math.max(
    notes.reduce((sum, note) => sum + note.beats, 0),
    1,
  );

  const svg = document.createElementNS(svgSpace, "svg");

  svg.setAttribute("viewBox", "0 0 100 60");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", "strips-stave");

  for (const line of [14, 23, 32, 41, 50]) {
    const rule = document.createElementNS(svgSpace, "line");

    rule.setAttribute("x1", "2");
    rule.setAttribute("x2", "98");
    rule.setAttribute("y1", String(line));
    rule.setAttribute("y2", String(line));
    svg.append(rule);
  }

  let at = 0;

  for (const note of notes) {
    if (note.midi !== undefined) {
      const head = document.createElementNS(svgSpace, "ellipse");
      const up = (note.midi - low) / Math.max(high - low, 1);

      head.setAttribute("cx", String(6 + (at / beats) * 88));
      head.setAttribute("cy", String(54 - up * 44));
      head.setAttribute("rx", "3.6");
      head.setAttribute("ry", "2.7");
      svg.append(head);
    }

    at += note.beats;
  }

  return svg;
};

/** An order that's never the right one: rotated halfway, the first two swapped. */
const muddled = (count: number) => {
  const order = Array.from(
    { length: count },
    (_, index) => (index + Math.ceil(count / 2)) % count,
  );

  if (count >= 4) {
    const [first = 0, second = 1] = order;

    order[0] = second;
    order[1] = first;
  }

  return order;
};

/**
 * The game for `card`, or nothing without strips and a tune. `muted` says
 * whether to keep quiet, and `onDone` is called as it's solved or skipped.
 */
export const stripsGame = (
  card: Card,
  muted: () => boolean,
  onDone: () => void,
) => {
  const lines = card.strips;
  const { tune } = card;

  if (lines === undefined || tune === undefined) return undefined;

  const strips = stripsOf(tune, lines.length);

  const pitches = readNotes(tune.notes).flatMap((note) =>
    note.midi === undefined ? [] : [note.midi],
  );

  const low = Math.min(...pitches);
  const high = Math.max(...pitches);
  const colours = coloursOf(card);
  const { fonts } = designs[card.design];

  let order = muddled(strips.length);
  let picked: number | undefined;
  let context: AudioContext | undefined;
  let playing: AudioBufferSourceNode | undefined;

  /** Plays a strip, or the whole tune, once, unless the card's muted. */
  const play = (piece: Tune) => {
    if (muted()) return;

    context ??= new AudioContext();

    const into = context;

    void Effect.runPromise(renderTune(piece).pipe(Effect.option)).then(
      (made) => {
        if (Option.isNone(made)) return;

        playing?.stop();
        playing = into.createBufferSource();
        playing.buffer = made.value;
        playing.connect(into.destination);
        playing.start();
      },
    );
  };

  const row = h("div", { class: "strips-row", role: "list" });
  const caption = h("p", { class: "strips-caption", "aria-live": "polite" });

  const skip = h(
    "gw-button",
    { class: "strips-skip", appearance: "plain", size: "small" },
    "Skip the game",
  );

  const open = h(
    "gw-button",
    { class: "strips-open", size: "small", hidden: true },
    "Open the card",
  );

  const panel = h(
    "section",
    {
      class: "strips",
      "aria-label": "Out of Order",
      style: [
        `--strips-paper: ${colours.inside}`,
        `--strips-pen: ${colours.pen}`,
        `--strips-ground: ${colours.paper}`,
        `--strips-ink: ${colours.ink}`,
        `--strips-foil: ${colours.foil}`,
        `--strips-display: ${fonts.display}`,
        `--strips-hand: ${fonts.hand}`,
      ].join("; "),
    },
    h("h2", { class: "strips-title" }, "Out of order"),
    row,
    caption,
    h("div", { class: "strips-actions" }, skip, open),
  );

  const solved = () => order.every((strip, place) => strip === place);

  /** Lays the strips out in their order, the picked one lifted. */
  const show = () => {
    const done = solved();

    row.replaceChildren(
      ...order.map((strip, place) => {
        const piece = strips[strip];

        const button = h(
          "button",
          {
            type: "button",
            class: "strips-strip",
            "aria-label": done
              ? (lines[strip] ?? "")
              : `Strip ${place + 1}: play it, or swap it with the picked one`,
            "aria-pressed": String(picked === place),
          },
          h(
            "span",
            { class: "strips-face" },
            piece === undefined ? "" : staveOf(piece, low, high),
          ),
          h("span", { class: "strips-back" }, lines[strip] ?? ""),
        );

        if (done) button.dataset["turned"] = "";

        if (picked === place) button.dataset["picked"] = "";

        button.addEventListener("click", () => {
          if (solved()) return;

          if (piece !== undefined) play(piece);

          if (picked === undefined || picked === place) {
            picked = picked === place ? undefined : place;
            caption.textContent =
              picked === undefined
                ? "Put down. Tap a strip to hear it"
                : "Now tap where it goes";
            show();

            return;
          }

          // Swap the picked strip with this one
          const next = [...order];
          const from = picked;

          next[from] = order[place] ?? 0;
          next[place] = order[from] ?? 0;
          order = next;
          picked = undefined;

          if (solved()) {
            caption.textContent = "That's it. Here's the whole tune";
            skip.setAttribute("hidden", "");
            open.removeAttribute("hidden");
            play(tune);
          } else {
            caption.textContent = "Swapped. Keep going, by ear";
          }

          show();
        });

        return h("div", { role: "listitem" }, button);
      }),
    );
  };

  caption.textContent =
    "This tune's in the wrong order. Tap a strip to hear it, then tap where it goes to swap them";
  show();

  const finish = () => {
    playing?.stop();
    void context?.close();
    context = undefined;
    onDone();
  };

  skip.addEventListener("click", finish);
  open.addEventListener("click", finish);

  return panel;
};
