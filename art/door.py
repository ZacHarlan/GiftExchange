"""The Advent calendar's door -> door.png: the two leaves of a village gate of the first
century, shut, seen square on. art/post.py cuts it down the middle into the two leaves the
page swings open (assets/advent-door-left.webp, -right.webp).

How such a door was made: boards sawn by hand, of uneven width, held by cross-battens and
clinched iron nails with big hammered heads; no hinges — the board at each outer edge is a
round post that turns in a socket in the sill and the lintel; a wooden bolt sliding in a wooden
case (the tumbler lock of the ancient Near East), and an iron ring to pull it by.
"""
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *  # noqa: E402,F403

OUT = out_dir()
W, H = 2.4, 1.6                      # both leaves together; the camera frames exactly this


def iron():
    m = principled("Iron", (0.03, 0.027, 0.025), metallic=0.85, roughness=0.6)
    nt = m.node_tree
    tc = nt.nodes.new("ShaderNodeTexCoord")
    rust = nt.nodes.new("ShaderNodeTexNoise")
    rust.inputs["Scale"].default_value = 55.0
    rust.inputs["Detail"].default_value = 8.0
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.42
    ramp.color_ramp.elements[0].color = (0.04, 0.036, 0.033, 1)
    ramp.color_ramp.elements[1].position = 0.74
    ramp.color_ramp.elements[1].color = (0.1, 0.045, 0.02, 1)
    nt.links.new(tc.outputs["Object"], rust.inputs["Vector"])
    nt.links.new(rust.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf(m).inputs["Base Color"])
    add_bump(m, scale=70.0, strength=0.5, detail=6.0)
    return m


def nail(x, z, y, mat, rng, r=0.017):
    """A forged nail: its head hammered to a low, lopsided dome."""
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r * rng.uniform(0.85, 1.15), location=(x, y, z), segments=14, ring_count=8)
    o = smooth(bpy.context.object)
    o.scale = (rng.uniform(0.9, 1.15), 0.42, rng.uniform(0.9, 1.15))
    o.rotation_euler = (0, rng.uniform(0, 3.1), 0)
    assign(o, mat)
    return o


def leaf(side, rng, board, batten, dark, metal):
    """One leaf, on the left (side -1) or the right (+1) of the meeting line at x = 0."""
    post_r = 0.058
    outer = side * W / 2
    # The pivot post at the outer edge, a little proud of the boards.
    post = cylinder("PivotPost", post_r, H + 0.3, (outer - side * post_r, -0.012, H / 2), verts=28)
    assign(post, board)
    post.rotation_euler = (0, 0, rng.uniform(0, 3))
    # Boards of uneven width between the post and the meeting edge.
    span = W / 2 - 2 * post_r - 0.004
    widths = [rng.uniform(0.15, 0.24) for _ in range(5)]
    k = span / sum(widths)
    x = outer - side * 2 * post_r
    for i, w in enumerate(w_ * k for w_ in widths):
        cx = x - side * w / 2
        b = cube("Board", (w - rng.uniform(0.003, 0.007), 0.045, H + 0.3), (cx, rng.uniform(-0.004, 0.004), H / 2 + rng.uniform(-0.02, 0.02)), bevel=0.006)
        assign(b, board)
        for _ in range(rng.choice((0, 1, 1, 2))):           # a split along the grain, opened by years of sun
            ln = rng.uniform(0.12, 0.42)
            c = cube("Split", (0.0022, 0.004, ln), (cx + rng.uniform(-w * 0.3, w * 0.3), -0.0215, rng.uniform(0.2, H - 0.2)))
            assign(c, dark)
        x -= side * w
    # Three cross-battens, each nailed through at every board.
    for z in (0.2, H / 2 + 0.03, H - 0.2):
        bt = cube("Batten", (W / 2 - 2 * post_r - 0.03, 0.03, rng.uniform(0.1, 0.12)), (side * (W / 4 - post_r + 0.012), -0.037, z + rng.uniform(-0.01, 0.01)), bevel=0.007)
        assign(bt, batten)
        n = 9
        for i in range(n):
            nx = side * (0.06 + (W / 2 - 2 * post_r - 0.14) * i / (n - 1)) + rng.uniform(-0.012, 0.012)
            nail(nx, z + (0.022 if i % 2 else -0.022) + rng.uniform(-0.006, 0.006), -0.053, metal, rng)
    # An iron ring to pull the leaf by, hanging from a staple on a hammered plate.
    rx, rz = side * 0.2, H / 2 + 0.29
    plate = cylinder("RingPlate", 0.05, 0.006, (rx, -0.025, rz), verts=9)
    plate.rotation_euler = (deg(90), 0, deg(rng.uniform(0, 40)))
    assign(plate, metal)
    nail(rx, rz, -0.03, metal, rng, r=0.02)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.062, minor_radius=0.0085, location=(rx, -0.04, rz - 0.058), major_segments=40, minor_segments=10)
    ring = smooth(bpy.context.object)
    ring.rotation_euler = (deg(90 - 7), 0, deg(rng.uniform(-4, 4)))
    assign(ring, metal)


def lock(batten, dark, metal, rng):
    """The wooden lock, on the right-hand leaf: a case pegged to the boards, the bolt drawn
    back inside it (so that nothing crosses the meeting line), and the hole for the key."""
    z = H / 2 - 0.2
    case = cube("LockCase", (0.34, 0.07, 0.17), (0.25, -0.057, z), bevel=0.012)
    assign(case, batten)
    bolt = cube("Bolt", (0.5, 0.045, 0.06), (0.27, -0.06, z), bevel=0.008)
    assign(bolt, batten)
    stop = cube("BoltStop", (0.04, 0.06, 0.1), (0.53, -0.06, z), bevel=0.008)
    assign(stop, batten)
    hole = cube("KeyHole", (0.022, 0.01, 0.06), (0.2, -0.093, z + 0.045))
    assign(hole, dark)
    for dx, dz in ((-0.14, 0.06), (0.14, 0.06), (-0.14, -0.06), (0.14, -0.06)):
        nail(0.25 + dx, z + dz, -0.094, metal, rng, r=0.012)
    # The keeper on the other leaf that the bolt shoots into.
    keep = cube("Keeper", (0.12, 0.06, 0.13), (-0.075, -0.052, z), bevel=0.01)
    assign(keep, batten)
    slot = cube("KeeperSlot", (0.012, 0.01, 0.062), (-0.012, -0.083, z))
    assign(slot, dark)
    for dz in (0.045, -0.045):
        nail(-0.1, z + dz, -0.084, metal, rng, r=0.012)


def scene():
    reset()
    setup_render(res=1200, samples=192)
    s = bpy.context.scene
    s.render.resolution_x, s.render.resolution_y = 1800, 1200
    s.render.film_transparent = False
    world(0.004, 0.005, 0.01, 1.0)
    rng = random.Random(11)
    board = wood("DoorBoard", dark=(0.028, 0.02, 0.014), light=(0.25, 0.175, 0.11), grain=0.9, along="Z", vary=0.34, relief=1.0)
    batten = wood("DoorBatten", dark=(0.022, 0.015, 0.01), light=(0.17, 0.115, 0.07), grain=1.1, vary=0.25, relief=1.0)
    dark = principled("Gap", (0.004, 0.003, 0.002), roughness=1.0)
    metal = iron()
    assign(cube("Behind", (W + 1, 0.02, H + 1), (0, 0.06, H / 2)), dark)        # the dark seen through the gaps
    for side in (-1, 1):
        leaf(side, rng, board, batten, dark, metal)
    lock(batten, dark, metal, rng)

    cam = camera((0, -6, H / 2), (0, 0, H / 2))
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = W
    # A lamp held up to the door at night, low and to one side, so every board and nail throws
    # a shadow; a breath of cold light from the sky on the other.
    area_light("Lamp", (-2.6, -1.2, 1.15), (0.2, 0, H / 2), 600, 0.4, (1.0, 0.64, 0.33))
    area_light("Sky", (2.4, -3.0, 3.2), (0, 0, H / 2), 60, 3.0, (0.6, 0.72, 1.0))
    s.view_settings.exposure = 0.0
    render(os.path.join(OUT, "door.png"))


scene()
