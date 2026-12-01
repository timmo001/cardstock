/**
 * The Christmas design's artworks for its front, each printed in the card's
 * own colours, ink first and foil over it: the wreath it began with, a tree
 * of fine engraved rules, three baubles hanging from the top edge, a star of
 * radiating rays, and snow falling over a line of hills under a large title.
 * Each says where its title goes, so the words sit with the picture rather
 * than in one place for all of them.
 */
import type { ArtIdValue } from "../registry.ts";
import type { Build, Face } from "./define.ts";
import { bow, frame, seeded, star, wreath } from "./ornaments.ts";
import { foiled, measure } from "./paint.ts";

/** Where an artwork sets the title: its band's top, as a share of the face's height, and its largest size, as a share of the measure. */
export interface TitlePlace {
  readonly top: number;
  readonly size: number;
  /** Whether a fine rule with a diamond sits under it. */
  readonly flourish: boolean;
}

type Artwork = (front: Face, build: Build) => TitlePlace;

/** A small round dot, filled. */
const dot = (
  paint: OffscreenCanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
) => {
  paint.beginPath();
  paint.arc(x, y, radius, 0, Math.PI * 2);
  paint.fill();
};

/** The line-drawn wreath with red berries and a bow, inside a fine frame. */
const wreathArt: Artwork = (front, build) => {
  const { colours } = build;
  const unit = measure(front);
  const middle = { x: front.width / 2, y: front.height * 0.37 };
  const radius = unit * 0.25;

  foiled(front, colours.foil, (paint) => frame(paint, front, unit * 0.055));

  // Ink first: the leaves in three greens and the bow in red ribbon
  wreath(front.colour, middle.x, middle.y, radius, 24, [
    "#2f6d4f",
    "#3d7f5d",
    "#255a41",
  ]);

  front.colour.fillStyle = colours.accent;
  front.colour.strokeStyle = colours.accent;
  bow(front.colour, middle.x, middle.y + radius * 1.05, radius * 0.42, true);

  // Then the foil outlines over them; the wreath is seeded, so this pass
  // lays the leaves out the same way and returns the same berry spots
  let berries: [number, number][] = [];

  foiled(front, colours.foil, (paint) => {
    berries = wreath(paint, middle.x, middle.y, radius, 24);
    bow(paint, middle.x, middle.y + radius * 1.05, radius * 0.42);
    star(paint, middle.x, middle.y, radius * 0.16);
  });

  // Berries are printed in red ink, three to a cluster
  front.colour.fillStyle = colours.accent;

  for (const [x, y] of berries) {
    for (const [dx, dy] of [
      [0, 0],
      [0.9, 0.5],
      [0.1, 1],
    ] as const) {
      dot(
        front.colour,
        x + dx * unit * 0.012,
        y + dy * unit * 0.012,
        unit * 0.009,
      );
    }
  }

  return { top: 0.66, size: 0.105, flourish: true };
};

/**
 * A tall, slim tree engraved in fine foil rules, each tier flaring a little
 * before the next starts narrower, lit with a few dots of ink, under a
 * small star.
 */
const tree: Artwork = (front, build) => {
  const { colours } = build;
  const unit = measure(front);
  const middle = front.width / 2;
  const top = front.height * 0.13;
  const foot = front.height * 0.55;
  const rows = 24;
  const widest = unit * 0.25;

  /** How far a rule reaches either side of the middle. */
  const reach = (row: number) => {
    const along = (row + 1) / rows;
    const tier = (row % 6) / 6;

    return widest * along * (0.74 + tier * 0.26);
  };

  const height = (row: number) => top + ((foot - top) * (row + 1)) / rows;

  foiled(front, colours.foil, (paint) => {
    frame(paint, front, unit * 0.055);
    paint.lineCap = "round";
    paint.lineWidth = Math.max(1.5, unit * 0.0045);

    for (let row = 0; row < rows; row++) {
      paint.beginPath();
      paint.moveTo(middle - reach(row), height(row));
      paint.lineTo(middle + reach(row), height(row));
      paint.stroke();
    }

    paint.lineWidth = Math.max(2, unit * 0.012);
    paint.beginPath();
    paint.moveTo(middle, foot + unit * 0.02);
    paint.lineTo(middle, foot + unit * 0.07);
    paint.stroke();
    star(paint, middle, top - unit * 0.03, unit * 0.04);
  });

  // The lights: a dot of ink on every other rule, in no pattern
  const random = seeded(1225);

  front.colour.fillStyle = colours.accent;

  for (let row = 3; row < rows; row += 2) {
    dot(
      front.colour,
      middle + (random() * 2 - 1) * reach(row) * 0.85,
      height(row),
      unit * 0.009,
    );
  }

  return { top: 0.67, size: 0.1, flourish: true };
};

/**
 * Three baubles hanging on fine threads from the top edge at different
 * lengths, each printed in a colour of the card's, with a foil cap, rim,
 * band and glint.
 */
const baubles: Artwork = (front, build) => {
  const { colours } = build;
  const unit = measure(front);

  const hung = [
    { x: 0.29, drop: 0.2, radius: 0.085, tone: colours.accent },
    { x: 0.53, drop: 0.31, radius: 0.115, tone: colours.ink },
    { x: 0.76, drop: 0.16, radius: 0.07, tone: colours.accent },
  ];

  const placed = hung.map((each) => ({
    x: front.width * each.x,
    y: front.height * each.drop,
    radius: unit * each.radius,
    tone: each.tone,
  }));

  // Ink first: each bauble's body, and a darker band round its middle
  for (const bauble of placed) {
    front.colour.fillStyle = bauble.tone;
    dot(front.colour, bauble.x, bauble.y, bauble.radius);
    front.colour.save();
    front.colour.globalAlpha = 0.18;
    front.colour.fillStyle = colours.paper;
    front.colour.beginPath();
    front.colour.ellipse(
      bauble.x,
      bauble.y,
      bauble.radius,
      bauble.radius * 0.2,
      0,
      0,
      Math.PI * 2,
    );
    front.colour.fill();
    front.colour.restore();
  }

  foiled(front, colours.foil, (paint) => {
    paint.lineCap = "round";

    for (const bauble of placed) {
      const cap = bauble.radius * 0.24;
      const capTop = bauble.y - bauble.radius - cap * 0.7;

      paint.lineWidth = Math.max(1, unit * 0.0025);
      paint.beginPath();
      paint.moveTo(bauble.x, 0);
      paint.lineTo(bauble.x, capTop);
      paint.stroke();
      paint.fillRect(bauble.x - cap, capTop, cap * 2, cap);

      paint.lineWidth = Math.max(1.5, unit * 0.004);
      paint.beginPath();
      paint.arc(bauble.x, bauble.y, bauble.radius, 0, Math.PI * 2);
      paint.stroke();
      paint.beginPath();
      paint.ellipse(
        bauble.x,
        bauble.y,
        bauble.radius,
        bauble.radius * 0.2,
        0,
        0,
        Math.PI * 2,
      );
      paint.stroke();

      paint.lineWidth = Math.max(1.5, unit * 0.006);
      paint.beginPath();
      paint.arc(
        bauble.x,
        bauble.y,
        bauble.radius * 0.7,
        Math.PI * 1.12,
        Math.PI * 1.38,
      );
      paint.stroke();
    }
  });

  return { top: 0.62, size: 0.11, flourish: false };
};

/** Rays of three lengths around a star, inside a fine frame, ringed with dots. */
const starArt: Artwork = (front, build) => {
  const { colours } = build;
  const unit = measure(front);
  const x = front.width / 2;
  const y = front.height * 0.34;
  const rays = 64;
  const inner = unit * 0.06;
  const lengths = [0.27, 0.13, 0.2, 0.13].map((each) => unit * each);

  foiled(front, colours.foil, (paint) => {
    frame(paint, front, unit * 0.055);
    paint.lineCap = "round";
    paint.lineWidth = Math.max(1, unit * 0.0028);

    for (let ray = 0; ray < rays; ray++) {
      const angle = (ray / rays) * Math.PI * 2;
      const length = lengths[ray % lengths.length] ?? inner;

      paint.beginPath();
      paint.moveTo(x + Math.cos(angle) * inner, y + Math.sin(angle) * inner);
      paint.lineTo(x + Math.cos(angle) * length, y + Math.sin(angle) * length);
      paint.stroke();
    }

    star(paint, x, y, unit * 0.045);

    for (let point = 0; point < 32; point++) {
      const angle = (point / 32) * Math.PI * 2;
      const ring = unit * 0.31;

      dot(
        paint,
        x + Math.cos(angle) * ring,
        y + Math.sin(angle) * ring,
        unit * 0.004,
      );
    }
  });

  return { top: 0.66, size: 0.1, flourish: true };
};

/**
 * Snow falling over the whole front, past a large title, onto a line of
 * hills with a few small trees on the farther one.
 */
const snowfall: Artwork = (front, build) => {
  const { colours } = build;
  const unit = measure(front);
  const { width, height } = front;
  const crest = height * 0.82;

  /** The nearer hill's line, then the farther one's, as a share of the width along it. */
  const near = (along: number) =>
    crest + Math.sin(along * Math.PI * 1.3 + 0.4) * unit * 0.03;

  const far = (along: number) =>
    crest - unit * 0.05 + Math.sin(along * Math.PI * 2.1 + 2) * unit * 0.025;

  const hill = (line: (along: number) => number) => {
    front.colour.beginPath();
    front.colour.moveTo(0, height);

    for (let step = 0; step <= 40; step++) {
      front.colour.lineTo((width * step) / 40, line(step / 40));
    }

    front.colour.lineTo(width, height);
    front.colour.closePath();
    front.colour.fill();
  };

  // The hills in two soft tints of the ink, the farther one paler
  front.colour.save();
  front.colour.fillStyle = colours.ink;
  front.colour.globalAlpha = 0.08;
  hill(far);
  front.colour.globalAlpha = 0.14;
  hill(near);
  front.colour.restore();

  const trees = [0.14, 0.2, 0.62, 0.69, 0.74];

  front.colour.fillStyle = colours.ink;
  front.colour.save();
  front.colour.globalAlpha = 0.35;

  for (const along of trees) {
    const x = width * along;
    const base = far(along) + unit * 0.004;
    const tall = unit * (0.035 + (along % 0.1) * 0.25);

    front.colour.beginPath();
    front.colour.moveTo(x, base - tall);
    front.colour.lineTo(x + tall * 0.32, base);
    front.colour.lineTo(x - tall * 0.32, base);
    front.colour.closePath();
    front.colour.fill();
  }

  front.colour.restore();

  // The snow, in foil, kept off the title's band so the words stay clear
  const random = seeded(2512);

  foiled(front, colours.foil, (paint) => {
    paint.lineWidth = Math.max(1, unit * 0.003);
    paint.beginPath();

    for (let step = 0; step <= 40; step++) {
      paint.lineTo((width * step) / 40, near(step / 40));
    }

    paint.stroke();

    for (let flake = 0; flake < 170; flake++) {
      const x = random() * width;
      const y = random() * crest;
      const size = unit * (0.002 + random() ** 2 * 0.006);
      const inTitle = y > height * 0.27 && y < height * 0.55;

      if (inTitle && x > width * 0.08 && x < width * 0.92) continue;

      dot(paint, x, y, size);
    }
  });

  return { top: 0.31, size: 0.14, flourish: false };
};

export const christmasArt = {
  wreath: wreathArt,
  tree,
  baubles,
  star: starArt,
  snowfall,
} satisfies { readonly [Id in ArtIdValue<"christmas">]: Artwork };
