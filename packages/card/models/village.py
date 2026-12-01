"""
The snowy village, a 3D scene a card opens into, modelled in Blender and
exported as src/render/models/village.glb for the renderer. Build it with
`mise run blender:model village [preview.png]`, which runs this headless,
rebuilds the scene from nothing, writes the file and, given a path, renders
a preview from the lane.

Materials are named for the card's colours, so the renderer paints each
palette onto them: `paper` (roofs and trees), `inside` (walls), `accent`
(doors, shutters, scarves), `foil` (star, lanterns, trims) and `snow`;
`window` and `bulb` glow when lit; `trim`, `wood`, `stone`, `coal` and
`carrot` keep colours of their own. Each house is an object named `house_N`
with its glass apart in `house_N_windows`, so a tap on a house lights its own
windows; the tree's lights are `tree_lights`, its star `tree_star`, and each
lamp's glass is `lamp_N_glass`. Names use underscores, as three's glTF loader
drops dots from them. Sizes are in metres, the square at the origin, y up
once exported.
"""

import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector, noise

random.seed(7)

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "src", "render", "models", "village.glb")
ARGS = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
PREVIEW = ARGS[0] if ARGS and ARGS[0] else None

os.makedirs(os.path.dirname(OUT), exist_ok=True)

# Start from an empty scene
for thing in list(bpy.data.objects):
    bpy.data.objects.remove(thing, do_unlink=True)

for block in (bpy.data.meshes, bpy.data.materials, bpy.data.cameras, bpy.data.lights):
    for item in list(block):
        block.remove(item)

# Placeholder colours: the renderer replaces each with the card's own
COLOURS = {
    "paper": (0.09, 0.23, 0.18),
    "inside": (0.96, 0.94, 0.89),
    "accent": (0.70, 0.20, 0.17),
    "foil": (0.89, 0.75, 0.42),
    "snow": (0.97, 0.98, 1.0),
    "window": (1.0, 0.77, 0.42),
    "bulb": (1.0, 0.85, 0.55),
    "trim": (0.42, 0.47, 0.44),
    "wood": (0.30, 0.19, 0.12),
    "stone": (0.55, 0.55, 0.58),
    "coal": (0.08, 0.08, 0.09),
    "carrot": (0.88, 0.45, 0.16),
}


def material(name):
    found = bpy.data.materials.get(name)

    if found is not None:
        return found

    made = bpy.data.materials.new(name)
    made.use_nodes = True
    shader = next(n for n in made.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    r, g, b = COLOURS[name]
    shader.inputs["Base Color"].default_value = (r, g, b, 1)
    shader.inputs["Roughness"].default_value = 0.35 if name == "foil" else 0.85
    shader.inputs["Metallic"].default_value = 1.0 if name == "foil" else 0.0

    return made


class Kit:
    """Builds one object's mesh, each part on a named material."""

    def __init__(self, materials):
        self.shape = bmesh.new()
        self.materials = list(materials)

    def index(self, name):
        if name not in self.materials:
            self.materials.append(name)

        return self.materials.index(name)

    def tag(self, verts, name):
        index = self.index(name)

        for face in {f for v in verts for f in v.link_faces}:
            face.material_index = index

        return verts

    def box(self, centre, size, name, turn=0.0):
        made = bmesh.ops.create_cube(self.shape, size=1.0)
        verts = made["verts"]
        bmesh.ops.scale(self.shape, vec=Vector(size), verts=verts)
        bmesh.ops.rotate(self.shape, cent=Vector(), matrix=Matrix.Rotation(turn, 3, "Z"), verts=verts)
        bmesh.ops.translate(self.shape, vec=Vector(centre), verts=verts)

        return self.tag(verts, name)

    def slab(self, corners, offset, name):
        """A sheet from four corners, thickened by `offset`."""
        bottom = [self.shape.verts.new(Vector(c)) for c in corners]
        top = [self.shape.verts.new(Vector(c) + Vector(offset)) for c in corners]
        faces = [bottom[::-1], top]

        for i in range(4):
            j = (i + 1) % 4
            faces.append([bottom[i], bottom[j], top[j], top[i]])

        for face in faces:
            self.shape.faces.new(face)

        return self.tag(bottom + top, name)

    def cylinder(self, centre, radius, length, name, axis="Z", sides=12, top=None):
        made = bmesh.ops.create_cone(
            self.shape,
            cap_ends=True,
            segments=sides,
            radius1=radius,
            radius2=radius if top is None else top,
            depth=length,
        )
        verts = made["verts"]
        turn = {
            "Z": Matrix.Identity(3),
            "X": Matrix.Rotation(math.pi / 2, 3, "Y"),
            "Y": Matrix.Rotation(math.pi / 2, 3, "X"),
        }[axis]
        bmesh.ops.rotate(self.shape, cent=Vector(), matrix=turn, verts=verts)
        bmesh.ops.translate(self.shape, vec=Vector(centre), verts=verts)

        return self.tag(verts, name)

    def cone(self, foot, radius, tall, name, sides=12, tip=0.0, twist=0.0, jag=0.0):
        """A cone standing on `foot`; `jag` pulls every other foot point out
        and down, for a branchy fir tier."""
        made = bmesh.ops.create_cone(
            self.shape,
            cap_ends=True,
            segments=sides,
            radius1=radius,
            radius2=tip,
            depth=tall,
        )
        verts = made["verts"]
        bmesh.ops.rotate(self.shape, cent=Vector(), matrix=Matrix.Rotation(twist, 3, "Z"), verts=verts)

        if jag:
            low = [v for v in verts if v.co.z < -tall / 2 + 1e-4 and v.co.xy.length > 1e-4]

            for order, vert in enumerate(sorted(low, key=lambda v: math.atan2(v.co.y, v.co.x))):
                if order % 2 == 0:
                    vert.co.x *= 1 + jag
                    vert.co.y *= 1 + jag
                    vert.co.z -= tall * jag * 0.9
                else:
                    vert.co.x *= 1 - jag * 0.4
                    vert.co.y *= 1 - jag * 0.4

        bmesh.ops.translate(
            self.shape,
            vec=Vector((foot[0], foot[1], foot[2] + tall / 2)),
            verts=verts,
        )

        return self.tag(verts, name)

    def ball(self, centre, radius, name, detail=2, squash=1.0):
        made = bmesh.ops.create_icosphere(self.shape, subdivisions=detail, radius=radius)
        verts = made["verts"]
        bmesh.ops.scale(self.shape, vec=Vector((1, 1, squash)), verts=verts)
        bmesh.ops.translate(self.shape, vec=Vector(centre), verts=verts)

        return self.tag(verts, name)

    def ring(self, centre, radius, thick, name, axis="Y", count=14, bead=None):
        """A wreath or scarf: beads round a circle."""
        for i in range(count):
            angle = i * math.tau / count
            local = Vector((math.cos(angle) * radius, 0, math.sin(angle) * radius))

            if axis == "Z":
                local = Vector((local.x, local.z, 0))

            self.ball(Vector(centre) + local, thick if bead is None else bead, name, detail=1)

    def done(self, name, bevel=0.0, smooth=False):
        bmesh.ops.recalc_face_normals(self.shape, faces=self.shape.faces[:])
        mesh = bpy.data.meshes.new(name)
        self.shape.to_mesh(mesh)
        self.shape.free()

        for each in self.materials:
            mesh.materials.append(material(each))

        if smooth:
            for poly in mesh.polygons:
                poly.use_smooth = True

        made = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(made)

        if bevel:
            edge = made.modifiers.new("bevel", "BEVEL")
            edge.width = bevel
            edge.segments = 1
            edge.limit_method = "ANGLE"
            edge.angle_limit = math.radians(40)
            edge.harden_normals = False

        return made


def smoothstep(low, high, value):
    t = min(max((value - low) / (high - low), 0.0), 1.0)

    return t * t * (3 - 2 * t)


def terrain(x, y):
    """The snow's height: level where the village stands, gentle drifts, and
    hills round the back that fall away to the plain far out."""
    drift = noise.noise(Vector((x * 0.08, y * 0.08, 0.5))) * 0.35
    rise = math.hypot(x * 0.8, max(y - 4, 0) * 1.2)
    hills = 7 * smoothstep(20, 40, rise) * (1 - smoothstep(55, 85, rise))
    roll = noise.noise(Vector((x * 0.03, y * 0.03, 3.0))) * 3 * smoothstep(25, 45, rise)
    level = smoothstep(16, 28, math.hypot(x, y - 3))

    return (drift + hills + roll) * level


# The ground, out past where the fog hides it, and the plain beyond
ground = Kit(["snow"])
grid = bmesh.ops.create_grid(ground.shape, x_segments=64, y_segments=64, size=95)

for vert in grid["verts"]:
    vert.co.z = terrain(vert.co.x, vert.co.y)

ground.done("ground", smooth=True)

plain = Kit(["snow"])
bmesh.ops.create_grid(plain.shape, x_segments=1, y_segments=1, size=600)
bmesh.ops.translate(plain.shape, vec=Vector((0, 0, -0.05)), verts=plain.shape.verts[:])
plain.done("plain")


# The square: flagstones round the tree, a kerb, and the lane in
square = Kit(["stone"])

for ring_index, radius in enumerate((1.9, 3.1, 4.3, 5.5)):
    stones = 8 + ring_index * 6

    for i in range(stones):
        angle = (i + (ring_index % 2) * 0.5) * math.tau / stones
        square.box(
            (math.cos(angle) * radius, math.sin(angle) * radius, 0.03),
            (1.1, radius * math.tau / stones - 0.12, 0.08),
            "stone",
            turn=angle,
        )

square.cylinder((0, 0, 0.06), 6.4, 0.14, "trim", sides=48)
square.cylinder((0, 0, 0.07), 6.1, 0.16, "snow", sides=48)

for step in range(16):
    y = -8.5 - step * 1.5
    x = math.sin(step * 0.35) * 1.4

    for side in (-1, 1):
        square.box((x + side * 0.75, y, 0.03), (1.35, 1.3, 0.08), "stone", turn=0.05 * side)

square.done("square", bevel=0.03)


def roof(kit, wide, deep, walls, pitch, overhang=0.45, gable=0.4, thick=0.16, cover="paper"):
    """A pitched roof with thickness, overhanging the walls, bargeboards and
    fascias, snow lying on it with a rounded drip edge, and a ridge cap."""
    ridge = walls + pitch
    eave_x = wide / 2 + overhang
    eave_z = walls - overhang * pitch / (wide / 2)
    reach = deep / 2 + gable

    for side in (-1, 1):
        top = Vector((0, 0, ridge))
        eave = Vector((side * eave_x, 0, eave_z))
        normal = Vector((side * (ridge - eave_z), 0, eave_x)).normalized()
        down = (eave - top).normalized()

        def at(point, y):
            return Vector((point.x, y, point.z))

        kit.slab(
            [at(top, -reach), at(eave, -reach), at(eave, reach), at(top, reach)],
            normal * thick,
            cover,
        )

        # Snow on the slope, stopping short of the eave with a rounded lip
        lift = normal * (thick + 0.005)
        low = top + (eave - top) * 0.88

        kit.slab(
            [
                at(top + lift, -reach + 0.06),
                at(low + lift, -reach + 0.06),
                at(low + lift, reach - 0.06),
                at(top + lift, reach - 0.06),
            ],
            normal * 0.17,
            "snow",
        )

        lip = low + lift + normal * 0.06
        kit.cylinder((lip.x, 0, lip.z), 0.11, reach * 2 - 0.12, "snow", axis="Y", sides=10)

        # Fascia along the eave, and bargeboards up each gable edge
        fascia_top = eave + normal * thick
        kit.slab(
            [
                at(eave - normal * 0.18, -reach),
                at(fascia_top, -reach),
                at(fascia_top, reach),
                at(eave - normal * 0.18, reach),
            ],
            down * 0.06,
            "trim",
        )

        for end in (-1, 1):
            y = end * (reach + 0.03)
            kit.slab(
                [
                    at(top + normal * (thick + 0.03), y),
                    at(eave + normal * (thick + 0.03), y),
                    at(eave - normal * 0.2, y),
                    at(top - normal * 0.2, y),
                ],
                Vector((0, -end * 0.07, 0)),
                "trim",
            )

    kit.cylinder((0, 0, ridge + thick + 0.12), 0.2, reach * 2, "snow", axis="Y", sides=10)


def gables(kit, wide, deep, walls, pitch, wall):
    """The triangles of wall under each end of the roof."""
    for end in (-1, 1):
        y = end * deep / 2
        a = kit.shape.verts.new((-wide / 2, y, walls))
        b = kit.shape.verts.new((wide / 2, y, walls))
        c = kit.shape.verts.new((0, y, walls + pitch))
        d = kit.shape.verts.new((-wide / 2, y - end * 0.2, walls))
        e = kit.shape.verts.new((wide / 2, y - end * 0.2, walls))
        f = kit.shape.verts.new((0, y - end * 0.2, walls + pitch))

        for face in ((a, b, c), (f, e, d), (a, d, e, b), (b, e, f, c), (c, f, d, a)):
            kit.shape.faces.new(face).material_index = kit.index(wall)


def on(face, wide, deep, along, up, out):
    """A point on a wall: `face` is front (-y), back (+y), left (-x) or right
    (+x), `along` across it, `up` from the ground and `out` from its surface."""
    return {
        "front": (along, -deep / 2 - out, up),
        "back": (-along, deep / 2 + out, up),
        "left": (-wide / 2 - out, -along, up),
        "right": (wide / 2 + out, along, up),
    }[face]


def across(face, w, d, h):
    """A size laid on a wall: `w` along it, `d` out of it, `h` up."""
    return (w, d, h) if face in ("front", "back") else (d, w, h)


def window(kit, glass, face, wide, deep, along, up, w, h, shutters=False, wall=""):
    """A framed window with a cross of glazing bars, a stone sill with snow on
    it, and shutters if asked; its glass goes in `glass`."""
    frame = 0.09

    for dx, dz, sw, sh in (
        (0, h / 2 + frame / 2, w + frame * 2, frame),
        (0, -h / 2 - frame / 2, w + frame * 2, frame),
        (-w / 2 - frame / 2, 0, frame, h),
        (w / 2 + frame / 2, 0, frame, h),
        (0, 0, 0.05, h),
        (0, h * 0.1, w, 0.05),
    ):
        kit.box(on(face, wide, deep, along + dx, up + dz, 0.05), across(face, sw, 0.1, sh), "trim")

    kit.box(on(face, wide, deep, along, up - h / 2 - 0.12, 0.1), across(face, w + 0.35, 0.22, 0.1), "stone")
    kit.box(on(face, wide, deep, along, up - h / 2 - 0.04, 0.12), across(face, w + 0.25, 0.18, 0.07), "snow")
    glass.box(on(face, wide, deep, along, up, 0.01), across(face, w, 0.04, h), "window")

    if shutters:
        for side in (-1, 1):
            leaf = on(face, wide, deep, along + side * (w / 2 + frame + w * 0.27), up, 0.04)
            kit.box(leaf, across(face, w * 0.5, 0.06, h + frame * 2), "accent")

            for slat in range(4):
                z = up - h / 2 + (slat + 0.5) * h / 4
                rib = on(face, wide, deep, along + side * (w / 2 + frame + w * 0.27), z, 0.08)
                kit.box(rib, across(face, w * 0.42, 0.03, 0.05), "accent")


def door(kit, wide, deep, along, canopy=True, wreath=True):
    """A front door with its frame, a step, a little canopy and a wreath."""
    kit.box(on("front", wide, deep, along, 1.05, 0.03), across("front", 1.0, 0.08, 2.1), "accent")

    for dx, dz, sw, sh in ((0, 2.17, 1.3, 0.14), (-0.57, 1.05, 0.14, 2.2), (0.57, 1.05, 0.14, 2.2)):
        kit.box(on("front", wide, deep, along + dx, dz, 0.06), across("front", sw, 0.12, sh), "trim")

    for panel in (-0.22, 0.22):
        for dz in (0.6, 1.45):
            kit.box(on("front", wide, deep, along + panel, dz, 0.08), across("front", 0.34, 0.03, 0.6), "accent")

    kit.ball(on("front", wide, deep, along + 0.32, 1.05, 0.12), 0.05, "foil", detail=1)
    kit.box(on("front", wide, deep, along, 0.09, 0.35), across("front", 1.5, 0.7, 0.18), "stone")
    kit.box(on("front", wide, deep, along, 0.2, 0.42), across("front", 1.3, 0.5, 0.05), "snow")

    if canopy:
        y = -deep / 2

        for side in (-1, 1):
            kit.slab(
                [
                    (along, y, 2.75),
                    (along + side * 0.95, y, 2.35),
                    (along + side * 0.95, y - 0.75, 2.35),
                    (along, y - 0.75, 2.75),
                ],
                (0, 0, 0.08),
                "paper",
            )
            kit.slab(
                [
                    (along, y - 0.02, 2.84),
                    (along + side * 0.9, y - 0.02, 2.45),
                    (along + side * 0.9, y - 0.73, 2.45),
                    (along, y - 0.73, 2.84),
                ],
                (0, 0, 0.09),
                "snow",
            )

        for side in (-1, 1):
            kit.box(on("front", wide, deep, along + side * 0.8, 2.45, 0.6), across("front", 0.08, 0.08, 0.3), "trim")

    if wreath:
        centre = Vector(on("front", wide, deep, along, 1.62, 0.14))
        kit.ring(centre, 0.24, 0.07, "paper", count=16)
        kit.box(centre + Vector((0, -0.03, -0.24)), (0.16, 0.05, 0.1), "accent")


def chimney(kit, x, y, base, top):
    kit.box((x, y, (base + top) / 2), (0.75, 0.75, top - base), "stone")
    kit.box((x, y, top + 0.06), (0.95, 0.95, 0.12), "trim")
    kit.box((x, y, top + 0.17), (0.85, 0.85, 0.1), "snow")

    for dx in (-0.15, 0.17):
        kit.cylinder((x + dx, y, top + 0.3), 0.1, 0.3, "coal", sides=8)


HOUSES = [
    # x, y, turn, wide, deep, walls, pitch, wall, floors
    (-9.5, 4.0, 0.25, 4.8, 5.4, 3.4, 2.3, "inside", 1),
    (-11.0, -4.5, -0.15, 4.2, 4.8, 3.0, 2.0, "accent", 1),
    (9.0, 5.0, -0.3, 5.2, 5.4, 5.2, 2.5, "inside", 2),
    (10.5, -4.0, 0.2, 4.4, 4.6, 3.0, 2.1, "inside", 1),
    (-4.5, 11.0, 0.05, 4.6, 5.0, 5.0, 2.3, "accent", 2),
    (5.5, 12.0, -0.1, 4.2, 4.6, 3.0, 2.1, "inside", 1),
    (-6.0, -12.0, 0.4, 4.0, 4.4, 2.9, 2.0, "inside", 1),
    (6.5, -12.5, -0.35, 4.4, 4.8, 3.2, 2.2, "accent", 1),
]

for index, (x, y, turn, wide, deep, walls, pitch, wall, floors) in enumerate(HOUSES):
    kit = Kit([wall])
    glass = Kit(["window"])

    # Walls on a stone plinth, timber corners and a beam at the eaves
    kit.box((0, 0, walls / 2), (wide, deep, walls), wall)
    kit.box((0, 0, 0.25), (wide + 0.16, deep + 0.16, 0.5), "stone")

    for cx in (-1, 1):
        for cy in (-1, 1):
            kit.box((cx * (wide / 2 + 0.02), cy * (deep / 2 + 0.02), walls / 2 + 0.25), (0.2, 0.2, walls - 0.5), "trim")

    kit.box((0, 0, walls - 0.1), (wide + 0.12, deep + 0.12, 0.2), "trim")

    if floors > 1:
        kit.box((0, 0, walls / 2 + 0.1), (wide + 0.08, deep + 0.08, 0.14), "trim")

    gables(kit, wide, deep, walls, pitch, wall)
    roof(kit, wide, deep, walls, pitch)
    chimney(kit, wide * 0.22, deep * 0.2, walls + pitch * 0.4, walls + pitch + 0.9)
    door(kit, wide, deep, 0, wreath=index % 2 == 0)

    # Windows: either side of the door, upstairs, in the gable and down the sides
    for side in (-1, 1):
        window(kit, glass, "front", wide, deep, side * wide * 0.3, 1.55, 0.7, 0.95, shutters=True)

        for floor in range(floors):
            z = 1.6 + floor * 2.2

            for along in (-0.24, 0.24):
                window(kit, glass, "right" if side > 0 else "left", wide, deep, along * deep, z, 0.6, 0.85)

        window(kit, glass, "back", wide, deep, side * wide * 0.25, 1.6, 0.6, 0.85)

    if floors > 1:
        for side in (-1, 1):
            window(kit, glass, "front", wide, deep, side * wide * 0.3, 3.8, 0.65, 0.9, shutters=True)

    window(kit, glass, "front", wide, deep, 0, walls + pitch * 0.38, 0.5, 0.55)

    house = kit.done(f"house_{index}", bevel=0.025)
    windows = glass.done(f"house_{index}_windows")
    windows.parent = house
    house.location = (x, y, 0)
    # The door's on the -y side, so turn it to face the square, give or take
    house.rotation_euler = (0, 0, math.atan2(-x, y) + turn * 0.4)


# The church: nave, a tower with a belfry and a clock, and an eight-sided spire
church = Kit(["inside"])
church_glass = Kit(["window"])
NAVE_W, NAVE_D, NAVE_H, NAVE_PITCH = 6.4, 10.0, 5.4, 3.4

church.box((0, 0, NAVE_H / 2), (NAVE_W, NAVE_D, NAVE_H), "inside")
church.box((0, 0, 0.3), (NAVE_W + 0.2, NAVE_D + 0.2, 0.6), "stone")
gables(church, NAVE_W, NAVE_D, NAVE_H, NAVE_PITCH, "inside")
roof(church, NAVE_W, NAVE_D, NAVE_H, NAVE_PITCH, overhang=0.5, gable=0.3)

for buttress in (-3.5, -1.2, 1.2, 3.5):
    for side in (-1, 1):
        church.box((side * (NAVE_W / 2 + 0.25), buttress, 1.8), (0.5, 0.6, 3.6), "stone")
        church.slab(
            [
                (side * (NAVE_W / 2 + 0.5), buttress - 0.3, 3.6),
                (side * (NAVE_W / 2), buttress - 0.3, 4.3),
                (side * (NAVE_W / 2), buttress + 0.3, 4.3),
                (side * (NAVE_W / 2 + 0.5), buttress + 0.3, 3.6),
            ],
            (0, 0, 0.1),
            "snow",
        )

# Tall arched windows down each side, their tops made of a disc
for along in (-2.35, 0, 2.35):
    for side in ("left", "right"):
        church_glass.box(on(side, NAVE_W, NAVE_D, along, 2.9, 0.01), across(side, 1.0, 0.05, 2.2), "window")
        centre = on(side, NAVE_W, NAVE_D, along, 4.0, 0.01)
        church_glass.cylinder(centre, 0.5, 0.05, "window", axis="X", sides=16)
        church.box(on(side, NAVE_W, NAVE_D, along, 1.7, 0.12), across(side, 1.3, 0.25, 0.1), "stone")
        church.box(on(side, NAVE_W, NAVE_D, along, 1.78, 0.14), across(side, 1.2, 0.2, 0.06), "snow")

        for edge in (-0.55, 0.55):
            church.box(on(side, NAVE_W, NAVE_D, along + edge, 3.1, 0.05), across(side, 0.1, 0.1, 2.6), "trim")

# A round window in the back gable
church_glass.cylinder(on("back", NAVE_W, NAVE_D, 0, NAVE_H + 1.1, 0.01), 0.8, 0.05, "window", axis="Y", sides=24)
church.cylinder(on("back", NAVE_W, NAVE_D, 0, NAVE_H + 1.1, 0.04), 0.95, 0.08, "trim", axis="Y", sides=24, top=0.95)

TOWER, TOWER_H, TOWER_Y = 3.6, 10.6, -NAVE_D / 2 - 1.8
church.box((0, TOWER_Y, TOWER_H / 2), (TOWER, TOWER, TOWER_H), "inside")
church.box((0, TOWER_Y, 0.4), (TOWER + 0.3, TOWER + 0.3, 0.8), "stone")

for z in (6.2, TOWER_H - 0.15):
    church.box((0, TOWER_Y, z), (TOWER + 0.3, TOWER + 0.3, 0.3), "trim")
    church.box((0, TOWER_Y, z + 0.2), (TOWER + 0.2, TOWER + 0.2, 0.1), "snow")

# Belfry openings on all four sides, dark, with a bell showing
for face, angle in (("front", 0), ("back", math.pi), ("left", -math.pi / 2), ("right", math.pi / 2)):
    def tower_point(along, up, out):
        return tuple(Vector(on(face, TOWER, TOWER, along, up, out)) + Vector((0, TOWER_Y, 0)))

    church.box(tower_point(0, 8.5, -0.02), across(face, 1.1, 0.1, 1.6), "coal")
    church.cylinder(tower_point(0, 9.3, -0.02), 0.55, 0.1, "coal", axis="Y" if face in ("front", "back") else "X", sides=16)
    church.box(tower_point(0, 7.6, 0.1), across(face, 1.5, 0.3, 0.12), "stone")

church.ball((0, TOWER_Y, 8.6), 0.45, "foil", detail=2, squash=1.2)

# The clock on the front, under the belfry
clock = Vector(on("front", TOWER, TOWER, 0, 5.2, 0.05)) + Vector((0, TOWER_Y, 0))
church.cylinder(tuple(clock), 0.85, 0.1, "trim", axis="Y", sides=32)
church.cylinder(tuple(clock + Vector((0, -0.05, 0))), 0.72, 0.1, "inside", axis="Y", sides=32)

for hour in range(12):
    angle = hour * math.tau / 12
    church.box(tuple(clock + Vector((math.cos(angle) * 0.58, -0.1, math.sin(angle) * 0.58))), (0.06, 0.04, 0.06), "coal")

church.box(tuple(clock + Vector((0.12, -0.12, 0.18))), (0.06, 0.03, 0.42), "coal")
church.box(tuple(clock + Vector((0.18, -0.12, 0.0))), (0.4, 0.03, 0.06), "coal")

# The door at the tower's foot, arched, with steps
church.box(tuple(Vector(on("front", TOWER, TOWER, 0, 1.25, 0.03)) + Vector((0, TOWER_Y, 0))), (1.4, 0.1, 2.5), "accent")
church.cylinder(tuple(Vector(on("front", TOWER, TOWER, 0, 2.5, 0.03)) + Vector((0, TOWER_Y, 0))), 0.7, 0.1, "accent", axis="Y", sides=16)

for step in range(2):
    church.box((0, TOWER_Y - TOWER / 2 - 0.4 - step * 0.35, 0.1 + step * -0.05), (2.4 + step * 0.6, 0.7, 0.2 - step * 0.05), "stone")

church.cone((0, TOWER_Y, TOWER_H), 2.5, 7.2, "paper", sides=8, twist=math.pi / 8)
church.cone((0, TOWER_Y, TOWER_H), 2.55, 0.9, "snow", sides=8, tip=1.9, twist=math.pi / 8)
church.ball((0, TOWER_Y, TOWER_H + 7.3), 0.25, "foil", detail=2)
church.box((0, TOWER_Y, TOWER_H + 7.95), (0.1, 0.1, 1.1), "foil")
church.box((0, TOWER_Y, TOWER_H + 8.1), (0.6, 0.1, 0.1), "foil")

chapel = church.done("church", bevel=0.03)
chapel_windows = church_glass.done("church_windows")
chapel_windows.parent = chapel
# Off to one side of the tree, so it shows from the lane, facing the square
chapel.location = (-16, 27, 0)
chapel.rotation_euler = (0, 0, math.atan2(16, 27))


def fir_tiers(kit, height, base, tiers, sides=14, jag=0.22, snow=True):
    """A fir: a trunk, then tiers that narrow upwards, each with branch tips
    and snow lying on its top."""
    kit.cylinder((0, 0, base * 0.6), base * 0.14, base * 1.2, "wood", sides=8)
    step = (height - base) / tiers

    for tier in range(tiers):
        foot = base * 0.5 + tier * step
        radius = (base * 1.9) * (1 - tier / (tiers + 0.6))
        twist = tier * 0.6
        kit.cone((0, 0, foot), radius, step * 1.9, "paper", sides=sides, twist=twist, jag=jag)

        if snow:
            kit.cone(
                (0, 0, foot + step * 0.55),
                radius * 0.78,
                step * 0.4,
                "snow",
                sides=sides,
                tip=radius * 0.5,
                twist=twist,
                jag=jag * 0.6,
            )


# The big tree in the square, its baubles, star and lights
tree = Kit(["paper"])
fir_tiers(tree, 9.2, 1.0, 7, sides=18)

for i in range(34):
    height = random.uniform(1.2, 7.6)
    reach = 2.0 * (1 - (height - 0.6) / 9.2) + 0.15
    angle = i * 2.399
    tree.ball(
        (math.cos(angle) * reach, math.sin(angle) * reach, height),
        0.16,
        "accent" if i % 3 else "foil",
        detail=2,
    )

tree_object = tree.done("tree")

star = Kit(["foil"])
points = []

for point in range(10):
    reach = 0.8 if point % 2 == 0 else 0.34
    angle = point * math.pi / 5 + math.pi / 2
    points.append((math.cos(angle) * reach, math.sin(angle) * reach))

front = [star.shape.verts.new((x, -0.14, z + 10.0)) for x, z in points]
back = [star.shape.verts.new((x, 0.14, z + 10.0)) for x, z in points]
tip_front = star.shape.verts.new((0, -0.3, 10.0))
tip_back = star.shape.verts.new((0, 0.3, 10.0))

for i in range(10):
    j = (i + 1) % 10
    star.shape.faces.new((front[i], front[j], tip_front))
    star.shape.faces.new((back[j], back[i], tip_back))
    star.shape.faces.new((front[i], back[i], back[j], front[j]))

star.done("tree_star", smooth=False).parent = tree_object

bulbs = Kit(["bulb"])

for i in range(90):
    height = random.uniform(1.0, 8.2)
    reach = 2.05 * (1 - (height - 0.6) / 9.2) + 0.12
    angle = i * 2.399 + height
    bulbs.ball((math.cos(angle) * reach, math.sin(angle) * reach, height), 0.08, "bulb", detail=1)

bulbs.done("tree_lights").parent = tree_object


# Lamp posts: a fluted post on a plinth, rings, and a lantern with four panes
LAMPS = [(-5.5, -5.5), (5.5, -5.5), (-5.5, 5.5), (5.5, 5.5), (-2.5, -16), (2.8, -22)]

for index, (x, y) in enumerate(LAMPS):
    post = Kit(["coal"])
    post.box((0, 0, 0.2), (0.6, 0.6, 0.4), "stone")
    post.box((0, 0, 0.43), (0.55, 0.55, 0.06), "snow")
    post.cylinder((0, 0, 0.7), 0.17, 0.5, "coal", sides=12, top=0.1)
    post.cylinder((0, 0, 2.3), 0.09, 2.9, "coal", sides=12, top=0.065)

    for z, r in ((1.0, 0.13), (2.2, 0.1), (3.6, 0.12)):
        post.cylinder((0, 0, z), r, 0.08, "foil", sides=12)

    # The lantern: a base, corner bars, a hipped cap and a finial
    post.box((0, 0, 3.72), (0.5, 0.5, 0.07), "coal")
    post.box((0, 0, 4.35), (0.58, 0.58, 0.06), "coal")

    for cx in (-1, 1):
        for cy in (-1, 1):
            post.box((cx * 0.22, cy * 0.22, 4.03), (0.04, 0.04, 0.62), "coal")

    post.cone((0, 0, 4.38), 0.44, 0.38, "coal", sides=4, twist=math.pi / 4)
    post.cone((0, 0, 4.42), 0.36, 0.2, "snow", sides=4, tip=0.18, twist=math.pi / 4)
    post.ball((0, 0, 4.85), 0.07, "foil", detail=1)

    for side in (-1, 1):
        post.box((side * 0.38, 0, 3.55), (0.4, 0.05, 0.05), "coal")

    lamp = post.done(f"lamp_{index}", bevel=0.01)
    lamp.location = (x, y, 0)

    glass = Kit(["window"])
    glass.box((0, 0, 4.03), (0.4, 0.4, 0.58), "window")
    glass.done(f"lamp_{index}_glass").parent = lamp


def spot(kind, index, at, turn=0.0, scale=1.0):
    """Where another copy of `kind`_0 stands: an empty the renderer fills
    with that shape, so the file carries each shape only once."""
    marker = bpy.data.objects.new(f"{kind}_spot_{index}", None)
    marker.location = at
    marker.rotation_euler = (0, 0, turn)
    marker.scale = (scale, scale, scale)
    bpy.context.collection.objects.link(marker)


# Pines all round, thinning out into the distance, sharing one mesh
pine = Kit(["paper"])
fir_tiers(pine, 4.6, 0.8, 5, sides=12, jag=0.25)
pine_mesh = pine.done("pine_0")
pine_mesh.location = (-16, 14, terrain(-16, 14))

placed = 0

for attempt in range(1200):
    x = random.uniform(-85, 85)
    y = random.uniform(-80, 90)
    far = math.hypot(x, y)
    clear = (
        math.hypot(x, y - 2) > 19
        and math.hypot(x + 16, y - 27) > 11
        and not (abs(x) < 6 and y < -6)
        and random.random() < 1.1 - far / 90
    )

    if not clear or placed >= 170:
        continue

    spot(
        "pine",
        placed + 1,
        (x, y, terrain(x, y) - 0.1),
        random.uniform(0, math.tau),
        random.uniform(0.7, 1.25) * (1.2 if y > 15 else 1),
    )
    placed += 1


# The snowman: three snowballs, coal buttons and eyes, a carrot nose, a
# scarf with a tail, a top hat and stick arms
snowman = Kit(["snow"])
snowman.ball((0, 0, 0.6), 0.65, "snow", detail=3, squash=0.92)
snowman.ball((0, 0, 1.45), 0.46, "snow", detail=3, squash=0.95)
snowman.ball((0, 0, 2.08), 0.33, "snow", detail=3)

for z in (0.75, 1.0, 1.42, 1.62):
    snowman.ball((0, -0.6 if z < 1.2 else -0.44, z), 0.05, "coal", detail=1)

for dx in (-0.11, 0.11):
    snowman.ball((dx, -0.29, 2.15), 0.04, "coal", detail=1)

nose = snowman.cone((0, 0, 0), 0.06, 0.32, "carrot", sides=8)
bmesh.ops.rotate(snowman.shape, cent=Vector(), matrix=Matrix.Rotation(math.pi / 2, 3, "X"), verts=nose)
bmesh.ops.translate(snowman.shape, vec=Vector((0, -0.3, 2.06)), verts=nose)

snowman.ring((0, 0, 1.8), 0.36, 0.1, "accent", axis="Z", count=18)
snowman.box((0.2, -0.32, 1.55), (0.16, 0.06, 0.45), "accent")
snowman.cylinder((0, 0, 2.36), 0.34, 0.05, "coal", sides=20)
snowman.cylinder((0, 0, 2.6), 0.22, 0.45, "coal", sides=20)
snowman.cylinder((0, 0, 2.43), 0.225, 0.08, "accent", sides=20)
snowman.cylinder((0, 0, 2.86), 0.2, 0.06, "snow", sides=20)

for side in (-1, 1):
    arm = snowman.cylinder((0, 0, 0), 0.035, 0.9, "wood", sides=6)
    bmesh.ops.rotate(snowman.shape, cent=Vector(), matrix=Matrix.Rotation(side * 1.1, 3, "Y"), verts=arm)
    bmesh.ops.translate(snowman.shape, vec=Vector((side * 0.72, 0, 1.65)), verts=arm)

snowman_object = snowman.done("snowman", smooth=True)
snowman_object.location = (3.6, -3.2, 0)
snowman_object.rotation_euler = (0, 0, math.radians(-30))


# Picket fences along the lane, snow on their rails, and two benches
fence = Kit(["trim"])

for post in range(15):
    px = post * 0.55
    fence.box((px, 0, 0.5), (0.12, 0.06, 1.0), "trim")
    fence.cone((px, 0, 1.0), 0.09, 0.16, "trim", sides=4, twist=math.pi / 4)

fence.box((3.85, 0.05, 0.75), (7.9, 0.06, 0.1), "trim")
fence.box((3.85, 0.05, 0.35), (7.9, 0.06, 0.1), "trim")
fence.box((3.85, 0.05, 0.83), (7.9, 0.1, 0.06), "snow")
fence_mesh = fence.done("fence_0", bevel=0.01)

for index, (x, y, turn) in enumerate([(-8.6, -9.2, 0.1), (3.2, -9.6, -0.1), (-9.0, -20.0, 0.3), (3.4, -21.0, -0.25)]):
    if index == 0:
        fence_mesh.location = (x, y, 0)
        fence_mesh.rotation_euler = (0, 0, turn)
    else:
        spot("fence", index, (x, y, 0), turn)

bench = Kit(["wood"])

for slat in range(3):
    bench.box((0, slat * 0.16, 0.48), (1.8, 0.12, 0.05), "wood")

for slat in range(2):
    bench.box((0, 0.42, 0.7 + slat * 0.16), (1.8, 0.05, 0.12), "wood")

for side in (-0.8, 0.8):
    bench.box((side, 0.16, 0.24), (0.08, 0.5, 0.48), "coal")
    bench.box((side, 0.42, 0.6), (0.08, 0.06, 0.6), "coal")

bench.box((0, 0.16, 0.53), (1.75, 0.4, 0.06), "snow")
bench_mesh = bench.done("bench_0", bevel=0.01)

for index, (x, y, turn) in enumerate([(-4.2, 2.4, 2.0), (3.9, 3.6, -2.1)]):
    if index == 0:
        bench_mesh.location = (x, y, 0)
        bench_mesh.rotation_euler = (0, 0, turn)
    else:
        spot("bench", index, (x, y, 0), turn)


# What's heaviest, to keep the file small
counts = sorted(
    ((len(o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.vertices), o.name) for o in bpy.data.objects if o.type == "MESH"),
    reverse=True,
)
print("HEAVIEST", counts[:8], "TOTAL", sum(c for c, _ in counts))


bpy.ops.export_scene.gltf(
    filepath=OUT,
    export_format="GLB",
    export_apply=True,
    export_yup=True,
    export_extras=False,
    # Flat colours only, so no texture coordinates to carry, and no normals:
    # the renderer shades it flat from the geometry, so each corner's shared
    # by the faces round it rather than repeated for each
    export_texcoords=False,
    export_normals=False,
    export_cameras=False,
    export_lights=False,
)
print("WROTE", OUT, os.path.getsize(OUT))

if PREVIEW:
    scene = bpy.context.scene
    camera = bpy.data.objects.new("preview", bpy.data.cameras.new("preview"))
    scene.collection.objects.link(camera)
    camera.location = (-4, -32, 13)
    camera.rotation_euler = (Vector((0, 2, 3)) - camera.location).to_track_quat("-Z", "Y").to_euler()
    camera.data.lens = 32
    scene.camera = camera
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 3.5
    sun.rotation_euler = (0.9, 0.2, 0.7)
    scene.collection.objects.link(sun)
    scene.world = scene.world or bpy.data.worlds.new("world")
    scene.world.color = (0.35, 0.4, 0.5)

    for engine in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT", "BLENDER_WORKBENCH"):
        try:
            scene.render.engine = engine
            break
        except TypeError:
            continue

    scene.render.resolution_x = 1400
    scene.render.resolution_y = 800
    scene.render.filepath = PREVIEW
    bpy.ops.render.render(write_still=True)
    print("PREVIEW", PREVIEW)
