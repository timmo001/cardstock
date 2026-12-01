"""
A wax seal for the envelope's flap, modelled in Blender and exported as
src/render/models/seal.glb. Build it with `mise run blender:model seal
[preview.png]`. It's a pool of wax with a rough, dripped edge, a raised ring
pressed into it and a star in the middle, broken in two along a jagged crack:
`seal_top` lifts with the flap and `seal_bottom` stays on the envelope. Both
use the `wax` material, which the renderer paints in the card's accent.
Sizes are in the card's scene units, the seal lying face up at the origin.
"""

import math
import os
import sys

import bmesh
import bpy
from mathutils import Vector, noise

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "src", "render", "models", "seal.glb")
ARGS = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
PREVIEW = ARGS[0] if ARGS and ARGS[0] else None

os.makedirs(os.path.dirname(OUT), exist_ok=True)

for thing in list(bpy.data.objects):
    bpy.data.objects.remove(thing, do_unlink=True)

for block in (bpy.data.meshes, bpy.data.materials, bpy.data.cameras, bpy.data.lights):
    for item in list(block):
        block.remove(item)

wax = bpy.data.materials.new("wax")
wax.use_nodes = True
shader = next(n for n in wax.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
shader.inputs["Base Color"].default_value = (0.6, 0.08, 0.08, 1)
shader.inputs["Roughness"].default_value = 0.35

RADIUS = 0.07


def edge_at(angle):
    """How far the wax spread at `angle`: round, with drips and lumps."""
    lumps = noise.noise(Vector((math.cos(angle) * 2.2, math.sin(angle) * 2.2, 1.7)))
    small = noise.noise(Vector((math.cos(angle) * 7, math.sin(angle) * 7, 4.1)))
    drips = max(0.0, math.sin(angle * 5 + 1.3) * math.sin(angle * 3 + 0.4)) ** 4 * 0.06

    return RADIUS * (1 + lumps * 0.06 + small * 0.015 + drips)


def star_distance(x, y, size):
    """How far inside a five-pointed star of `size` a point is, roughly."""
    angle = math.atan2(y, x) + math.pi / 2
    reach = math.hypot(x, y)
    sector = math.tau / 5
    local = (angle % sector) - sector / 2
    # Between the points the edge comes in to 45% of the tip's reach
    edge = size * (0.45 + 0.55 * (1 - abs(local) / (sector / 2)) ** 1.6)

    return edge - reach


def height(x, y):
    """The wax's height: a soft dome, a raised ring pressed into it, a star
    standing up in the middle, and a fine ripple over it all."""
    angle = math.atan2(y, x)
    t = min(math.hypot(x, y) / edge_at(angle), 1.0)

    # A pool of wax, rounded off at its edge, pressed flat in the middle
    dome = 0.008 * max(1 - t**5, 0.0) ** 0.5
    ring = 0.0016 * math.exp(-(((t - 0.74) / 0.045) ** 2))
    groove = -0.0014 * math.exp(-(((t - 0.64) / 0.022) ** 2))
    inside = star_distance(x, y, RADIUS * 0.4)
    star = 0.0022 * min(max(inside / 0.0018 + 0.5, 0.0), 1.0)
    ripple = noise.noise(Vector((x * 260, y * 260, 0.3))) * 0.0002

    return dome + ring + groove + star + ripple


def crack(x):
    """The break across the middle, jagged, a little off level."""
    return 0.004 * math.sin(x * 140) + 0.0025 * math.sin(x * 330 + 1) + x * 0.08


RINGS = 48
SEGMENTS = 200


def half(name, upper):
    """One side of the crack: rings out from the middle to the wax's own
    edge, so its outline is smooth, each face kept on the side its middle's
    on, so the break runs jagged along them."""
    shape = bmesh.new()
    verts = {}

    def at(ring, segment):
        key = (ring, 0 if ring == 0 else segment % SEGMENTS)

        if key not in verts:
            angle = key[1] * math.tau / SEGMENTS
            reach = (ring / RINGS) * edge_at(angle)
            x = math.cos(angle) * reach
            y = math.sin(angle) * reach
            verts[key] = shape.verts.new((x, y, height(x, y)))

        return verts[key]

    for ring in range(RINGS):
        for segment in range(SEGMENTS):
            if ring == 0:
                corners = [at(0, 0), at(1, segment), at(1, segment + 1)]
            else:
                corners = [
                    at(ring, segment),
                    at(ring + 1, segment),
                    at(ring + 1, segment + 1),
                    at(ring, segment + 1),
                ]

            mid = sum((c.co for c in corners), Vector()) / len(corners)

            if (mid.y >= crack(mid.x)) != upper:
                continue

            shape.faces.new(corners)

    # Close the edges of the wax down to the paper, and the broken face
    boundary = [e for e in shape.edges if e.is_boundary]

    for edge in boundary:
        a, b = edge.verts
        low_a = shape.verts.new((a.co.x, a.co.y, 0))
        low_b = shape.verts.new((b.co.x, b.co.y, 0))
        shape.faces.new((a, b, low_b, low_a))

    bmesh.ops.remove_doubles(shape, verts=shape.verts[:], dist=1e-7)
    bmesh.ops.recalc_face_normals(shape, faces=shape.faces[:])
    loose = [v for v in shape.verts if not v.link_faces]
    bmesh.ops.delete(shape, geom=loose, context="VERTS")

    mesh = bpy.data.meshes.new(name)
    shape.to_mesh(mesh)
    shape.free()
    mesh.materials.append(wax)

    for poly in mesh.polygons:
        poly.use_smooth = True

    made = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(made)

    return made


half("seal_top", True)
half("seal_bottom", False)

bpy.ops.export_scene.gltf(
    filepath=OUT,
    export_format="GLB",
    export_apply=True,
    export_yup=True,
    export_texcoords=False,
    export_cameras=False,
    export_lights=False,
)
print("WROTE", OUT, os.path.getsize(OUT))

if PREVIEW:
    scene = bpy.context.scene
    camera = bpy.data.objects.new("preview", bpy.data.cameras.new("preview"))
    scene.collection.objects.link(camera)
    camera.location = (0.0, -0.17, 0.16)
    camera.rotation_euler = (Vector((0, 0, 0)) - camera.location).to_track_quat("-Z", "Y").to_euler()
    camera.data.lens = 50
    scene.camera = camera
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 4
    sun.rotation_euler = (0.7, 0.3, 0.8)
    scene.collection.objects.link(sun)
    scene.render.resolution_x = 900
    scene.render.resolution_y = 700
    scene.render.filepath = PREVIEW
    bpy.ops.render.render(write_still=True)
    print("PREVIEW", PREVIEW)
