/**
 * Ink drawn by the sender's own hand: a signature, or a small doodle, kept as
 * strokes and redrawn on the card in its pen or in foil. Each stroke is its
 * points on a 256-step grid across a box `inkAspect` times as wide as it's
 * tall, packed two bytes a point and written in base64url, so a signature
 * costs a few hundred characters of the link. Pure, with no DOM beyond a 2D
 * canvas to draw on, so the editor's pad and the card draw it alike.
 */

/** A point in the box, each from 0 to 1, across and down. */
export interface InkPoint {
  readonly x: number;
  readonly y: number;
}

/** How many times wider than it's tall the box drawn in is. */
export const inkAspect = 2.5;

/** The most strokes, and the most points in one, a card keeps. */
export const inkLimits = { strokes: 80, points: 400 };

const steps = 255;

const alphabet =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

/** A run of points as text, near neighbours dropped as they add nothing. */
export const encodeStroke = (points: readonly InkPoint[]) => {
  const bytes: number[] = [];
  let last: { readonly x: number; readonly y: number } | undefined;

  for (const point of points.slice(0, inkLimits.points)) {
    const x = Math.round(Math.min(Math.max(point.x, 0), 1) * steps);
    const y = Math.round(Math.min(Math.max(point.y, 0), 1) * steps);

    if (last !== undefined && Math.hypot(x - last.x, y - last.y) < 1.5) {
      continue;
    }

    bytes.push(x, y);
    last = { x, y };
  }

  // Three bytes to four characters, as base64url without padding
  let text = "";

  for (let at = 0; at < bytes.length; at += 3) {
    const [a = 0, b = 0, c = 0] = bytes.slice(at, at + 3);
    const left = bytes.length - at;
    const packed = (a << 16) | (b << 8) | c;

    text += alphabet[(packed >> 18) & 63] ?? "";
    text += alphabet[(packed >> 12) & 63] ?? "";

    if (left > 1) text += alphabet[(packed >> 6) & 63] ?? "";

    if (left > 2) text += alphabet[packed & 63] ?? "";
  }

  return text;
};

/** A stroke's points back from its text. */
export const decodeStroke = (text: string): readonly InkPoint[] => {
  const bytes: number[] = [];

  for (let at = 0; at < text.length; at += 4) {
    const chunk = text.slice(at, at + 4);
    const values = chunk.split("").map((each) => alphabet.indexOf(each));

    const packed =
      ((values[0] ?? 0) << 18) |
      ((values[1] ?? 0) << 12) |
      (Math.max(values[2] ?? 0, 0) << 6) |
      Math.max(values[3] ?? 0, 0);

    bytes.push((packed >> 16) & 255);

    if (chunk.length > 2) bytes.push((packed >> 8) & 255);

    if (chunk.length > 3) bytes.push(packed & 255);
  }

  const points: InkPoint[] = [];

  for (let at = 0; at + 1 < bytes.length; at += 2) {
    points.push({
      x: (bytes[at] ?? 0) / steps,
      y: (bytes[at + 1] ?? 0) / steps,
    });
  }

  return points;
};

/** Where on a canvas the ink goes. */
export interface InkBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * Draws the strokes into `box` on `paint` in its current stroke style, as a
 * pen would: round ends, smoothed through each point's neighbours, and a dot
 * for a single tap.
 */
export const drawInk = (
  paint: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  strokes: readonly (readonly InkPoint[])[],
  box: InkBox,
) => {
  const at = (point: InkPoint) => ({
    x: box.x + point.x * box.width,
    y: box.y + point.y * box.height,
  });

  paint.save();
  paint.lineCap = "round";
  paint.lineJoin = "round";
  paint.lineWidth = Math.max(box.height * 0.045, 1.5);

  for (const stroke of strokes) {
    const [first, ...rest] = stroke.map(at);

    if (first === undefined) continue;

    paint.beginPath();
    paint.moveTo(first.x, first.y);

    if (rest.length === 0) {
      // A tap: a dot as wide as the line
      paint.lineTo(first.x + 0.01, first.y);
    }

    for (const [index, point] of rest.entries()) {
      const next = rest[index + 1];

      if (next === undefined) {
        paint.lineTo(point.x, point.y);
      } else {
        paint.quadraticCurveTo(
          point.x,
          point.y,
          (point.x + next.x) / 2,
          (point.y + next.y) / 2,
        );
      }
    }

    paint.stroke();
  }

  paint.restore();
};
