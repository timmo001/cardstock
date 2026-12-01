/**
 * A pop-up book: the whole open card as a paper sculpture that unfolds
 * across the spread as it lies on the table. Houses are folded boxes with
 * roofs, trees are slotted together from crossed cut-outs, and a star, a
 * sleigh, a little train, balloons and the like move about it. Each piece
 * comes to life when tapped. It's all in the book's own frame: x across the
 * spread, y along the spine away from you, z up off the pages, with the
 * spine's foot at the origin. Each piece folds flat away from you as the
 * card closes, the way a pop-up's boxes lean over, the back ones last, and
 * everything is worked out from how far open it is and when each piece was
 * tapped, so a saved video shows it too.
 */
import {
  color,
  float,
  mix,
  normalView,
  positionViewDirection,
  sin,
  texture,
  uniform,
} from "three/tsl";
import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  FrontSide,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  MeshStandardNodeMaterial,
  SphereGeometry,
  type Material,
  Mesh,
  MeshBasicMaterial,
  NoColorSpace,
  type Object3D,
  PlaneGeometry,
  type Raycaster,
  type Texture,
  type UniformNode,
} from "three/webgpu";
import type { Colours, Paint, Paper } from "../designs/define.ts";
import { blankFace, type PaintedFace } from "../designs/faces.ts";
import type { PopUpIdValue, SceneIdValue } from "../registry.ts";
import { cutPaper, facePaper, plainPaper } from "./paper.ts";
import {
  circlePath,
  firPath,
  flameTexture,
  heartPath,
  mixed,
  starPath,
} from "./pop-up.ts";

/** What a book can show: a paper pop-up scene, or the 3D snow globe. */
export type BookKind = PopUpIdValue | Extract<SceneIdValue, "globe">;

/** What the book's paper looks like. */
export interface Look {
  readonly colours: Colours;
  readonly paper: Paper;
  /** Snow on the ground and the roofs, or grass and gardens. */
  readonly wintry: boolean;
}

/** Everything made, to release when the book goes. */
interface Bag {
  readonly geometries: BufferGeometry[];
  readonly materials: Material[];
  readonly textures: Texture[];
}

/** A painted sheet: its face, and where it glows when lit. */
interface Sheet {
  readonly face: PaintedFace;
  /** Red where it glows, green its twinkle's phase, blue whether it twinkles. */
  readonly glow: Paint;
  readonly glowCanvas: OffscreenCanvas;
}

/** A sheet's three canvases, drawn on together in the same units. */
interface Pen {
  readonly colour: Paint;
  readonly foil: Paint;
  readonly glow: Paint;
}

/** Part of a sheet, in fractions of it from its top left. */
interface Area {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

const whole: Area = { left: 0, top: 0, right: 1, bottom: 1 };

/** A warm lamplight, for windows, bulbs and lanterns. */
const lamplight = "#ffc46b";

const sheetOf = (width: number, height: number): Sheet => {
  const face = blankFace(
    Math.max(Math.round(width), 16),
    Math.max(Math.round(height), 16),
  );

  const glowCanvas = new OffscreenCanvas(face.width, face.height);
  const glow = glowCanvas.getContext("2d");

  if (glow === null) throw new Error("This browser can't paint a card");

  glow.fillStyle = "#000";
  glow.fillRect(0, 0, face.width, face.height);

  return { face, glow, glowCanvas };
};

/**
 * Draws on `area` of `sheet` in units `wide` by `tall`, from its top left,
 * with y going down as it does on a canvas.
 */
const drawIn = (
  sheet: Sheet,
  area: Area,
  wide: number,
  tall: number,
  draw: (pen: Pen) => void,
) => {
  const { width, height } = sheet.face;
  const pens = [sheet.face.colour, sheet.face.foil, sheet.glow];
  const across = (area.right - area.left) * width;
  const down = (area.bottom - area.top) * height;

  for (const pen of pens) {
    pen.save();
    pen.beginPath();
    pen.rect(area.left * width, area.top * height, across, down);
    pen.clip();
    pen.translate(area.left * width, area.top * height);
    pen.scale(across / wide, down / tall);
  }

  draw({ colour: sheet.face.colour, foil: sheet.face.foil, glow: sheet.glow });

  for (const pen of pens) pen.restore();
};

/** Fills `path` in `colour`, and in foil too when `foiled`. */
const fill = (pen: Pen, path: Path2D, colour: string, foiled = false) => {
  pen.colour.fillStyle = colour;
  pen.colour.fill(path);

  if (foiled) {
    pen.foil.fillStyle = "#fff";
    pen.foil.fill(path);
  }
};

/** Marks `path` to glow when lit, twinkling at `phase` (0 to 1) if it twinkles. */
const glowAt = (pen: Pen, path: Path2D, phase = 0, twinkles = false) => {
  pen.glow.fillStyle = `rgb(255, ${Math.round(phase * 255)}, ${twinkles ? 255 : 0})`;
  pen.glow.fill(path);
};

const rect = (x: number, y: number, width: number, height: number) => {
  const path = new Path2D();

  path.rect(x, y, width, height);

  return path;
};

/** A fraction that's the same every time for the same `seed`, from 0 to 1. */
const settled = (seed: number) => {
  const value = Math.sin(seed * 12.9898 + 78.233) * 43_758.5453;

  return value - Math.floor(value);
};

/** Builds flat, unshared triangles with their places on a sheet. */
const facets = () => {
  const positions: number[] = [];
  const uvs: number[] = [];

  type Point = readonly [number, number, number];

  type Place = readonly [number, number];

  const triangle = (
    corners: readonly [Point, Point, Point],
    places: readonly [Place, Place, Place],
  ) => {
    for (const corner of corners) positions.push(...corner);

    for (const place of places) uvs.push(...place);
  };

  /** Four corners anticlockwise as seen from the side it faces. */
  const quad = (
    corners: readonly [Point, Point, Point, Point],
    places: readonly [Place, Place, Place, Place],
  ) => {
    const [a, b, c, d] = corners;
    const [pa, pb, pc, pd] = places;

    triangle([a, b, c], [pa, pb, pc]);
    triangle([a, c, d], [pa, pc, pd]);
  };

  const build = () => {
    const geometry = new BufferGeometry();

    geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
    geometry.computeVertexNormals();

    return geometry;
  };

  return { triangle, quad, build };
};

/** Where on a sheet an area's point lies, from fractions across and down it. */
const placeIn =
  (area: Area) =>
  (across: number, down: number): readonly [number, number] => [
    area.left + across * (area.right - area.left),
    1 - (area.top + down * (area.bottom - area.top)),
  ];

/**
 * Cut-outs slotted together through their middles, `count` of them evenly
 * round, each `wide` across and `tall` from its foot at the origin.
 */
const slotted = (wide: number, tall: number, count: number) => {
  const made = facets();

  for (let index = 0; index < count; index++) {
    const angle = (index * Math.PI) / count;
    const x = (Math.cos(angle) * wide) / 2;
    const y = (Math.sin(angle) * wide) / 2;

    made.quad(
      [
        [-x, -y, 0],
        [x, y, 0],
        [x, y, tall],
        [-x, -y, tall],
      ],
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ],
    );
  }

  return made.build();
};

/** A house's sheet: its two gable ends, two sides and two roof slopes. */
const houseAreas = {
  front: { left: 0, top: 0, right: 0.5, bottom: 0.5 },
  back: { left: 0.5, top: 0, right: 1, bottom: 0.5 },
  left: { left: 0, top: 0.5, right: 0.5, bottom: 0.75 },
  right: { left: 0.5, top: 0.5, right: 1, bottom: 0.75 },
  roofLeft: { left: 0, top: 0.75, right: 0.5, bottom: 1 },
  roofRight: { left: 0.5, top: 0.75, right: 1, bottom: 1 },
} as const satisfies Record<string, Area>;

/** A house's size: `wide` across its gable, `deep` along its ridge. */
interface HouseSize {
  readonly wide: number;
  readonly deep: number;
  /** The walls' height, to the eaves. */
  readonly walls: number;
  /** How far the ridge rises above the eaves. */
  readonly roof: number;
}

/** How far the roof reaches past the walls. */
const overhang = 0.012;

/** A house as one folded box, its gable towards you and its ridge going back. */
const houseGeometry = ({ wide, deep, walls, roof }: HouseSize) => {
  const made = facets();
  const halfWide = wide / 2;
  const halfDeep = deep / 2;
  const tall = walls + roof;

  const front = placeIn(houseAreas.front);
  const back = placeIn(houseAreas.back);
  const left = placeIn(houseAreas.left);
  const right = placeIn(houseAreas.right);

  /** A gable end's place on the sheet, from its x and height. */
  const gable =
    (place: ReturnType<typeof placeIn>, mirrored: boolean) =>
    (x: number, z: number) =>
      place(mirrored ? 0.5 - x / wide : x / wide + 0.5, 1 - z / tall);

  const onFront = gable(front, false);
  const onBack = gable(back, true);

  made.quad(
    [
      [-halfWide, -halfDeep, 0],
      [halfWide, -halfDeep, 0],
      [halfWide, -halfDeep, walls],
      [-halfWide, -halfDeep, walls],
    ],
    [
      onFront(-halfWide, 0),
      onFront(halfWide, 0),
      onFront(halfWide, walls),
      onFront(-halfWide, walls),
    ],
  );
  made.triangle(
    [
      [-halfWide, -halfDeep, walls],
      [halfWide, -halfDeep, walls],
      [0, -halfDeep, tall],
    ],
    [onFront(-halfWide, walls), onFront(halfWide, walls), onFront(0, tall)],
  );
  made.quad(
    [
      [halfWide, halfDeep, 0],
      [-halfWide, halfDeep, 0],
      [-halfWide, halfDeep, walls],
      [halfWide, halfDeep, walls],
    ],
    [
      onBack(halfWide, 0),
      onBack(-halfWide, 0),
      onBack(-halfWide, walls),
      onBack(halfWide, walls),
    ],
  );
  made.triangle(
    [
      [halfWide, halfDeep, walls],
      [-halfWide, halfDeep, walls],
      [0, halfDeep, tall],
    ],
    [onBack(halfWide, walls), onBack(-halfWide, walls), onBack(0, tall)],
  );

  // The sides, seen from outside: the left one's right is the front
  made.quad(
    [
      [-halfWide, halfDeep, 0],
      [-halfWide, -halfDeep, 0],
      [-halfWide, -halfDeep, walls],
      [-halfWide, halfDeep, walls],
    ],
    [left(0, 1), left(1, 1), left(1, 0), left(0, 0)],
  );
  made.quad(
    [
      [halfWide, -halfDeep, 0],
      [halfWide, halfDeep, 0],
      [halfWide, halfDeep, walls],
      [halfWide, -halfDeep, walls],
    ],
    [right(0, 1), right(1, 1), right(1, 0), right(0, 0)],
  );

  // The roof slopes, reaching a little past the walls all round
  const eaveX = halfWide + overhang;
  const eaveZ = walls - (overhang * roof) / halfWide;
  const reach = halfDeep + overhang;
  const roofLeft = placeIn(houseAreas.roofLeft);
  const roofRight = placeIn(houseAreas.roofRight);

  made.quad(
    [
      [-eaveX, -reach, eaveZ],
      [0, -reach, tall],
      [0, reach, tall],
      [-eaveX, reach, eaveZ],
    ],
    [roofLeft(0, 1), roofLeft(0, 0), roofLeft(1, 0), roofLeft(1, 1)],
  );
  made.quad(
    [
      [eaveX, -reach, eaveZ],
      [eaveX, reach, eaveZ],
      [0, reach, tall],
      [0, -reach, tall],
    ],
    [roofRight(0, 1), roofRight(1, 1), roofRight(1, 0), roofRight(0, 0)],
  );

  return made.build();
};

/** A piece that comes to life when tapped. */
interface Piece {
  /** What a press can land on. */
  readonly targets: readonly Object3D[];
  /**
   * Whether it's something you see other pieces through, like a globe's
   * glass, so a press counts for it only when it meets nothing inside.
   */
  readonly behind?: boolean;
  /** Moves it on, `since` seconds after its last tap, its `taps`th. */
  readonly tick: (seconds: number, since: number, taps: number) => void;
}

/** A group that stands up off the page as the card opens, after `delay`. */
interface Unit {
  readonly group: Group;
  readonly x: number;
  readonly y: number;
  /** How far through the unfolding it starts, from 0 to about 0.4. */
  readonly delay: number;
}

export interface PopUpBook {
  /** Everything, in the book's frame, the spine's foot at the origin. */
  readonly group: Group;
  /** Stands it up, from 0 (flat) to 1 (standing). */
  readonly rise: (amount: number) => void;
  /** Which piece a ray through a press meets, if any. */
  readonly hit: (ray: Raycaster) => number | undefined;
  /** Brings a piece to life, or back, as a tap `seconds` in does. */
  readonly tap: (piece: number, seconds: number) => void;
  /** Taps its pieces in turn for a saved video, `playing` seconds after it opened. */
  readonly autoplay: (playing: number, seconds: number) => void;
  /** Moves everything on to `seconds`. */
  readonly tick: (seconds: number) => void;
  readonly dispose: () => void;
}

/** Smooth in and out, from 0 to 1. */
const smooth = (amount: number) => {
  const clamped = Math.min(Math.max(amount, 0), 1);

  return clamped * clamped * (3 - 2 * clamped);
};

/** Out past 1 a little and back, like paper springing up. */
const springUp = (amount: number) => {
  const clamped = Math.min(Math.max(amount, 0), 1) - 1;

  return 1 + 2.4 * clamped ** 3 + 1.4 * clamped ** 2;
};

/** Builds a scene's pieces, from the kit they're made with. */
type Scene = (kit: Kit) => void;

/** Lays a piece on the ground at x and y, rising after `delay`. */
interface At {
  readonly x: number;
  readonly y: number;
  /** Turned about its foot, in radians. */
  readonly turn?: number;
}

const makeKit = (look: Look, bag: Bag, time: UniformNode<"float">) => {
  const { colours, paper } = look;
  const group = new Group();
  const units: Unit[] = [];
  const pieces: Piece[] = [];
  const cutOuts = new Map<Object3D, Paint>();
  const after: ((seconds: number) => void)[] = [];

  // Tone on tone: walls and snow in the inside's cream, the stock's colour
  // for trees and roofs, the accent for doors and ribbons
  const snow = look.wintry
    ? mixed(colours.inside, "#ffffff", 0.35)
    : colours.inside;

  const cream = colours.inside;
  const stock = colours.paper;
  const pale = mixed(colours.paper, colours.inside, 0.72);
  const shade = mixed(colours.paper, "#000000", 0.25);
  const pane = mixed(colours.paper, "#1a120c", 0.6);

  const plain = (colour: string) => {
    const material = plainPaper(colour, { paper, side: DoubleSide });

    bag.materials.push(material);

    return material;
  };

  const foilMaterial = plain(colours.foil);

  foilMaterial.metalnessNode = float(1);
  foilMaterial.roughnessNode = float(0.32);

  /** The paper for a sheet, cut to its painting when `cut`, and its light. */
  const paperFor = (sheet: Sheet, cut: boolean) => {
    const made = cut
      ? cutPaper(sheet.face, colours.foil, paper)
      : facePaper(sheet.face, colours.foil, { paper, side: DoubleSide });

    const glowMap = new CanvasTexture(sheet.glowCanvas);

    glowMap.colorSpace = NoColorSpace;

    const mask = texture(glowMap);
    const lit = uniform(0);

    const twinkle = sin(time.mul(2.2).add(mask.g.mul(40)))
      .mul(0.45)
      .add(0.55);

    made.material.emissiveNode = color(lamplight)
      .mul(mask.r)
      .mul(lit)
      .mul(mix(float(1), twinkle, mask.b))
      .mul(1.6);

    bag.materials.push(made.material);
    bag.textures.push(...made.textures, glowMap);

    return {
      material: made.material,
      light: (amount: number) => {
        lit.value = amount;
      },
    };
  };

  const meshOf = (geometry: BufferGeometry, material: Material) => {
    const mesh = new Mesh(geometry, material);

    mesh.castShadow = true;
    mesh.receiveShadow = true;
    bag.geometries.push(geometry);

    return mesh;
  };

  /** A new group standing at `at`, rising after `delay`. */
  const unitAt = (at: At, delay?: number) => {
    const unit = new Group();

    unit.matrixAutoUpdate = false;
    group.add(unit);
    units.push({
      group: unit,
      x: at.x,
      y: at.y,
      // The back of the scene stands up first, then forward to you
      delay: delay ?? Math.min(Math.max((0.6 - at.y) * 0.3, 0), 0.4),
    });

    const turned = new Group();

    turned.rotation.z = at.turn ?? 0;
    unit.add(turned);

    return turned;
  };

  const addPiece = (piece: Piece) => {
    pieces.push(piece);
  };

  /** Pixels for a sheet `units` long, sharp enough up close. */
  const pixels = (units: number) => Math.min(units * 1400, 1024);

  /** A cut-out slotted through itself, painted by `paint` in units `wide` by `tall`. */
  const slottedCutOut = (
    at: At,
    wide: number,
    tall: number,
    count: number,
    paint: (pen: Pen) => void,
  ) => {
    const sheet = sheetOf(pixels(wide), pixels(tall));

    drawIn(sheet, whole, wide, tall, paint);

    const made = paperFor(sheet, true);
    const mesh = meshOf(slotted(wide, tall, count), made.material);
    const unit = unitAt(at);

    cutOuts.set(mesh, sheet.face.colour);
    unit.add(mesh);

    return { mesh, unit, light: made.light };
  };

  /** A slim fir, slotted from three cut-outs, with lights when `lit`. */
  const fir = (at: At, tall: number, lights: number, star = false) => {
    const wide = tall * 0.6;

    const made = slottedCutOut(at, wide, tall, 3, (pen) => {
      const trunk = rect(wide * 0.46, tall * 0.88, wide * 0.08, tall * 0.12);

      fill(pen, trunk, shade);
      fill(pen, firPath(wide / 2, tall * 0.93, tall * 0.9, wide), stock);

      // Snow along each tier's lower edge
      if (look.wintry) {
        for (let tier = 0; tier < 4; tier++) {
          const y = tall * (0.93 - 0.07 - (tier * 0.84 * 0.9) / 4);
          const span = wide * (1 - tier / 4.6) * 0.42;
          const drift = new Path2D();

          drift.ellipse(wide / 2, y, span, tall * 0.012, 0, 0, Math.PI * 2);
          fill(pen, drift, snow);
        }
      }

      // A foil garland and the bulbs, which glow when lit
      pen.colour.strokeStyle = colours.foil;
      pen.foil.strokeStyle = "#fff";

      for (const line of [pen.colour, pen.foil]) {
        line.lineWidth = tall * 0.008;

        for (let row = 0; row < 3; row++) {
          const y = tall * (0.32 + row * 0.18);
          const half = wide * (0.1 + row * 0.07);

          line.beginPath();
          line.moveTo(wide / 2 - half, y - tall * 0.03);
          line.quadraticCurveTo(
            wide / 2,
            y + tall * 0.04,
            wide / 2 + half,
            y - tall * 0.05,
          );
          line.stroke();
        }
      }

      for (let bulb = 0; bulb < lights; bulb++) {
        const row = settled(bulb * 3.1);
        const y = tall * (0.2 + row * 0.66);
        const half = wide * 0.42 * (0.15 + row * 0.85);
        const x = wide / 2 + (settled(bulb * 7.7) - 0.5) * 2 * half * 0.8;
        const dot = circlePath(x, y, tall * 0.011);

        fill(pen, dot, mixed(colours.foil, "#ffffff", 0.4));
        glowAt(pen, dot, settled(bulb * 1.3), true);
      }

      if (star)
        fill(
          pen,
          starPath(wide / 2, tall * 0.06, tall * 0.05),
          colours.foil,
          true,
        );
    });

    if (lights > 0) {
      addPiece({
        targets: [made.mesh],
        tick: (_seconds, since, taps) => {
          const on = taps % 2 === 1;

          made.light(on ? smooth(since / 0.6) : 1 - smooth(since / 0.4));
        },
      });
    }

    return made;
  };

  /** Windows on a wall `wide` by `tall`, in a row at `level` down it. */
  const windows = (
    pen: Pen,
    wide: number,
    count: number,
    level: number,
    size: number,
    phase: number,
  ) => {
    for (let index = 0; index < count; index++) {
      const x = (wide * (index + 0.5)) / count - size / 2;
      const glass = rect(x, level, size, size * 1.25);

      fill(pen, glass, pane);
      glowAt(pen, glass, phase + index * 0.1);

      // Glazing bars, in the wall's colour, and a sill of snow
      pen.colour.fillStyle = mixed(pane, cream, 0.5);
      pen.colour.fillRect(x + size * 0.46, level, size * 0.08, size * 1.25);
      pen.colour.fillRect(x, level + size * 0.55, size, size * 0.08);
      pen.colour.fillStyle = look.wintry ? snow : colours.foil;
      pen.colour.fillRect(
        x - size * 0.12,
        level + size * 1.25,
        size * 1.24,
        size * 0.14,
      );
    }
  };

  interface HouseLook extends HouseSize {
    readonly wall: string;
    readonly roofColour: string;
    readonly door?: boolean;
    readonly chimney?: boolean;
    /** Window rows on the front: 1, or 2 for a taller house. */
    readonly floors?: number;
  }

  /** A folded house that lights its windows when tapped and puffs smoke. */
  const house = (at: At, spec: HouseLook) => {
    const { wide, deep, walls, roof } = spec;
    const tall = walls + roof;
    const sheet = sheetOf(1024, 1024);
    const floors = spec.floors ?? 1;
    const pitch = Math.hypot(wide / 2 + overhang, roof);
    const size = Math.min(wide, walls) * 0.2;

    const paintEnd = (pen: Pen, withDoor: boolean) => {
      fill(pen, rect(0, 0, wide, tall), spec.wall);

      // A round window up in the gable
      const round = circlePath(
        wide / 2,
        roof * 0.62,
        Math.min(roof, wide) * 0.13,
      );

      fill(pen, round, pane);
      glowAt(pen, round, 0.3);

      if (withDoor) {
        const door = new Path2D();
        const doorWide = wide * 0.22;

        door.roundRect(
          wide / 2 - doorWide / 2,
          tall - walls * 0.52,
          doorWide,
          walls * 0.52,
          [doorWide / 2, doorWide / 2, 0, 0],
        );
        fill(pen, door, colours.accent);
        fill(
          pen,
          circlePath(
            wide / 2 + doorWide * 0.3,
            tall - walls * 0.25,
            doorWide * 0.07,
          ),
          colours.foil,
          true,
        );

        // A foil wreath, or a little lantern by the door
        if (look.wintry) {
          const wreath = new Path2D();

          wreath.arc(
            wide / 2,
            tall - walls * 0.38,
            doorWide * 0.26,
            0,
            Math.PI * 2,
          );
          wreath.arc(
            wide / 2,
            tall - walls * 0.38,
            doorWide * 0.15,
            0,
            Math.PI * 2,
            true,
          );
          fill(pen, wreath, stock, true);
        }

        if (floors > 1 || walls > size * 3.2) {
          windows(pen, wide, 2, roof + walls * 0.12, size, 0.1);
        }

        const side = rect(wide * 0.08, tall - walls * 0.48, size, size * 1.2);

        const otherSide = rect(
          wide * 0.92 - size,
          tall - walls * 0.48,
          size,
          size * 1.2,
        );

        for (const glass of [side, otherSide]) {
          if (wide > 0.2) {
            fill(pen, glass, pane);
            glowAt(pen, glass, 0.6);
          }
        }

        return;
      }

      windows(pen, wide, 2, roof + walls * 0.25, size, 0.5);
    };

    drawIn(sheet, houseAreas.front, wide, tall, (pen) => {
      paintEnd(pen, spec.door ?? true);
    });
    drawIn(sheet, houseAreas.back, wide, tall, (pen) => {
      paintEnd(pen, false);
    });

    for (const [area, phase] of [
      [houseAreas.left, 0.2],
      [houseAreas.right, 0.7],
    ] as const) {
      drawIn(sheet, area, deep, walls, (pen) => {
        fill(pen, rect(0, 0, deep, walls), spec.wall);
        windows(
          pen,
          deep,
          Math.max(1, Math.round(deep / (size * 2.6))),
          walls * 0.28,
          size,
          phase,
        );
      });
    }

    for (const area of [houseAreas.roofLeft, houseAreas.roofRight]) {
      const long = deep + overhang * 2;

      drawIn(sheet, area, long, pitch, (pen) => {
        fill(pen, rect(0, 0, long, pitch), spec.roofColour);

        // Rows of tiles, then snow over the top with a scalloped edge
        pen.colour.strokeStyle = mixed(spec.roofColour, "#000000", 0.18);
        pen.colour.lineWidth = pitch * 0.02;

        for (let row = 1; row < 6; row++) {
          pen.colour.beginPath();
          pen.colour.moveTo(0, (pitch * row) / 6);
          pen.colour.lineTo(long, (pitch * row) / 6);
          pen.colour.stroke();
        }

        if (look.wintry) {
          const cover = new Path2D();
          const edge = pitch * 0.62;

          cover.moveTo(0, 0);
          cover.lineTo(long, 0);
          cover.lineTo(long, edge);

          for (let step = 8; step >= 0; step--) {
            const x = (long * step) / 8;

            cover.quadraticCurveTo(
              x + long / 16,
              edge + pitch * (0.08 + settled(step + wide) * 0.12),
              x,
              edge,
            );
          }

          cover.closePath();
          fill(pen, cover, snow);
        }

        // A foil ridge
        fill(pen, rect(0, 0, long, pitch * 0.05), colours.foil, true);
      });
    }

    const made = paperFor(sheet, false);
    const mesh = meshOf(houseGeometry(spec), made.material);
    const unit = unitAt(at);
    const targets: Object3D[] = [mesh];

    unit.add(mesh);

    // A chimney on the right slope, puffing paper smoke when tapped
    const puffs: Mesh[] = [];

    if (spec.chimney ?? true) {
      const stackWide = Math.min(wide, deep) * 0.16;
      const stackTall = roof * 0.7;
      const stackGeometry = new BoxGeometry(stackWide, stackWide, stackTall);

      const stack = meshOf(
        stackGeometry,
        plain(mixed(spec.roofColour, cream, 0.3)),
      );

      const across = wide * 0.24;
      const foot = walls + roof * (1 - across / (wide / 2));

      stack.position.set(across, deep * 0.18, foot + stackTall * 0.3);
      unit.add(stack);
      targets.push(stack);

      const puffMaterial = new MeshBasicMaterial({
        color: mixed(cream, "#ffffff", 0.5),
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: DoubleSide,
      });

      bag.materials.push(puffMaterial);

      for (let index = 0; index < 5; index++) {
        const disc = new CircleGeometry(stackWide * 0.7, 12);
        const puff = new Mesh(disc, puffMaterial.clone());

        bag.geometries.push(disc);
        bag.materials.push(puff.material);
        puff.rotation.x = Math.PI / 2;
        puff.position.set(across, deep * 0.18, foot + stackTall * 0.8);
        puff.visible = false;
        unit.add(puff);
        puffs.push(puff);
      }
    }

    addPiece({
      targets,
      tick: (seconds, since, taps) => {
        const on = taps % 2 === 1;

        made.light(on ? smooth(since / 0.5) : 1 - smooth(since / 0.4));

        for (const [index, puff] of puffs.entries()) {
          const age = since - index * 0.22;
          const showing = taps > 0 && age > 0 && age < 1.8;

          puff.visible = showing;

          if (!showing) continue;

          const material = puff.material;

          if (material instanceof MeshBasicMaterial) {
            material.opacity = 0.85 * (1 - age / 1.8);
          }

          puff.scale.setScalar(0.6 + age * 0.9);
          puff.position.z = walls + roof * 0.9 + age * 0.12;
          puff.position.x =
            wide * 0.24 + Math.sin(seconds * 2 + index) * 0.01 + age * 0.03;
        }
      },
    });

    return { unit, mesh };
  };

  /** A foil star on a wire, `high` above the page, that spins when tapped. */
  const wiredStar = (at: At, high: number, size: number) => {
    const made = slottedCutOut(at, size, size, 2, (pen) => {
      fill(pen, starPath(size / 2, size / 2, size * 0.48), colours.foil, true);
    });

    made.mesh.position.z = high - size / 2;

    const wireGeometry = new CylinderGeometry(
      0.0025,
      0.0025,
      high - size / 2,
      6,
    );

    const wire = meshOf(wireGeometry, foilMaterial);

    wire.rotation.x = Math.PI / 2;
    wire.position.z = (high - size / 2) / 2;
    made.unit.add(wire);

    addPiece({
      targets: [made.mesh],
      tick: (seconds, since, taps) => {
        // Two turns that slow to a stop, then it sways gently
        const turns =
          taps > 0
            ? (taps - 1) * Math.PI * 4 +
              Math.PI * 4 * (1 - (1 - smooth(since / 2.2)) ** 2)
            : 0;

        made.mesh.rotation.z = turns + Math.sin(seconds * 0.7) * 0.15;
        made.light(taps > 0 ? Math.max(0, 1 - since / 2.5) : 0);
      },
    });

    return made;
  };

  /**
   * A cut-out on a wire that floats `high` above the page and, when tapped,
   * flies a loop of `radius` round the scene's middle and comes home.
   */
  const flier = (
    at: At,
    high: number,
    wide: number,
    tall: number,
    radius: number,
    paint: (pen: Pen) => void,
  ) => {
    const made = slottedCutOut(at, wide, tall, 1, paint);

    const wireGeometry = new CylinderGeometry(0.002, 0.002, high, 6);
    const wire = meshOf(wireGeometry, foilMaterial);

    wire.rotation.x = Math.PI / 2;
    wire.position.z = high / 2;
    made.unit.add(wire);

    addPiece({
      targets: [made.mesh],
      tick: (seconds, since, taps) => {
        const flying = taps > 0 && since < 4.5;
        const bob = Math.sin(seconds * 1.6 + at.x * 5) * 0.012;

        if (!flying) {
          made.mesh.position.set(0, 0, high + bob);
          made.mesh.rotation.set(0, 0, Math.sin(seconds * 0.9) * 0.08);

          return;
        }

        // Out from home round a circle about the scene's middle and back,
        // in the unit's own frame, which sits at `at`
        const along = smooth(since / 4.5) * Math.PI * 2;
        const startAngle = Math.atan2(at.y, at.x);
        const angle = startAngle + along;
        const away = Math.sin(along / 2);
        const reach = radius * away + Math.hypot(at.x, at.y) * (1 - away);

        made.mesh.position.set(
          Math.cos(angle) * reach - at.x,
          Math.sin(angle) * reach - at.y,
          high + bob + Math.sin(along / 2) * 0.18,
        );
        made.mesh.rotation.set(0, 0, angle + Math.PI);
      },
    });

    return made;
  };

  /** A snowman, or a little figure, that hops and turns when tapped. */
  const hopper = (
    at: At,
    tall: number,
    paint: (pen: Pen, wide: number) => void,
  ) => {
    const wide = tall * 0.75;

    const made = slottedCutOut(at, wide, tall, 2, (pen) => {
      paint(pen, wide);
    });

    addPiece({
      targets: [made.mesh],
      tick: (_seconds, since, taps) => {
        const hopping = taps > 0 && since < 1.4;

        const hop = hopping
          ? Math.abs(Math.sin(since * Math.PI * 2.1)) * 0.06 * (1 - since / 1.4)
          : 0;

        made.mesh.position.z = hop;
        made.mesh.rotation.z =
          taps > 0
            ? (taps - 1) * Math.PI * 0.5 + smooth(since / 1.2) * Math.PI * 0.5
            : 0;
      },
    });

    return made;
  };

  /** A lamp post whose lantern lights when tapped. */
  const lamp = (at: At, tall: number) => {
    const wide = tall * 0.28;

    const made = slottedCutOut(at, wide, tall, 2, (pen) => {
      fill(pen, rect(wide * 0.45, tall * 0.2, wide * 0.1, tall * 0.8), shade);
      fill(pen, rect(wide * 0.3, tall * 0.97, wide * 0.4, tall * 0.03), shade);

      const lantern = new Path2D();

      lantern.moveTo(wide * 0.2, tall * 0.08);
      lantern.lineTo(wide * 0.8, tall * 0.08);
      lantern.lineTo(wide * 0.7, tall * 0.22);
      lantern.lineTo(wide * 0.3, tall * 0.22);
      lantern.closePath();
      fill(pen, lantern, colours.foil, true);

      const glass = rect(wide * 0.32, tall * 0.1, wide * 0.36, tall * 0.1);

      fill(pen, glass, pane);
      glowAt(pen, glass, 0.5);
      fill(
        pen,
        starPath(wide / 2, tall * 0.04, wide * 0.18),
        colours.foil,
        true,
      );
    });

    addPiece({
      targets: [made.mesh],
      tick: (_seconds, since, taps) => {
        made.light(
          taps % 2 === 1 ? smooth(since / 0.3) : 1 - smooth(since / 0.3),
        );
      },
    });

    return made;
  };

  /** A present with a lid that pops off when tapped, in a shower of foil. */
  const present = (at: At, size: number, wrap: string, ribbon: string) => {
    const unit = unitAt(at);
    const sheet = sheetOf(256, 256);

    drawIn(sheet, whole, 1, 1, (pen) => {
      fill(pen, rect(0, 0, 1, 1), wrap);

      for (let dot = 0; dot < 9; dot++) {
        fill(
          pen,
          circlePath(
            0.15 + (dot % 3) * 0.35,
            0.15 + Math.floor(dot / 3) * 0.35,
            0.04,
          ),
          mixed(wrap, "#ffffff", 0.3),
        );
      }

      fill(pen, rect(0.42, 0, 0.16, 1), ribbon, ribbon === colours.foil);
    });

    const made = paperFor(sheet, false);
    const boxGeometry = new BoxGeometry(size, size, size * 0.8);
    const box = meshOf(boxGeometry, made.material);
    const lidGeometry = new BoxGeometry(size * 1.08, size * 1.08, size * 0.2);
    const lid = meshOf(lidGeometry, made.material);
    const bowGeometry = slotted(size * 0.6, size * 0.4, 2);
    const bowSheet = sheetOf(128, 96);

    drawIn(bowSheet, whole, 1, 0.66, (pen) => {
      const loops = new Path2D();

      loops.ellipse(0.28, 0.36, 0.24, 0.16, -0.5, 0, Math.PI * 2);
      loops.ellipse(0.72, 0.36, 0.24, 0.16, 0.5, 0, Math.PI * 2);
      fill(pen, loops, ribbon, ribbon === colours.foil);
      fill(pen, circlePath(0.5, 0.5, 0.1), ribbon, true);
    });

    const bow = meshOf(bowGeometry, paperFor(bowSheet, true).material);

    box.position.z = size * 0.4;
    lid.position.z = size * 0.8 + size * 0.1;
    bow.position.z = size * 0.2 * 0.5;
    lid.add(bow);
    unit.add(box, lid);

    const sparks: Mesh[] = [];
    const sparkGeometry = new PlaneGeometry(size * 0.12, size * 0.12);

    bag.geometries.push(sparkGeometry);

    for (let index = 0; index < 10; index++) {
      const spark = new Mesh(sparkGeometry, foilMaterial);

      spark.visible = false;
      unit.add(spark);
      sparks.push(spark);
    }

    addPiece({
      targets: [box, lid, bow],
      tick: (_seconds, since, taps) => {
        const popping = taps > 0 && since < 1.6;

        const up = popping
          ? Math.sin(Math.min(since / 1.2, 1) * Math.PI) * size * 1.6
          : 0;

        lid.position.z = size * 0.9 + up;
        lid.rotation.z = popping ? smooth(since / 1.2) * Math.PI : 0;
        lid.rotation.x = popping
          ? Math.sin(since * 9) * 0.2 * (1 - since / 1.6)
          : 0;

        for (const [index, spark] of sparks.entries()) {
          spark.visible = popping && since < 1.4;

          if (!spark.visible) continue;

          const angle = (index / sparks.length) * Math.PI * 2;
          const out = since * size * 2.2;

          spark.position.set(
            Math.cos(angle) * out,
            Math.sin(angle) * out,
            size + since * size * 3 - since * since * size * 2.6,
          );
          spark.rotation.set(since * 7 + index, since * 5, 0);
        }
      },
    });

    return unit;
  };

  /**
   * A little paper train that runs round a loop on the ground, `wide` by
   * `deep` about the point (`x`, `y`), and puffs and hurries when tapped.
   */
  const train = (centre: At, wide: number, deep: number) => {
    const unit = unitAt(centre, 0.45);
    const cars: Group[] = [];
    const targets: Object3D[] = [];
    const length = 0.085;

    const box = (
      width: number,
      depth: number,
      height: number,
      colour: string,
    ) => {
      const mesh = meshOf(new BoxGeometry(width, depth, height), plain(colour));

      targets.push(mesh);

      return mesh;
    };

    for (let index = 0; index < 3; index++) {
      const car = new Group();
      const isEngine = index === 0;

      const body = box(
        length * 0.9,
        0.04,
        0.035,
        isEngine ? colours.accent : ([pale, stock][index % 2] ?? pale),
      );

      body.position.z = 0.03;
      car.add(body);

      if (isEngine) {
        const boilerGeometry = new CylinderGeometry(
          0.019,
          0.019,
          length * 0.55,
          12,
        );

        const boiler = meshOf(boilerGeometry, plain(stock));

        boiler.rotation.z = Math.PI / 2;
        boiler.position.set(length * 0.18, 0, 0.06);
        targets.push(boiler);

        const funnelGeometry = new CylinderGeometry(0.009, 0.006, 0.03, 10);
        const funnel = meshOf(funnelGeometry, foilMaterial);

        funnel.rotation.x = Math.PI / 2;
        funnel.position.set(length * 0.34, 0, 0.09);

        const cab = box(length * 0.3, 0.042, 0.04, shade);

        cab.position.set(-length * 0.28, 0, 0.065);
        car.add(boiler, funnel, cab);
      } else {
        const roofPiece = box(length * 0.95, 0.046, 0.008, colours.accent);

        roofPiece.position.z = 0.051;
        car.add(roofPiece);
      }

      for (const side of [-1, 1]) {
        for (const end of [-1, 1]) {
          const wheelGeometry = new CylinderGeometry(0.011, 0.011, 0.006, 12);
          const wheel = meshOf(wheelGeometry, foilMaterial);

          wheel.position.set(end * length * 0.28, side * 0.022, 0.012);
          car.add(wheel);
        }
      }

      unit.add(car);
      cars.push(car);
    }

    const puffMaterial = new MeshBasicMaterial({
      color: mixed(cream, "#ffffff", 0.6),
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
    });

    bag.materials.push(puffMaterial);

    const puffs = Array.from({ length: 6 }, (_, index) => {
      const disc = new CircleGeometry(0.014, 10);
      const puff = new Mesh(disc, puffMaterial.clone());

      bag.geometries.push(disc);
      bag.materials.push(puff.material);
      puff.rotation.x = Math.PI / 2;
      unit.add(puff);

      return { puff, index };
    });

    /** Where it's got to round the loop by `seconds`, in radians. */
    const along = (seconds: number, since: number, taps: number) =>
      seconds * 0.22 +
      (taps > 0 ? (taps - 1) * 2.4 + 2.4 * (1 - Math.exp(-since / 1.6)) : 0);

    const place = (object: Object3D, angle: number) => {
      const x = Math.cos(angle) * wide;
      const y = Math.sin(angle) * deep;

      object.position.x = x;
      object.position.y = y;
      // Facing along the loop, the way it's going
      object.rotation.z = Math.atan2(
        Math.cos(angle) * deep,
        -Math.sin(angle) * wide,
      );
    };

    addPiece({
      targets,
      tick: (seconds, since, taps) => {
        const angle = along(seconds, since, taps);
        const gap = ((length * 1.15) / Math.max(wide, deep)) * 1.15;

        for (const [index, car] of cars.entries())
          place(car, angle - index * gap);

        // Puffs leave the funnel and drift up, thicker just after a tap
        const busy = taps > 0 && since < 2.5;

        for (const { puff, index } of puffs) {
          const life = busy ? 0.9 : 1.6;
          const age = (seconds / life + index / puffs.length) % 1;
          const material = puff.material;
          const back = along(seconds - age * life, since - age * life, taps);

          place(puff, back);
          puff.rotation.set(Math.PI / 2, 0, 0);
          puff.position.z = 0.1 + age * 0.12;
          puff.scale.setScalar(0.6 + age * (busy ? 2.2 : 1.4));

          if (material instanceof MeshBasicMaterial) {
            material.opacity = (busy ? 0.9 : 0.5) * (1 - age);
          }
        }
      },
    });

    return unit;
  };

  /** Petals or confetti that fall about `at` for a few seconds after `start`. */
  const shower = (
    at: At,
    colourList: readonly string[],
    high: number,
    spread: number,
  ) => {
    const unit = unitAt(at, 0.4);

    const bits: { mesh: Mesh; drift: number; turn: number; delay: number }[] =
      [];

    for (let index = 0; index < 36; index++) {
      const disc = new CircleGeometry(0.009 + settled(index) * 0.006, 6);

      const material = new MeshBasicMaterial({
        color: colourList[index % colourList.length] ?? colours.accent,
        side: DoubleSide,
      });

      const mesh = new Mesh(disc, material);

      mesh.visible = false;
      bag.geometries.push(disc);
      bag.materials.push(material);
      unit.add(mesh);
      bits.push({
        mesh,
        drift: settled(index * 2.3) - 0.5,
        turn: settled(index * 5.1) - 0.5,
        delay: settled(index * 3.7) * 1.2,
      });
    }

    return (seconds: number, since: number) => {
      for (const { mesh, drift, turn, delay } of bits) {
        const falling = since - delay;

        mesh.visible = falling > 0 && falling < 3;

        if (!mesh.visible) continue;

        mesh.position.set(
          drift * spread + Math.sin(falling * 2.2 + turn * 9) * 0.04,
          turn * spread * 0.6,
          Math.max(high - falling * high * 0.38, 0.002),
        );
        mesh.rotation.set(seconds * 3 + turn * 6, seconds * 2 + drift * 4, 0);
      }
    };
  };

  /** Runs `step` every frame, for things that aren't pieces of their own. */
  const everyFrame = (step: (seconds: number) => void) => {
    after.push(step);
  };

  return {
    group,
    units,
    pieces,
    cutOuts,
    after,
    colours,
    look,
    snow,
    cream,
    stock,
    pale,
    shade,
    pane,
    plain,
    foilMaterial,
    meshOf,
    paperFor,
    unitAt,
    addPiece,
    slottedCutOut,
    fir,
    house,
    wiredStar,
    flier,
    hopper,
    lamp,
    present,
    train,
    shower,
    everyFrame,
    bag,
  };
};

type Kit = ReturnType<typeof makeKit>;

/** A snowman, in paper: two snowballs, a hat, a scarf and a carrot. */
const snowman = (kit: Kit) => (pen: Pen, wide: number) => {
  const tall = wide / 0.75;

  fill(pen, circlePath(wide / 2, tall * 0.72, wide * 0.36), kit.snow);
  fill(pen, circlePath(wide / 2, tall * 0.36, wide * 0.25), kit.snow);
  fill(
    pen,
    rect(wide * 0.3, tall * 0.48, wide * 0.4, tall * 0.06),
    kit.colours.accent,
  );
  fill(
    pen,
    rect(wide * 0.55, tall * 0.5, wide * 0.1, tall * 0.16),
    kit.colours.accent,
  );
  fill(
    pen,
    rect(wide * 0.28, tall * 0.15, wide * 0.44, tall * 0.03),
    kit.shade,
  );
  fill(
    pen,
    rect(wide * 0.36, tall * 0.02, wide * 0.28, tall * 0.14),
    kit.shade,
  );
  fill(
    pen,
    rect(wide * 0.36, tall * 0.12, wide * 0.28, tall * 0.025),
    kit.colours.foil,
    true,
  );

  const nose = new Path2D();

  nose.moveTo(wide * 0.5, tall * 0.35);
  nose.lineTo(wide * 0.74, tall * 0.37);
  nose.lineTo(wide * 0.5, tall * 0.39);
  nose.closePath();
  fill(pen, nose, "#e07b2f");

  for (const y of [0.64, 0.73, 0.82]) {
    fill(pen, circlePath(wide / 2, tall * y, wide * 0.025), kit.shade);
  }
};

/**
 * A sleigh and its reindeer, in silhouette with foil runners, drawn 1 wide
 * and 0.36 tall, scaled to `wide`.
 */
const sleigh = (kit: Kit, wide: number) => (pen: Pen) => {
  for (const each of [pen.colour, pen.foil, pen.glow]) each.scale(wide, wide);

  const body = new Path2D();

  body.moveTo(0.02, 0.12);
  body.quadraticCurveTo(0.02, 0.3, 0.12, 0.3);
  body.lineTo(0.34, 0.3);
  body.quadraticCurveTo(0.4, 0.18, 0.38, 0.12);
  body.lineTo(0.28, 0.16);
  body.lineTo(0.08, 0.16);
  body.closePath();
  fill(pen, body, kit.colours.accent);

  pen.colour.strokeStyle = kit.colours.foil;
  pen.foil.strokeStyle = "#fff";

  for (const line of [pen.colour, pen.foil]) {
    line.lineWidth = 0.014;
    line.beginPath();
    line.moveTo(0.04, 0.34);
    line.lineTo(0.36, 0.34);
    line.quadraticCurveTo(0.42, 0.34, 0.42, 0.28);
    line.moveTo(0.38, 0.2);
    line.lineTo(0.6, 0.18);
    line.stroke();
  }

  // The reindeer, leaping
  const deer = new Path2D();

  deer.ellipse(0.72, 0.18, 0.11, 0.045, -0.15, 0, Math.PI * 2);
  deer.ellipse(0.86, 0.09, 0.035, 0.025, -0.4, 0, Math.PI * 2);
  deer.rect(0.81, 0.1, 0.03, 0.06);
  fill(pen, deer, kit.shade);
  pen.colour.strokeStyle = kit.shade;
  pen.colour.lineWidth = 0.014;
  pen.colour.beginPath();

  for (const [fromX, toX, toY] of [
    [0.64, 0.56, 0.3],
    [0.68, 0.64, 0.32],
    [0.78, 0.86, 0.29],
    [0.8, 0.92, 0.25],
  ] as const) {
    pen.colour.moveTo(fromX, 0.2);
    pen.colour.lineTo(toX, toY);
  }

  pen.colour.moveTo(0.86, 0.07);
  pen.colour.lineTo(0.84, 0.01);
  pen.colour.moveTo(0.85, 0.04);
  pen.colour.lineTo(0.8, 0.02);
  pen.colour.moveTo(0.88, 0.07);
  pen.colour.lineTo(0.92, 0.01);
  pen.colour.stroke();
  fill(pen, circlePath(0.9, 0.09, 0.012), kit.colours.accent);
};

/** A round bush, or a tree in leaf, with flowers that glow when lit. */
const bush =
  (kit: Kit, flowers: string) => (pen: Pen, wide: number, tall: number) => {
    fill(
      pen,
      rect(wide * 0.47, tall * 0.6, wide * 0.06, tall * 0.4),
      kit.shade,
    );

    const crown = new Path2D();

    for (let lobe = 0; lobe < 7; lobe++) {
      const angle = (lobe / 7) * Math.PI * 2;

      crown.moveTo(
        wide / 2 + Math.cos(angle) * wide * 0.22 + wide * 0.2,
        tall * 0.4,
      );
      crown.arc(
        wide / 2 + Math.cos(angle) * wide * 0.22,
        tall * 0.4 + Math.sin(angle) * tall * 0.2,
        wide * 0.2,
        0,
        Math.PI * 2,
      );
    }

    fill(pen, crown, kit.stock);

    for (let index = 0; index < 9; index++) {
      const dot = circlePath(
        wide * (0.25 + settled(index * 1.7) * 0.5),
        tall * (0.25 + settled(index * 2.9) * 0.3),
        wide * 0.035,
      );

      fill(pen, dot, flowers);
      glowAt(pen, dot, settled(index), true);
    }
  };

/** The scenes, each laid out on the portrait spread: x from -1 to 1, y from -0.7 to 0.7. */
const scenes = {
  village: (kit) => {
    const { colours, pale, stock, cream } = kit;
    const walls = [cream, pale, mixed(colours.accent, cream, 0.62)];
    const roofs = [stock, colours.accent, mixed(stock, "#000000", 0.15)];

    // The church at the back, its tower beside it with a spire
    kit.house(
      { x: -0.38, y: 0.42 },
      {
        wide: 0.3,
        deep: 0.34,
        walls: 0.22,
        roof: 0.16,
        wall: cream,
        roofColour: stock,
        chimney: false,
      },
    );

    const tower = kit.house(
      { x: -0.38, y: 0.24 },
      {
        wide: 0.13,
        deep: 0.13,
        walls: 0.4,
        roof: 0.001,
        wall: cream,
        roofColour: stock,
        chimney: false,
        floors: 2,
      },
    );

    const spireGeometry = new ConeGeometry(0.1, 0.26, 4);
    const spire = kit.meshOf(spireGeometry, kit.plain(stock));

    spire.rotation.set(Math.PI / 2, Math.PI / 4, 0);
    spire.position.z = 0.4 + 0.13;
    tower.unit.add(spire);

    // Houses about the square, the far ones taller
    const homes: readonly (At & HouseSpec)[] = [
      {
        x: 0.42,
        y: 0.44,
        wide: 0.24,
        deep: 0.22,
        walls: 0.24,
        roof: 0.13,
        floors: 2,
      },
      { x: 0.8, y: 0.34, wide: 0.18, deep: 0.2, walls: 0.15, roof: 0.1 },
      { x: -0.8, y: 0.38, wide: 0.2, deep: 0.2, walls: 0.17, roof: 0.11 },
      {
        x: -0.66,
        y: 0.02,
        wide: 0.22,
        deep: 0.18,
        walls: 0.15,
        roof: 0.1,
        turn: 0.35,
      },
      {
        x: 0.64,
        y: 0.0,
        wide: 0.22,
        deep: 0.2,
        walls: 0.16,
        roof: 0.11,
        turn: -0.3,
      },
      { x: 0.1, y: 0.38, wide: 0.16, deep: 0.16, walls: 0.14, roof: 0.09 },
    ];

    for (const [index, home] of homes.entries()) {
      kit.house(home, {
        ...home,
        wall: walls[index % walls.length] ?? cream,
        roofColour: roofs[index % roofs.length] ?? stock,
      });
    }

    // The big tree in the square, its star on top, and firs all about
    kit.fir({ x: 0, y: 0.08 }, 0.78, 26);
    kit.wiredStar({ x: 0, y: 0.08 }, 0.86, 0.12);

    for (const [x, y, tall] of [
      [-0.94, 0.56, 0.42],
      [0.95, 0.56, 0.38],
      [-0.12, 0.6, 0.34],
      [0.24, 0.62, 0.3],
      [-0.92, -0.2, 0.26],
      [0.92, -0.24, 0.3],
      [-0.3, 0.12, 0.2],
      [0.3, 0.14, 0.22],
    ] as const) {
      kit.fir({ x, y }, tall, Math.round(tall * 18));
    }

    kit.lamp({ x: -0.42, y: -0.16 }, 0.2);
    kit.lamp({ x: 0.44, y: -0.18 }, 0.2);
    kit.hopper({ x: 0.16, y: -0.26 }, 0.14, snowman(kit));

    // The sleigh flies over the rooftops, and the train runs round the front
    kit.flier({ x: -0.6, y: 0.2 }, 0.62, 0.32, 0.12, 0.75, sleigh(kit, 0.32));
    kit.train({ x: 0, y: -0.36 }, 0.82, 0.24);
  },
  tree: (kit) => {
    const { colours, pale, stock } = kit;

    kit.fir({ x: 0, y: 0.18 }, 1.02, 46);
    kit.wiredStar({ x: 0, y: 0.18 }, 1.1, 0.15);

    const wraps = [
      colours.accent,
      pale,
      stock,
      mixed(colours.accent, "#ffffff", 0.3),
    ];

    for (const [index, [x, y, size]] of (
      [
        [-0.28, -0.04, 0.13],
        [0.26, -0.02, 0.15],
        [-0.08, -0.2, 0.11],
        [0.12, -0.22, 0.1],
        [-0.46, 0.2, 0.1],
        [0.44, 0.24, 0.12],
      ] as const
    ).entries()) {
      kit.present(
        { x, y, turn: settled(index) - 0.5 },
        size,
        wraps[index % wraps.length] ?? stock,
        index % 2 === 0 ? colours.foil : colours.accent,
      );
    }

    for (const [x, y, tall] of [
      [-0.84, 0.48, 0.48],
      [0.84, 0.5, 0.44],
      [-0.6, 0.52, 0.32],
      [0.62, 0.54, 0.34],
    ] as const) {
      kit.fir({ x, y }, tall, Math.round(tall * 16));
    }

    kit.hopper({ x: -0.62, y: -0.12 }, 0.16, snowman(kit));
    kit.lamp({ x: 0.66, y: -0.08 }, 0.22);
    kit.train({ x: 0, y: -0.05 }, 0.82, 0.5);
  },
  house: (kit) => {
    const { colours, cream, stock } = kit;

    kit.house(
      { x: 0, y: 0.22 },
      {
        wide: 0.56,
        deep: 0.42,
        walls: 0.36,
        roof: 0.24,
        wall: cream,
        roofColour: kit.look.wintry ? stock : colours.accent,
        floors: 2,
      },
    );

    for (const [x, y, tall] of [
      [-0.72, 0.42, 0.46],
      [0.74, 0.4, 0.4],
      [-0.5, 0.56, 0.3],
    ] as const) {
      if (kit.look.wintry) kit.fir({ x, y }, tall, Math.round(tall * 18));
      else
        kit.slottedCutOut({ x, y }, tall * 0.7, tall, 2, (pen) =>
          bush(kit, colours.accent)(pen, tall * 0.7, tall),
        );
    }

    // A path of stepping stones to the door, a lamp and a fence
    kit.lamp({ x: -0.3, y: -0.12 }, 0.24);
    kit.lamp({ x: 0.3, y: -0.12 }, 0.24);

    for (const side of [-1, 1]) {
      kit.slottedCutOut({ x: side * 0.62, y: -0.28 }, 0.6, 0.1, 1, (pen) => {
        for (let post = 0; post < 7; post++) {
          const picket = new Path2D();
          const x = 0.04 + post * 0.088;

          picket.moveTo(x, 0.1);
          picket.lineTo(x, 0.02);
          picket.lineTo(x + 0.02, 0);
          picket.lineTo(x + 0.04, 0.02);
          picket.lineTo(x + 0.04, 0.1);
          picket.closePath();
          fill(pen, picket, cream);
        }

        fill(pen, rect(0, 0.035, 0.6, 0.016), cream);
        fill(pen, rect(0, 0.07, 0.6, 0.016), cream);
      });
    }

    if (kit.look.wintry) kit.hopper({ x: 0.5, y: -0.1 }, 0.14, snowman(kit));
    else {
      kit.slottedCutOut({ x: 0.52, y: -0.06 }, 0.16, 0.16, 2, (pen) =>
        bush(kit, colours.foil)(pen, 0.16, 0.16),
      );
    }
  },
  cake: (kit) => {
    const { colours, cream, pale, stock } = kit;
    const unit = kit.unitAt({ x: 0, y: 0.12 });

    const tiers = [
      [0.3, 0.16, colours.accent],
      [0.22, 0.14, pale],
      [0.15, 0.12, colours.accent],
    ] as const;

    let base = 0;
    const flames: Mesh[] = [];
    const targets: Object3D[] = [];

    for (const [index, [radius, height, colour]] of tiers.entries()) {
      const sheet = sheetOf(1024, 256);

      drawIn(sheet, whole, 6, 1, (pen) => {
        fill(pen, rect(0, 0, 6, 1), colour);

        // Icing drips round the top, and foil pearls round the foot
        const icing = new Path2D();

        icing.rect(0, 0, 6, 0.16);

        for (let drip = 0; drip < 24; drip++) {
          const x = drip * 0.25 + 0.12;

          icing.moveTo(x + 0.06, 0.16);
          icing.ellipse(
            x,
            0.16 + settled(drip + index) * 0.12,
            0.06,
            0.1 + settled(drip) * 0.15,
            0,
            0,
            Math.PI,
          );
        }

        fill(pen, icing, cream);

        for (let pearl = 0; pearl < 40; pearl++) {
          fill(
            pen,
            circlePath(pearl * 0.15 + 0.07, 0.9, 0.05),
            colours.foil,
            true,
          );
        }
      });

      const made = kit.paperFor(sheet, false);

      const sideGeometry = new CylinderGeometry(
        radius,
        radius,
        height,
        40,
        1,
        true,
      );

      const side = kit.meshOf(sideGeometry, made.material);
      const topGeometry = new CircleGeometry(radius, 40);
      const top = kit.meshOf(topGeometry, kit.plain(cream));

      side.rotation.x = Math.PI / 2;
      side.position.z = base + height / 2;
      top.position.z = base + height;
      unit.add(side, top);
      targets.push(side, top);
      base += height;
    }

    // Candles round the top tier, each with its flame
    const flameMap = flameTexture();

    for (let index = 0; index < 5; index++) {
      const angle = (index / 5) * Math.PI * 2 + 0.3;
      const candleGeometry = new CylinderGeometry(0.008, 0.008, 0.07, 10);

      const candle = kit.meshOf(
        candleGeometry,
        index % 2 === 0 ? kit.foilMaterial : kit.plain(stock),
      );

      const flameGeometry = new PlaneGeometry(0.024, 0.05);

      const flameMaterial = new MeshBasicMaterial({
        map: flameMap,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        side: DoubleSide,
      });

      const flame = new Mesh(flameGeometry, flameMaterial);

      candle.rotation.x = Math.PI / 2;
      candle.position.set(
        Math.cos(angle) * 0.09,
        Math.sin(angle) * 0.09,
        base + 0.035,
      );
      flame.rotation.x = Math.PI / 2;
      flame.position.set(
        Math.cos(angle) * 0.09,
        Math.sin(angle) * 0.09,
        base + 0.095,
      );
      unit.add(candle, flame);
      flames.push(flame);
      targets.push(candle);
    }

    const flameMaterials = flames.flatMap((flame) =>
      flame.material instanceof MeshBasicMaterial ? [flame.material] : [],
    );

    // Confetti for when the candles go out
    const confetti = kit.shower(
      { x: 0, y: 0.1 },
      [colours.accent, colours.foil, pale],
      0.7,
      1.1,
    );

    kit.addPiece({
      targets,
      tick: (seconds, since, taps) => {
        const out = taps % 2 === 1;

        for (const [index, material] of flameMaterials.entries()) {
          const flicker = 0.85 + Math.sin(seconds * 13 + index * 2.1) * 0.1;
          const flame = flames[index];

          material.opacity = out
            ? Math.max(0, 1 - since * 5)
            : smooth(since / 0.4) * flicker;
          flame?.scale.set(1, out ? Math.max(0.2, 1 - since * 4) : flicker, 1);
        }

        confetti(seconds, out ? since : -1);
      },
    });

    // Balloons on strings about the cake, and presents at its foot
    for (const [index, [x, y]] of (
      [
        [-0.62, 0.36],
        [0.66, 0.4],
        [-0.84, 0.0],
        [0.84, 0.04],
      ] as const
    ).entries()) {
      kit.flier(
        { x, y },
        0.48 + settled(index) * 0.2,
        0.14,
        0.18,
        0.6,
        (pen) => {
          const balloon = new Path2D();

          balloon.ellipse(0.07, 0.075, 0.062, 0.072, 0, 0, Math.PI * 2);
          fill(
            pen,
            balloon,
            [colours.accent, pale, colours.foil][index % 3] ?? pale,
            index % 3 === 2,
          );
          fill(pen, rect(0.066, 0.145, 0.008, 0.035), kit.shade);
        },
      );
    }

    for (const [index, [x, y, size]] of (
      [
        [-0.4, -0.1, 0.12],
        [0.42, -0.08, 0.13],
        [-0.22, -0.3, 0.09],
      ] as const
    ).entries()) {
      kit.present(
        { x, y, turn: settled(index) },
        size,
        index % 2 === 0 ? pale : colours.accent,
        colours.foil,
      );
    }
  },
  arch: (kit) => {
    const { colours, cream, pale } = kit;
    const flowers = [colours.accent, pale, colours.foil];

    // The arch: two cut-outs a little apart, so it has depth
    const archPaint = (pen: Pen) => {
      const wide = 0.9;
      const outer = 0.42;
      const inner = 0.34;
      const arch = new Path2D();

      arch.moveTo(wide / 2 - outer, 0.82);
      arch.arc(wide / 2, 0.82 - 0.4, outer, Math.PI, 0);
      arch.lineTo(wide / 2 + outer, 0.82);
      arch.lineTo(wide / 2 + inner, 0.82);
      arch.arc(wide / 2, 0.82 - 0.4, inner, 0, Math.PI, true);
      arch.closePath();
      fill(pen, arch, kit.stock);

      for (let index = 0; index <= 22; index++) {
        const angle = Math.PI + (index / 22) * Math.PI;
        const reach = (outer + inner) / 2;

        const dot = circlePath(
          wide / 2 + Math.cos(angle) * reach,
          0.42 + Math.sin(angle) * reach,
          0.032,
        );

        fill(
          pen,
          dot,
          flowers[index % flowers.length] ?? cream,
          index % 3 === 2,
        );
        glowAt(pen, dot, settled(index), true);
      }
    };

    const front = kit.slottedCutOut({ x: 0, y: 0.1 }, 0.9, 0.82, 1, archPaint);
    const back = kit.slottedCutOut({ x: 0, y: 0.22 }, 0.9, 0.82, 1, archPaint);
    const petals = kit.shower({ x: 0, y: 0.16 }, flowers, 0.8, 0.8);

    kit.addPiece({
      targets: [front.mesh, back.mesh],
      tick: (seconds, since, taps) => {
        front.light(taps > 0 ? Math.min(1, since * 2) : 0);
        back.light(taps > 0 ? Math.min(1, since * 2) : 0);
        petals(seconds, taps > 0 ? since : -1);
      },
    });

    for (const [x, y] of [
      [-0.7, 0.4],
      [0.7, 0.42],
      [-0.5, -0.1],
      [0.52, -0.12],
      [-0.86, 0.02],
      [0.86, 0.0],
    ] as const) {
      const tall = 0.18 + settled(x + y) * 0.16;

      kit.slottedCutOut({ x, y }, tall * 0.8, tall, 2, (pen) =>
        bush(kit, colours.accent)(pen, tall * 0.8, tall),
      );
    }

    kit.lamp({ x: -0.32, y: -0.1 }, 0.22);
    kit.lamp({ x: 0.32, y: -0.1 }, 0.22);

    for (const [index, [x, y]] of (
      [
        [-0.55, 0.3],
        [0.6, 0.26],
      ] as const
    ).entries()) {
      kit.flier({ x, y }, 0.6, 0.1, 0.1, 0.5, (pen) => {
        fill(
          pen,
          heartPath(0.05, 0.05, 0.09),
          index === 0 ? colours.accent : colours.foil,
          index === 1,
        );
      });
    }
  },
  heart: (kit) => {
    const { colours, pale } = kit;

    const big = kit.slottedCutOut({ x: 0, y: 0.12 }, 0.6, 0.6, 2, (pen) => {
      fill(pen, heartPath(0.3, 0.32, 0.58), colours.accent);
      fill(pen, heartPath(0.3, 0.3, 0.36), colours.foil, true);
      fill(pen, heartPath(0.3, 0.29, 0.27), colours.accent);
    });

    big.mesh.position.z = 0.02;

    const sparkle = kit.shower(
      { x: 0, y: 0.1 },
      [colours.foil, colours.accent, pale],
      0.7,
      0.9,
    );

    kit.addPiece({
      targets: [big.mesh],
      tick: (seconds, since, taps) => {
        const beating = taps > 0 && since < 2.2;

        const beat = beating
          ? 1 + 0.1 * Math.exp(-1.6 * since) * Math.abs(Math.sin(since * 7.5))
          : 1;

        big.mesh.scale.set(beat, beat, beat);
        big.mesh.rotation.z = Math.sin(seconds * 0.5) * 0.25;
        sparkle(seconds, taps > 0 ? since : -1);
      },
    });

    for (const [index, [x, y, high]] of (
      [
        [-0.6, 0.36, 0.5],
        [0.62, 0.3, 0.58],
        [-0.32, -0.16, 0.36],
        [0.36, -0.18, 0.4],
        [-0.84, 0.0, 0.3],
        [0.84, 0.02, 0.34],
      ] as const
    ).entries()) {
      kit.flier({ x, y }, high, 0.12, 0.12, 0.55, (pen) => {
        fill(
          pen,
          heartPath(0.06, 0.06, 0.11),
          [colours.accent, pale, colours.foil][index % 3] ?? pale,
          index % 3 === 2,
        );
      });
    }

    for (const [x, y] of [
      [-0.76, 0.5],
      [0.76, 0.52],
      [-0.2, 0.52],
      [0.22, 0.54],
    ] as const) {
      kit.slottedCutOut({ x, y }, 0.18, 0.22, 2, (pen) =>
        bush(kit, colours.accent)(pen, 0.18, 0.22),
      );
    }
  },
  globe: (kit) => {
    snowGlobe(kit);
  },
} satisfies { readonly [Kind in BookKind]: Scene };

/** The globe's glass radius, in the book's units. */
const globeRadius = 0.62;

/** How tall its base is, which the glass sits in. */
const globeBase = 0.2;

/** The base's radius at its top, where the glass meets it. */
const baseTop = 0.55;

/** How many flakes of snow are in it. */
const flakeCount = 380;

/**
 * A snow globe on the open card: a glass dome on a printed base, with a
 * little village in the snow inside. A tap on the glass shakes it, and the
 * snow whirls up and settles again; the cottages light, the tree twinkles,
 * and the snowman hops, each when tapped through the glass.
 */
const snowGlobe = (kit: Kit) => {
  const { colours, cream, pale, stock } = kit;
  const centre: At = { x: 0, y: 0.06 };
  const radius = globeRadius;
  // The glass's middle stands above the base, so the base hides its foot
  const middle = globeBase + radius * 0.55;
  const floor = globeBase + 0.003;
  const floorRadius = Math.sqrt(radius ** 2 - (middle - floor) ** 2) * 0.97;
  const unit = kit.unitAt(centre, 0);

  // The base: printed paper round a drum, with foil rims
  const around = Math.PI * 2 * baseTop;
  const sheet = sheetOf(1024, 128);

  drawIn(sheet, whole, around, globeBase, (pen) => {
    fill(pen, rect(0, 0, around, globeBase), stock);
    fill(
      pen,
      rect(0, globeBase * 0.38, around, globeBase * 0.24),
      colours.accent,
    );

    for (let star = 0; star < 18; star++) {
      fill(
        pen,
        starPath(
          (around * (star + 0.5)) / 18,
          globeBase * 0.5,
          globeBase * 0.09,
        ),
        colours.foil,
        true,
      );
    }
  });

  const baseGeometry = new CylinderGeometry(
    baseTop,
    baseTop + 0.05,
    globeBase,
    64,
    1,
    true,
  );

  const base = kit.meshOf(baseGeometry, kit.paperFor(sheet, false).material);

  base.rotation.x = Math.PI / 2;
  base.position.z = globeBase / 2;

  const rimGeometry = new CylinderGeometry(
    baseTop + 0.006,
    baseTop + 0.006,
    0.016,
    64,
    1,
    true,
  );

  const rim = kit.meshOf(rimGeometry, kit.foilMaterial);

  rim.rotation.x = Math.PI / 2;
  rim.position.z = globeBase - 0.004;

  const footGeometry = new CylinderGeometry(
    baseTop + 0.056,
    baseTop + 0.056,
    0.016,
    64,
    1,
    true,
  );

  const foot = kit.meshOf(footGeometry, kit.foilMaterial);

  foot.rotation.x = Math.PI / 2;
  foot.position.z = 0.007;

  // Snow on the floor inside
  const groundGeometry = new CircleGeometry(floorRadius, 48);
  const ground = kit.meshOf(groundGeometry, kit.plain(kit.snow));

  ground.position.z = floor;

  // The base's top, round the snow, in the base's own colour
  const lidGeometry = new CircleGeometry(baseTop, 64);
  const lid = kit.meshOf(lidGeometry, kit.plain(stock));

  lid.position.z = globeBase - 0.0005;
  unit.add(base, rim, foot, lid, ground);

  // The glass: clear in the middle and brighter towards its edges, as glass
  // is, so the village shows through it
  const glassGeometry = new SphereGeometry(
    radius,
    64,
    40,
    0,
    Math.PI * 2,
    0,
    Math.acos(-(middle - globeBase) / radius),
  );

  const glass = new MeshStandardNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: FrontSide,
  });

  const edge = float(1)
    .sub(normalView.dot(positionViewDirection).abs())
    .pow(2.5);

  // Nearly clear facing you, with a pale bright rim where it curves away
  glass.colorNode = color("#eef5fb");
  glass.emissiveNode = color("#ffffff").mul(edge.mul(0.35));
  glass.opacityNode = edge.mul(0.45).add(0.02);
  glass.roughnessNode = float(0.03);
  glass.metalnessNode = float(0);

  const dome = new Mesh(glassGeometry, glass);

  kit.bag.geometries.push(glassGeometry);
  kit.bag.materials.push(glass);
  dome.rotation.x = Math.PI / 2;
  dome.position.z = middle;
  dome.renderOrder = 4;
  unit.add(dome);

  // The village inside, on the snow
  const inside = (at: At) => ({ x: centre.x + at.x, y: centre.y + at.y });
  const walls = [cream, pale, mixed(colours.accent, cream, 0.62)];

  for (const [index, [x, y, turn]] of (
    [
      [-0.25, 0.14, 0.3],
      [0.26, 0.16, -0.35],
      [0.02, 0.3, 0],
    ] as const
  ).entries()) {
    const home = kit.house(
      { ...inside({ x, y }), turn },
      {
        wide: 0.18,
        deep: 0.15,
        walls: 0.11,
        roof: 0.075,
        wall: walls[index % walls.length] ?? cream,
        roofColour: index === 1 ? colours.accent : stock,
      },
    );

    home.unit.position.z = floor;
  }

  const tree = kit.fir(inside({ x: 0, y: -0.02 }), 0.4, 16);

  tree.unit.position.z = floor;

  const star = kit.wiredStar(inside({ x: 0, y: -0.02 }), 0.44, 0.07);

  star.unit.position.z = floor;

  const lamp = kit.lamp(inside({ x: -0.3, y: -0.2 }), 0.16);

  lamp.unit.position.z = floor;

  const figure = kit.hopper(inside({ x: 0.26, y: -0.18 }), 0.12, snowman(kit));

  figure.unit.position.z = floor;

  // The snow: each flake rests somewhere on the floor, is thrown up as far
  // as its own lift when the globe's shaken, whirls round, and drifts down
  const flakeGeometry = new IcosahedronGeometry(0.007, 0);

  const flakeMaterial = new MeshBasicMaterial({
    color: mixed(kit.snow, "#ffffff", 0.6),
  });

  const flakes = new InstancedMesh(flakeGeometry, flakeMaterial, flakeCount);

  kit.bag.geometries.push(flakeGeometry);
  kit.bag.materials.push(flakeMaterial);
  flakes.frustumCulled = false;
  unit.add(flakes);

  const spots = Array.from({ length: flakeCount }, (_, index) => ({
    angle: settled(index * 1.31) * Math.PI * 2,
    reach: Math.sqrt(settled(index * 2.17)),
    lift: 0.25 + settled(index * 3.07) * 0.75,
    fall: 0.07 + settled(index * 4.41) * 0.1,
    whirl: 0.6 + settled(index * 5.53) * 0.8,
  }));

  const place = new Matrix4();
  const top = middle + radius * 0.92;

  kit.addPiece({
    targets: [dome, base],
    behind: true,
    tick: (seconds, since, taps) => {
      const shaken = taps > 0;

      for (const [index, spot] of spots.entries()) {
        const thrown = shaken ? Math.min(since / 0.45, 1) * spot.lift : 0;
        const settledBy = shaken ? Math.max(since - 0.45, 0) * spot.fall : 0;
        const up = Math.max(thrown - settledBy, 0);
        const height = floor + 0.004 + up * (top - floor);

        const room =
          Math.sqrt(Math.max(radius ** 2 - (height - middle) ** 2, 0)) * 0.9;

        const airborne = up > 0;

        const angle =
          spot.angle +
          (shaken ? 5 * spot.whirl * (1 - Math.exp(-since / 1.4)) : 0) +
          (airborne ? Math.sin(seconds * 1.3 + index) * 0.08 : 0);

        const reach = Math.min(
          spot.reach * room,
          airborne ? room : floorRadius,
        );

        place.makeTranslation(
          Math.cos(angle) * reach,
          Math.sin(angle) * reach,
          height,
        );
        flakes.setMatrixAt(index, place);
      }

      flakes.instanceMatrix.needsUpdate = true;
    },
  });

  // Firs and presents round the globe on the card
  for (const [x, y, tall] of [
    [-0.84, 0.5, 0.42],
    [0.84, 0.48, 0.38],
    [-0.7, 0.6, 0.28],
    [0.72, 0.62, 0.3],
    [-0.88, -0.1, 0.24],
    [0.88, -0.12, 0.26],
  ] as const) {
    kit.fir({ x, y }, tall, Math.round(tall * 18));
  }

  for (const [index, [x, y, size]] of (
    [
      [-0.74, -0.48, 0.11],
      [0.76, -0.46, 0.12],
      [-0.86, -0.36, 0.08],
      [0.62, -0.58, 0.09],
    ] as const
  ).entries()) {
    kit.present(
      { x, y, turn: settled(index) - 0.5 },
      size,
      index % 2 === 0 ? colours.accent : pale,
      colours.foil,
    );
  }
};

/** A house's size and its place, for laying houses out in a list. */
interface HouseSpec extends HouseSize {
  readonly floors?: number;
}

/**
 * Paints the open spread's ground across `left` and `right`, the inside
 * pages: snow or grass, soft drifts, a path, and a frozen pond or a lawn,
 * for a spread `wide` by `tall` in the book's units.
 */
export const paintGround = (
  left: PaintedFace,
  right: PaintedFace,
  look: Look,
  kind: BookKind,
) => {
  const { colours } = look;

  const base = look.wintry
    ? mixed(colours.inside, "#ffffff", 0.25)
    : mixed(colours.inside, colours.paper, 0.08);

  const drift = look.wintry
    ? mixed(base, "#9fb3c8", 0.16)
    : mixed(base, colours.paper, 0.1);

  for (const [face, side] of [
    [left, -1],
    [right, 1],
  ] as const) {
    const { colour, foil, width, height } = face;

    foil.fillStyle = "#000";
    foil.fillRect(0, 0, width, height);
    colour.fillStyle = base;
    colour.fillRect(0, 0, width, height);

    // In spread units: x from -1 to 1 across both pages, y from 0.7 at the
    // top (the far edge) to -0.7 at the near one
    const toX = (x: number) => (side < 0 ? (x + 1) * width : x * width);
    const toY = (y: number) => (0.7 - y) * (height / 1.4);

    for (let index = 0; index < 14; index++) {
      const x = settled(index * 1.9) * 2 - 1;
      const y = settled(index * 3.3) * 1.3 - 0.65;
      const blob = new Path2D();

      blob.ellipse(
        toX(x),
        toY(y),
        width * (0.1 + settled(index) * 0.18),
        height * (0.02 + settled(index * 2) * 0.04),
        0,
        0,
        Math.PI * 2,
      );
      colour.fillStyle = drift;
      colour.fill(blob);
    }

    // A frozen pond, or a round lawn, in front
    const pond = new Path2D();

    pond.ellipse(
      toX(0),
      toY(-0.36),
      width * 0.42,
      height * 0.1,
      0,
      0,
      Math.PI * 2,
    );

    if (kind === "village" || kind === "tree") {
      colour.fillStyle = mixed(base, "#9dbad3", 0.45);
      colour.fill(pond);

      // Skaters' tracks in foil across the ice
      colour.strokeStyle = colours.foil;
      foil.strokeStyle = "#fff";

      for (const pen of [colour, foil]) {
        pen.lineWidth = height * 0.003;

        for (let loop = 0; loop < 3; loop++) {
          pen.beginPath();
          pen.ellipse(
            toX(-0.12 + loop * 0.12),
            toY(-0.36 + (loop - 1) * 0.02),
            width * (0.1 + loop * 0.04),
            height * 0.03,
            0.1 * loop,
            0,
            Math.PI * 1.6,
          );
          pen.stroke();
        }
      }

      // The train's rails round it, on sleepers
      colour.strokeStyle = mixed(colours.paper, "#000000", 0.2);
      colour.lineWidth = height * 0.004;

      const railDeep = kind === "village" ? 0.24 : 0.5;
      const railCentre = kind === "village" ? -0.36 : -0.05;

      for (const offset of [-0.022, 0.022]) {
        colour.beginPath();
        colour.ellipse(
          toX(0),
          toY(railCentre),
          (0.82 + offset) * width,
          (railDeep + offset) * (height / 1.4),
          0,
          0,
          Math.PI * 2,
        );
        colour.stroke();
      }
    }

    // A path up to the middle of the scene
    const path = new Path2D();

    path.moveTo(toX(-0.08), toY(-0.7));
    path.quadraticCurveTo(toX(-0.02), toY(-0.3), toX(-0.05), toY(0));
    path.lineTo(toX(0.05), toY(0));
    path.quadraticCurveTo(toX(0.02), toY(-0.3), toX(0.08), toY(-0.7));
    path.closePath();
    colour.fillStyle = look.wintry
      ? mixed(base, colours.paper, 0.08)
      : mixed(base, colours.accent, 0.12);
    colour.fill(path);

    // A foil border round the page, as a fine pop-up book has
    foil.strokeStyle = "#fff";
    colour.strokeStyle = colours.foil;

    for (const pen of [colour, foil]) {
      pen.lineWidth = width * 0.008;
      pen.strokeRect(width * 0.04, height * 0.03, width * 0.92, height * 0.94);
    }
  }
};

export const buildPopUpBook = (
  kind: BookKind,
  look: Look,
  scale: number,
): PopUpBook => {
  const bag: Bag = { geometries: [], materials: [], textures: [] };
  const time = uniform(0);
  const kit = makeKit(look, bag, time);

  scenes[kind](kit);
  kit.group.scale.setScalar(scale);

  const { units, pieces, cutOuts } = kit;
  const tappedAt = pieces.map(() => -1000);
  const taps = pieces.map(() => 0);
  const targets = new Map<Object3D, number>();

  for (const [index, piece] of pieces.entries()) {
    for (const target of piece.targets) targets.set(target, index);
  }

  const rise = (amount: number) => {
    for (const unit of units) {
      const up = springUp((amount - unit.delay) / 0.6);
      const lean = ((1 - up) * Math.PI) / 2;
      const standing = Math.max(Math.cos(lean), 0.02);

      unit.group.visible = amount > unit.delay + 0.01;
      // Leaning over away from you, as a pop-up's boxes fold: what's high
      // goes back as well as down, but only half as far, to keep it on the page
      unit.group.matrix.set(
        1,
        0,
        0,
        unit.x,
        0,
        1,
        Math.sin(lean) * 0.6,
        unit.y,
        0,
        0,
        standing,
        0,
        0,
        0,
        0,
        1,
      );
      unit.group.matrixWorldNeedsUpdate = true;
    }
  };

  rise(0);

  /** Whether a press met paper, not the clear round a cut-out. */
  const onPaper = (object: Object3D, u: number, v: number) => {
    const paint = cutOuts.get(object);

    if (paint === undefined) return true;

    const { width, height } = paint.canvas;

    const alpha = paint.getImageData(
      Math.min(Math.floor(u * width), width - 1),
      Math.min(Math.floor((1 - v) * height), height - 1),
      1,
      1,
    ).data[3];

    return (alpha ?? 0) > 128;
  };

  const tap = (piece: number, seconds: number) => {
    if (piece < 0 || piece >= pieces.length) return;

    tappedAt[piece] = seconds;
    taps[piece] = (taps[piece] ?? 0) + 1;
  };

  /**
   * The order a saved video taps the pieces in: a globe shaken first, so
   * its snow's falling while the rest light, then the others in a set mix.
   */
  const showcase = pieces
    .map((_, index) => index)
    .sort(
      (a, b) =>
        Number(pieces[b]?.behind === true) -
          Number(pieces[a]?.behind === true) || settled(a) - settled(b),
    );

  let autoTapped = 0;

  return {
    group: kit.group,
    rise,
    hit: (ray) => {
      let through: number | undefined;

      for (const met of ray.intersectObject(kit.group, true)) {
        const piece = targets.get(met.object);

        if (piece === undefined || !met.object.visible) continue;

        // Glass counts only if nothing inside it is pressed
        if (pieces[piece]?.behind === true) {
          through ??= piece;

          continue;
        }

        if (met.uv === undefined || onPaper(met.object, met.uv.x, met.uv.y)) {
          return piece;
        }
      }

      return through;
    },
    tap,
    autoplay: (playing, seconds) => {
      // One piece every 0.7 seconds, from 1.5 seconds after it opens
      const due = Math.floor((playing - 1.5) / 0.7) + 1;

      while (autoTapped < Math.min(due, showcase.length)) {
        tap(showcase[autoTapped] ?? 0, seconds);
        autoTapped += 1;
      }
    },
    tick: (seconds) => {
      time.value = seconds;

      for (const [index, piece] of pieces.entries()) {
        piece.tick(seconds, seconds - (tappedAt[index] ?? 0), taps[index] ?? 0);
      }

      for (const step of kit.after) step(seconds);
    },
    dispose: () => {
      for (const geometry of bag.geometries) geometry.dispose();

      for (const material of bag.materials) material.dispose();

      for (const map of bag.textures) map.dispose();
    },
  };
};
