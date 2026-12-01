/**
 * The scene: an envelope with a printed pocket, a lined inside and a rounded
 * flap, and the card inside it, two panels joined at a
 * hinge on the left. Behind them, a backdrop that only shows their shadows,
 * so the card stands in front of the page it's on. Sizes are in scene units,
 * from the card's size, with the portrait card 1 wide and 1.4 tall; the
 * envelope is a little larger than the card all round. `turn` holds the card
 * so a drag can turn it about its middle once it's open.
 */
import {
  type BufferGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  type Material,
  Mesh,
  PlaneGeometry,
  Scene,
  ShadowNodeMaterial,
  type Side,
  type Texture,
  VideoTexture,
} from "three/webgpu";
import type { Colours, Design } from "../designs/define.ts";
import {
  blankFace,
  type PaintedFace,
  type PaintedFaces,
} from "../designs/faces.ts";
import { foiled } from "../designs/paint.ts";
import type { Dimensions } from "../size.ts";
import { facePaper, plainPaper } from "./paper.ts";
import { mixed } from "./pop-up.ts";
import { outline, paperSheet, roundedRectangle } from "./sheet.ts";

/** How thick the card's stock is, in scene units. */
export const thickness = 0.006;

/** How round the card's corners are, in scene units: just softened. */
const cardCorner = 0.014;

/** How thick the envelope's paper is, a little thinner than the card. */
const envelopeThickness = 0.0025;

/** Where the closed flap and the open one sit, in front of and behind the card. */
export const flapDepth = { closed: 0.022, open: -0.02 } as const;

/**
 * The envelope for a card of `size`: 0.12 larger each way, with a flap that
 * reaches about halfway down, shorter on a wide envelope.
 */
export const envelopeFor = (size: Dimensions) => {
  const width = size.width + 0.12;
  const height = size.height + 0.12;

  return { width, height, flap: Math.min(width * 0.625, height * 0.46) };
};

type Envelope = ReturnType<typeof envelopeFor>;

export interface Stage {
  readonly scene: Scene;
  readonly envelope: Group;
  /** The flap's hinge along the envelope's top edge. */
  readonly flap: Group;
  /**
   * Holds `turn`, and tips it towards you to look down on a pop-up book
   * laid on the table, so a drag still turns the book about its own middle.
   */
  readonly tilt: Group;
  readonly turn: Group;
  /** The page behind the card that only shows its shadows. */
  readonly backdrop: Mesh;
  readonly card: Group;
  /** The front cover's hinge along the card's left edge. */
  readonly hinge: Group;
  /** The front cover itself, which things on its inside hang from. */
  readonly cover: Mesh;
  /** The videos on the card's faces, if it has any. */
  readonly videos: readonly VideoTexture[];
  /** The paper band round the envelope with its day on it, for a card wrapped till then. */
  readonly band: Mesh | undefined;
  readonly dispose: () => void;
}

const edges = (envelope: Envelope) => ({
  left: -envelope.width / 2,
  right: envelope.width / 2,
  top: envelope.height / 2,
  bottom: -envelope.height / 2,
});

/** The flap's outline: straight sides meeting in a softly rounded point. */
const flapCorners = (envelope: Envelope) => {
  const { left, right } = edges(envelope);

  const corners: [number, number][] = [
    [0, 0],
    [right, 0],
  ];

  const round = 0.16;
  const steps = 12;
  // Where the straight edges stop and the rounding starts
  const start: [number, number] = [right * round, envelope.flap * (1 - round)];
  const end: [number, number] = [left * round, envelope.flap * (1 - round)];

  // A quadratic curve from `start` to `end`, pulled towards the point
  for (let step = 0; step <= steps; step++) {
    const t = step / steps;
    const inverse = 1 - t;

    corners.push([
      inverse * inverse * start[0] + t * t * end[0],
      inverse * inverse * start[1] +
        2 * inverse * t * envelope.flap +
        t * t * end[1],
    ]);
  }

  corners.push([left, 0]);

  return corners;
};

/**
 * The flap's outside: its colour, a little lighter towards the point where it
 * lifts to the light, with a fine dark edge so it reads against the pocket.
 */
const paintFlap = (envelope: Envelope, colour: string) => {
  const face = blankFace(
    1024,
    Math.round((1024 * envelope.flap) / envelope.width),
  );

  const { colour: paint, width, height } = face;
  const { left } = edges(envelope);

  // The texture's bottom is the hinge and its top the point
  const toCanvas = ([x, y]: readonly [number, number]) =>
    [
      ((x - left) / envelope.width) * width,
      (1 - y / envelope.flap) * height,
    ] as const;

  paint.fillStyle = colour;
  paint.fillRect(0, 0, width, height);

  const sheen = paint.createLinearGradient(0, height, 0, 0);

  sheen.addColorStop(0, "rgba(255, 255, 255, 0)");
  sheen.addColorStop(1, "rgba(255, 255, 255, 0.07)");
  paint.fillStyle = sheen;
  paint.fillRect(0, 0, width, height);
  paint.strokeStyle = "rgba(0, 0, 0, 0.3)";
  paint.lineWidth = 5;
  paint.lineJoin = "round";
  paint.beginPath();

  for (const [index, corner] of flapCorners(envelope).slice(1).entries()) {
    const [x, y] = toCanvas(corner);

    if (index === 0) paint.moveTo(x, y);
    else paint.lineTo(x, y);
  }

  paint.stroke();

  return face;
};

const months = [
  "JAN",
  "FEB",
  "MAR",
  "APR",
  "MAY",
  "JUN",
  "JUL",
  "AUG",
  "SEP",
  "OCT",
  "NOV",
  "DEC",
];

/**
 * The bottom flap's outside: its colour, and for a card that's for a day, a
 * round foil postmark low on the right with the date in it, and wavy lines
 * running off to the left, as a sorting office stamps one. The flap's
 * texture spans the whole envelope, so the mark lands where it's drawn.
 */
const paintPocket = (
  envelope: Envelope,
  colours: Colours,
  font: string,
  on: string,
) => {
  const face = blankFace(
    1024,
    Math.round((1024 * envelope.height) / envelope.width),
  );

  const { width, height } = face;
  const [year, month, day] = on.split("-");
  const x = width * 0.62;
  const y = height * 0.77;
  const radius = width * 0.085;

  face.colour.fillStyle = colours.envelope;
  face.colour.fillRect(0, 0, width, height);

  foiled(face, colours.foil, (paint) => {
    paint.lineWidth = radius * 0.05;

    for (const ring of [1, 0.8]) {
      paint.beginPath();
      paint.arc(x, y, radius * ring, 0, Math.PI * 2);
      paint.stroke();
    }

    paint.textAlign = "center";
    paint.textBaseline = "middle";
    paint.font = `600 ${radius * 0.34}px ${font}`;
    paint.fillText(
      `${Number(day)} ${months[Number(month) - 1] ?? ""}`,
      x,
      y - radius * 0.14,
    );
    paint.font = `500 ${radius * 0.26}px ${font}`;
    paint.fillText(year ?? "", x, y + radius * 0.24);

    // The cancellation: four waves running off to the left
    paint.lineWidth = radius * 0.04;

    for (let line = 0; line < 4; line++) {
      const along = y - radius * 0.45 + line * radius * 0.3;

      paint.beginPath();

      for (let step = 0; step <= 40; step++) {
        const at = x - radius * 1.15 - (step / 40) * width * 0.26;

        paint.lineTo(at, along + Math.sin(step * 0.6) * radius * 0.07);
      }

      paint.stroke();
    }
  });

  return face;
};

const monthNames = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** The band's printing: the inside's stock with the day in foil across it. */
const paintBand = (
  colours: Colours,
  font: string,
  on: string,
  proportion: number,
) => {
  const face = blankFace(1024, Math.round(1024 * proportion));
  const { width, height } = face;
  const [, month, day] = on.split("-");

  face.colour.fillStyle = colours.inside;
  face.colour.fillRect(0, 0, width, height);

  foiled(face, colours.foil, (paint) => {
    paint.textAlign = "center";
    paint.textBaseline = "middle";
    paint.font = `italic 500 ${height * 0.36}px ${font}`;
    paint.fillText(
      `Not before ${Number(day)} ${monthNames[Number(month) - 1] ?? ""}`,
      width / 2,
      height / 2,
    );
    paint.fillRect(0, height * 0.1, width, height * 0.025);
    paint.fillRect(0, height * 0.875, width, height * 0.025);
  });

  return face;
};

export const buildStage = (
  design: Design,
  colours: Colours,
  faces: PaintedFaces,
  card: Dimensions,
  on?: string,
  wrapped = false,
): Stage => {
  const envelope = envelopeFor(card);
  const { left, right, top, bottom } = edges(envelope);
  const scene = new Scene();
  const materials: Material[] = [];
  const textures: Texture[] = [];
  const geometries: BufferGeometry[] = [];
  const options = { paper: design.paper };

  const painted = (face: PaintedFace, side?: Side) => {
    const made = facePaper(
      face,
      colours.foil,
      side === undefined ? options : { ...options, side },
    );

    materials.push(made.material);
    textures.push(...made.textures);

    return made.material;
  };

  const plain = (colour: string, side?: Side) => {
    const material = plainPaper(
      colour,
      side === undefined ? options : { ...options, side },
    );

    materials.push(material);

    return material;
  };

  // Light: a soft key from the upper left, a fill from the sky, and a cool
  // rim from behind that edges the card as it turns
  const key = new DirectionalLight("#fff7ee", 2.1);

  key.position.set(-1.6, 2.2, 3);
  key.castShadow = true;
  // A small map blurred wide gives the soft shadow of a window, not a lamp
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.radius = 22;
  key.shadow.blurSamples = 24;
  key.shadow.bias = -0.0006;
  Object.assign(key.shadow.camera, {
    left: -2.5,
    right: 2.5,
    top: 2.5,
    bottom: -2.5,
    near: 0.5,
    far: 10,
  });

  const rim = new DirectionalLight("#dbe6ff", 0.9);

  rim.position.set(2.4, 1.2, -2);
  scene.add(key, rim, new HemisphereLight("#f6f3ff", "#6b5a4e", 0.85));

  // The backdrop only shows shadows, so the card casts one onto the page
  const backdropGeometry = new PlaneGeometry(14, 10);
  const backdropMaterial = new ShadowNodeMaterial({ opacity: 0.2 });
  const backdrop = new Mesh(backdropGeometry, backdropMaterial);

  geometries.push(backdropGeometry);
  materials.push(backdropMaterial);
  backdrop.position.z = -0.22;
  backdrop.receiveShadow = true;
  scene.add(backdrop);

  // The card: the page with the message, and the cover on its hinge, each
  // a sheet of stock with softly rounded corners and edges
  const edge = plain(colours.inside);

  const panel = paperSheet(
    roundedRectangle(card.width, card.height, cardCorner),
    thickness,
    {
      area: {
        left: -card.width / 2,
        bottom: -card.height / 2,
        width: card.width,
        height: card.height,
      },
    },
  );

  geometries.push(panel);

  const page = new Mesh(panel, [
    edge,
    painted(faces.insideRight),
    painted(faces.back),
  ]);

  const cover = new Mesh(panel, [
    edge,
    painted(faces.front),
    painted(faces.insideLeft),
  ]);

  const hinge = new Group();
  const cardGroup = new Group();
  const turn = new Group();
  const tilt = new Group();

  cover.position.set(card.width / 2, 0, thickness);
  hinge.position.x = -card.width / 2;
  hinge.add(cover);
  cardGroup.add(page, hinge);
  turn.add(cardGroup);

  // The envelope, folded as a real one is: its lined back, the two side
  // flaps folded in, the bottom flap over them, and the top flap, each a
  // sheet of its own that shades the ones under it
  const whole = {
    left,
    bottom,
    width: envelope.width,
    height: envelope.height,
  };

  const sheet = (cut: Parameters<typeof paperSheet>[0], area = whole) => {
    const geometry = paperSheet(cut, envelopeThickness, { area });

    geometries.push(geometry);

    return geometry;
  };

  const envelopeEdge = plain(colours.envelope);
  const outside = plain(colours.envelope);
  // The side flaps sit a shade darker under the bottom one, as folded paper does
  const folded = plain(mixed(colours.envelope, "#000000", 0.06));

  const back = new Mesh(
    sheet(roundedRectangle(envelope.width, envelope.height, 0.012)),
    [envelopeEdge, painted(faces.liner), outside],
  );

  // The side flaps reach just past the middle, tapering to a blunt point,
  // so the top and bottom flaps always lie over them and nothing shows
  // between; the right one sits a hair above the left where they overlap
  const reach = envelope.width * 0.04;

  const sides = ([-1, 1] as const).map((side) => {
    const flap = new Mesh(
      sheet(
        outline(
          [
            [side * envelope.width * 0.5, top],
            [side * envelope.width * 0.5, bottom],
            [-side * reach, bottom * 0.45],
            [-side * reach, top * 0.55],
          ],
          0.04,
        ),
      ),
      [envelopeEdge, folded, outside],
    );

    flap.position.z = side < 0 ? 0.011 : 0.0125;

    return flap;
  });

  // The bottom flap rises to a soft point just below the middle
  const bottomFlap = new Mesh(
    sheet(
      outline(
        [
          [left, bottom],
          [right, bottom],
          [right * 0.12, -envelope.height * 0.02],
          [0, envelope.height * 0.01],
          [left * 0.12, -envelope.height * 0.02],
        ],
        0.05,
      ),
    ),
    [
      envelopeEdge,
      on === undefined
        ? outside
        : painted(paintPocket(envelope, colours, design.fonts.display, on)),
      outside,
    ],
  );

  const flapCut = outline(flapCorners(envelope), 0.01);

  // The top flap: its lining towards +z, which faces the pocket while it's
  // shut, and its outside towards -z
  const flap = new Mesh(
    sheet(flapCut, {
      left,
      bottom: 0,
      width: envelope.width,
      height: envelope.flap,
    }),
    [
      envelopeEdge,
      painted(faces.liner),
      painted(paintFlap(envelope, colours.envelope)),
    ],
  );

  const flapHinge = new Group();
  const envelopeGroup = new Group();

  back.position.z = -0.016;
  bottomFlap.position.z = 0.016;

  // Every piece of paper casts a soft shadow on the ones behind it
  for (const mesh of [page, cover, back, ...sides, bottomFlap, flap]) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  }

  flapHinge.add(flap);
  flapHinge.position.set(0, top, flapDepth.closed);
  flapHinge.rotation.x = Math.PI;
  envelopeGroup.add(back, ...sides, bottomFlap, flapHinge);

  // Until its day, a paper band runs round the envelope below the flap's
  // point with the day printed on it, over everything else
  const bandHeight = envelope.height * 0.11;

  const band =
    on === undefined || !wrapped
      ? undefined
      : new Mesh(
          new PlaneGeometry(envelope.width + 0.01, bandHeight),
          painted(
            paintBand(
              colours,
              design.fonts.display,
              on,
              bandHeight / (envelope.width + 0.01),
            ),
          ),
        );

  if (band !== undefined) {
    geometries.push(band.geometry);
    band.position.set(0, -envelope.height * 0.12, flapDepth.closed + 0.008);
    band.castShadow = true;
    envelopeGroup.add(band);
  }

  // Sealed: the card sits in the pocket, a little below the envelope's top
  turn.position.y = -0.05;
  tilt.add(turn);
  scene.add(envelopeGroup, tilt);

  return {
    scene,
    envelope: envelopeGroup,
    flap: flapHinge,
    tilt,
    turn,
    backdrop,
    card: cardGroup,
    hinge,
    cover,
    videos: textures.filter((map) => map instanceof VideoTexture),
    band,
    dispose: () => {
      for (const geometry of geometries) geometry.dispose();

      for (const material of materials) material.dispose();

      for (const map of textures) map.dispose();
    },
  };
};
