"""The Hanukkah countdown's picture: a menorah on a windowsill at night.

Writes hanukkah_0.png .. hanukkah_8.png, the same view nine times:
  0 = the menorah waiting, with no candles in it;
  n = night n of Hanukkah: the shamash and n candles, all burning. Candles are set in from the
      viewer's right, one more each night.
and hanukkah.json: where the tip of each wick is in the picture (fractions of its width and height;
the shamash first, then the candles from right to left), for the live glow in hanukkah.js.

Quick looks:  ART_SCALE=50 ART_SAMPLES=24 ART_FRAMES=0,8 bash art/render.sh hanukkah
"""
import json
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *  # noqa: E402,F403
import menorah  # noqa: E402
from bpy_extras.object_utils import world_to_camera_view  # noqa: E402

OUT = out_dir()
WALL_Y = 1.5            # the inner face of the wall behind the sill
WIN_X, WIN_Z0, WIN_Z1 = 2.75, 0.42, 5.4   # the window opening: half-width, bottom, top


def wood(name, color, roughness, grain=0.06):
    m = principled(name, color, roughness=roughness, coat=0.35, coat_rough=0.12)
    noise = add_bump(m, scale=5, strength=grain, detail=8, distortion=1.5)
    # Long grain: stretch the noise along the board.
    mapping = m.node_tree.nodes.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (0.25, 6.0, 6.0)
    tc = next(n for n in m.node_tree.nodes if n.type == "TEX_COORD")
    m.node_tree.links.new(tc.outputs["Object"], mapping.inputs["Vector"])
    m.node_tree.links.new(mapping.outputs["Vector"], noise.inputs["Vector"])
    return m


def glow(name, color, strength):
    m = bpy.data.materials.new(name)
    nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    emit = nt.nodes.new("ShaderNodeEmission")
    emit.inputs["Color"].default_value = (*color, 1)
    emit.inputs["Strength"].default_value = strength
    nt.links.new(emit.outputs["Emission"], out.inputs["Surface"])
    return m


def night_sky():
    """Far behind the window: deep blue, a little paler towards the rooftops."""
    m = bpy.data.materials.new("Night")
    nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    emit = nt.nodes.new("ShaderNodeEmission")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.25
    ramp.color_ramp.elements[0].color = (0.02, 0.035, 0.10, 1)
    ramp.color_ramp.elements[1].position = 0.8
    ramp.color_ramp.elements[1].color = (0.003, 0.006, 0.026, 1)
    nt.links.new(tc.outputs["Generated"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["Y"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], emit.inputs["Color"])
    emit.inputs["Strength"].default_value = 1.0
    nt.links.new(emit.outputs["Emission"], out.inputs["Surface"])
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 40, 6))
    sky = bpy.context.object
    sky.scale = (70, 34, 1)
    sky.rotation_euler = (deg(90), 0, 0)
    assign(sky, m)
    return sky


def room():
    sill = cube("Sill", (22, 4.6, 0.36), (0, -0.55, -0.18), bevel=0.04)
    assign(sill, wood("Walnut", (0.09, 0.042, 0.02), 0.22))
    apron = cube("Apron", (22, 0.3, 3), (0, -2.75, -1.6))
    assign(apron, wood("WalnutDark", (0.04, 0.02, 0.012), 0.5))

    wall = principled("Wall", (0.085, 0.075, 0.07), roughness=0.85)
    add_bump(wall, scale=40, strength=0.04)
    t = 0.5                                              # wall thickness
    y = WALL_Y + t / 2
    for name, size, loc in (
        ("WallL", (9, t, 9), (-WIN_X - 4.5, y, 4.0)),
        ("WallR", (9, t, 9), (WIN_X + 4.5, y, 4.0)),
        ("WallTop", (2 * WIN_X, t, 4), (0, y, WIN_Z1 + 2.0)),
        ("WallFoot", (2 * WIN_X, t, 1), (0, y, WIN_Z0 - 0.5)),
    ):
        assign(cube(name, size, loc), wall)

    frame = wood("Frame", (0.20, 0.17, 0.14), 0.4, grain=0.03)
    f = 0.16                                             # frame width
    fy = WALL_Y + 0.05
    bars = [
        ("FrameL", (f, 0.3, WIN_Z1 - WIN_Z0), (-WIN_X + f / 2, fy, (WIN_Z0 + WIN_Z1) / 2)),
        ("FrameR", (f, 0.3, WIN_Z1 - WIN_Z0), (WIN_X - f / 2, fy, (WIN_Z0 + WIN_Z1) / 2)),
        ("FrameTop", (2 * WIN_X, 0.3, f), (0, fy, WIN_Z1 - f / 2)),
        ("FrameFoot", (2 * WIN_X + 0.5, 0.5, 0.14), (0, fy - 0.1, WIN_Z0 + 0.07)),
        ("BarH", (2 * WIN_X, 0.1, 0.07), (0, fy + 0.08, 3.35)),
    ]
    for bx in (-0.92, 0.92):
        bars.append((f"BarV{bx}", (0.07, 0.1, WIN_Z1 - WIN_Z0), (bx, fy + 0.08, (WIN_Z0 + WIN_Z1) / 2)))
    for name, size, loc in bars:
        assign(cube(name, size, loc, bevel=0.012), frame)


def town(rnd):
    """Lights of the houses across the way, far out of focus: they turn into soft discs."""
    night_sky()
    colours = [(1.0, 0.72, 0.36), (1.0, 0.82, 0.55), (1.0, 0.6, 0.25), (0.7, 0.82, 1.0), (1.0, 0.9, 0.75)]
    placed = 0
    while placed < 30:
        ydist = rnd.uniform(16, 34)
        spread = (ydist + 12.6) / 12.6                   # keep them inside the window as seen from the camera
        sx = rnd.uniform(-2.9, 2.9)
        sz = rnd.uniform(-2.0, 0.3) if placed % 6 else rnd.uniform(0.9, 2.4)
        if abs(sx) < 2.0 and -1.1 < sz < 0.75:           # not behind the candles: the flames have that to themselves
            continue
        placed += 1
        i = placed
        x = sx * spread
        z = 2.5 + sz * spread
        bpy.ops.mesh.primitive_uv_sphere_add(radius=rnd.uniform(0.05, 0.10), location=(x, ydist, z), segments=12, ring_count=8)
        o = bpy.context.object
        assign(o, glow(f"Lamp{i}", rnd.choice(colours), rnd.uniform(14, 55)))
        o.visible_shadow = False


def coins(rnd):
    """A little Hanukkah gelt on the sill."""
    foil = gold("Gelt", roughness=0.3, tint=(1.0, 0.76, 0.30))
    add_bump(foil, scale=60, strength=0.05)
    spots = [(-2.35, -0.55, 0), (-2.05, -0.85, 0), (-2.62, -0.95, 0), (-2.33, -0.57, 1), (-2.31, -0.53, 2),
             (2.25, -0.75, 0), (2.6, -0.45, 0), (2.27, -0.72, 1)]
    for i, (x, y, level) in enumerate(spots):
        c = cylinder(f"Coin{i}", 0.2, 0.034, (x, y, 0.017 + level * 0.036), verts=64, bevel=0.008)
        c.rotation_euler = (rnd.uniform(-0.02, 0.02), rnd.uniform(-0.02, 0.02), rnd.uniform(0, 6.28))
        assign(c, foil)


def build():
    reset()
    setup_render(res=1920, samples=160)
    scene = bpy.context.scene
    scene.render.resolution_x, scene.render.resolution_y = 1920, 1080
    scene.render.film_transparent = False
    world(0.004, 0.006, 0.014, 1.0)
    rnd = random.Random(8)

    sf, sl, flames = menorah.model()
    room()
    town(rnd)
    coins(rnd)

    # The room is all but dark: a breath of warm light from within, cold light from the window.
    area_light("Room", (2.5, -9, 6.5), (0, 0, 1.2), 170, 6.0, (1.0, 0.82, 0.62))
    area_light("Moon", (-3.5, 7, 6.5), (0, 0, 1.6), 900, 3.0, (0.55, 0.68, 1.0))
    # The candles light the scene: brighter than in the little cut-out menorah.
    for _, _, lamp in flames:
        lamp.data.energy = 30
    sl.data.energy = 34
    for _, _, lamp in flames + [(0, sf, sl)]:
        lamp.data.use_shadow = True
        lamp.data.shadow_soft_size = 0.05
    for _, flame, _ in flames + [(0, sf, sl)]:
        # The flames themselves are drawn live by hanukkah.js, so the camera does not see these;
        # they stay to be mirrored in the brass and the polished sill.
        flame.scale = (0.04, 0.04, 0.06)
        flame.visible_camera = False
    for _, _, lamp in flames + [(0, sf, sl)]:            # and its light from a little higher, off the wax
        lamp.location.z += 0.1
    emit = next(n for n in bpy.data.materials["Flame"].node_tree.nodes if n.type == "EMISSION")
    emit.inputs["Strength"].default_value = 2.6

    cam = camera((0, -12.6, 2.5), (0, 0, 2.02), lens=50)
    cam.data.sensor_width = 36
    cam.data.dof.use_dof = True
    cam.data.dof.focus_distance = 12.6
    cam.data.dof.aperture_fstop = float(os.environ.get("ART_FSTOP", 0.2))
    return cam, sf, sl, flames


def main():
    cam, sf, sl, flames = build()
    scene = bpy.context.scene
    bpy.context.view_layer.update()

    def where(flame):
        # The tip of the wick: the flame object sits 0.07 above the candle's top, the wick ends 0.045 above it.
        v = world_to_camera_view(scene, cam, flame.matrix_world.translation - Vector((0, 0, 0.025)))
        return [round(v.x, 4), round(1 - v.y, 4)]
    with open(os.path.join(OUT, "hanukkah.json"), "w") as fh:
        json.dump({"flames": [where(sf)] + [where(f) for _, f, _ in flames]}, fh)

    def show(flame, lamp, on):
        for o in [flame, lamp] + menorah.PARTS[flame.name]:
            o.hide_render = not on

    wanted = os.environ.get("ART_FRAMES")
    frames = [int(n) for n in wanted.split(",")] if wanted else range(9)
    for night in frames:
        show(sf, sl, night >= 1)
        for i, (_, flame, lamp) in enumerate(flames):
            show(flame, lamp, i < night)
        render(os.path.join(OUT, f"hanukkah_{night}.png"))


main()
