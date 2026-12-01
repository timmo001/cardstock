/**
 * A card's advent calendar, laid over it in the viewer: a sheet of the
 * card's paper with a door for each day up to its day, numbered in its
 * display face with a foil edge. Doors for days gone by stand open, today's
 * waits to be opened, and later ones stay shut and say when they open. A
 * door's line shows under the doors as it's opened. It goes by this
 * device's clock, like the card's own day.
 */
import { adventDoors, type Card, localDay } from "@timmo001/cardstock-card";
import { coloursOf, designs } from "@timmo001/cardstock-card/render";
import { h } from "@timmo001/groundwork-ui";

/** A day as people say it, such as 14 December. */
const dayName = (day: string) =>
  new Date(`${day}T12:00:00`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
  });

/** The calendar for `card`; its Close button is `.advent-close`. */
export const adventCalendar = (card: Card) => {
  const doors = adventDoors(card);
  const today = localDay();
  const colours = coloursOf(card);
  const { fonts } = designs[card.design];

  const caption = h("p", { class: "advent-caption", "aria-live": "polite" });

  const grid = h("div", {
    class: "advent-doors",
    role: "list",
    "data-count": String(doors.length),
  });

  for (const door of doors) {
    const shut = door.opens > today;
    const leaf = h("span", { class: "advent-leaf" }, String(door.number));

    const button = h(
      "button",
      {
        type: "button",
        class: "advent-door",
        "aria-label": shut
          ? `Door ${door.number}, opens on ${dayName(door.opens)}`
          : `Door ${door.number}`,
      },
      h("span", { class: "advent-behind", "aria-hidden": "true" }),
      leaf,
    );

    // Days gone by stand open already
    if (door.opens < today) button.dataset["open"] = "";

    if (door.opens === today) button.dataset["today"] = "";

    button.addEventListener("click", () => {
      if (shut) {
        caption.textContent = `Door ${door.number} opens on ${dayName(door.opens)}`;
        button.animate(
          [
            { transform: "rotate(0)" },
            { transform: "rotate(-2deg)" },
            { transform: "rotate(2deg)" },
            { transform: "rotate(0)" },
          ],
          { duration: 320 },
        );

        return;
      }

      button.dataset["open"] = "";
      caption.textContent = door.line;
    });

    grid.append(h("div", { role: "listitem" }, button));
  }

  // What it says before a door's opened
  const due = doors.find((door) => door.opens === today);
  const first = doors[0];

  if (due !== undefined) {
    caption.textContent = `Door ${due.number} is today's. Open it`;
  } else if (first !== undefined && first.opens > today) {
    caption.textContent = `The first door opens on ${dayName(first.opens)}`;
  } else {
    caption.textContent = "Every door's open. Tap one to read it again";
  }

  const close = h(
    "gw-button",
    { class: "advent-close", appearance: "plain", size: "small" },
    "Close the calendar",
  );

  return h(
    "section",
    {
      class: "advent",
      "aria-label": "Advent calendar",
      style: [
        `--advent-paper: ${colours.paper}`,
        `--advent-inside: ${colours.inside}`,
        `--advent-ink: ${colours.ink}`,
        `--advent-pen: ${colours.pen}`,
        `--advent-accent: ${colours.accent}`,
        `--advent-foil: ${colours.foil}`,
        `--advent-display: ${fonts.display}`,
        `--advent-hand: ${fonts.hand}`,
      ].join("; "),
    },
    h(
      "h2",
      { class: "advent-title" },
      card.on === undefined ? "Advent" : `Till ${dayName(card.on)}`,
    ),
    grid,
    caption,
    close,
  );
};
