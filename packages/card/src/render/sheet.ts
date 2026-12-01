/**
 * A sheet of card or envelope paper as real geometry: any outline, given
 * thickness, its corners rounded and its edges softened by a fine bevel so
 * they catch the light as paper does. Its two faces map their whole area to
 * the texture, as the flat planes it replaces did, and carry their own
 * materials, so a card's front and inside can be painted apart.
 */
import * as three from "three/webgpu";

/** three's 2D outline, which a sheet's cut out to. */
const Cutout = three.Shape;

type Cutout = InstanceType<typeof Cutout>;

const { ExtrudeGeometry } = three;

/** How soft the paper's edges are, in scene units. */
const softness = 0.0012;

/**
 * A rectangle `width` by `height` about the middle, with corners rounded to
 * `radius`.
 */
export const roundedRectangle = (
  width: number,
  height: number,
  radius: number,
) => {
  const cut = new Cutout();
  const x = -width / 2;
  const y = -height / 2;
  const r = Math.min(radius, width / 2, height / 2);

  cut.moveTo(x + r, y);
  cut.lineTo(x + width - r, y);
  cut.quadraticCurveTo(x + width, y, x + width, y + r);
  cut.lineTo(x + width, y + height - r);
  cut.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  cut.lineTo(x + r, y + height);
  cut.quadraticCurveTo(x, y + height, x, y + height - r);
  cut.lineTo(x, y + r);
  cut.quadraticCurveTo(x, y, x + r, y);

  return cut;
};

/** An outline through `corners`, each rounded a little, as cut paper is. */
export const outline = (
  corners: readonly (readonly [number, number])[],
  radius = 0.004,
) => {
  const cut = new Cutout();
  const count = corners.length;

  const at = (index: number) => corners[(index + count) % count] ?? [0, 0];

  for (let index = 0; index < count; index++) {
    const [px, py] = at(index - 1);
    const [cx, cy] = at(index);
    const [nx, ny] = at(index + 1);
    const before = Math.max(Math.hypot(cx - px, cy - py), 1e-9);
    const after = Math.max(Math.hypot(nx - cx, ny - cy), 1e-9);
    const round = Math.min(radius, before / 2, after / 2);
    const inX = cx + ((px - cx) / before) * round;
    const inY = cy + ((py - cy) / before) * round;
    const outX = cx + ((nx - cx) / after) * round;
    const outY = cy + ((ny - cy) / after) * round;

    if (index === 0) cut.moveTo(inX, inY);
    else cut.lineTo(inX, inY);

    cut.quadraticCurveTo(cx, cy, outX, outY);
  }

  cut.closePath();

  return cut;
};

export interface SheetOptions {
  /** The texture's area, which the faces map onto from 0 to 1 each way. */
  readonly area: {
    readonly left: number;
    readonly bottom: number;
    readonly width: number;
    readonly height: number;
  };
}

/**
 * Paper cut to `cut`, `thickness` through, centred on z = 0. Its groups are
 * 0 for the edges, 1 for the face towards +z and 2 for the face towards -z,
 * so it takes a material for each.
 */
export const paperSheet = (
  cut: Cutout,
  thickness: number,
  { area }: SheetOptions,
) => {
  const bevel = Math.min(softness, thickness * 0.3);

  const geometry = new ExtrudeGeometry(cut, {
    depth: Math.max(thickness - bevel * 2, 1e-5),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: 2,
    curveSegments: 6,
  });

  geometry.translate(0, 0, -(thickness - bevel * 2) / 2);

  // The faces map their whole area, like a flat sheet's; the edges keep
  // their own mapping, which plain paper doesn't use
  const position = geometry.getAttribute("position");
  const uv = geometry.getAttribute("uv");
  const [faces, edges] = geometry.groups;

  if (faces === undefined || edges === undefined) return geometry;

  // The faces' first half is the one towards -z and the second towards +z;
  // the -z one reads from behind, so it's mirrored across, as a box's is
  const half = faces.count / 2;

  for (let index = faces.start; index < faces.start + faces.count; index++) {
    const across = (position.getX(index) - area.left) / area.width;
    const behind = index < faces.start + half;

    uv.setXY(
      index,
      behind ? 1 - across : across,
      (position.getY(index) - area.bottom) / area.height,
    );
  }

  uv.needsUpdate = true;
  geometry.clearGroups();
  geometry.addGroup(edges.start, edges.count, 0);
  geometry.addGroup(faces.start + half, half, 1);
  geometry.addGroup(faces.start, half, 2);

  return geometry;
};
