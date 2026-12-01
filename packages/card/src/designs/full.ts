/**
 * A card's full view: its message filling the screen, over its picture or
 * video, as a card that grows, a letter or a page shows it. It's painted for
 * the screen it's on, so its type stays sharp on a phone and a wide monitor
 * alike. Every design shares it, in the design's own colours and fonts.
 */
import { decodeStroke, drawInk, inkAspect } from "../ink.ts";
import type { Build, Paint } from "./define.ts";
import { cover, fitText, leadPicture, wrap } from "./paint.ts";

/** How dark the wash over a picture is, so white type reads on any photo. */
const wash = 0.42;

/**
 * Measures the words for a full view `width` wide, set from `size`, the
 * message taking up to `lines` lines: their sizes, lines and how tall the
 * whole block is, so a note can be made tall enough for them.
 */
export const measureWords = (
  paint: Paint,
  build: Build,
  width: number,
  size: number,
  lines = 9,
) => {
  const { card, fonts } = build;
  const across = Math.min(width * 0.84, size * 0.92);

  const titleSize = fitText(paint, card.front.title, {
    font: (pixels) => `600 ${pixels}px ${fonts.display}`,
    largest: Math.round(size * 0.07),
    width: across,
    lines: 2,
  });

  const titleLines =
    card.front.title === "" ? [] : wrap(paint, card.front.title, across);

  const toSize = Math.round(size * 0.065);

  const messageSize = fitText(paint, card.inside.message, {
    font: (pixels) => `500 ${pixels}px ${fonts.hand}`,
    largest: Math.round(size * 0.085),
    width: across,
    lines,
  });

  const messageLines = wrap(paint, card.inside.message, across);
  const fromSize = Math.round(size * 0.075);
  const titleHeight = titleLines.length * titleSize * 1.15;
  const gap = size * 0.07;

  const blockHeight =
    (titleHeight === 0 ? 0 : titleHeight + gap) +
    (card.inside.to === undefined ? 0 : toSize * 1.5) +
    messageLines.length * messageSize * 1.25 +
    // A signature in ink stands taller than a name
    fromSize * (card.ink === undefined ? 1.9 : 2.6);

  return {
    column: across,
    titleSize,
    titleLines,
    toSize,
    messageSize,
    messageLines,
    fromSize,
    gap,
    blockHeight,
  };
};

/**
 * Paints the full view over a `width` by `height` canvas. The inside picture
 * fills it, or the front's; without either, it's the card's paper, or left
 * clear over a page background so that shows through.
 */
export const paintFullView = (
  paint: Paint,
  build: Build,
  width: number,
  height: number,
  options: {
    /** How solid what's behind the words is, from 0 (clear) to 1; the words are always solid. */
    readonly backing?: number;
    /**
     * What the words are sized from, larger for a small note than its own
     * size gives; they shrink from it only as far as they must to fit.
     */
    readonly unit?: number;
    /** How many lines the message can take before it's set smaller; 9 without it. */
    readonly lines?: number;
  } = {},
) => {
  const { card, colours, fonts } = build;
  const backing = options.backing ?? 1;
  const picture = leadPicture(build);
  const unit = options.unit ?? Math.min(width, height * 0.8);
  const onPicture = picture !== undefined || card.background !== undefined;

  paint.clearRect(0, 0, width, height);
  paint.globalAlpha = backing;

  if (picture !== undefined) {
    cover(paint, picture, { x: 0, y: 0, width, height });
  }

  if (onPicture) {
    // Darker towards the middle, where the words are
    const shade = paint.createRadialGradient(
      width / 2,
      height / 2,
      0,
      width / 2,
      height / 2,
      Math.hypot(width, height) / 2,
    );

    shade.addColorStop(0, `rgb(0 0 0 / ${wash + 0.12})`);
    shade.addColorStop(1, `rgb(0 0 0 / ${wash - 0.12})`);
    paint.fillStyle = shade;
  } else {
    // The card's own paper, edged with its printed outside like a mat
    const edge = unit * 0.028;

    const shade = paint.createRadialGradient(
      width / 2,
      height * 0.45,
      Math.min(width, height) * 0.3,
      width / 2,
      height / 2,
      Math.hypot(width, height) / 2,
    );

    shade.addColorStop(0, "rgb(0 0 0 / 0)");
    shade.addColorStop(1, "rgb(0 0 0 / 0.1)");
    paint.fillStyle = colours.paper;
    paint.fillRect(0, 0, width, height);
    paint.fillStyle = colours.inside;
    paint.fillRect(edge, edge, width - edge * 2, height - edge * 2);
    paint.fillStyle = shade;
  }

  paint.fillRect(0, 0, width, height);
  paint.globalAlpha = 1;

  // Printed on the inside in the pen, which always reads on the inside paper
  const pen = onPicture ? "#fff" : colours.pen;

  paint.textBaseline = "alphabetic";
  paint.shadowColor = onPicture ? "rgb(0 0 0 / 0.45)" : "transparent";
  paint.shadowBlur = onPicture ? unit * 0.02 : 0;

  const lines = options.lines ?? 9;

  const measure = (size: number) =>
    measureWords(paint, build, width, size, lines);

  // As large as asked, then smaller only as far as it takes to fit
  let fitted = measure(unit);

  for (
    let size = unit * 0.92;
    fitted.blockHeight > height * 0.88 && size > unit * 0.35;
    size *= 0.92
  ) {
    fitted = measure(size);
  }

  const {
    column,
    titleSize,
    titleLines,
    toSize,
    messageSize,
    messageLines,
    fromSize,
    gap,
    blockHeight,
  } = fitted;

  const left = (width - column) / 2;
  let y = Math.max(height * 0.06, (height - blockHeight) / 2);

  paint.textAlign = "center";
  paint.fillStyle = pen;
  paint.font = `600 ${titleSize}px ${fonts.display}`;

  for (const line of titleLines) {
    y += titleSize;
    paint.fillText(line, width / 2, y);
    y += titleSize * 0.15;
  }

  if (titleLines.length > 0) {
    paint.fillStyle = onPicture ? "rgb(255 255 255 / 0.7)" : colours.accent;
    paint.fillRect(width / 2 - unit * 0.05, y + gap * 0.45, unit * 0.1, 2);
    y += gap;
  }

  paint.textAlign = "left";
  paint.fillStyle = pen;

  if (card.inside.to !== undefined) {
    paint.font = `600 ${toSize}px ${fonts.hand}`;
    y += toSize;
    paint.fillText(card.inside.to, left, y);
    y += toSize * 0.5;
  }

  paint.font = `500 ${messageSize}px ${fonts.hand}`;
  paint.textAlign = "center";

  for (const line of messageLines) {
    y += messageSize * 1.25;
    paint.fillText(line, width / 2, y);
  }

  if (card.ink === undefined) {
    paint.font = `600 ${fromSize}px ${fonts.hand}`;
    paint.textAlign = "right";
    paint.fillText(card.inside.from, left + column, y + fromSize * 1.6);
  } else {
    // Signed in the sender's own hand, in place of their name
    const tall = fromSize * 2;
    const wide = tall * inkAspect;

    paint.strokeStyle = pen;
    drawInk(paint, card.ink.strokes.map(decodeStroke), {
      x: left + column - wide,
      y: y + fromSize * 0.4,
      width: wide,
      height: tall,
    });
  }

  paint.shadowColor = "transparent";
};
