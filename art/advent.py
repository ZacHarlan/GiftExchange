"""The Advent calendar's pictures: one moment of the Christmas story behind each door.

Not a scene of its own: it borrows the whole of Bethlehem from art/countdown.py, which calls
shoot() here when ART_ADVENT is set —

    ART_ADVENT=all            every day (or "3,12,25" for some)
    ART_SCALE=50 ART_SAMPLES=48   quick looks

and for each day moves the camera, sets out the people the moment needs, lights it and renders
art/build/advent-NN.png, then the same picture a moment later (advent-NNb.png: one thing has
stirred; the page fades slowly between the two). art/build/advent.json tells art/post.py what
sky to paint behind each (the renders have none): where the star hangs, where glory breaks.

A few people are needed that the Nativity itself does not have (Mary and Joseph on the road,
the innkeeper, villagers, the shepherds afraid and rejoicing). They are made here with
figures.figure() and kept in their own file, art/build/advent-figures.blend, so that the
Nativity's cast is never rebuilt on their account.
"""
import json
import math
import os
import random

import bpy
from mathutils import Vector, noise
from bpy_extras.object_utils import world_to_camera_view

from common import *  # noqa: F403
import animals
import figures
from figures import bow, reach, aim, shoulder, pitch, palm_to, pose_walking, pose_elder, build, OLIVE, TANNED, DARK_HAIR, BROWN_HAIR, DARK_BROWN_HAIR, GREY_HAIR


# ---------------------------------------------------------------------------
# Poses
# ---------------------------------------------------------------------------

def pose_standing(rig):
    """Standing quietly, head a little bowed, hands folded at the breast."""
    bow(rig, chest=3, neck=8, head=8)
    s = shoulder(rig, "R")
    w = reach(rig, "R", (0.03, s.y - 0.17, s.z - 0.2), (-0.6, 0.3, -1.0))
    aim(rig, "hand.R", w + Vector((0.14, -0.02, 0.06)))
    s = shoulder(rig, "L")
    w = reach(rig, "L", (-0.03, s.y - 0.2, s.z - 0.27), (0.6, 0.3, -1.0))
    aim(rig, "hand.L", w + Vector((-0.14, -0.02, 0.06)))
    return {}


def pose_listening(rig):
    """Standing, arms loose, head a little on one side: someone hearing news. (The head stays
    level: a head wrap is wound level, and on a face turned up it comes down over the eyes.)"""
    bow(rig, chest=2, neck=3)
    for side, sx in (("R", -1), ("L", 1)):
        s = shoulder(rig, side)
        w = reach(rig, side, (s.x + sx * 0.06, s.y - 0.1, s.z - 0.52), (sx * 0.5, 0.8, 0.0))
        aim(rig, f"hand.{side}", w + Vector((0.0, -0.03, -0.15)))
    return {}


def pose_refusing(rig):
    """The innkeeper in his doorway: a lamp held up in the right hand, the left raised, palm out."""
    bow(rig, chest=2, neck=5, head=4)
    s = shoulder(rig, "R")
    w = reach(rig, "R", (s.x - 0.06, s.y - 0.3, s.z + 0.02), (-0.5, 0.4, -1.0))
    aim(rig, "hand.R", w + Vector((0.0, -0.1, 0.1)))
    s = shoulder(rig, "L")
    w = reach(rig, "L", (s.x + 0.1, s.y - 0.34, s.z - 0.1), (0.7, 0.3, -1.0))
    aim(rig, "hand.L", w + Vector((0.0, -0.03, 0.16)))
    palm_to(rig, "L", (0.0, -1.0, 0.0))
    return {"grip": "R"}


def pose_afraid(rig, level=False):
    """Shrinking from a great light: leaning back, one arm thrown up before the eyes. `level`
    keeps the head upright on the leaning body (for someone in a head wrap, see pose_listening)."""
    bow(rig, spine=-5, chest=-5, neck=6 if level else -6, head=4 if level else -4)
    s = shoulder(rig, "R")
    # (With a head wrap the hand stays below the face: the wrap is fitted to whatever is near
    # the crown, and a hand at the brow drags it down over the eyes.)
    hand = (s.x + 0.06, s.y - 0.36, s.z - 0.02) if level else (s.x + 0.1, s.y - 0.24, s.z + 0.2)
    w = reach(rig, "R", hand, (-1.0, 0.3, 0.2))
    aim(rig, "hand.R", w + Vector((0.12, -0.02, 0.1)))
    palm_to(rig, "R", (0.0, -1.0, 0.3))
    s = shoulder(rig, "L")
    w = reach(rig, "L", (s.x + 0.24, s.y - 0.12, s.z - 0.36), (0.6, 0.6, -0.4))
    aim(rig, "hand.L", w + Vector((0.08, -0.06, -0.12)))
    return {}


def pose_pointing(rig):
    """Telling it: the right arm held out, pointing the way; the left hand open."""
    bow(rig, chest=3, neck=-2)
    s = shoulder(rig, "R")
    w = reach(rig, "R", (s.x - 0.16, s.y - 0.5, s.z + 0.0), (-0.3, 0.3, -1.0))
    aim(rig, "hand.R", w + Vector((-0.04, -0.17, 0.01)))
    s = shoulder(rig, "L")
    w = reach(rig, "L", (s.x + 0.14, s.y - 0.26, s.z - 0.3), (0.7, 0.4, -0.6))
    aim(rig, "hand.L", w + Vector((0.03, -0.14, 0.05)))
    palm_to(rig, "L", (0.0, 0.0, 1.0))
    return {}


def pose_praising(rig, level=False):
    """Going home glad: mid-stride, both arms lifted, the face turned up (or `level`)."""
    pitch(rig, "thigh.L", -18)
    pitch(rig, "shin.L", 13)
    pitch(rig, "thigh.R", 13)
    pitch(rig, "shin.R", 10)
    bow(rig, chest=-3, neck=2 if level else -8, head=1 if level else -8)
    for side, sx in (("R", -1), ("L", 1)):
        s = shoulder(rig, side)
        # (`level`: the hands stay below the top of the head, or the wrap would be wound on a hand.)
        up = (s.x + sx * 0.4, s.y - 0.2, s.z + 0.1) if level else (s.x + sx * 0.3, s.y - 0.16, s.z + 0.34)
        w = reach(rig, side, up, (sx * 1.0, 0.5, -0.5))
        aim(rig, f"hand.{side}", w + Vector((sx * 0.05, -0.03, 0.17)))
        palm_to(rig, side, (0.0, -0.6, 0.8))
    return {"walk": True}


MARY = dict(body=build(0.0, 0.42, weight=0.42, muscle=0.4, height=0.42), skin=("young_caucasian_female", OLIVE),
            hair=("long01", BROWN_HAIR), tunic="linen", waist=0.615,
            mantle=("head", 0.84, 0.95, "wool_blue"), veil_back=0.055, veil_lift=0.02, mantle_bend=0.06, mantle_frames=110, mantle_ends=0.05)
JOSEPH = dict(body=build(1.0, 0.56, height=0.58), skin=("middleage_caucasian_male", OLIVE),
              hair=("short02", DARK_HAIR), beard="hair_dark", tunic="wool_brown")
SHEPHERD = dict(body=build(1.0, 0.6, muscle=0.6), skin=("middleage_caucasian_male", TANNED),
                hair=("short02", DARK_BROWN_HAIR), beard="hair_brown", tunic="wool_grey")
YOUTH = dict(body=build(1.0, 0.33, weight=0.4, muscle=0.4, height=0.4), skin=("young_caucasian_male", OLIVE),
             hair=("short01", DARK_HAIR), tunic="wool_ochre", wrap="wool_rust")

def pose_handmaid(lift=0):
    """Mary on her knees with both hands laid on her breast, one over the other: at prayer,
    not at the manger (the Nativity's Mary holds a hand out to the child, which away from him
    reaches at nothing: owner, 2026-12-02). `lift` raises her face (degrees) for her song."""
    def pose(rig):
        figures.kneel(rig, lean=3, sit=12)
        bow(rig, spine=1, chest=1, neck=9 - lift * 0.45, head=12 - lift * 0.55)
        s = shoulder(rig, "L")
        w = reach(rig, "L", (0.06, s.y - 0.17, s.z - 0.08), (0.6, 0.3, -1.0))
        aim(rig, "hand.L", w + Vector((-0.15, -0.01, 0.07)))
        palm_to(rig, "L", (0.0, 1.0, -0.2))                    # laid flat on her breast
        s = shoulder(rig, "R")
        w = reach(rig, "R", (-0.05, s.y - 0.185, s.z - 0.17), (-0.6, 0.3, -1.0))
        aim(rig, "hand.R", w + Vector((0.15, -0.01, 0.06)))
        palm_to(rig, "R", (0.0, 1.0, -0.2))                    # and the other below it
        return {"kneel": True}
    return pose


def pose_at_home(rig):
    """Joseph without his staff: head bowed, his left hand on his heart as at the manger, his
    right arm loose at his side (with the staff gone, the hand that held it was left out in the air)."""
    bow(rig, chest=6, neck=12, head=15)
    s = shoulder(rig, "L")
    w = reach(rig, "L", (0.07, s.y - 0.15, s.z - 0.2), (0.6, 0.3, -1.0))
    aim(rig, "hand.L", w + Vector((-0.16, -0.01, 0.05)))
    palm_to(rig, "L", (0.0, 1.0, -0.2))
    s = shoulder(rig, "R")
    w = reach(rig, "R", (s.x - 0.06, s.y - 0.1, s.z - 0.52), (-0.5, 0.8, 0.0))
    aim(rig, "hand.R", w + Vector((0.0, -0.03, -0.15)))
    return {}


CAST = [
    ("JosephHome", pose_at_home, JOSEPH, 44),
    ("MaryKneel", pose_handmaid(), dict(MARY, blouse=0.3), 42),
    ("MaryPraise", pose_handmaid(lift=30), dict(MARY, blouse=0.3), 43),
    ("MaryStand", pose_standing, MARY, 31),
    ("MaryWalk", pose_walking(False), MARY, 32),
    ("JosephWalk", pose_walking(True), JOSEPH, 33),
    ("Innkeeper", pose_refusing, dict(body=build(1.0, 0.7, weight=0.7, muscle=0.4, height=0.45), skin=("old_caucasian_male", OLIVE),
                                      hair=("short01", GREY_HAIR), beard="hair_grey", tunic="wool_rust", wrap="wool_cream"), 34),
    ("Villager", pose_listening, dict(body=build(1.0, 0.5, weight=0.55, height=0.5), skin=("middleage_caucasian_male", OLIVE),
                                      hair=("short02", DARK_HAIR), beard="hair_dark", tunic="wool_dark", wrap="linen"), 35),
    ("VillagerWoman", pose_standing, dict(body=build(0.0, 0.6, weight=0.55, height=0.4), skin=("middleage_caucasian_female", OLIVE),
                                          hair=("long01", DARK_HAIR), tunic="wool_rust", waist=0.615,
                                          mantle=("head", 0.84, 0.95, "wool_cream"), veil_back=0.03, veil_lift=0.02, mantle_bend=0.06, mantle_frames=110, mantle_ends=0.05), 36),
    ("ShepherdAfraid", pose_afraid, SHEPHERD, 37),
    # (Bare-headed here: wound on a head thrown back with a hand at the brow, his wrap hid his eyes.)
    ("YouthAfraid", pose_afraid, {k: v for k, v in YOUTH.items() if k != "wrap"}, 38),
    ("ShepherdTelling", pose_pointing, SHEPHERD, 39),
    ("ShepherdPraising", pose_praising, SHEPHERD, 40),
    ("YouthPraising", lambda rig: pose_praising(rig, level=True), YOUTH, 41),
]


def build_figure(name, pose, look, mats, seed):
    """One of the calendar's people. A look may ask for less `blouse` (0..1): figures.py lets
    the tunic out over the belt until it is as full as the skirt below, which on a kneeling
    woman, whose skirt is pushed forward by her thighs, rounds her like one with child."""
    look = dict(look)
    less = look.pop("blouse", None)
    if less is None:
        return figures.figure(name, pose, look, mats, seed)
    whole = figures.blouse

    def partly(top, *args, **kw):
        before = [v.co.copy() for v in top.data.vertices]
        whole(top, *args, **kw)
        for v, was in zip(top.data.vertices, before):
            v.co = was + (v.co - was) * less
        top.data.update()

    figures.blouse = partly
    try:
        return figures.figure(name, pose, look, mats, seed)
    finally:
        figures.blouse = whole


def people():
    """The calendar's own people, built once and kept (see the top of this file). Call while
    the scene is empty apart from the Nativity's cast. Returns {name: root}."""
    path = os.path.join(figures.ART_DIR, "build", "advent-figures.blend")
    # Rebuilt when art/figures.py changes, or on ART_ADVENT_REBUILD=1 (set it after changing a
    # pose or a look above: this file changes too often with the cameras to go by its date).
    if os.path.exists(path) and os.path.getmtime(path) >= os.path.getmtime(os.path.abspath(figures.__file__)) and not os.environ.get("ART_ADVENT_REBUILD"):
        with bpy.data.libraries.load(path) as (src, dst):
            dst.objects = list(src.objects)
        for o in dst.objects:
            bpy.context.collection.objects.link(o)
        print("[art] advent figures: reused " + path)
        # ART_ADVENT_REFRESH="MaryKneel,MaryPraise": build those again (after changing their pose or look).
        for name in [n for n in os.environ.get("ART_ADVENT_REFRESH", "").split(",") if n in bpy.data.objects]:
            def family_of(o):
                return [o] + [x for child in o.children for x in family_of(child)]
            for o in family_of(bpy.data.objects[name]):
                dst.objects.remove(o)
                bpy.data.objects.remove(o, do_unlink=True)
        missing = [c for c in CAST if c[0] not in bpy.data.objects]
        if missing:                                        # a figure added since: build it alone and keep it with the rest
            mats = figures.figure_materials()
            for m in mats.values():
                m.use_fake_user = True
            before = set(bpy.data.objects)
            for n, (name, pose, look, seed) in enumerate(missing):
                root = build_figure(name, pose, look, mats, seed)
                root.location = (60.0 + 2.0 * (len(CAST) + n), -64.0, 0.0)
                print(f"[art] advent figures: built {name}")
            bpy.data.libraries.write(path, set(dst.objects) | {o for o in bpy.data.objects if o not in before}, fake_user=True)
            print("[art] advent figures: saved " + path)
        return {c[0]: bpy.data.objects[c[0]] for c in CAST}
    before = set(bpy.data.objects)
    mats = figures.figure_materials()
    for m in mats.values():
        m.use_fake_user = True
    roots = {}
    for name, pose, look, seed in CAST:
        roots[name] = build_figure(name, pose, look, mats, seed)
        roots[name].location = (60.0 + 2.0 * len(roots), -60.0, 0.0)      # out of the next one's way
        print(f"[art] advent figures: built {name}")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.data.libraries.write(path, {o for o in bpy.data.objects if o not in before}, fake_user=True)
    print("[art] advent figures: saved " + path)
    return roots


# ---------------------------------------------------------------------------
# Sets
# ---------------------------------------------------------------------------

STREET = Vector((-22.0, 22.0))               # a corner of the village, built close by for the street scenes
ROOM = Vector((80.0, -80.0, 40.0))           # a room with no world outside it, for the indoor ones


def build_texture(name, command):
    """A picture art/post.py draws for a prop (Blender's Python has no Pillow)."""
    import subprocess
    path = os.path.join(figures.ART_DIR, "build", name)
    post = os.path.join(figures.ART_DIR, "post.py")
    if not os.path.exists(path) or os.path.getmtime(path) < os.path.getmtime(post):
        subprocess.run(["python3", post, command], check=True)
    return bpy.data.images.load(path, check_existing=True)


def cut(wall, size, loc):
    """Cut an opening (a doorway, a window, a niche) out of a solid wall."""
    cutter = cube("Cut", size, loc)
    mod = wall.modifiers.new("Cut", "BOOLEAN")
    mod.operation = "DIFFERENCE"
    mod.object = cutter
    bpy.context.view_layer.objects.active = wall
    bpy.ops.object.modifier_apply(modifier="Cut")
    bpy.data.objects.remove(cutter, do_unlink=True)


def dwelling(c, rng, w, d, h, door_x, window_xs):
    """A village house built to be stood beside: thick plastered walls with the doorway and
    the small high windows cut deep into them (a dim lamplit room far back in each, wooden bars
    across), a low parapet round the flat roof, a timber lintel, a worn stone sill and a door of
    boards. Built about the origin facing -Y, the ground at z = 0.2. Returns the wall (for
    further cutting), the plane of its front, and the timber and iron it is made with."""
    mats, sphere = c["mats"], c["sphere"]
    g = 0.2
    front = -d / 2
    wall = cube("HouseWalls", (w, d, h), (0, 0, h / 2))
    cut(wall, (1.0, 1.1, 1.95), (door_x, front, g + 0.975))
    for wx in window_xs:
        cut(wall, (0.36, 1.3, 0.5), (wx, front, g + h * 0.67))
    for poly in wall.data.polygons:
        poly.use_smooth = False
    assign(wall, mats["plaster"])
    for sx, sy, lx, ly in ((0, -1, w, 0.28), (0, 1, w, 0.28), (-1, 0, 0.28, d), (1, 0, 0.28, d)):
        assign(cube("Parapet", (lx, ly, 0.42), (sx * (w / 2 - 0.14), sy * (d / 2 - 0.14), h + 0.2), bevel=0.06), mats["plaster"])
    get = bpy.data.materials.get
    glow = get("HouseRoomGlow") or principled("HouseRoomGlow", (0.5, 0.3, 0.14), emission=(1.0, 0.5, 0.18), emission_strength=0.9)
    timber = get("HouseTimber") or wood("HouseTimber", dark=(0.035, 0.022, 0.012), light=(0.2, 0.125, 0.065), vary=0.25, relief=1.0)
    upright = get("HouseBoard") or wood("HouseBoard", dark=(0.035, 0.022, 0.012), light=(0.21, 0.135, 0.075), along="Z", vary=0.3, relief=1.0)
    iron = get("HouseIron") or principled("HouseIron", (0.03, 0.027, 0.025), metallic=0.85, roughness=0.6)
    for wx in window_xs:
        if rng.random() < 0.7:                              # some rooms are dark
            assign(cube("HouseRoom", (0.34, 0.02, 0.48), (wx, front + 0.6, g + h * 0.67)), glow)
        for bx in (-0.08, 0.08):
            assign(cylinder("HouseBar", 0.014, 0.5, (wx + bx, front + 0.12, g + h * 0.67), verts=8), timber)
    assign(cube("HouseLintel", (1.5, 0.3, 0.2), (door_x, front - 0.01, g + 2.05), bevel=0.02), timber)
    assign(cube("HouseSill", (1.3, 0.5, 0.1), (door_x, front - 0.12, g + 0.03), bevel=0.03), mats["limestone"])
    x0 = door_x - 0.5
    widths = [rng.uniform(0.2, 0.3) for _ in range(4)]
    k = 1.0 / sum(widths)
    for wd in (v * k for v in widths):
        assign(cube("HouseDoorBoard", (wd - 0.006, 0.04, 1.9), (x0 + wd / 2, front + 0.3, g + 0.96 + rng.uniform(-0.01, 0.01)), bevel=0.005), upright)
        x0 += wd
    for bz in (g + 0.35, g + 1.6):
        assign(cube("HouseDoorBatten", (0.94, 0.025, 0.1), (door_x, front + 0.268, bz), bevel=0.005), timber)
        for i in range(6):
            nail = sphere("HouseNail", 0.014, (door_x - 0.4 + i * 0.16 + rng.uniform(-0.01, 0.01), front + 0.254, bz + (0.02 if i % 2 else -0.02)), scale=(1, 0.45, 1), segments=10)
            assign(nail, iron)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.05, minor_radius=0.007, location=(door_x + 0.3, front + 0.262, g + 1.02), major_segments=28, minor_segments=8)
    ring = smooth(bpy.context.object)
    ring.rotation_euler = (deg(84), 0, 0)
    assign(ring, iron)
    return wall, front, g, iron


def inn(c, rng):
    """The inn: a dwelling() with a lamp burning in a niche by the door, a bench and water
    jars, and Caesar's decree nailed up. Returns its parts, the door's x, the decree and the
    light of the niche lamp."""
    mats, sphere = c["mats"], c["sphere"]
    before = set(bpy.data.objects)
    door_x = 0.9
    wall, front, g, iron = dwelling(c, rng, 9.0, 6.0, 3.8, door_x, (-2.6, 3.1))
    nx, nz = door_x + 0.95, g + 1.45
    cut(wall, (0.3, 0.44, 0.3), (nx, front, nz + 0.15))
    for poly in wall.data.polygons:
        poly.use_smooth = False
    # The lamp in its niche, and the light it gives the doorway.
    lamp(mats, sphere, (nx - 0.02, front + 0.08, nz), deg(-90), 0.6)
    glow_light = point_light("InnLamp", (nx, front - 0.45, nz + 0.25), 150, (1.0, 0.56, 0.22), radius=0.06)
    # A bench of stone against the wall, and the house's water jars.
    assign(cube("InnBench", (1.5, 0.42, 0.1), (-3.2, front - 0.25, g + 0.42), bevel=0.02), mats["limestone"])
    for bx in (-3.75, -2.65):
        assign(cube("InnBenchFoot", (0.3, 0.36, 0.38), (bx, front - 0.25, g + 0.19), bevel=0.03), mats["limestone"])
    for jx, r in ((3.2, 0.26), (3.75, 0.19)):
        assign(sphere("InnJar", r, (jx, front - 0.3 - r * 0.2, g + r * 1.25), scale=(1.0, 1.0, 1.3), segments=28), mats["clay"])
        assign(cylinder("InnJarNeck", r * 0.42, r * 0.5, (jx, front - 0.3 - r * 0.2, g + r * 2.62), verts=24, bevel=0.012), mats["clay"])
    parts = [o for o in bpy.data.objects if o not in before]

    # Caesar's decree, in the Greek of the eastern provinces, nailed to the wall by the door.
    before = set(bpy.data.objects)
    sheet = principled("Decree", (0.6, 0.5, 0.32), roughness=0.8)
    nt = sheet.node_tree
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = build_texture("decree-text.png", "decree")
    tex.extension = "EXTEND"
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mapping = nt.nodes.new("ShaderNodeMapping")             # the sheet's own width and height, 0..1
    mapping.inputs["Location"].default_value = (0.5, 0.5, 0.5)
    mapping.inputs["Scale"].default_value = (1 / 0.5, 1.0, 1 / 0.68)
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    comb = nt.nodes.new("ShaderNodeCombineXYZ")
    nt.links.new(tc.outputs["Object"], mapping.inputs["Vector"])
    nt.links.new(mapping.outputs[0], sep.inputs[0])
    nt.links.new(sep.outputs["X"], comb.inputs["X"])
    nt.links.new(sep.outputs["Z"], comb.inputs["Y"])
    nt.links.new(comb.outputs[0], tex.inputs["Vector"])
    nt.links.new(tex.outputs["Color"], bsdf(sheet).inputs["Base Color"])
    add_bump(sheet, scale=40.0, strength=0.25, detail=5.0)
    px, pz = door_x - 1.2, g + 1.5
    bpy.ops.mesh.primitive_cube_add(size=1)
    page = bpy.context.object
    page.name = "Notice"
    page.scale = (0.5, 0.006, 0.68)                          # (scale kept on the object: its own coordinates place the writing)
    page.location = (px, front - 0.008, pz)
    page.rotation_euler = (0, deg(-1.5), 0)
    assign(page, sheet)
    for sx, sz in ((-1, 1), (1, 1), (-1, -1), (1, -1)):
        assign(sphere("NoticeNail", 0.011, (px + sx * 0.22, front - 0.014, pz + sz * 0.31), scale=(1, 0.5, 1), segments=10), iron)
    notice = [o for o in bpy.data.objects if o not in before]
    return parts + notice, door_x, notice, glow_light


def street(c, ground):
    """The inn and its neighbours: a lane of the village close enough to stand people in.
    Returns the things a scene can use."""
    group = c["group"]
    rng = random.Random(21)
    gz = ground(*STREET)
    parts, door_x, notice, lamp_light = inn(c, rng)
    made = [group(parts, (STREET.x, STREET.y, gz - 0.2))]
    for dx, dy, yaw, (w, d, h) in ((-10.6, 3.2, 8, (6.5, 5.5, 3.4)), (10.2, 4.0, -6, (7.0, 6.0, 4.2)), (-3.0, 15.0, 4, (8.0, 6.0, 3.6)), (9.0, 17.0, -10, (5.5, 4.5, 5.6))):
        x, y = STREET.x + dx, STREET.y + dy
        before = set(bpy.data.objects)                     # the neighbours are built the same way: they are seen close
        dwelling(c, rng, w, d, h, rng.uniform(-w * 0.22, w * 0.22), [sx * w * rng.uniform(0.3, 0.38) for sx in rng.sample((-1, 1), rng.choice((1, 2)))])
        made.append(group([o for o in bpy.data.objects if o not in before], (x, y, ground(x, y) - 0.25), yaw=yaw))
    front = STREET.y - 3.0                                 # the plane of the inn's front wall
    return {"made": made, "door": Vector((STREET.x + door_x, front, gz)), "notice": notice, "lamp": lamp_light}


def scroll_texture():
    """The writing on the scroll."""
    return build_texture("scroll-text.png", "scroll")


def scroll(at, length=0.46, width=0.25, yaw=0.0):
    """A scroll of the prophet lying open: one long skin, rolled up tight at either end, the
    open stretch between lying on the table with a little spring left in it. Written on the
    inner side in columns, right to left."""
    import bmesh
    r_in, r_out, turns, seg = 0.007, 0.021, 3.25, 22
    prof = []                                               # (x, z, u): u runs 0..1 over the open part
    n = int(turns * seg)
    for i in range(n + 1):                                  # left roll, from its heart outwards
        t = i / n
        a = math.radians(-90) - (1 - t) * turns * 2 * math.pi
        r = r_in + (r_out - r_in) * t
        prof.append((-length / 2 + r * math.cos(a), r_out + r * math.sin(a) + 0.0006, -0.02))
    flat = 40
    for i in range(1, flat):
        t = i / flat
        lift = 0.0045 * math.sin(t * math.pi) ** 0.6 * (0.6 + 0.4 * math.sin(t * 7.0)) * 0.5 + 0.0006
        prof.append((-length / 2 + length * t, lift, t))
    for i in range(n + 1):                                  # right roll, winding in
        t = i / n
        a = math.radians(-90) + t * turns * 2 * math.pi
        r = r_out + (r_in - r_out) * t
        prof.append((length / 2 + r * math.cos(a), r_out + r * math.sin(a) + 0.0006, 1.02))
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    rows = []
    rng = random.Random(8)
    for k, (px, pz, u) in enumerate(prof):
        ragged = 0.0015 * math.sin(k * 0.9) + rng.uniform(-0.0006, 0.0006)        # edges worn, not ruled
        rows.append((bm.verts.new((px, -width / 2 + ragged, pz)), bm.verts.new((px, width / 2 - ragged * 0.7, pz)), u))
    for (a0, a1, u0), (b0, b1, u1) in zip(rows, rows[1:]):
        f = bm.faces.new((a0, b0, b1, a1))
        for loop, (uu, vv) in zip(f.loops, ((u0, 0.0), (u1, 0.0), (u1, 1.0), (u0, 1.0))):
            loop[uv].uv = (uu, vv)
        f.smooth = True
    me = bpy.data.meshes.new("Scroll")
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new("Scroll", me)
    bpy.context.collection.objects.link(o)
    solid = o.modifiers.new("Skin", "SOLIDIFY")
    solid.thickness = 0.0007
    o.location = at
    o.rotation_euler = (0, 0, yaw)

    m = principled("ScrollSkin", (0.62, 0.5, 0.31), roughness=0.78, specular=0.2)
    nt = m.node_tree
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = scroll_texture()
    tex.extension = "EXTEND"
    uvn = nt.nodes.new("ShaderNodeUVMap")
    nt.links.new(uvn.outputs["UV"], tex.inputs["Vector"])
    tc = nt.nodes.new("ShaderNodeTexCoord")
    stain = nt.nodes.new("ShaderNodeTexNoise")              # the skin itself: blotched, darker in places
    stain.inputs["Scale"].default_value = 26.0
    stain.inputs["Detail"].default_value = 7.0
    nt.links.new(tc.outputs["Object"], stain.inputs["Vector"])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.3
    ramp.color_ramp.elements[0].color = (0.56, 0.42, 0.25, 1)
    ramp.color_ramp.elements[1].position = 0.75
    ramp.color_ramp.elements[1].color = (1.0, 0.97, 0.9, 1)
    nt.links.new(stain.outputs["Fac"], ramp.inputs["Fac"])
    mul = nt.nodes.new("ShaderNodeMixRGB")
    mul.blend_type = "MULTIPLY"
    mul.inputs["Fac"].default_value = 1.0
    nt.links.new(tex.outputs["Color"], mul.inputs["Color1"])
    nt.links.new(ramp.outputs["Color"], mul.inputs["Color2"])
    nt.links.new(mul.outputs["Color"], bsdf(m).inputs["Base Color"])
    add_bump(m, scale=90.0, strength=0.12, detail=4.0)
    o.data.materials.append(m)
    return o


def lamp(mats, sphere, at, yaw, energy):
    """A lamp of the time of Herod: a small round body thrown on the wheel, a wide filling
    hole with a raised rim, and a short spout pared flat with a knife, the wick burning at
    its end. `yaw` turns the spout. Returns the light it gives."""
    x, y, z = at
    clay = bpy.data.materials.get("LampClay")
    if clay is None:
        # (Its own flame would bleach it white from so near, so the lamp is left out of that
        # light and given the faint glow a clay lamp has beside its flame.)
        clay = principled("LampClay", (0.34, 0.19, 0.1), roughness=0.85, specular=0.15, emission=(1.0, 0.42, 0.14), emission_strength=0.05)
        add_bump(clay, scale=120.0, strength=0.2, detail=4.0)
    soot = bpy.data.materials.get("LampSoot") or principled("LampSoot", (0.015, 0.012, 0.01), roughness=0.9)
    fire = bpy.data.materials.get("LampFire") or principled("LampFire", (1.0, 0.6, 0.2), emission=(1.0, 0.5, 0.13), emission_strength=5.0)
    ux, uy = math.cos(yaw), math.sin(yaw)
    parts = []
    parts.append(sphere("LampBody", 0.043, (x, y, z + 0.019), scale=(1.0, 1.0, 0.46), segments=28))
    assign(parts[-1], clay)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.017, minor_radius=0.0045, location=(x, y, z + 0.037), major_segments=28, minor_segments=10)
    parts.append(smooth(bpy.context.object))
    assign(parts[-1], clay)
    parts.append(cylinder("LampHole", 0.0135, 0.004, (x, y, z + 0.0375), verts=20))
    assign(parts[-1], soot)
    spout = sphere("LampSpout", 0.02, (x + ux * 0.05, y + uy * 0.05, z + 0.017), scale=(1.55, 0.9, 0.55), segments=18)
    spout.rotation_euler = (0, deg(-9), yaw)
    assign(spout, clay)
    parts.append(spout)
    tip = (x + ux * 0.073, y + uy * 0.073, z + 0.026)
    parts.append(cylinder("LampWick", 0.0045, 0.004, tip, verts=12))
    assign(parts[-1], soot)
    flame = sphere("LampFlame", 0.0075, (tip[0], tip[1], tip[2] + 0.015), scale=(1.0, 1.0, 2.2), segments=16)
    top_z = max(v.co.z for v in flame.data.vertices)
    for v in flame.data.vertices:                           # drawn up to a point, as a flame is
        if v.co.z > 0:
            k = (1 - v.co.z / top_z) ** 0.75
            v.co.x *= k
            v.co.y *= k
            v.co.z *= 1.35
    assign(flame, fire)
    flame.visible_shadow = False
    parts.append(flame)
    # (The light sits a hand above the flame: from the flame's own height every coin on the
    # table throws a shadow as long as itself and seems to float.)
    glow = point_light("LampLight", (tip[0], tip[1], tip[2] + 0.11), energy, (1.0, 0.56, 0.2), radius=0.02)
    own = bpy.data.collections.new("LampItself")
    for o in parts:
        own.objects.link(o)
    glow.light_linking.receiver_collection = own
    for child in own.collection_objects:
        child.light_linking.link_state = "EXCLUDE"
    for o in parts:
        o.visible_shadow = o is not flame and o.name.startswith("LampBody")
    return glow


def room(c):
    """A room of a village house at night: plastered walls with a niche, a floor of beaten
    earth with a rush mat, store jars, a low table of sawn boards and a lamp on it."""
    oil_lamp, sphere = c["oil_lamp"], c["sphere"]
    mats = c["mats"]
    before = set(bpy.data.objects)
    x, y, z = ROOM
    assign(cube("RoomFloor", (9, 9, 0.2), (x, y, z - 0.1)), mats["earth"])
    assign(cube("RoomCeiling", (9, 9, 0.2), (x, y, z + 3.3)), mats["timber"])
    # The back wall is built round a niche (a shelf cut into its thickness, as such houses have).
    nx, nz, nw, nh = x + 1.25, z + 1.32, 0.56, 0.5
    back = cube("RoomBack", (9, 0.6, 3.4), (x, y + 2.77, z + 1.7))             # one wall, the niche cut out of it
    cutter = cube("NicheCut", (nw, 0.52, nh), (nx, y + 2.6, nz + nh / 2), bevel=0.03)
    cut = back.modifiers.new("Niche", "BOOLEAN")
    cut.operation = "DIFFERENCE"
    cut.object = cutter
    bpy.context.view_layer.objects.active = back
    bpy.ops.object.modifier_apply(modifier="Niche")
    bpy.data.objects.remove(cutter, do_unlink=True)
    for poly in back.data.polygons:
        poly.use_smooth = False
    assign(back, mats["plaster"])
    jar = sphere("NicheJar", 0.11, (nx - 0.08, y + 2.6, nz + 0.13), scale=(1.0, 1.0, 1.25), segments=24)
    assign(jar, mats["clay"])
    assign(cylinder("NicheJarNeck", 0.05, 0.07, (nx - 0.08, y + 2.6, nz + 0.28), verts=20, bevel=0.01), mats["clay"])
    bowl = sphere("NicheBowl", 0.075, (nx + 0.14, y + 2.58, nz + 0.03), scale=(1.0, 1.0, 0.45), segments=20)
    assign(bowl, mats["clay"])
    assign(cube("RoomLeft", (0.3, 9, 3.4), (x - 3.4, y, z + 1.7), bevel=0.02), mats["plaster"])
    assign(cube("RoomRight", (0.3, 9, 3.4), (x + 3.4, y, z + 1.7), bevel=0.02), mats["plaster"])
    assign(cube("RoomFront", (9, 0.3, 3.4), (x, y - 4.4, z + 1.7)), mats["plaster"])
    for bx in (-1.0, 0.2, 1.4, 2.6):                        # roof beams
        assign(cube("Beam", (0.16, 9, 0.18), (x + bx - 0.8, y, z + 3.12), bevel=0.02), mats["timber"])
    # A rush mat on the floor, and two store jars standing in the corner.
    rush = varied_rush()
    mat_ = cube("RushMat", (1.7, 1.2, 0.016), (x + 1.05, y + 0.05, z + 0.008), bevel=0.004)
    assign(mat_, rush)
    for jx, jy, r in ((-2.5, 2.05, 0.3), (-1.85, 2.2, 0.22)):
        body = sphere("StoreJar", r, (x + jx, y + jy, z + r * 1.25), scale=(1.0, 1.0, 1.3), segments=28)
        assign(body, mats["clay"])
        assign(cylinder("StoreJarNeck", r * 0.42, r * 0.5, (x + jx, y + jy, z + r * 2.62), verts=24, bevel=0.012), mats["clay"])
    shell = [o for o in bpy.data.objects if o not in before]

    # The table: three sawn boards on a pegged frame. Its top is at z + 0.535.
    before = set(bpy.data.objects)
    board = wood("TableBoard", dark=(0.065, 0.038, 0.02), light=(0.24, 0.145, 0.075), vary=0.2)
    frame = wood("TableFrame", dark=(0.06, 0.032, 0.015), light=(0.2, 0.11, 0.05))
    rng = random.Random(3)
    top = z + 0.535
    for i, w in enumerate((0.235, 0.25, 0.215)):
        by = y + 1.2 - 0.35 + sum((0.235, 0.25, 0.215)[:i]) + w / 2
        b = cube("TableBoard", (1.3 + rng.uniform(-0.02, 0.02), w - 0.004, 0.045), (x + rng.uniform(-0.008, 0.008), by, top - 0.0225), bevel=0.006)
        assign(b, board)
    for sx in (-0.55, 0.55):
        assign(cube("TableBatten", (0.07, 0.62, 0.035), (x + sx * 0.8, y + 1.2, top - 0.062), bevel=0.004), frame)
        for sy in (-0.27, 0.27):
            assign(cube("TableLeg", (0.075, 0.075, 0.49), (x + sx, y + 1.2 + sy, z + 0.245), bevel=0.008), frame)
    for sy in (-0.27, 0.27):
        assign(cube("TableRail", (1.1, 0.03, 0.06), (x, y + 1.2 + sy, z + 0.2), bevel=0.004), frame)
    lamp(mats, sphere, (x + 0.42, y + 1.27, top), deg(200), 26)
    table = [o for o in bpy.data.objects if o not in before]

    # The scroll of the prophet, lying open.
    before = set(bpy.data.objects)
    scroll((x - 0.16, y + 1.15, top), yaw=deg(7))
    scroll_ = [o for o in bpy.data.objects if o not in before]

    # What the census wants: a pair of wax tablets with names scratched in them, the stylus
    # laid across, a purse, and the tax in silver.
    before = set(bpy.data.objects)
    wax = principled("TabletWax", (0.05, 0.035, 0.02), roughness=0.38, specular=0.5)
    scratch = principled("TabletScratch", (0.42, 0.33, 0.2), roughness=0.7)
    leaf = wood("TabletWood", dark=(0.16, 0.09, 0.04), light=(0.42, 0.27, 0.13), grain=3.0)
    tx, ty, tyaw = x - 0.26, y + 1.13, deg(-9)
    made = []
    for k, side in enumerate((-1, 1)):
        cx = side * 0.0725
        made.append(cube("TabletLeaf", (0.14, 0.2, 0.007), (cx, 0, 0.0035), bevel=0.002))
        assign(made[-1], leaf)
        for rx, ry, rw, rd in ((0, 0.094, 0.14, 0.012), (0, -0.094, 0.14, 0.012), (-0.064, 0, 0.012, 0.2), (0.064, 0, 0.012, 0.2)):
            made.append(cube("TabletRim", (rw, rd, 0.004), (cx + rx, ry, 0.009), bevel=0.0015))
            assign(made[-1], leaf)
        made.append(cube("TabletWax", (0.118, 0.178, 0.002), (cx, 0, 0.008)))
        assign(made[-1], wax)
        r2 = random.Random(5 + k)
        for i in range(11):                                 # names, one to a line, of uneven length
            ln = r2.uniform(0.045, 0.1)
            if k == 1 and i > 6:
                break                                       # the second leaf is not yet full
            made.append(cube("TabletName", (ln, 0.0022, 0.0006), (cx - 0.052 + ln / 2, 0.078 - i * 0.0155, 0.0092)))
            assign(made[-1], scratch)
    for hy in (-0.06, 0.06):                                # the thongs that hinge the two leaves
        made.append(cube("TabletThong", (0.012, 0.006, 0.003), (0, hy, 0.009)))
        assign(made[-1], mats["dark"])
    bronze = principled("Bronze", (0.55, 0.36, 0.14), metallic=1.0, roughness=0.38)
    stylus = cylinder("Stylus", 0.0022, 0.13, (0, 0, 0), verts=10)
    stylus.rotation_euler = (deg(90), 0, deg(64))
    stylus.location = (0.1, -0.02, 0.0132)
    assign(stylus, bronze)
    made.append(stylus)
    for o in made:
        turn_about(o, tyaw)
        o.location.x += tx
        o.location.y += ty
        o.location.z += top
    silver = principled("Denarius", (0.3, 0.29, 0.27), metallic=1.0, roughness=0.55)
    add_bump(silver, scale=300.0, strength=0.6, detail=4.0)
    rng = random.Random(4)

    def coin(px, py, pz, tilt=(0.0, 0.0)):
        """A struck coin: never quite round, never quite flat."""
        o = cylinder("Coin", rng.uniform(0.0086, 0.0098), 0.0022, (px, py, pz), verts=22, bevel=0.0005)
        o.scale = (1.0, rng.uniform(0.9, 0.97), 1.0)
        o.rotation_euler = (tilt[0], tilt[1], rng.uniform(0, 6.28))
        assign(o, silver)

    cx, cy = x + 0.08, y + 1.12
    for i in range(6):                                      # a counted pile, not quite true
        coin(cx + rng.uniform(-0.0015, 0.0015), cy + rng.uniform(-0.0015, 0.0015), top + 0.0011 + i * 0.0022)
    coin(cx + 0.0125, cy - 0.004, top + 0.0062, tilt=(0.0, deg(-52)))            # one leaning on the pile
    spots = [(cx, cy, 5)]
    for i in range(9):                                      # the rest lie where they were pushed across
        for _ in range(60):
            px, py = cx + rng.uniform(-0.02, 0.17), cy + rng.uniform(-0.085, 0.03)
            if all((sx - px) ** 2 + (sy - py) ** 2 > 0.024 ** 2 for sx, sy, _l in spots) or _ == 59:
                break
        near = [sp for sp in spots[1:] if (sp[0] - px) ** 2 + (sp[1] - py) ** 2 < 0.02 ** 2]
        coin(px, py, top + 0.0011 + (0.0022 if near else 0.0))
        spots.append((px, py, 0))
    census = [o for o in bpy.data.objects if o not in before]

    # Zechariah's writing tablet (Luke 1:63): one leaf of wood, its hollow filled with dark wax,
    # and in the wax, in his own tongue, "John is his name". The stylus lies where he put it down.
    before = set(bpy.data.objects)
    jx, jy, jyaw = x + 0.04, y + 1.1, deg(-7)
    words = principled("TabletWritten", (0.05, 0.035, 0.02), roughness=0.4, specular=0.5)
    nt = words.node_tree
    tc = nt.nodes.new("ShaderNodeTexCoord")
    img = nt.nodes.new("ShaderNodeTexImage")
    img.image = build_texture("tablet-text.png", "tablet")
    img.extension = "EXTEND"
    nt.links.new(tc.outputs["Generated"], img.inputs["Vector"])
    tone = nt.nodes.new("ShaderNodeMixRGB")                 # where the stylus went the wax is ploughed up pale
    tone.inputs["Color1"].default_value = (0.33, 0.255, 0.16, 1)
    tone.inputs["Color2"].default_value = (0.05, 0.035, 0.02, 1)
    nt.links.new(img.outputs["Color"], tone.inputs["Fac"])
    nt.links.new(tone.outputs["Color"], bsdf(words).inputs["Base Color"])
    rough = nt.nodes.new("ShaderNodeMapRange")
    rough.inputs["To Min"].default_value = 0.9
    rough.inputs["To Max"].default_value = 0.62             # (wax that has been smoothed and written on many times: dull, not glass)
    nt.links.new(img.outputs["Color"], rough.inputs["Value"])
    nt.links.new(rough.outputs["Result"], bsdf(words).inputs["Roughness"])
    groove = nt.nodes.new("ShaderNodeBump")
    groove.inputs["Strength"].default_value = 0.8
    groove.inputs["Distance"].default_value = 0.0012
    nt.links.new(img.outputs["Color"], groove.inputs["Height"])
    uneven = nt.nodes.new("ShaderNodeTexNoise")             # the wax is never quite flat: old strokes smoothed over, thumb marks
    uneven.inputs["Scale"].default_value = 90.0
    uneven.inputs["Detail"].default_value = 5.0
    nt.links.new(tc.outputs["Object"], uneven.inputs["Vector"])
    marks = nt.nodes.new("ShaderNodeBump")
    marks.inputs["Strength"].default_value = 0.35
    marks.inputs["Distance"].default_value = 0.002
    nt.links.new(uneven.outputs["Fac"], marks.inputs["Height"])
    nt.links.new(groove.outputs["Normal"], marks.inputs["Normal"])
    nt.links.new(marks.outputs["Normal"], bsdf(words).inputs["Normal"])
    made = [cube("JohnLeaf", (0.26, 0.185, 0.011), (0, 0, 0.0055), bevel=0.004)]       # a stout little board, its edges worn round
    assign(made[-1], leaf)
    for rx, ry, rw, rd in ((0, 0.0815, 0.26, 0.022), (0, -0.0815, 0.26, 0.022), (-0.119, 0, 0.022, 0.185), (0.119, 0, 0.022, 0.185)):
        made.append(cube("JohnRim", (rw, rd, 0.005), (rx, ry, 0.013), bevel=0.0024))
        assign(made[-1], leaf)
    made.append(cube("JohnWax", (0.218, 0.143, 0.002), (0, 0, 0.0125)))
    assign(made[-1], words)
    for hx in (-0.07, 0.07):                                # the thongs that tied it to its fellow, hanging loose
        made.append(cube("JohnThong", (0.008, 0.03, 0.003), (hx, 0.1, 0.004), bevel=0.001))
        assign(made[-1], mats["dark"])
    made.append(cube("JohnStylusBlade", (0.016, 0.007, 0.0016), (0.0, 0.0, 0.0), bevel=0.0005))   # the stylus's flat end, for smoothing the wax
    made[-1].rotation_euler = (0, 0, deg(72))
    made[-1].location = (0.03 + 0.068 * math.cos(deg(72)) , -0.135 + 0.068 * math.sin(deg(72)), 0.0012)
    assign(made[-1], bronze)
    pen = cylinder("JohnStylus", 0.0022, 0.13, (0, 0, 0), verts=10)
    pen.rotation_euler = (deg(90), 0, deg(72))
    pen.location = (0.03, -0.135, 0.0022)
    assign(pen, bronze)
    made.append(pen)
    for o in made:
        turn_about(o, jyaw)
        o.location.x += jx
        o.location.y += jy
        o.location.z += top
    john = [o for o in bpy.data.objects if o not in before]
    return {"shell": shell, "table": table, "scroll": scroll_, "census": census, "john": john}


def turn_about(o, yaw):
    """Turn something about the world's upright through the origin (before it is moved to its place)."""
    cs, sn = math.cos(yaw), math.sin(yaw)
    px, py = o.location.x, o.location.y
    o.location.x, o.location.y = px * cs - py * sn, px * sn + py * cs
    o.rotation_euler.z += yaw


def varied_rush():
    """Plaited rushes: pale straw, ribbed across."""
    m = principled("Rush", (0.5, 0.39, 0.2), roughness=0.85, specular=0.2)
    nt = m.node_tree
    tc = nt.nodes.new("ShaderNodeTexCoord")
    wave = nt.nodes.new("ShaderNodeTexWave")
    wave.inputs["Scale"].default_value = 60.0
    wave.inputs["Distortion"].default_value = 1.2
    nt.links.new(tc.outputs["Object"], wave.inputs["Vector"])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = (0.26, 0.19, 0.09, 1)
    ramp.color_ramp.elements[1].color = (0.56, 0.45, 0.24, 1)
    nt.links.new(wave.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf(m).inputs["Base Color"])
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.6
    bump.inputs["Distance"].default_value = 0.004
    nt.links.new(wave.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf(m).inputs["Normal"])
    return m


def pack_donkey(c):
    rng = random.Random(12)
    return animals.donkey(rng)


WILD = Vector((300.0, -300.0, 120.0))        # open country with no village in sight, for the days before Bethlehem


def wild_height(x, y):
    """The lie of the open country about WILD (x, y from its middle): gently rolling, nearly
    level where the scene is set, rising to bare ridges far off so that the sky has an edge."""
    p = Vector((x, y, 0.0))
    r = math.hypot(x, y)
    roll = 1.3 * noise.noise(p * 0.035 + Vector((7, 3, 0))) + 0.3 * noise.noise(p * 0.12)
    calm = 0.15 + 0.85 * min(1.0, max(0.0, (r - 6.0) / 18.0))
    far = max(0.0, r - 55.0)
    ridge = far * 0.13 * (0.4 + 1.2 * abs(noise.noise(p * 0.011 + Vector((5, 0, 0)))))
    return roll * calm + ridge


def goat_hair():
    """Tent cloth of black goat's hair, woven in long strips and sewn edge to edge."""
    m = principled("GoatHair", (0.03, 0.025, 0.02), roughness=0.95, specular=0.1)
    nt = m.node_tree
    tc = nt.nodes.new("ShaderNodeTexCoord")
    scale = nt.nodes.new("ShaderNodeMapping")
    scale.inputs["Scale"].default_value = (0.02, 1.0, 1.0)     # strips run the tent's length
    nt.links.new(tc.outputs["Object"], scale.inputs["Vector"])
    strips = nt.nodes.new("ShaderNodeTexWave")
    strips.bands_direction = "Y"
    strips.inputs["Scale"].default_value = 1.35
    strips.inputs["Distortion"].default_value = 0.25
    strips.inputs["Detail"].default_value = 3.0
    nt.links.new(scale.outputs["Vector"], strips.inputs["Vector"])
    weave = nt.nodes.new("ShaderNodeTexNoise")
    weave.inputs["Scale"].default_value = 260.0
    weave.inputs["Detail"].default_value = 6.0
    nt.links.new(tc.outputs["Object"], weave.inputs["Vector"])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.25
    ramp.color_ramp.elements[0].color = (0.018, 0.014, 0.011, 1)
    ramp.color_ramp.elements[1].position = 0.85
    ramp.color_ramp.elements[1].color = (0.075, 0.058, 0.042, 1)
    nt.links.new(strips.outputs["Fac"], ramp.inputs["Fac"])
    mix = nt.nodes.new("ShaderNodeMixRGB")
    mix.blend_type = "MULTIPLY"
    mix.inputs["Fac"].default_value = 0.55
    nt.links.new(ramp.outputs["Color"], mix.inputs["Color1"])
    nt.links.new(weave.outputs["Fac"], mix.inputs["Color2"])
    nt.links.new(mix.outputs["Color"], bsdf(m).inputs["Base Color"])
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.5
    bump.inputs["Distance"].default_value = 0.003
    nt.links.new(weave.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf(m).inputs["Normal"])
    return m


def tent(c, L, at):
    """A herdsman's tent as the patriarchs lived in and the Bedouin still pitch: a long low
    roof of goat-hair cloth over three rows of poles, the back and ends hung with the same
    cloth, the long front open, held by ropes to pegs. It opens towards -y. Returns the lamp's
    light (the lamp stands on a stone inside)."""
    mats, sphere = c["mats"], c["sphere"]
    x0, y0, z0 = at
    rng = random.Random(5)
    cols = (-2.9, -0.97, 0.97, 2.9)
    FRONT, RIDGE, BACK = 1.52, 2.02, 1.22
    HALF_W, HALF_D = 3.1, 1.7

    def roof(x, y):
        t = (y + HALF_D) / HALF_D
        if t <= 1:
            h = FRONT + (RIDGE - FRONT) * t - 0.07 * math.sin(math.pi * t)
        else:
            h = RIDGE + (BACK - RIDGE) * (t - 1) - 0.06 * math.sin(math.pi * (t - 1))
        # the cloth sags between one pole and the next along the tent, least at the ridge
        f = 0.0
        for a, b in zip(cols, cols[1:]):
            if a <= x <= b:
                f = math.sin(math.pi * (x - a) / (b - a))
        if x < cols[0] or x > cols[-1]:
            h -= 0.5 * (abs(x) - cols[-1])
        h -= f * (0.11 + 0.05 * abs(t - 1))
        for cx in cols:                                    # drawn up a little over each pole
            for cy in (-HALF_D, 0.0, HALF_D):
                h += 0.05 * math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / 0.05)
        return h + 0.012 * noise.noise(Vector((x * 2.3, y * 2.3, 1.0)))

    def sheet(name, nu, nv, at_uv):
        verts = [at_uv(i / nu, j / nv) for j in range(nv + 1) for i in range(nu + 1)]
        faces = [(j * (nu + 1) + i, j * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i) for j in range(nv) for i in range(nu)]
        o = L.mesh_object(name, [(x0 + x, y0 + y, z0 + z) for x, y, z in verts], faces)
        solid = o.modifiers.new("Thickness", "SOLIDIFY")
        solid.thickness = 0.012
        assign(o, cloth)
        return o

    cloth = goat_hair()
    front_edge = HALF_D + 0.14                             # the roof runs a hand past the front poles and droops

    def roof_at(u, v):
        x = -HALF_W + 2 * HALF_W * u
        y = -front_edge + (HALF_D + front_edge) * v
        if y < -HALF_D:
            k = (-HALF_D - y) / 0.14
            return (x, y, roof(x, -HALF_D) - 0.1 * k * k)
        return (x, y, roof(x, y))

    def hang(u, v, edge, out):
        """A wall: v = 0 at the roof's edge, 1 on the ground, leaning out a little and hanging in folds."""
        px, py, top = edge(u)
        fold = 0.035 * math.sin(u * 46.0 + 1.3 * math.sin(u * 11.0)) * v + 0.02 * noise.noise(Vector((u * 9.0, v * 3.0, 4.0)))
        belly = 0.05 * math.sin(math.pi * v)
        d = 0.16 * v + fold + belly
        return (px + out[0] * d, py + out[1] * d, top * (1 - v) + 0.01 * v)

    sheet("TentRoof", 150, 84, roof_at)
    sheet("TentBack", 150, 22, lambda u, v: hang(u, v, lambda u: (-HALF_W + 2 * HALF_W * u, HALF_D, roof(-HALF_W + 2 * HALF_W * u, HALF_D)), (0, 1)))
    for side in (-1, 1):
        sheet("TentEnd", 70, 22, lambda u, v, side=side: hang(u, v, lambda u: (side * HALF_W, -0.9 + (HALF_D + 0.9) * u, roof(side * HALF_W, -0.9 + (HALF_D + 0.9) * u)), (side, 0)))

    rope = principled("TentRope", (0.3, 0.24, 0.15), roughness=0.9)
    add_bump(rope, scale=220.0, strength=0.5)
    for cx in cols:
        for cy, tall in ((-HALF_D, FRONT), (0.0, RIDGE), (HALF_D, BACK)):
            lean = rng.uniform(-0.03, 0.03)
            top = roof(cx, cy) - 0.012
            L.tube("TentPole", [(x0 + cx + lean, y0 + cy, z0 - 0.05), (x0 + cx, y0 + cy, z0 + top)], 0.034, mats["timber"], resolution=10)
        # a rope from the front and the back pole of each row to a peg driven in aslant
        for cy, away in ((-HALF_D, -1), (HALF_D, 1)):
            top = roof(cx, cy)
            px, py = cx + rng.uniform(-0.12, 0.12), cy + away * (2.0 if away < 0 else 1.5)
            pz = wild_height(x0 - WILD.x + px, y0 - WILD.y + py) - wild_height(x0 - WILD.x, y0 - WILD.y)
            mid = ((cx + px) / 2, (cy + py) / 2, (top + pz) / 2 - 0.03)
            L.tube("TentRope", [(x0 + cx, y0 + cy, z0 + top), (x0 + mid[0], y0 + mid[1], z0 + mid[2]), (x0 + px, y0 + py, z0 + pz + 0.1)], 0.008, rope, resolution=6)
            L.tube("TentPeg", [(x0 + px + 0.0, y0 + py + away * 0.07, z0 + pz - 0.14), (x0 + px, y0 + py - away * 0.05, z0 + pz + 0.17)], 0.017, mats["timber"], resolution=8)
    for side in (-1, 1):                                   # and from the end poles of the ridge
        top = roof(side * 2.9, 0.0)
        px = side * 4.9
        pz = wild_height(x0 - WILD.x + px, y0 - WILD.y) - wild_height(x0 - WILD.x, y0 - WILD.y)
        L.tube("TentRope", [(x0 + side * 2.9, y0, z0 + top), (x0 + side * 3.9, y0, z0 + (top + pz) / 2 + 0.2), (x0 + px, y0, z0 + pz + 0.1)], 0.008, rope, resolution=6)
        L.tube("TentPeg", [(x0 + px + side * 0.07, y0, z0 + pz - 0.14), (x0 + px - side * 0.05, y0, z0 + pz + 0.17)], 0.017, mats["timber"], resolution=8)

    # Within: a floor of beaten earth with a rush mat, bedding rolled against the back, store
    # jars and a waterskin's worth of household, and a lamp on a flat stone.
    mat = cube("TentMat", (3.4, 1.7, 0.014), (x0 + 0.5, y0 + 0.35, z0 + 0.012), bevel=0.004)
    assign(mat, bpy.data.materials.get("Rush") or varied_rush())
    wool = L.varied("Bedding", (0.2, 0.09, 0.05), (0.42, 0.2, 0.1), roughness=0.95, bump=0.8, bump_scale=60.0, tex_scale=14.0)
    L.tube("Bedroll", [(x0 + 1.0, y0 + 1.25, z0 + 0.16), (x0 + 2.3, y0 + 1.3, z0 + 0.16)], 0.15, wool, resolution=14)
    L.tube("Bedroll", [(x0 + 1.15, y0 + 1.2, z0 + 0.43), (x0 + 2.2, y0 + 1.27, z0 + 0.43)], 0.12, mats["wool"], resolution=14)
    for jx, jy, k in ((-1.9, 1.05, 1.0), (-2.35, 0.75, 0.78), (-1.45, 1.2, 0.62)):
        jar = L.lathe("TentJar", [(0.0, 0.0), (0.07 * k, 0.0), (0.2 * k, 0.16 * k), (0.25 * k, 0.4 * k), (0.2 * k, 0.6 * k), (0.1 * k, 0.7 * k), (0.115 * k, 0.76 * k), (0.09 * k, 0.76 * k)], segments=28, subsurf=2)
        jar.location = (x0 + jx, y0 + jy, z0)
        assign(jar, mats["clay"])
    slab = L.boulder(rng, mats["limestone"], 0.2)
    slab.scale = (1.0, 0.8, 0.3)
    slab.location = (x0 - 0.85, y0 + 0.55, z0 + 0.02)
    return lamp(mats, sphere, (x0 - 0.85, y0 + 0.55, z0 + 0.075), deg(200), 55)


def bramble(L, rng, mat, at, size=1.0):
    """A thorn bush, dead and dry: arching canes from one root, each set with thorns
    (Genesis 3:18, "thorns and thistles it shall bring forth for you")."""
    verts, edges, radii = [(0.0, 0.0, -0.05)], [], [0.02 * size]

    def cane(parent, pos, heading, seg, radius, n, shoots):
        for k in range(n):
            heading = (heading + Vector((rng.uniform(-0.22, 0.22), rng.uniform(-0.22, 0.22), -0.13 + rng.uniform(-0.06, 0.06)))).normalized()
            pos = pos + heading * seg
            if pos.z < 0.015:
                pos.z, heading.z = 0.015, abs(heading.z) * 0.3
            verts.append(tuple(pos))
            radii.append(radius * (1 - 0.75 * (k + 1) / n))
            edges.append((parent, len(verts) - 1))
            parent = len(verts) - 1
            for _ in range(2):                                 # thorns: short, sharp, at any angle
                side = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-0.6, 1.0))).normalized()
                verts.append(tuple(pos + side * rng.uniform(0.022, 0.04) * size))
                radii.append(0.0012)
                edges.append((parent, len(verts) - 1))
            if shoots and rng.random() < 0.4:
                a = rng.uniform(0, 6.283)
                cane(parent, pos, (heading + Vector((math.cos(a), math.sin(a), 0.5))).normalized(), seg * 0.8, radii[parent] * 0.8, max(3, n // 2), False)

    for _ in range(rng.randint(6, 9)):
        a = rng.uniform(0, 6.283)
        lean = rng.uniform(0.25, 0.9)
        cane(0, Vector((0, 0, 0)), Vector((math.cos(a) * lean, math.sin(a) * lean, 1.0)).normalized(), rng.uniform(0.07, 0.11) * size, rng.uniform(0.008, 0.013) * size, rng.randint(7, 11), True)
    o = L.mesh_object("Bramble", verts, [], edges=edges)
    o.modifiers.new("Skin", "SKIN")
    for i, r in enumerate(radii):
        o.data.skin_vertices[0].data[i].radius = (r, r)
    o.data.skin_vertices[0].data[0].use_root = True
    assign(o, mat)
    o.location = at
    o.rotation_euler = (0, 0, rng.uniform(0, 6.283))
    return o


def serpent(L, sphere, at, yaw, height, length=2.8):
    """A snake going over the ground in its S, its head raised a little at the end nearer
    `yaw`. `at` is its middle (x, y); `height(x, y)` is the ground it lies on, which it follows."""
    skin = principled("SerpentSkin", (0.05, 0.045, 0.03), roughness=0.36, specular=0.5)
    nt = skin.node_tree
    tc = nt.nodes.new("ShaderNodeTexCoord")
    cells = nt.nodes.new("ShaderNodeTexVoronoi")                # scales
    cells.inputs["Scale"].default_value = 240.0
    nt.links.new(tc.outputs["Object"], cells.inputs["Vector"])
    mottle = nt.nodes.new("ShaderNodeTexNoise")                 # dull blotches, as a viper of that country has
    mottle.inputs["Scale"].default_value = 22.0
    mottle.inputs["Detail"].default_value = 3.0
    nt.links.new(tc.outputs["Object"], mottle.inputs["Vector"])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.42
    ramp.color_ramp.elements[0].color = (0.022, 0.018, 0.012, 1)
    ramp.color_ramp.elements[1].position = 0.62
    ramp.color_ramp.elements[1].color = (0.11, 0.085, 0.05, 1)
    nt.links.new(mottle.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf(skin).inputs["Base Color"])
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.9
    bump.inputs["Distance"].default_value = 0.0015
    nt.links.new(cells.outputs["Distance"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf(skin).inputs["Normal"])

    cs, sn = math.cos(yaw), math.sin(yaw)
    n = 110
    verts, radii = [], []
    for i in range(n + 1):
        t = i / n                                              # 0 at the tail's tip, 1 where the head begins
        along = (t - 0.5) * length * 0.6
        across = 0.3 * math.sin(t * 11.5 + 0.4) * (0.3 + 0.7 * math.sin(math.pi * min(1.0, t * 1.1))) * (1 - 0.6 * max(0.0, t - 0.85) / 0.15)
        thick = 0.04 * min(1.0, t / 0.35) ** 0.7              # tapering away to the tail
        if t > 0.9:
            thick *= 1 - 0.25 * (t - 0.9) / 0.1                # the neck
        x, y = at[0] + along * cs - across * sn, at[1] + along * sn + across * cs
        u = min(1.0, max(0.0, (t - 0.7) / 0.22))
        rise = 0.3 * u * u * (3 - 2 * u)                      # the neck reared, the head carried level above it
        verts.append((x, y, height(x, y) + thick * 0.8 + rise))
        radii.append((thick, thick * 0.86))
    o = L.mesh_object("Serpent", verts, [], edges=[(i, i + 1) for i in range(n)])
    o.modifiers.new("Skin", "SKIN")
    for i, r in enumerate(radii):
        o.data.skin_vertices[0].data[i].radius = r
    o.data.skin_vertices[0].data[0].use_root = True
    sub = o.modifiers.new("Subsurf", "SUBSURF")
    sub.levels = sub.render_levels = 2
    assign(o, skin)
    # The head: broad and flat, wider than the neck behind it, pointing the way the body ends.
    tip, prev = Vector(verts[-1]), Vector(verts[-6])
    heading = (tip - prev).normalized()
    head = sphere("SerpentHead", 1.0, tuple(tip + heading * 0.04), scale=(0.085, 0.05, 0.03), segments=24)
    head.rotation_euler = (0, -math.asin(max(-1.0, min(1.0, heading.z))) * 0.6, math.atan2(heading.y, heading.x))
    assign(head, skin)
    return o


def stump(L, mats, at):
    """The stump of a great old tree, felled long ago, and a green shoot coming up from it
    (Isaiah 11:1). Returns the tip of the shoot, for the camera to find."""
    x0, y0, z0 = at
    rng = random.Random(21)
    H, R, SEG, RINGS = 0.44, 0.38, 180, 44
    tilt = (0.05, -0.03)                                    # the saw did not go through level

    def radius(a, t):
        root = max(0.0, math.cos(2.5 * a + 0.7 + 0.5 * math.sin(a))) ** 6 * 0.55 * (1 - t) ** 2.0    # roots running out into the ground
        flare = 0.2 * (1 - t) ** 3
        knot = 0.2 * noise.noise(Vector((math.cos(a) * 1.9, math.sin(a) * 1.9, t * 2.6 + 4.0)))        # an old tree is never round
        p = Vector((math.cos(a) * 11.0, math.sin(a) * 11.0, t * 0.9))
        furrow = 0.07 * (abs(noise.noise(p)) ** 0.6) + 0.018 * noise.noise(Vector((p.x * 3.0, p.y * 3.0, t * 4.0)))    # deep ridges of old bark, running up it
        return R * (1 + knot) + root + flare + furrow

    verts, faces = [], []
    for j in range(RINGS + 1):
        t = j / RINGS
        for i in range(SEG):
            a = 2 * math.pi * i / SEG
            r = radius(a, t)
            top = H + tilt[0] * r * math.cos(a) + tilt[1] * r * math.sin(a)
            verts.append((r * math.cos(a), r * math.sin(a), -0.12 + (top + 0.12) * t))
    for j in range(RINGS):
        for i in range(SEG):
            i2 = (i + 1) % SEG
            faces.append((j * SEG + i, j * SEG + i2, (j + 1) * SEG + i2, (j + 1) * SEG + i))
    body = L.mesh_object("StumpBark", verts, faces)
    body.location = at
    assign(body, L.varied("StumpBark", (0.035, 0.028, 0.022), (0.21, 0.17, 0.125), roughness=0.95, bump=1.0, bump_scale=46.0, tex_scale=15.0))
    # The sawn face: weathered grey, its rings and the cracks drying has opened still to be read.
    cut = principled("StumpCut", (0.3, 0.24, 0.17), roughness=0.85, specular=0.2)
    nt = cut.node_tree
    tc = nt.nodes.new("ShaderNodeTexCoord")
    rings = nt.nodes.new("ShaderNodeTexWave")
    rings.wave_type = "RINGS"
    rings.rings_direction = "Z"
    rings.inputs["Scale"].default_value = 30.0
    rings.inputs["Distortion"].default_value = 3.5
    rings.inputs["Detail Scale"].default_value = 2.5
    rings.inputs["Detail"].default_value = 3.0
    nt.links.new(tc.outputs["Object"], rings.inputs["Vector"])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = (0.2, 0.165, 0.12, 1)      # (faint: grey weathered wood, not a target)
    ramp.color_ramp.elements[1].color = (0.29, 0.245, 0.185, 1)
    nt.links.new(rings.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf(cut).inputs["Base Color"])
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.25
    bump.inputs["Distance"].default_value = 0.004
    nt.links.new(rings.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf(cut).inputs["Normal"])
    cap_v, cap_f, rows = [(0.0, 0.0, H)], [], 10
    for k in range(1, rows + 1):
        for i in range(SEG):
            a = 2 * math.pi * i / SEG
            r = radius(a, 1.0) * k / rows
            crack = -0.012 * max(0.0, math.cos(3 * a + 1.0)) ** 8 * (k / rows)       # three cracks from the heart outwards
            cap_v.append((r * math.cos(a), r * math.sin(a), H + tilt[0] * r * math.cos(a) + tilt[1] * r * math.sin(a) + crack + 0.002 * noise.noise(Vector((r * 30, a * 3, 0)))))
    for i in range(SEG):
        cap_f.append((0, 1 + i, 1 + (i + 1) % SEG))
    for k in range(1, rows):
        for i in range(SEG):
            i2 = (i + 1) % SEG
            cap_f.append((1 + (k - 1) * SEG + i, 1 + k * SEG + i, 1 + k * SEG + i2, 1 + (k - 1) * SEG + i2))
    top = L.mesh_object("StumpTop", cap_v, cap_f)       # (its own origin at the heart, where the rings begin)
    top.location = at
    assign(top, cut)

    # The shoot: one slender green stem from where the bark meets the cut, and a lesser one
    # beside it, with leaves in pairs as an olive bears them.
    stem_mat = principled("ShootStem", (0.2, 0.3, 0.1), roughness=0.5)
    leaf_mat = principled("ShootLeaf", (0.2, 0.42, 0.1), roughness=0.42, sheen=0.3)
    if "Subsurface Weight" in bsdf(leaf_mat).inputs:        # light comes a little through a young leaf
        bsdf(leaf_mat).inputs["Subsurface Weight"].default_value = 0.35
        bsdf(leaf_mat).inputs["Subsurface Radius"].default_value = (0.02, 0.04, 0.01)
    tip = None
    for a0, tall, lean, pairs in ((2.62, 0.4, 0.035, 12), (2.3, 0.17, 0.03, 5)):
        r0 = radius(a0, 0.86) - 0.012                       # out of the bark just under the cut, as such shoots come
        base = Vector((r0 * math.cos(a0), r0 * math.sin(a0), H * 0.86 - 0.1))
        N = 24
        pts = []
        for k in range(N + 1):
            u = k / N
            sway = lean * (u ** 1.6) + 0.05 * math.sin(min(1.0, u * 2.4) * math.pi / 2)      # out, then up
            pts.append(base + Vector((math.cos(a0) * sway + 0.012 * math.sin(u * 5), math.sin(a0) * sway + 0.012 * math.cos(u * 4), (tall + 0.1) * u)))
        stem = L.mesh_object("Shoot", [tuple(p) for p in pts], [], edges=[(k, k + 1) for k in range(N)])
        stem.modifiers.new("Skin", "SKIN")
        for k in range(N + 1):                              # a young stem: a few millimetres at the foot, a thread at the tip
            r = (0.0042 - 0.003 * (k / N)) * (tall / 0.4) ** 0.5
            stem.data.skin_vertices[0].data[k].radius = (r, r)
        stem.data.skin_vertices[0].data[0].use_root = True
        sub = stem.modifiers.new("Subsurf", "SUBSURF")
        sub.levels = sub.render_levels = 2
        stem.location = at
        assign(stem, stem_mat)
        if tip is None:
            tip = (x0 + pts[-1].x, y0 + pts[-1].y, z0 + pts[-1].z)
        lv, lf = [], []

        def leaf(p, out, size):
            """One leaf: narrow, pointed, folded a little along its midrib and arching over."""
            side = Vector((-out.y, out.x, 0.0)).normalized()
            up = out.cross(side).normalized()
            if up.z < 0:
                up = -up
            b0 = len(lv)
            cuts = ((0.0, 0.12), (0.12, 0.5), (0.3, 0.95), (0.5, 1.0), (0.72, 0.78), (0.9, 0.4), (1.0, 0.0))
            for f, w in cuts:
                mid = p + out * size * f - up * size * 0.22 * f * f              # arching over under its own weight
                half = side * size * 0.13 * w
                lv.extend([mid - half + up * size * 0.035 * w, mid, mid + half + up * size * 0.035 * w])
            for q in range(len(cuts) - 1):
                for e in (0, 1):
                    lf.append((b0 + q * 3 + e, b0 + q * 3 + e + 1, b0 + q * 3 + e + 4, b0 + q * 3 + e + 3))

        for n in range(pairs + 1):
            u = 0.2 + 0.8 * n / pairs
            k = min(N - 1, int(u * N))
            p = pts[k] + (pts[k + 1] - pts[k]) * (u * N - k)
            size = (0.088 - 0.04 * u) * (tall / 0.4) ** 0.5 * rng.uniform(0.85, 1.15)
            turn = a0 + n * 1.571 + rng.uniform(-0.35, 0.35)      # each pair at right angles to the last
            if n == pairs:                                        # at the tip, two small leaves still closed together
                for da in (0.0, math.pi):
                    leaf(p, Vector((0.25 * math.cos(turn + da), 0.25 * math.sin(turn + da), 1.0)).normalized(), size * 0.9)
                continue
            for da in (0.0, math.pi):
                leaf(p, Vector((math.cos(turn + da), math.sin(turn + da), rng.uniform(0.45, 0.95))).normalized(), size)
        leaves = L.mesh_object("ShootLeaves", [tuple(v) for v in lv], lf)
        leaves.location = at
        sub = leaves.modifiers.new("Subsurf", "SUBSURF")
        sub.levels = sub.render_levels = 1
        assign(leaves, leaf_mat)
    return tip


def highway(L, mats, rng, x_road, y_from, y_to):
    """A way made straight through the wilderness (Isaiah 40:3): a track of beaten earth
    running dead ahead over the rises to the skyline, the stones cleared off it to either side."""
    dust = principled("RoadDust", (0.4, 0.34, 0.25), roughness=0.95, specular=0.1)
    nt = dust.node_tree
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Object"], sep.inputs["Vector"])
    edge = nt.nodes.new("ShaderNodeMath")                      # how far from the middle, 0..1
    edge.operation = "ABSOLUTE"
    nt.links.new(sep.outputs["X"], edge.inputs[0])
    ragged = nt.nodes.new("ShaderNodeTexNoise")
    ragged.inputs["Scale"].default_value = 1.6
    ragged.inputs["Detail"].default_value = 4.0
    nt.links.new(tc.outputs["Object"], ragged.inputs["Vector"])
    add = nt.nodes.new("ShaderNodeMath")
    add.operation = "MULTIPLY_ADD"                             # edge + (noise - 0.5) * 0.7
    nt.links.new(ragged.outputs["Fac"], add.inputs[0])
    add.inputs[1].default_value = 0.7
    nt.links.new(edge.outputs[0], add.inputs[2])
    fade = nt.nodes.new("ShaderNodeMapRange")
    fade.interpolation_type = "SMOOTHSTEP"
    fade.inputs["From Min"].default_value = 0.8
    fade.inputs["From Max"].default_value = 1.85
    fade.inputs["To Min"].default_value = 1.0
    fade.inputs["To Max"].default_value = 0.0
    nt.links.new(add.outputs[0], fade.inputs["Value"])
    nt.links.new(fade.outputs["Result"], bsdf(dust).inputs["Alpha"])
    grit = nt.nodes.new("ShaderNodeTexNoise")
    grit.inputs["Scale"].default_value = 9.0
    grit.inputs["Detail"].default_value = 6.0
    nt.links.new(tc.outputs["Object"], grit.inputs["Vector"])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = (0.25, 0.2, 0.145, 1)      # a little paler than the land, no more
    ramp.color_ramp.elements[1].color = (0.39, 0.33, 0.24, 1)
    nt.links.new(grit.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf(dust).inputs["Base Color"])
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.4
    bump.inputs["Distance"].default_value = 0.01
    nt.links.new(grit.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf(dust).inputs["Normal"])

    HALF, ACROSS = 1.9, 12
    rows = int((y_to - y_from) / 0.5)
    verts, faces = [], []
    for j in range(rows + 1):
        y = y_from + (y_to - y_from) * j / rows
        for i in range(ACROSS + 1):
            x = -HALF + 2 * HALF * i / ACROSS
            p = Vector((x_road + x, y, 0.0))                    # it lies on the ground as the ground really is, humps and all
            micro = 0.035 * noise.noise(p * 1.1) + 0.015 * noise.noise(p * 3.7) + 0.006 * noise.noise(p * 13.0)
            verts.append((x, y, wild_height(x_road + x, y) + 0.03 + micro + 0.012))
    for j in range(rows):
        for i in range(ACROSS):
            a = j * (ACROSS + 1) + i
            faces.append((a, a + 1, a + ACROSS + 2, a + ACROSS + 1))
    road = L.mesh_object("Highway", verts, faces)
    road.location = (WILD.x + x_road, WILD.y, WILD.z)
    assign(road, dust)
    for _ in range(170):                                       # the stones thrown off it lie along its edges
        y = y_from + (rng.random() ** 1.5) * 70.0
        side = rng.choice((-1, 1))
        x = x_road + side * (1.75 + abs(rng.gauss(0, 0.35)))
        size = rng.choice([0.05, 0.07, 0.07, 0.1, 0.13, 0.18])
        st = L.boulder(rng, mats["limestone" if rng.random() < 0.6 else "rock"], size)
        st.location = (WILD.x + x, WILD.y + y, WILD.z + wild_height(x, y) + size * 0.15)
        st.rotation_euler = (0, 0, rng.uniform(0, 6.283))


TEMPLE = Vector((-200.0, -300.0, 150.0))     # the Holy Place, for the day of Zechariah's lot


def holy_place(c):
    """Within the temple, before the veil (Luke 1:8-11; Exodus 30:1-6): a floor of cedar boards,
    the veil of blue and purple and scarlet hanging across the back, and before it the altar of
    incense, a cubit square and two cubits high, overlaid with gold, a horn at each corner and a
    moulding round its top, coals glowing on it. Returns everything made, and where the coals are."""
    import __main__ as L
    before = set(bpy.data.objects)
    x, y, z = TEMPLE
    rng = random.Random(9)
    floor = cube("TempleFloor", (9.0, 9.0, 0.2), (x, y, z - 0.1))
    assign(floor, wood("TempleCedar", dark=(0.07, 0.03, 0.015), light=(0.24, 0.11, 0.05), grain=1.6, vary=0.25))
    for sx in (-1, 1):                                       # the side walls: cedar, lost in the dark
        assign(cube("TempleWall", (0.3, 9.0, 6.0), (x + sx * 3.4, y, z + 3.0)), bpy.data.materials["TempleCedar"])
    assign(cube("TempleRoof", (9.0, 9.0, 0.3), (x, y, z + 6.1)), bpy.data.materials["TempleCedar"])

    # The veil: heavy cloth hanging in deep folds from its rod to the floor.
    veil = principled("Veil", (0.05, 0.03, 0.14), roughness=0.85, sheen=0.5)
    nt = veil.node_tree
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Generated"], sep.inputs["Vector"])
    bands = nt.nodes.new("ShaderNodeValToRGB")               # blue, purple and scarlet, worked in broad bands up its height
    stops = ((0.0, (0.035, 0.05, 0.2)), (0.3, (0.035, 0.05, 0.2)), (0.36, (0.13, 0.03, 0.17)), (0.62, (0.13, 0.03, 0.17)),
             (0.68, (0.3, 0.025, 0.03)), (0.84, (0.3, 0.025, 0.03)), (0.9, (0.035, 0.05, 0.2)))
    bands.color_ramp.elements[0].position, bands.color_ramp.elements[0].color = stops[0][0], (*stops[0][1], 1)
    bands.color_ramp.elements[1].position, bands.color_ramp.elements[1].color = stops[-1][0], (*stops[-1][1], 1)
    for pos, col in stops[1:-1]:
        e = bands.color_ramp.elements.new(pos)
        e.color = (*col, 1)
    nt.links.new(sep.outputs["Z"], bands.inputs["Fac"])
    thread = nt.nodes.new("ShaderNodeTexNoise")              # and the weave itself
    thread.inputs["Scale"].default_value = 420.0
    thread.inputs["Detail"].default_value = 4.0
    nt.links.new(tc.outputs["Object"], thread.inputs["Vector"])
    mix = nt.nodes.new("ShaderNodeMixRGB")
    mix.blend_type = "MULTIPLY"
    mix.inputs["Fac"].default_value = 0.5
    nt.links.new(bands.outputs["Color"], mix.inputs["Color1"])
    nt.links.new(thread.outputs["Fac"], mix.inputs["Color2"])
    nt.links.new(mix.outputs["Color"], bsdf(veil).inputs["Base Color"])
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.4
    bump.inputs["Distance"].default_value = 0.002
    nt.links.new(thread.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf(veil).inputs["Normal"])
    NU, NV, WIDE, TALL = 260, 60, 6.6, 5.6
    verts, faces = [], []
    for j in range(NV + 1):
        v = j / NV
        for i in range(NU + 1):
            u = i / NU
            fold = 0.11 * math.sin(u * 62.0 + 1.4 * math.sin(u * 9.0)) * (0.35 + 0.65 * v) + 0.04 * math.sin(u * 151.0) * v
            sway = 0.03 * noise.noise(Vector((u * 5.0, v * 2.0, 3.0)))
            verts.append((-WIDE / 2 + WIDE * u, fold + sway, TALL * (1 - v)))
    for j in range(NV):
        for i in range(NU):
            a = j * (NU + 1) + i
            faces.append((a, a + 1, a + NU + 2, a + NU + 1))
    cloth = L.mesh_object("TempleVeil", verts, faces)
    cloth.location = (x, y + 2.6, z - 0.18)             # (its hem goes into the floor: seen edge-on it caught the light as a white line)
    assign(cloth, veil)

    # The altar of incense.
    gold_ = gold("AltarGold", roughness=0.3, tint=(1.0, 0.7, 0.26))
    add_bump(gold_, scale=40.0, strength=0.12, detail=5.0)     # beaten sheet over wood: never quite flat
    ax, ay = x - 0.25, y + 0.9
    SIDE, HIGH = 0.46, 0.92
    assign(cube("AltarBody", (SIDE, SIDE, HIGH), (ax, ay, z + HIGH / 2), bevel=0.008), gold_)
    assign(cube("AltarFoot", (SIDE + 0.06, SIDE + 0.06, 0.05), (ax, ay, z + 0.025), bevel=0.01), gold_)
    assign(cube("AltarCrown", (SIDE + 0.07, SIDE + 0.07, 0.045), (ax, ay, z + HIGH - 0.06), bevel=0.014), gold_)   # the moulding round it
    assign(cube("AltarTop", (SIDE + 0.02, SIDE + 0.02, 0.03), (ax, ay, z + HIGH + 0.005), bevel=0.008), gold_)
    for sx in (-1, 1):
        for sy in (-1, 1):                                   # its four horns, of one piece with it
            horn = L.lathe("AltarHorn", [(0.0, 0.0), (0.038, 0.0), (0.034, 0.03), (0.024, 0.06), (0.011, 0.085), (0.0, 0.095)], segments=20, subsurf=2)
            horn.location = (ax + sx * (SIDE / 2 - 0.035), ay + sy * (SIDE / 2 - 0.035), z + HIGH + 0.018)
            assign(horn, gold_)
        for k in (0,):                                       # a ring under the moulding on either side, for the poles that carry it
            ring = curve_tube("AltarRing", [(ax + sx * (SIDE / 2 + 0.012), ay + 0.03 * math.cos(a), z + HIGH - 0.13 + 0.03 * math.sin(a)) for a in [2 * math.pi * i / 16 for i in range(16)]], 0.006, resolution=6, closed=True)
            ring.data.materials.append(gold_)
    # The fire-pan's coals and the incense laid on them: a low heap, glowing through its ash.
    ember = principled("AltarEmber", (0.04, 0.02, 0.015), roughness=0.9, emission=(1.0, 0.3, 0.05), emission_strength=1.0)
    nt = ember.node_tree
    tc = nt.nodes.new("ShaderNodeTexCoord")
    heat = nt.nodes.new("ShaderNodeTexNoise")
    heat.inputs["Scale"].default_value = 60.0
    heat.inputs["Detail"].default_value = 4.0
    nt.links.new(tc.outputs["Object"], heat.inputs["Vector"])
    glow = nt.nodes.new("ShaderNodeMapRange")
    glow.inputs["From Min"].default_value = 0.42
    glow.inputs["From Max"].default_value = 0.7
    glow.inputs["To Min"].default_value = 0.0
    glow.inputs["To Max"].default_value = 8.0
    nt.links.new(heat.outputs["Fac"], glow.inputs["Value"])
    nt.links.new(glow.outputs["Result"], bsdf(ember).inputs["Emission Strength"])
    for _ in range(46):
        a, r = rng.uniform(0, 6.283), 0.13 * rng.random() ** 0.6
        lump = L.boulder(rng, ember, rng.uniform(0.012, 0.024))
        lump.location = (ax + r * math.cos(a), ay + r * math.sin(a), z + HIGH + 0.03 + 0.03 * (1 - r / 0.13))
    coals = (ax, ay, z + HIGH + 0.07)
    warm = point_light("AltarGlow", (ax, ay, z + HIGH + 0.25), 45, (1.0, 0.42, 0.13), radius=0.12)
    return {"made": L.new_objects(before), "coals": coals, "altar": (ax, ay, z)}


def wilderness(c):
    """Open country far from the village: its own rolling ground with stones and dry grass, an
    old olive or two, and the things set out in it for the days before Bethlehem (a tent of the
    patriarchs). Returns {"ground": [...], "tent": [...], "lamp": the tent's lamp light}."""
    import __main__ as L                                   # art/countdown.py, whose builders these are
    mats = c["mats"]
    rng = random.Random(77)
    made = {}
    before = set(bpy.data.objects)

    def patch(name, half, n, lift, micro):
        verts, faces = [], []
        for j in range(n + 1):
            y = -half + 2 * half * j / n
            for i in range(n + 1):
                x = -half + 2 * half * i / n
                p = Vector((x, y, 0.0))
                m = (0.035 * noise.noise(p * 1.1) + 0.015 * noise.noise(p * 3.7) + 0.006 * noise.noise(p * 13.0)) if micro else 0.0
                verts.append((WILD.x + x, WILD.y + y, WILD.z + wild_height(x, y) + lift + m))
        for j in range(n):
            for i in range(n):
                a = j * (n + 1) + i
                faces.append((a, a + 1, a + n + 2, a + n + 1))
        o = L.mesh_object(name, verts, faces)
        assign(o, bpy.data.materials["Ground"])
        return o

    patch("WildLand", 340.0, 240, 0.0, False)
    patch("WildNear", 14.0, 520, 0.03, True)
    for _ in range(90):
        a, r = rng.uniform(0, 6.283), 2.0 + 22.0 * rng.random() ** 0.7
        x, y = r * math.cos(a), r * math.sin(a)
        size = rng.choice([0.04, 0.06, 0.06, 0.09, 0.12, 0.2, 0.32])
        st = L.boulder(rng, mats["limestone" if rng.random() < 0.6 else "rock"], size)
        if math.hypot(x + 9.3, y + 5.6) < 3.2:             # (clear ground where the serpent goes)
            x, y = x - 9.0, y - 7.0
        if abs(x - 6.0) < 1.6:                             # (and off the road)
            x += 2.4 if x > 6.0 else -2.4
        st.location = (WILD.x + x, WILD.y + y, WILD.z + wild_height(x, y) + size * 0.12)
        st.rotation_euler = (0, 0, rng.uniform(0, 6.283))
    tuft_obj = c["sphere"]("WildTuft", 0.16, (0, 0, -0.1), scale=(1, 1, 0.5), segments=8)
    assign(tuft_obj, mats["earth"])
    L.strands(tuft_obj, mats["dry_grass"], 260, 0.22, children=5, thickness=0.0028, random_dir=0.28)
    tuft = L.into_collection([tuft_obj], "WildTuft")
    for _ in range(260):
        a, r = rng.uniform(0, 6.283), 1.5 + 30.0 * rng.random() ** 0.8
        x, y = r * math.cos(a), r * math.sin(a)
        if (abs(x) < 3.6 and -3.0 < y - 4.0 < 2.2) or math.hypot(x + 9.6, y + 4.2) < 2.6 or math.hypot(x - 11.0, y + 8.0) < 0.9 or abs(x - 6.0) < 1.7:   # none inside the tent, nor where the serpent goes
            continue
        L.instance(tuft, (WILD.x + x, WILD.y + y, WILD.z + wild_height(x, y) + 0.02), rng.uniform(0, 6.28), rng.uniform(0.5, 1.4))
    for x, y, size in ((-16.0, 19.0, 1.3), (19.0, 26.0, 1.0)):
        tree = L.group(L.olive(rng, mats, size), (WILD.x + x, WILD.y + y, WILD.z + wild_height(x, y)), rng.uniform(0, 360))
    made["ground"] = L.new_objects(before)

    before = set(bpy.data.objects)
    tx, ty = 0.0, 4.0
    made["lamp"] = tent(c, L, (WILD.x + tx, WILD.y + ty, WILD.z + wild_height(tx, ty) + 0.04))
    for x, y, yaw, lamb in ((4.9, 2.7, 120, False), (6.2, 3.7, 75, False), (5.5, 1.6, 100, True), (7.3, 2.4, 60, False)):
        ewe = animals.sheep(rng, lying=True, lamb=lamb)      # his flock, lying down for the night
        ewe.location = (WILD.x + x, WILD.y + y, WILD.z + wild_height(x, y) + 0.035)
        ewe.rotation_euler = (0, 0, deg(yaw))
    made["tent"] = L.new_objects(before)

    # The ground outside the garden: thorns, stones, and the serpent.
    before = set(bpy.data.objects)
    dry = L.varied("ThornWood", (0.05, 0.04, 0.03), (0.2, 0.16, 0.11), roughness=0.9, bump=0.6, bump_scale=60.0, tex_scale=20.0)
    for x, y, size in ((-10.25, -5.55, 1.0), (-8.45, -5.2, 1.15), (-11.4, -3.6, 1.3), (-8.3, -2.6, 0.9), (-12.6, -0.5, 1.4),
                       (-9.1, 0.8, 1.2), (-12.0, 3.5, 1.3), (-7.2, -4.0, 0.8), (-14.6, 2.0, 1.1), (-10.6, 6.5, 1.4)):
        bramble(L, rng, dry, (WILD.x + x, WILD.y + y, WILD.z + wild_height(x, y) + 0.03), size)
    sx, sy = -9.75, -3.9
    serpent(L, c["sphere"], (WILD.x + sx, WILD.y + sy), deg(8),
            lambda x, y: WILD.z + wild_height(x - WILD.x, y - WILD.y) + 0.03 + 0.035 * noise.noise(Vector((x - WILD.x, y - WILD.y, 0.0)) * 1.1)
            + 0.015 * noise.noise(Vector((x - WILD.x, y - WILD.y, 0.0)) * 3.7) + 0.006 * noise.noise(Vector((x - WILD.x, y - WILD.y, 0.0)) * 13.0))
    made["thorns"] = L.new_objects(before)

    before = set(bpy.data.objects)
    px, py = 11.0, -8.0
    made["shoot_tip"] = stump(L, mats, (WILD.x + px, WILD.y + py, WILD.z + wild_height(px, py) + 0.03))
    made["stump"] = L.new_objects(before)

    before = set(bpy.data.objects)
    highway(L, mats, random.Random(40), 6.0, -22.0, 320.0)
    made["road"] = L.new_objects(before)
    return made


# ---------------------------------------------------------------------------
# The twenty-five moments
# ---------------------------------------------------------------------------

def shoot(c):
    """`c` is what countdown.land() built: scene, mats, cast (the Nativity's people), extra (the
    calendar's own), actors (everything that comes and goes), stages, stand(), ground(), show(),
    crib, fold, family (Mary and Joseph in the shelter), fire (where the shepherds watch)."""
    show, facing, sphere, OUT, FIRE, TOWN = c["show"], c["facing"], c["sphere"], c["out"], c["fire"], c["town"]
    s, cast, extra, ground = c["scene"], c["cast"], c["extra"], c["ground"]
    fx, fy = FIRE.x, FIRE.y
    town = Vector((TOWN.x, TOWN.y, ground(TOWN.x, TOWN.y) + 5.0))
    st = street(c, ground)
    rm = room(c)
    wild = wilderness(c)
    temple = holy_place(c)
    donkey = pack_donkey(c)
    everyone = dict(cast)
    everyone.update(extra)
    everyone["Donkey"] = donkey
    props = {"notice": st["notice"], "scroll": rm["scroll"], "census": rm["census"], "john": rm["john"], "tent": wild["tent"], "thorns": wild["thorns"], "stump": wild["stump"], "road": wild["road"], "temple": temple["made"]}
    hidden_first = list(c["actors"]) + list(extra.values()) + [donkey]
    temp = []

    def underfoot(x, y):
        """The ground as it is really modelled: close to the shelter it has small humps and
        hollows of its own (countdown.near_ground) that the broad height leaves out."""
        h = ground(x, y)
        x0, x1, y0, y1 = c["near"]
        if x0 < x < x1 and y0 < y < y1:
            p = Vector((x, y, 0.0))
            h += 0.02 + 0.05 * noise.noise(p * 0.9 + Vector((3, 0, 0))) + 0.022 * noise.noise(p * 3.1) + 0.008 * noise.noise(p * 11.0)
        return h

    def put(name, x, y, yaw, lift=-0.012, z=None):
        o = everyone[name]
        o.location = (x, y, (underfoot(x, y) if z is None else z) + (lift if z is None else 0.004))
        o.rotation_euler = (0, 0, yaw)                     # radians, as facing() gives
        return o

    def to(x, y, tx, ty):
        return facing(x, y, tx, ty)

    def light(kind, *args, **kw):
        o = (point_light if kind == "point" else area_light)(*args, **kw)
        temp.append(o)
        return o

    def held_lamp(owner, at, energy=30):
        """A small lamp in someone's hand: the flame and its light, placed in the owner's own frame."""
        flame = sphere("HeldFlame", 0.022, at, scale=(0.8, 0.8, 1.9), segments=10)
        assign(flame, c["mats"]["flame"])
        flame.visible_shadow = False
        glow = point_light("HeldLight", (at[0], at[1] - 0.05, at[2] + 0.03), energy, (1.0, 0.58, 0.22), radius=0.02)
        for o in (flame, glow):
            o.parent = owner
            temp.append(o)
        return glow

    def stage(name):
        return c["stages"][name]()

    # Each returns: cam (position, target, lens), who is seen, and optionally exposure, sky
    # (what art/post.py paints: star=(world point, size), glory=(world point, size), dawn), and
    # stir (what changes for the second picture).
    def day1():       # The people that walked in darkness have seen a great light
        return dict(cam=((6.0, -30.0, 3.2), (-30.0, 80.0, 12.0), 30), who=[], exposure=-0.3,
                    sky=dict(star=((-46.0, 118.0, 34.0), 0.5)), hide_family=True)

    def day2():       # The promise, written long before
        l = light("point", "Read", (ROOM.x - 0.9, ROOM.y + 0.2, ROOM.z + 1.6), 9, (1.0, 0.7, 0.42), radius=0.4)
        return dict(cam=((ROOM.x - 0.52, ROOM.y + 0.42, ROOM.z + 0.86), (ROOM.x + 0.0, ROOM.y + 1.2, ROOM.z + 0.56), 50), who=[], props=["scroll"], exposure=0.6, room=True,
                    stir=lambda: setattr(l.data, "energy", 14))

    def day3():       # Bethlehem, little among the thousands of Judah
        return dict(cam=((-14.0, 26.0, 5.0), tuple(town), 70), who=[], exposure=0.5, sky=dict(star=((town.x, town.y, town.z + 9), 0.35)))

    def day4():       # The angel's word to Mary
        # The Nativity's own Mary, on her knees on the rush mat, a hand at her heart, her face to
        # the light: it comes down into the dark room from above, a shaft of it, and falls on her.
        mx, my = ROOM.x + 1.05, ROOM.y + 0.05
        m = put("MaryPraise", mx, my, deg(-100), z=ROOM.z + 0.016)
        src = (ROOM.x - 2.4, ROOM.y + 0.9, ROOM.z + 3.0)
        data = bpy.data.lights.new("AngelLight", "SPOT")
        data.energy, data.color, data.spot_size, data.spot_blend, data.shadow_soft_size = 2600, (1.0, 0.93, 0.78), deg(26), 0.5, 0.05
        l = bpy.data.objects.new("AngelLight", data)
        bpy.context.collection.objects.link(l)
        l.location = src
        look_at(l, (mx - 0.1, my, ROOM.z + 0.8))
        haze = cube("Haze", (6.6, 6.8, 3.2), (ROOM.x, ROOM.y - 0.9, ROOM.z + 1.65))        # the air the light is seen in
        fog = bpy.data.materials.new("Haze")
        nt = fog.node_tree
        for node in list(nt.nodes):
            if node.type != "OUTPUT_MATERIAL":
                nt.nodes.remove(node)
        vol = nt.nodes.new("ShaderNodeVolumeScatter")
        vol.inputs["Density"].default_value = 0.11
        vol.inputs["Anisotropy"].default_value = 0.35
        nt.links.new(vol.outputs[0], next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL").inputs["Volume"])
        assign(haze, fog)
        temp.extend([l, haze])
        return dict(cam=((ROOM.x - 0.95, ROOM.y - 2.75, ROOM.z + 0.72), (ROOM.x + 0.55, ROOM.y + 0.3, ROOM.z + 0.9), 42), who=[m], exposure=-0.3,
                    room=True, sky=dict(shine=(src, 1.2)), stir=lambda: setattr(data, "energy", 3300))

    def day5():       # The decree, posted where everyone must read it
        # From a little way down the lane: the decree on the wall, two of the village reading it
        # in profile, and beyond them the door and the lamp in its niche.
        d = st["door"]
        n = (d.x - 1.2, d.y)
        a = put("Villager", d.x - 1.05, d.y - 1.2, to(d.x - 1.05, d.y - 1.2, *n))
        w = put("VillagerWoman", d.x - 0.2, d.y - 1.75, to(d.x - 0.2, d.y - 1.75, *n))
        light("area", "Moon", (d.x - 7.0, d.y - 8.0, d.z + 7.0), (d.x - 0.6, d.y - 1.0, d.z + 1.2), 700, 5.0, (0.6, 0.72, 1.0))
        light("point", "LampOnFaces", (d.x - 1.5, d.y - 0.45, d.z + 1.8), 22, (1.0, 0.6, 0.28), radius=0.1)
        return dict(cam=((d.x - 4.9, d.y - 2.5, d.z + 1.5), (d.x - 0.5, d.y - 0.9, d.z + 1.3), 42), who=[a, w], props=["notice"], exposure=0.6, street=True, windows=0.012,
                    stir=lambda: setattr(st["lamp"].data, "energy", 190))

    def day6():       # Every name written down
        l = light("point", "Read", (ROOM.x - 0.9, ROOM.y + 0.2, ROOM.z + 1.6), 9, (1.0, 0.7, 0.42), radius=0.4)
        return dict(cam=((ROOM.x - 0.2, ROOM.y + 0.3, ROOM.z + 0.92), (ROOM.x - 0.06, ROOM.y + 1.14, ROOM.z + 0.55), 36), who=[], props=["census"], exposure=0.6, room=True,
                    stir=lambda: setattr(l.data, "energy", 14))

    def day7():       # Every one into his own city: the roads are full
        # Seen from behind, going up the lane to the village as the sky lightens ahead of them.
        tx, ty = STREET.x + 3.0, STREET.y - 6.0
        spots = (("ShepherdWalk", -13.0, 10.2), ("Villager", -14.6, 11.6), ("VillagerWoman", -15.6, 11.0), ("YouthWalk", -12.2, 12.6))
        who = [put(name, x, y, to(x, y, tx, ty)) for name, x, y in spots]
        return dict(cam=((-9.4, 5.6, 1.7), (-16.5, 14.0, 1.45), 38), who=who, exposure=0.8, sky=dict(dawn=True), street=True, windows=0.012,
                    extra_light=("area", "FirstLight", (-24.0, 20.0, 3.2), (-13.5, 11.0, 1.4), 2600, 6.0, (1.0, 0.74, 0.5)))

    def day8():       # Joseph also went up from Galilee, out of the city of Nazareth
        # From the doorway they have left: their backs, the donkey between them, the open road and first light.
        d = st["door"]
        hx, hy = d.x + 2.5, d.y - 30.0
        j = put("JosephWalk", d.x + 1.0, d.y - 5.4, to(d.x + 1.0, d.y - 5.4, hx, hy))
        m = put("MaryWalk", d.x - 0.9, d.y - 5.0, to(d.x - 0.9, d.y - 5.0, hx, hy))
        k = put("Donkey", d.x + 0.1, d.y - 6.3, to(d.x + 0.1, d.y - 6.3, hx, hy) - math.pi / 2)
        return dict(cam=((d.x - 0.6, d.y - 0.9, d.z + 1.62), (d.x + 0.3, d.y - 7.5, d.z + 1.1), 40), who=[j, m, k], exposure=0.8, sky=dict(dawn=True), street=True, windows=0.012,
                    extra_light=("area", "FirstLight", (d.x + 4.0, d.y - 16.0, d.z + 2.6), (d.x, d.y - 5.5, d.z + 1.2), 2400, 5.0, (1.0, 0.76, 0.54)))

    def day9():       # The long road south, with Mary his espoused wife
        j = put("JosephWalk", -20.0, 30.0, to(-20, 30, -8, 26))
        m = put("MaryWalk", -21.4, 30.9, to(-21.4, 30.9, -8, 27))
        k = put("Donkey", -22.9, 30.4, to(-22.9, 30.4, -8, 26) - math.pi / 2)
        return dict(cam=((-12.0, 17.0, 2.0), (-21.0, 30.5, 1.6), 55), who=[j, m, k], exposure=0.9,
                    extra_light=("area", "Moon", (-10.0, 20.0, 9.0), (-21.0, 30.5, 1.0), 5200, 6.0, (0.72, 0.8, 1.0)))

    def day10():      # Bethlehem at last, its lamps lit
        j = put("JosephWalk", -22.0, 44.0, to(-22, 44, TOWN.x, TOWN.y))
        m = put("MaryWalk", -23.2, 43.4, to(-23.2, 43.4, TOWN.x, TOWN.y))
        k = put("Donkey", -21.0, 42.2, to(-21.0, 42.2, TOWN.x, TOWN.y) - math.pi / 2)
        g = ground(-22.0, 44.0)
        return dict(cam=((-19.0, 36.4, g + 2.0), (-24.6, 53.0, g + 1.7), 38), who=[j, m, k], exposure=0.7, sky=dict(star=((town.x, town.y, town.z + 26), 0.35)),
                    extra_light=("area", "Moon", (-14.0, 34.0, g + 8.0), (-22.0, 43.5, g + 1.0), 3600, 5.0, (0.72, 0.8, 1.0)))

    def day11():      # No room for them in the inn
        d = st["door"]
        i = put("Innkeeper", d.x + 0.05, d.y - 0.45, deg(-18))
        j = put("JosephWalk", d.x - 0.9, d.y - 2.3, to(d.x - 0.9, d.y - 2.3, d.x, d.y))
        m = put("MaryWalk", d.x - 1.9, d.y - 3.0, to(d.x - 1.9, d.y - 3.0, d.x, d.y))
        f = light("area", "Fill", (d.x + 3.0, d.y - 6.0, d.z + 2.6), (d.x - 0.8, d.y - 1.8, d.z + 1.2), 300, 3.0, (0.7, 0.78, 1.0))
        return dict(cam=((d.x + 3.6, d.y - 5.6, d.z + 1.5), (d.x - 0.9, d.y - 1.5, d.z + 1.25), 45), who=[i, j, m], exposure=0.15, street=True, windows=0.012,
                    stir=lambda: setattr(st["lamp"].data, "energy", 190))

    def day12():      # Shepherds abiding in the field, keeping watch over their flock by night
        return dict(cam=((fx + 6.5, fy - 7.5, 2.3 + ground(fx + 6.5, fy - 7.5)), (fx, fy + 0.3, ground(fx, fy) + 1.4), 45), who=stage("shepherds-field"), exposure=0.6,
                    extra_light=("point", "FireGlow", (fx, fy, ground(fx, fy) + 1.5), 300, (1.0, 0.5, 0.2), 0.5), stir_light=1.35)

    def angel_field(cam, lens, energy, glory_size):
        g = ground(fx, fy)
        L = (fx - 10.0, fy - 1.5, g + 8.5)                 # where the angel stands in the air
        a = put("ShepherdAfraid", fx - 1.5, fy - 0.3, to(fx - 1.5, fy - 0.3, L[0], L[1]))
        b = put("YouthAfraid", fx + 0.4, fy + 1.2, to(fx + 0.4, fy + 1.2, L[0], L[1]))
        e = put("Elder", fx + 1.8, fy + 0.2, to(fx + 1.8, fy + 0.2, L[0], L[1]))
        l = light("area", "Glory", L, (fx, fy, g + 1.0), energy, 4.0, (1.0, 0.94, 0.8))
        return dict(cam=(cam, (fx - 2.2, fy + 0.6, g + 2.3), lens), who=[a, b, e], exposure=0.3,
                    sky=dict(glory=(L, glory_size)), stir=lambda: setattr(l.data, "energy", energy * 1.3))

    def day13():      # The angel of the Lord came upon them
        return angel_field((fx + 7.5, fy + 5.5, ground(fx + 7.5, fy + 5.5) + 1.2), 36, 7000, 0.7)

    def day14():      # Fear not
        g = ground(fx, fy)
        a = put("YouthAfraid", fx + 0.5, fy + 1.3, to(fx + 0.5, fy + 1.3, fx - 6, fy + 14))
        b = put("ShepherdAfraid", fx - 1.2, fy + 0.5, to(fx - 1.2, fy + 0.5, fx - 6, fy + 14))
        l = light("area", "Glory", (fx - 7.0, fy + 13.0, g + 13.0), (fx, fy, g + 1.0), 7000, 6.0, (1.0, 0.94, 0.8))
        return dict(cam=((fx - 3.6, fy + 5.6, g + 1.15), (fx - 0.3, fy + 0.9, g + 1.5), 55), who=[a, b], exposure=0.3,
                    sky=dict(shine=((fx - 1.6, fy + 3.2, g + 3.6), 0.9)), stir=lambda: setattr(l.data, "energy", 9500))

    def day15():      # Good tidings of great joy: born this day in the city of David
        g = ground(fx, fy)
        a = put("ShepherdTelling", fx + 1.3, fy - 2.3, to(fx + 1.3, fy - 2.3, 0, 0))
        b = put("Youth", fx + 2.9, fy - 1.5, to(fx + 2.9, fy - 1.5, 0, 0))
        return dict(cam=((fx - 2.3, fy + 3.2, g + 1.75), (fx + 2.6, fy - 3.4, g + 1.9), 38), who=[a, b], exposure=0.8,
                    sky=dict(star=((0.0, 0.6, 12.0), 0.7)),
                    extra_light=("point", "FireGlow", (fx, fy, g + 1.5), 500, (1.0, 0.5, 0.2), 0.5), stir_light=1.3)

    def day16():      # The sign: a babe wrapped in swaddling clothes, lying in a manger
        return dict(cam=((-1.25, -2.3, 1.5), (0.1, 0.55, 0.72), 60), who=[], exposure=0.2, hide_family=True, stir_named=("MangerLight", 1.5))

    def day17():      # A multitude of the heavenly host
        g = ground(fx, fy)
        who = stage("shepherds-field")
        l = light("area", "Glory", (fx - 2.0, fy + 10.0, g + 18.0), (fx, fy, g + 1.0), 8000, 12.0, (1.0, 0.95, 0.82))
        return dict(cam=((fx + 3.0, fy - 8.0, ground(fx + 3, fy - 8) + 1.0), (fx - 0.6, fy + 3.0, g + 4.2), 28), who=who, exposure=0.3,
                    sky=dict(host=True, glory=((fx - 2.0, fy + 30.0, g + 30.0), 1.0)), stir=lambda: setattr(l.data, "energy", 11000))

    def day18():      # Glory to God in the highest, and on earth peace
        who = stage("shepherds-field")
        l = light("area", "Glory", (fx, fy + 6.0, 40.0), (fx, fy, 0.0), 120000, 30.0, (1.0, 0.95, 0.84))
        return dict(cam=((8.0, -26.0, 5.0), (-24.0, 46.0, 9.0), 28), who=who, exposure=0.3,
                    sky=dict(host=True, wide=True, glory=((fx, fy + 30.0, 42.0), 1.2)), stir=lambda: setattr(l.data, "energy", 150000))

    def day19():      # Let us now go even unto Bethlehem
        who = stage("shepherds-road")
        return dict(cam=((-4.2, 2.6, 1.5), (-9.0, 9.2, 1.15), 50), who=who, exposure=0.9,
                    extra_light=("area", "Moon", (-3.0, 3.0, 7.0), (-9.0, 9.0, 1.0), 1500, 5.0, (0.72, 0.8, 1.0)), stir_named=("RoadLampLight", 1.4))

    def day20():      # They found Mary, and Joseph, and the babe lying in a manger
        return dict(cam=((-0.7, -6.6, 1.45), (0.25, 0.45, 1.0), 40), who=stage("shepherds-manger"), exposure=0.2, stir_named=("MangerLight", 1.4))

    def day21():      # They made known abroad the saying
        d = st["door"]
        t = put("ShepherdTelling", d.x + 2.6, d.y - 2.4, to(d.x + 2.6, d.y - 2.4, d.x + 12.0, d.y - 9.0))
        a = put("Villager", d.x + 0.7, d.y - 2.2, to(d.x + 0.7, d.y - 2.2, d.x + 2.6, d.y - 2.4))
        w = put("VillagerWoman", d.x + 0.2, d.y - 3.3, to(d.x + 0.2, d.y - 3.3, d.x + 2.6, d.y - 2.4))
        f = light("area", "Fill", (d.x + 5.0, d.y - 8.0, d.z + 2.8), (d.x + 1.4, d.y - 2.6, d.z + 1.2), 500, 3.0, (0.7, 0.78, 1.0))
        return dict(cam=((d.x + 5.3, d.y - 7.4, d.z + 1.6), (d.x + 1.4, d.y - 2.3, d.z + 1.2), 45), who=[t, a, w], exposure=0.15, street=True, windows=0.012,
                    stir=lambda: setattr(st["lamp"].data, "energy", 190))

    def day22():      # All they that heard it wondered
        a = put("Villager", -6.4, -5.6, to(-6.4, -5.6, 0, 0.5))
        w = put("VillagerWoman", -5.0, -6.6, to(-5.0, -6.6, 0, 0.5))
        light("area", "Fill", (-12.0, -12.0, 3.0), (-5.7, -6.0, 1.2), 260, 3.0, (0.75, 0.82, 1.0))
        return dict(cam=((-10.6, -10.4, 1.75), (-1.2, 0.2, 1.45), 45), who=[a, w] + stage("shepherds-manger"), exposure=0.35,
                    sky=dict(star=((0.0, 0.6, 7.5), 0.7)), stir_named=("MangerLight", 1.4))

    def day23():      # Mary kept all these things, and pondered them in her heart
        return dict(cam=((-3.0, -1.9, 1.05), (-0.45, 0.7, 0.86), 70), who=[], exposure=0.15, stir_named=("MangerLight", 1.45))

    def day24():      # The shepherds returned, glorifying and praising God
        a = put("ShepherdPraising", -12.5, 16.0, to(-12.5, 16.0, fx, fy))
        b = put("YouthPraising", -10.2, 16.9, to(-10.2, 16.9, fx, fy))
        e = put("Elder", -15.2, 15.4, to(-15.2, 15.4, fx, fy))
        return dict(cam=((-17.2, 23.4, 1.3), (-12.4, 16.2, 1.6), 42), who=[a, b, e], exposure=0.6, sky=dict(dawn=True, bright=True),
                    extra_light=("area", "Dawn", (-30.0, 40.0, 6.0), (-12.0, 15.0, 1.4), 9000, 14.0, (1.0, 0.74, 0.52)))

    def day25():      # Unto us a child is born
        return dict(cam=((-0.6, -10.2, 1.4), (0.1, 0.6, 2.5), 36), who=stage("shepherds-manger"), exposure=0.25,
                    sky=dict(star=((0.0, 0.6, 5.4), 0.7)), stir_named=("MangerLight", 1.4))

    def wild_at(x, y, lift=0.0):
        return (WILD.x + x, WILD.y + y, WILD.z + wild_height(x, y) + lift)

    def promise():    # Genesis 3:15: thorns, the serpent, and the first light of a promise
        import __main__ as L
        temp.append(L.sun("DawnSun", (0.27, -0.95, -0.16), 2.4, (1.0, 0.6, 0.34), angle=3.0))     # low, from where the day is coming
        return dict(cam=(wild_at(-9.0, -7.0, 0.3), wild_at(-11.6, 3.0, 0.8), 30), who=[], props=["thorns"], wild=True, exposure=0.95,
                    sky=dict(dawn=True, bright=True, rise=0.2), hide_family=True)

    def child_foretold():   # Isaiah 9:6: the scroll's last column, "for a child is born to us", read close by lamplight
        l = light("point", "Read", (ROOM.x - 0.7, ROOM.y + 0.5, ROOM.z + 1.5), 7, (1.0, 0.7, 0.42), radius=0.4)
        return dict(cam=((ROOM.x - 0.4, ROOM.y + 0.83, ROOM.z + 0.8), (ROOM.x - 0.25, ROOM.y + 1.15, ROOM.z + 0.54), 58), who=[], props=["scroll"], exposure=0.6, room=True,
                    stir=lambda: setattr(l.data, "energy", 11))

    def shaft(src, at, energy, density=0.11, spread=26, air=None):
        """Light coming down into the dark room from above, seen in the air: where an angel speaks."""
        data = bpy.data.lights.new("AngelLight", "SPOT")
        data.energy, data.color, data.spot_size, data.spot_blend, data.shadow_soft_size = energy, (1.0, 0.93, 0.78), deg(spread), 0.5, 0.05
        l = bpy.data.objects.new("AngelLight", data)
        bpy.context.collection.objects.link(l)
        l.location = src
        look_at(l, at)
        haze = cube("Haze", *(air or ((6.6, 6.8, 3.2), (ROOM.x, ROOM.y - 0.9, ROOM.z + 1.65))))
        fog = bpy.data.materials.new("Haze")
        nt = fog.node_tree
        for node in list(nt.nodes):
            if node.type != "OUTPUT_MATERIAL":
                nt.nodes.remove(node)
        vol = nt.nodes.new("ShaderNodeVolumeScatter")
        vol.inputs["Density"].default_value = density
        vol.inputs["Anisotropy"].default_value = 0.35
        nt.links.new(vol.outputs[0], next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL").inputs["Volume"])
        assign(haze, fog)
        temp.extend([l, haze])
        return data

    def incense():    # Luke 1:8-13: the hour of incense, and an angel standing on the right side of the altar
        ax, ay, az = temple["altar"]
        cx, cy, cz = temple["coals"]
        # The smoke of the incense, going straight up in the still air and spreading under the roof.
        smoke = cube("Incense", (0.9, 0.9, 4.4), (cx, cy, cz + 2.2))
        m = bpy.data.materials.new("Incense")
        nt = m.node_tree
        for node in list(nt.nodes):
            if node.type != "OUTPUT_MATERIAL":
                nt.nodes.remove(node)
        tc = nt.nodes.new("ShaderNodeTexCoord")
        sep = nt.nodes.new("ShaderNodeSeparateXYZ")
        nt.links.new(tc.outputs["Object"], sep.inputs["Vector"])
        curl = nt.nodes.new("ShaderNodeTexNoise")
        curl.inputs["Scale"].default_value = 2.2
        curl.inputs["Detail"].default_value = 5.0
        curl.inputs["Distortion"].default_value = 1.6
        nt.links.new(tc.outputs["Object"], curl.inputs["Vector"])
        column = nt.nodes.new("ShaderNodeMath")              # thin at the coals, wider as it climbs: distance from its axis
        column.operation = "MULTIPLY"
        radial = nt.nodes.new("ShaderNodeVectorMath")
        radial.operation = "LENGTH"
        flat = nt.nodes.new("ShaderNodeCombineXYZ")
        for axis, centre in (("X", cx), ("Y", cy)):          # (the cube's own coordinates are the world's: measure from the column's axis)
            off = nt.nodes.new("ShaderNodeMath")
            off.operation = "SUBTRACT"
            off.inputs[1].default_value = centre
            nt.links.new(sep.outputs[axis], off.inputs[0])
            nt.links.new(off.outputs[0], flat.inputs[axis])
        nt.links.new(flat.outputs["Vector"], radial.inputs[0])
        width = nt.nodes.new("ShaderNodeMapRange")           # how wide the column is at this height
        width.inputs["From Min"].default_value = cz
        width.inputs["From Max"].default_value = cz + 4.4
        width.inputs["To Min"].default_value = 0.035
        width.inputs["To Max"].default_value = 0.34
        nt.links.new(sep.outputs["Z"], width.inputs["Value"])
        inside = nt.nodes.new("ShaderNodeMath")
        inside.operation = "DIVIDE"
        nt.links.new(radial.outputs["Value"], inside.inputs[0])
        nt.links.new(width.outputs["Result"], inside.inputs[1])
        fall = nt.nodes.new("ShaderNodeMapRange")
        fall.interpolation_type = "SMOOTHSTEP"
        fall.inputs["From Min"].default_value = 0.35
        fall.inputs["From Max"].default_value = 1.0
        fall.inputs["To Min"].default_value = 1.0
        fall.inputs["To Max"].default_value = 0.0
        nt.links.new(inside.outputs[0], fall.inputs["Value"])
        nt.links.new(fall.outputs["Result"], column.inputs[0])
        nt.links.new(curl.outputs["Fac"], column.inputs[1])
        dense = nt.nodes.new("ShaderNodeMath")
        dense.operation = "MULTIPLY"
        dense.inputs[1].default_value = 5.5
        nt.links.new(column.outputs[0], dense.inputs[0])
        vol = nt.nodes.new("ShaderNodeVolumeScatter")
        vol.inputs["Color"].default_value = (0.85, 0.86, 0.9, 1)
        nt.links.new(dense.outputs[0], vol.inputs["Density"])
        nt.links.new(vol.outputs[0], next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL").inputs["Volume"])
        assign(smoke, m)
        temp.append(smoke)
        # (The world's "right side" of an altar is its south, the worshipper facing west: here, to our right.)
        src = (ax + 2.6, ay - 0.6, az + 5.2)
        data = shaft(src, (ax + 0.75, ay - 0.1, az + 0.9), 5200, density=0.07, spread=22,
                     air=((6.4, 6.0, 5.8), (TEMPLE.x, TEMPLE.y - 0.3, TEMPLE.z + 2.95)))
        light("area", "VeilFill", (ax + 0.3, ay - 3.0, az + 3.4), (ax, ay + 1.7, az + 2.2), 20, 4.0, (1.0, 0.8, 0.6))     # so the veil's colours can be told in the dark
        return dict(cam=((ax + 0.55, ay - 3.9, az + 1.25), (ax + 0.35, ay, az + 1.2), 32), who=[], props=["temple"], exposure=0.1,
                    hide_family=True, stir=lambda: setattr(data, "energy", 6600))

    def handmaid():   # Luke 1:38: "let it be to me according to your word", and the angel departed from her
        mx, my = ROOM.x + 1.05, ROOM.y + 0.05
        m = put("MaryKneel", mx, my, deg(-100), z=ROOM.z + 0.016)
        src = (ROOM.x - 2.4, ROOM.y + 0.9, ROOM.z + 3.0)
        data = shaft(src, (mx - 0.1, my, ROOM.z + 0.8), 700, density=0.05, spread=34)       # the light is going; it lingers on her
        return dict(cam=((ROOM.x - 2.3, ROOM.y - 2.6, ROOM.z + 1.0), (ROOM.x + 0.3, ROOM.y + 0.4, ROOM.z + 0.75), 32), who=[m], exposure=0.1,
                    room=True, stir=lambda: setattr(data, "energy", 900))

    def carpenter():  # Matthew 1:20-24: the angel's word to Joseph by night
        jx, jy = ROOM.x + 1.05, ROOM.y + 0.05
        j = put("JosephHome", jx, jy, deg(-100), z=ROOM.z + 0.016)
        src = (ROOM.x - 2.4, ROOM.y + 0.9, ROOM.z + 3.0)
        data = shaft(src, (jx - 0.1, jy, ROOM.z + 1.3), 2600)
        # (His own figure for this: at home he has no staff, and seen this close the Nativity's
        # staff stands beside his hand, not in it.)
        return dict(cam=((ROOM.x - 0.95, ROOM.y - 2.75, ROOM.z + 0.95), (ROOM.x + 0.55, ROOM.y + 0.3, ROOM.z + 1.15), 42), who=[j], exposure=-0.3,
                    room=True, sky=dict(shine=(src, 1.2)), stir=lambda: setattr(data, "energy", 3300))

    def visitation(): # Luke 1:39-45: Mary comes to Elizabeth's door in the hill country
        d = st["door"]
        e = put("VillagerWoman", d.x + 0.1, d.y - 0.7, to(d.x + 0.1, d.y - 0.7, d.x - 1.3, d.y - 2.4))
        m = put("MaryWalk", d.x - 1.1, d.y - 2.2, to(d.x - 1.1, d.y - 2.2, d.x + 0.1, d.y - 0.7))
        light("area", "Fill", (d.x + 3.0, d.y - 6.0, d.z + 2.6), (d.x - 0.8, d.y - 1.8, d.z + 1.2), 300, 3.0, (0.7, 0.78, 1.0))
        return dict(cam=((d.x + 3.6, d.y - 5.6, d.z + 1.5), (d.x - 0.7, d.y - 1.5, d.z + 1.25), 45), who=[e, m], exposure=0.15, street=True, windows=0.012, no_notice=True,
                    stir=lambda: setattr(st["lamp"].data, "energy", 190))

    def magnificat(): # Luke 1:46-55: "My soul magnifies the Lord"
        # Mary small under a great sky: on her knees on a rise at first light, a hand at her
        # heart and a hand held out to the coming day, dark against it.
        import __main__ as L
        temp.append(L.sun("DawnSun", (-0.24, -0.95, -0.16), 2.4, (1.0, 0.64, 0.38), angle=2.0))
        cx, cy = -2.0, -15.0
        mx, my = cx - 0.85, cy + 6.0
        g = wild_at(mx, my)
        m = put("MaryPraise", g[0], g[1], to(g[0], g[1], g[0] + 10.0, g[1] + 1.5), z=g[2] + 0.02)
        light("area", "Fill", wild_at(cx + 1.5, cy + 1.0, 1.6), (g[0], g[1], g[2] + 0.8), 120, 2.5, (0.62, 0.72, 1.0))
        return dict(cam=(wild_at(cx, cy, 0.25), wild_at(cx + 0.6, cy + 20.0, 3.3), 35), who=[m], wild=True, exposure=0.6,
                    sky=dict(dawn=True, bright=True, rise=0.3, glory=(wild_at(cx + 80.0, cy + 320.0, 10.0), 0.34)))

    def wise_men():   # Matthew 2:9-11: they fell down and worshiped him, and opened their treasures
        return dict(cam=((-0.7, -6.6, 1.45), (0.25, 0.45, 1.0), 40), who=stage("magi-manger"), exposure=0.2, stir_named=("MangerLight", 1.4),
                    sky=dict(star=((0.0, 0.6, 7.5), 0.7)))

    def journey():    # Luke 2:1-5: Joseph went up from Galilee to Bethlehem, with Mary
        # Small on the long road under the stars: the two of them and the donkey, going away.
        far = wild_at(6.0, 60.0)
        places = (("JosephWalk", 5.25, 15.2, -0.03), ("Donkey", 6.05, 14.3, 0.045), ("MaryWalk", 6.85, 14.8, -0.03))
        who = []
        for name, px, py, lift in places:            # the walkers' feet stand a little above their own ground line
            g = wild_at(px, py)
            turn = -math.pi / 2 if name == "Donkey" else 0.0
            who.append(put(name, g[0], g[1], to(g[0], g[1], far[0], far[1]) + turn, z=g[2] + lift))
        return dict(cam=(wild_at(6.0, -6.0, 1.5), wild_at(6.0, 40.0, 3.3), 34), who=who, props=["road"], wild=True, exposure=1.0,
                    sky=dict(many=True), hide_family=False)

    def born():       # Luke 2:6-7: she gave birth to her firstborn son and laid him in a manger
        return dict(cam=((-4.7, -4.3, 1.4), (0.05, 0.5, 1.0), 50), who=[], exposure=0.2, stir_named=("MangerLight", 1.4))

    def shining():    # John 1:5: the light shines in the darkness, and the darkness has not overcome it
        return dict(cam=((-10.6, -10.4, 1.75), (-1.2, 0.2, 1.45), 45), who=[], exposure=0.05, stir_named=("MangerLight", 1.4))

    def flesh():      # John 1:14: the Word became flesh and dwelt among us
        return dict(cam=((-0.5, -6.3, 1.25), (0.1, 0.6, 1.1), 45), who=[], exposure=0.25, stir_named=("MangerLight", 1.4))

    def fullness():   # Galatians 4:4: when the fullness of time had come, God sent forth his Son
        import __main__ as L
        temp.append(L.sun("DawnSun", (0.35, -0.92, -0.16), 1.5, (1.0, 0.64, 0.4), angle=2.0))     # day breaking behind Bethlehem
        return dict(cam=((8.0, -26.0, 5.0), (-24.0, 46.0, 9.0), 28), who=[], exposure=0.7,
                    sky=dict(dawn=True, bright=True, rise=0.22, glory=((TOWN.x - 30.0, TOWN.y + 260.0, 12.0), 0.36)), stir_named=("MangerLight", 1.4))

    def named():      # Luke 1:63, 67-79: "John is his name", and Zechariah's tongue is loosed
        l = light("point", "Read", (ROOM.x - 0.7, ROOM.y + 0.4, ROOM.z + 1.5), 7, (1.0, 0.7, 0.42), radius=0.4)
        return dict(cam=((ROOM.x - 0.16, ROOM.y + 0.6, ROOM.z + 0.83), (ROOM.x + 0.13, ROOM.y + 1.14, ROOM.z + 0.55), 48), who=[], props=["john"], exposure=0.6, room=True,
                    stir=lambda: setattr(l.data, "energy", 11))

    def jesse():      # Isaiah 11:1: a shoot from the stump of Jesse
        import __main__ as L
        temp.append(L.sun("DawnSun", (-0.92, 0.32, -0.22), 2.2, (1.0, 0.62, 0.36), angle=2.0))     # low, from the left and behind: through the leaves
        tip = wild["shoot_tip"]
        aim = Vector((tip[0] + 0.12, tip[1] - 0.1, tip[2] - 0.17))
        pos = Vector(wild_at(9.9, -6.9, 0.0)[:2] + (tip[2] - 0.3,))
        light("area", "Fill", (pos.x - 0.5, pos.y + 0.3, pos.z + 0.5), tuple(aim - Vector((0, 0, 0.25))), 9, 1.6, (0.85, 0.86, 0.95))   # so the bark is not a black shape
        plan = dict(cam=(tuple(pos), tuple(aim), 40), who=[], props=["stump"], wild=True, exposure=0.7,
                    sky=dict(dawn=True, bright=True, rise=0.22), hide_family=True, focus=((Vector(tip) - Vector((0, 0, 0.2)) - pos).length, 4.0))
        return plan

    def the_way():    # Isaiah 40:3: in the wilderness prepare the way of the LORD
        import __main__ as L
        temp.append(L.sun("DawnSun", (-0.32, -0.93, -0.17), 2.2, (1.0, 0.62, 0.36), angle=2.0))     # low, from ahead and a little to the right
        return dict(cam=(wild_at(6.0, -13.2, 1.35), wild_at(6.0, 40.0, 2.4), 30), who=[], props=["road"], wild=True, exposure=0.8,
                    sky=dict(dawn=True, bright=True, rise=0.3, glory=(wild_at(6.0, 330.0, 6.0), 0.3)), hide_family=True)   # the light is coming where the way leads

    def abram():      # Genesis 12:1-3: a tent in open country, and a sky of stars past counting
        g = wild_at(-3.5, -2.0)
        e = put("Elder", g[0], g[1], to(g[0], g[1], WILD.x - 40.0, WILD.y + 200.0), z=g[2] + 0.03)
        return dict(cam=(wild_at(1.6, -8.5, 0.75), wild_at(-0.6, 4.0, 3.3), 26), who=[e], props=["tent"], wild=True, exposure=0.9,
                    sky=dict(many=True), hide_family=True)

    # The calendar's 25 days follow the owner's reading plan of 2026-12-01 (countdown.js,
    # ChristmasCountdown.READINGS). The plans above keep the names they were first built under;
    # this says which of them is each day's picture. None: that day's scene is still to be made
    # (the page shows its words alone, NO_PICTURE_YET in countdown.js). Plans not listed here
    # (the decree, the census, the roads, the inn) belong to no day now and are kept as sets.
    days = [None,
            promise,  # 1  Genesis 3:15     thorns, the serpent, first light
            abram,    # 2  Genesis 12:1-3   Abram's tent under the stars
            day2,     # 3  Isaiah 7:14      the scroll of Isaiah by lamplight
            day1,     # 4  Isaiah 9:2       the Star over the dark land
            child_foretold,  # 5  Isaiah 9:6-7  the scroll's last column, close
            jesse,    # 6  Isaiah 11:1-5    the stump and its shoot
            day3,     # 7  Micah 5:2-5      little Bethlehem
            the_way,  # 8  Isaiah 40:3-5    a straight way through the wilderness
            incense,  # 9  Luke 1:5-17      the altar of incense and the angel's light
            day4,     # 10 Luke 1:26-33     Gabriel visits Mary
            handmaid, # 11 Luke 1:34-38     Mary, as the light departs
            visitation,  # 12 Luke 1:39-45  Mary at Elizabeth's door
            magnificat,  # 13 Luke 1:46-55  Mary at first light
            carpenter,   # 14 Matthew 1:18-25 Joseph and the angel's light
            named,    # 15 Luke 1:67-79     the tablet: "John is his name"
            journey,  # 16 Luke 2:1-5       small on the long road under the stars
            born,     # 17 Luke 2:6-7       the family at the manger
            day13,    # 18 Luke 2:8-12      the glory of the Lord over the shepherds
            day18,    # 19 Luke 2:13-14     the heavenly host
            day20,    # 20 Luke 2:15-20     the shepherds at the manger
            wise_men, # 21 Matthew 2:1-12   the Magi at the manger
            shining,  # 22 John 1:1-5       the lit shelter in the dark
            flesh,    # 23 John 1:9-14      mother and child, close
            fullness, # 24 Galatians 4:4-7  day breaking over Bethlehem
            day25]    # 25 John 3:16-17     the Nativity under the Star
    wanted = os.environ.get("ART_ADVENT", "all")
    wanted = list(range(1, 26)) if wanted == "all" else [int(n) for n in wanted.split(",") if n]
    wanted = [n for n in wanted if days[n]]
    s.render.resolution_x, s.render.resolution_y = 1600, 900
    s.render.use_border = False
    s.cycles.samples = int(os.environ.get("ART_SAMPLES", 128))
    base_exposure = s.view_settings.exposure
    notes_path = os.path.join(OUT, "advent.json")
    notes = json.load(open(notes_path)) if os.path.exists(notes_path) else {}
    all_props = [o for group_ in props.values() for o in group_]
    # Lit windows are made to carry across a valley; close to, they are turned down.
    window_glow = []
    for node in c["mats"]["window"].node_tree.nodes:
        key = "Strength" if node.type == "EMISSION" else "Emission Strength" if node.type == "BSDF_PRINCIPLED" else None
        if key and key in node.inputs:
            window_glow.append((node, node.inputs[key].default_value))
    family = c["family"]
    home = [(o, o.location.copy(), o.rotation_euler.copy()) for o in family]   # a day may borrow one of them

    for day in wanted:
        for o, loc, rot in home:
            o.location, o.rotation_euler = loc, rot
        for o in hidden_first:
            show(o, False)
        for o in all_props:
            o.hide_render = True
        for o in family:
            show(o, True)
        plan = days[day]()
        babe = bpy.data.objects.get("Swaddling")            # the child is in the manger, except before he is born:
        for o in (babe.parent.children if babe and babe.parent else []):       # he and his bands, not the trough or its straw
            if not o.name.startswith(("Footing", "Trough", "StrawBed")):
                o.hide_render = bool(plan.get("empty_manger"))
        if plan.get("room"):                               # indoors only the borrowed one is seen
            for o in family:
                show(o, o in plan["who"])
        for o in st["made"]:                               # the street is only there on its own days
            show(o, bool(plan.get("street")))
        if plan.get("no_notice"):                          # (Elizabeth's house is no inn: no decree on its wall)
            for o in st["notice"]:
                o.hide_render = True
        for o in rm["shell"] + rm["table"]:                # and the room on its
            o.hide_render = not plan.get("room")
        for o in wild["ground"]:                           # and the open country on its
            o.hide_render = not plan.get("wild")
        for node, was in window_glow:
            node.inputs["Strength" if "Strength" in node.inputs else "Emission Strength"].default_value = was * plan.get("windows", 1.0)
        for o in plan["who"]:
            show(o, True)
        if plan.get("without"):                            # something a figure carries that this moment has no use for
            for o in bpy.data.objects:
                root = o
                while root.parent is not None:
                    root = root.parent
                if root in plan["who"] and o.name.startswith(tuple(plan["without"])):
                    o.hide_render = True
        for name in plan.get("props", []):
            for o in props[name]:
                o.hide_render = False
        if plan.get("hide_family"):
            for o in family:
                show(o, False)
        extra_light = None
        if plan.get("extra_light"):
            kind, *args = plan["extra_light"]
            if kind == "point":
                name, loc, energy, color, radius = args
                extra_light = light("point", name, loc, energy, color, radius=radius)
            else:
                name, loc, target, energy, size, color = args
                extra_light = light("area", name, loc, target, energy, size, color)
        pos, target, lens = plan["cam"]
        if os.environ.get("ART_ADVENT_FACE"):          # a close look at one person's face, for checking
            who = everyone[os.environ["ART_ADVENT_FACE"]]
            yaw = who.rotation_euler.z
            head = Vector(who.location) + Vector((0, 0, 1.58))
            pos, target, lens = head + Vector((math.sin(yaw), -math.cos(yaw), 0.0)) * 1.3 + Vector((0.3, 0, 0)), head, 60
        cam = camera(tuple(pos), tuple(target), lens=lens)
        temp.append(cam)
        if plan.get("focus"):                              # a close look: sharp at this distance, soft beyond (distance, f-stop)
            cam.data.dof.use_dof = True
            cam.data.dof.focus_distance, cam.data.dof.aperture_fstop = plan["focus"]
        s.view_settings.exposure = base_exposure + plan.get("exposure", 0.0)
        bpy.context.view_layer.update()

        def on_screen(point):
            v = world_to_camera_view(s, cam, Vector(point))
            return [round(v.x, 4), round(1 - v.y, 4)]

        # The lamps in view: the page draws their flames alive (countdown.js, ADVENT_FLAMES), so
        # the render leaves them out and notes where each wick is and how big its flame.
        dg = bpy.context.evaluated_depsgraph_get()
        flames = []
        for o in bpy.data.objects:
            # (and the shepherds' watch fire, whose rendered flames are plain cones)
            if not o.name.startswith(("LampFlame", "Flame")) or o.hide_render or (o.parent is not None and o.parent.hide_render):
                continue
            o.visible_camera = False
            pts = [o.matrix_world @ Vector(corner) for corner in o.bound_box]
            mid = sum(pts, Vector()) / 8
            low, high = min(p.z for p in pts), max(p.z for p in pts)
            foot = world_to_camera_view(s, cam, Vector((mid.x, mid.y, low)))
            tip = world_to_camera_view(s, cam, Vector((mid.x, mid.y, high)))
            if not (0.02 < foot.x < 0.98 and 0.02 < foot.y < 0.98 and foot.z > 0):
                continue
            eye = cam.matrix_world.translation
            hit, where, _n, _i, what, _m = s.ray_cast(dg, eye, (mid - eye).normalized())
            if hit and what is not o and (where - eye).length < (mid - eye).length - 0.03:
                continue                                   # something stands in front of it
            flames.append([round(foot.x, 4), round(1 - foot.y, 4), round(max(0.0012, (tip.y - foot.y) * 9 / 16 / 6.4 * 1.25), 5)])

        sky = dict(plan.get("sky") or {})
        for key in ("star", "glory", "shine"):
            if key in sky:
                point, size = sky[key]
                sky[key] = on_screen(point) + [size]
        if flames:
            sky["flames"] = flames
        notes[f"{day:02d}"] = sky
        json.dump(notes, open(notes_path, "w"), indent=1, sort_keys=True)
        render(os.path.join(OUT, f"advent-{day:02d}.png"))
        print(f"[art] advent {day:02d} rendered")

        # A moment later: a light has grown, as a flame does when the air moves.
        stirred = False
        if plan.get("stir"):
            plan["stir"]()
            stirred = True
        if extra_light and (plan.get("stir_light") or not plan.get("stir")):
            extra_light.data.energy *= plan.get("stir_light", 1.2)      # moonlight and dawn swell a little too
            stirred = True
        back = None
        if not stirred and not plan.get("stir_named"):
            plan["stir_named"] = ("Starlight", 1.35)       # nothing else to stir: the starlight itself
        if plan.get("stir_named"):
            name, factor = plan["stir_named"]
            lamp = bpy.data.objects.get(name)
            if lamp:
                back = (lamp, lamp.data.energy)
                lamp.data.energy *= factor
                stirred = True
        if stirred and not os.environ.get("ART_ADVENT_STILL"):
            render(os.path.join(OUT, f"advent-{day:02d}b.png"))
        if back:
            back[0].data.energy = back[1]
        st["lamp"].data.energy = 150
        for o in temp:
            bpy.data.objects.remove(o, do_unlink=True)
        temp.clear()
    s.view_settings.exposure = base_exposure
    for o, loc, rot in home:
        o.location, o.rotation_euler = loc, rot
    for node, was in window_glow:
        node.inputs["Strength" if "Strength" in node.inputs else "Emission Strength"].default_value = was
