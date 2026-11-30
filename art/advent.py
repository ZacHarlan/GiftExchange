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

CAST = [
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
        return {c[0]: bpy.data.objects[c[0]] for c in CAST}
    before = set(bpy.data.objects)
    mats = figures.figure_materials()
    for m in mats.values():
        m.use_fake_user = True
    roots = {}
    for name, pose, look, seed in CAST:
        roots[name] = figures.figure(name, pose, look, mats, seed)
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


def street(c, ground):
    """An inn with a lamp over its door and two neighbours: a lane of the village close enough
    to stand people in. Returns the things a scene can use."""
    house, group, sphere = c["house"], c["group"], c["sphere"]
    mats = c["mats"]
    rng = random.Random(21)
    gz = ground(*STREET)
    parts = house(mats, rng, 9.0, 6.0, 3.8)
    door = next(o for o in parts if o.name.startswith("Door"))
    xs = [v.co.x for v in door.data.vertices]
    door_x = (min(xs) + max(xs)) / 2
    inn = group(parts, (STREET.x, STREET.y, gz - 0.2))
    made = [inn]
    for dx, dy, yaw, size in ((-10.6, 3.2, 8, (6.5, 5.5, 3.4)), (10.2, 4.0, -6, (7.0, 6.0, 4.2)), (-3.0, 15.0, 4, (8.0, 6.0, 3.6)), (9.0, 17.0, -10, (5.5, 4.5, 5.6))):
        x, y = STREET.x + dx, STREET.y + dy
        made.append(group(house(mats, rng, *size), (x, y, ground(x, y) - 0.25), yaw=yaw))
    front = STREET.y - 3.0                                 # the plane of the inn's front wall
    lamp = point_light("InnLamp", (STREET.x + door_x + 0.9, front - 0.5, gz + 2.2), 420, (1.0, 0.56, 0.22), radius=0.08)
    flame = sphere("InnFlame", 0.035, (STREET.x + door_x + 0.9, front - 0.22, gz + 2.2), scale=(0.8, 0.8, 1.8), segments=10)
    assign(flame, mats["flame"])
    flame.visible_shadow = False
    bracket = cube("InnBracket", (0.06, 0.26, 0.05), (STREET.x + door_x + 0.9, front - 0.12, gz + 2.12))
    assign(bracket, mats["timber"])
    # The decree: a sheet of parchment fixed to the wall beside the door.
    parchment = principled("Parchment", (0.62, 0.5, 0.3), roughness=0.8)
    notice = cube("Notice", (0.5, 0.02, 0.68), (STREET.x + door_x - 1.25, front - 0.03, gz + 1.5))
    assign(notice, parchment)
    for i in range(9):
        line = cube("NoticeLine", (0.36 - 0.05 * (i % 3), 0.012, 0.012), (STREET.x + door_x - 1.25 - 0.02 * (i % 2), front - 0.045, gz + 1.76 - i * 0.06))
        assign(line, mats["dark"])
    return {"made": made + [lamp, flame, bracket], "door": Vector((STREET.x + door_x, front, gz)), "notice": [notice] + [o for o in bpy.data.objects if o.name.startswith("NoticeLine")],
            "lamp": lamp}


def room(c):
    """Four plastered walls, a floor of beaten earth, a low table and a lamp: indoors, at night."""
    oil_lamp = c["oil_lamp"]
    mats = c["mats"]
    before = set(bpy.data.objects)
    x, y, z = ROOM
    assign(cube("RoomFloor", (9, 9, 0.2), (x, y, z - 0.1)), mats["earth"])
    assign(cube("RoomCeiling", (9, 9, 0.2), (x, y, z + 3.3)), mats["timber"])
    assign(cube("RoomBack", (9, 0.3, 3.4), (x, y + 2.6, z + 1.7), bevel=0.02), mats["plaster"])
    assign(cube("RoomLeft", (0.3, 9, 3.4), (x - 3.4, y, z + 1.7), bevel=0.02), mats["plaster"])
    assign(cube("RoomRight", (0.3, 9, 3.4), (x + 3.4, y, z + 1.7), bevel=0.02), mats["plaster"])
    assign(cube("RoomFront", (9, 0.3, 3.4), (x, y - 4.4, z + 1.7)), mats["plaster"])
    for bx in (-1.0, 0.2, 1.4, 2.6):                        # roof beams
        assign(cube("Beam", (0.16, 9, 0.18), (x + bx - 0.8, y, z + 3.12), bevel=0.02), mats["timber"])
    shell = [o for o in bpy.data.objects if o not in before]

    before = set(bpy.data.objects)
    assign(cube("Table", (1.3, 0.7, 0.07), (x, y + 1.2, z + 0.5), bevel=0.015), mats["timber"])
    for sx in (-0.55, 0.55):
        for sy in (-0.26, 0.26):
            assign(cube("TableLeg", (0.07, 0.07, 0.5), (x + sx, y + 1.2 + sy, z + 0.25)), mats["timber"])
    oil_lamp(mats, (x + 0.42, y + 1.25, z + 0.535), 26)
    table = [o for o in bpy.data.objects if o not in before]

    # A scroll lying part unrolled, and beside it what the census wants: a tablet and coins.
    before = set(bpy.data.objects)
    parchment = principled("ScrollParchment", (0.66, 0.55, 0.36), roughness=0.75)
    for sx in (-0.33, 0.07):
        roll = cylinder("ScrollRoll", 0.028, 0.34, (0, 0, 0), verts=20)
        roll.rotation_euler = (deg(90), 0, deg(8))
        roll.location = (x + sx - 0.05, y + 1.14, z + 0.563)
        assign(roll, parchment)
    assign(cube("ScrollSheet", (0.38, 0.3, 0.006), (x - 0.18, y + 1.14, z + 0.539)), parchment)
    for i in range(7):
        assign(cube("ScrollLine", (0.3 - 0.04 * (i % 3), 0.004, 0.002), (x - 0.18, y + 1.25 - i * 0.035, z + 0.5425)), mats["dark"])
    scroll = [o for o in bpy.data.objects if o not in before]

    before = set(bpy.data.objects)
    wax = principled("TabletWax", (0.16, 0.1, 0.05), roughness=0.5)
    assign(cube("Tablet", (0.26, 0.19, 0.018), (x - 0.22, y + 1.12, z + 0.545), bevel=0.004), mats["timber"])
    assign(cube("TabletWax", (0.22, 0.15, 0.004), (x - 0.22, y + 1.12, z + 0.556)), wax)
    silver = principled("Denarius", (0.55, 0.55, 0.52), metallic=1.0, roughness=0.35)
    rng = random.Random(4)
    for i in range(9):
        coin = cylinder("Coin", 0.011, 0.002, (0, 0, 0), verts=18)
        coin.location = (x + 0.08 + rng.uniform(-0.09, 0.09), y + 1.08 + rng.uniform(-0.07, 0.07), z + 0.537 + 0.002 * (i % 3))
        assign(coin, silver)
    census = [o for o in bpy.data.objects if o not in before]
    return {"shell": shell, "table": table, "scroll": scroll, "census": census}


def pack_donkey(c):
    rng = random.Random(12)
    return animals.donkey(rng)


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
    donkey = pack_donkey(c)
    everyone = dict(cast)
    everyone.update(extra)
    everyone["Donkey"] = donkey
    props = {"notice": st["notice"], "scroll": rm["scroll"], "census": rm["census"]}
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
        l = light("point", "Read", (ROOM.x - 0.5, ROOM.y + 0.5, ROOM.z + 1.5), 20, (1.0, 0.7, 0.4), radius=0.3)
        return dict(cam=((ROOM.x - 0.55, ROOM.y + 0.1, ROOM.z + 0.9), (ROOM.x + 0.05, ROOM.y + 1.18, ROOM.z + 0.57), 45), who=[], props=["scroll"], exposure=0.3, room=True,
                    stir=lambda: setattr(l.data, "energy", 32))

    def day3():       # Bethlehem, little among the thousands of Judah
        return dict(cam=((-14.0, 26.0, 5.0), tuple(town), 70), who=[], exposure=0.5, sky=dict(star=((town.x, town.y, town.z + 9), 0.35)))

    def day4():       # The angel's word to Mary
        m = put("MaryStand", ROOM.x + 0.5, ROOM.y + 0.9, deg(-58), z=ROOM.z)
        l = light("area", "AngelLight", (ROOM.x - 2.7, ROOM.y + 0.3, ROOM.z + 2.6), (ROOM.x + 0.5, ROOM.y + 0.9, ROOM.z + 1.35), 55, 0.35, (1.0, 0.88, 0.66))
        return dict(cam=((ROOM.x + 0.2, ROOM.y - 3.0, ROOM.z + 1.3), (ROOM.x - 0.1, ROOM.y + 1.0, ROOM.z + 1.2), 42), who=[m], exposure=-0.4,
                    room=True, sky=dict(shine=((ROOM.x - 2.4, ROOM.y + 2.2, ROOM.z + 2.35), 1.5)), stir=lambda: setattr(l.data, "energy", 75))

    def day5():       # The decree, posted where everyone must read it
        d = st["door"]
        n = (d.x - 1.25, d.y)
        a = put("Villager", d.x - 0.3, d.y - 1.2, to(d.x - 0.3, d.y - 1.2, *n))
        b = put("Elder", d.x + 0.8, d.y - 1.9, to(d.x + 0.8, d.y - 1.9, *n))
        w = put("VillagerWoman", d.x + 0.2, d.y - 3.1, to(d.x + 0.2, d.y - 3.1, *n))
        light("area", "Fill", (d.x - 6.0, d.y - 5.0, d.z + 2.6), (d.x, d.y - 1.8, d.z + 1.3), 900, 3.0, (1.0, 0.72, 0.48))
        return dict(cam=((d.x - 5.8, d.y - 4.4, d.z + 1.5), (d.x - 0.5, d.y - 1.2, d.z + 1.3), 42), who=[a, b, w], props=["notice"], exposure=0.3, street=True, windows=0.2,
                    stir=lambda: setattr(st["lamp"].data, "energy", 520))

    def day6():       # Every name written down
        l = light("point", "Read", (ROOM.x - 0.5, ROOM.y + 0.5, ROOM.z + 1.5), 20, (1.0, 0.7, 0.4), radius=0.3)
        return dict(cam=((ROOM.x - 0.75, ROOM.y + 0.25, ROOM.z + 0.84), (ROOM.x + 0.1, ROOM.y + 1.14, ROOM.z + 0.56), 50), who=[], props=["census"], exposure=0.3, room=True,
                    stir=lambda: setattr(l.data, "energy", 32))

    def day7():       # Every one into his own city: the roads are full
        who = [put("ShepherdWalk", -13.0, 13.2, to(-13, 13.2, 10, 8)), put("Villager", -15.2, 13.9, to(-15.2, 13.9, 10, 8)),
               put("VillagerWoman", -16.3, 13.3, to(-16.3, 13.3, 10, 8)), put("YouthWalk", -10.6, 12.6, to(-10.6, 12.6, 10, 8))]
        who += c["caravan_at"](-24.0, 17.0)
        return dict(cam=((-10.0, 4.5, 1.5), (-14.0, 13.5, 1.25), 40), who=who, exposure=0.9, sky=dict(dawn=True), street=True, windows=0.25,
                    extra_light=("point", "RoadFill", (-11.0, 9.0, 3.0), 900, (1.0, 0.72, 0.5), 1.5))

    def day8():       # Joseph also went up from Galilee, out of the city of Nazareth
        d = st["door"]
        j = put("JosephWalk", d.x + 0.6, d.y - 5.2, to(d.x + 0.6, d.y - 5.2, d.x + 3.0, d.y - 16))
        m = put("MaryWalk", d.x - 0.5, d.y - 4.4, to(d.x - 0.5, d.y - 4.4, d.x + 2.0, d.y - 16))
        k = put("Donkey", d.x + 0.3, d.y - 3.0, to(d.x + 0.3, d.y - 3.0, d.x + 2.4, d.y - 16) - math.pi / 2)
        return dict(cam=((d.x + 4.2, d.y - 11.5, d.z + 1.45), (d.x + 0.2, d.y - 4.0, d.z + 1.15), 45), who=[j, m, k], exposure=1.0, sky=dict(dawn=True), street=True, windows=0.25,
                    extra_light=("area", "Morning", (d.x + 9.0, d.y - 14.0, d.z + 4.0), (d.x, d.y - 4.5, d.z + 1.0), 2600, 5.0, (1.0, 0.8, 0.62)))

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
        k = put("Donkey", d.x - 3.4, d.y - 3.4, to(d.x - 3.4, d.y - 3.4, d.x, d.y) - math.pi / 2)
        f = light("area", "Fill", (d.x + 3.0, d.y - 6.0, d.z + 2.6), (d.x - 0.8, d.y - 1.8, d.z + 1.2), 500, 3.0, (1.0, 0.7, 0.45))
        return dict(cam=((d.x + 3.6, d.y - 5.6, d.z + 1.5), (d.x - 1.1, d.y - 1.6, d.z + 1.2), 45), who=[i, j, m, k], exposure=0.3, street=True, windows=0.2,
                    stir=lambda: setattr(st["lamp"].data, "energy", 540))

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
        return dict(cam=((-6.6, -5.2, 1.5), (0.0, 0.5, 1.05), 50), who=stage("shepherds-manger"), exposure=0.2, stir_named=("MangerLight", 1.4))

    def day21():      # They made known abroad the saying
        d = st["door"]
        t = put("ShepherdTelling", d.x + 2.6, d.y - 2.4, to(d.x + 2.6, d.y - 2.4, d.x + 12.0, d.y - 9.0))
        a = put("Villager", d.x + 0.7, d.y - 2.2, to(d.x + 0.7, d.y - 2.2, d.x + 2.6, d.y - 2.4))
        w = put("VillagerWoman", d.x + 0.2, d.y - 3.3, to(d.x + 0.2, d.y - 3.3, d.x + 2.6, d.y - 2.4))
        f = light("area", "Fill", (d.x + 5.0, d.y - 8.0, d.z + 2.8), (d.x + 1.4, d.y - 2.6, d.z + 1.2), 900, 3.0, (1.0, 0.72, 0.48))
        return dict(cam=((d.x + 5.8, d.y - 8.0, d.z + 1.5), (d.x + 1.4, d.y - 2.4, d.z + 1.25), 50), who=[t, a, w], exposure=0.3, street=True, windows=0.2,
                    stir=lambda: setattr(st["lamp"].data, "energy", 540))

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

    days = [None, day1, day2, day3, day4, day5, day6, day7, day8, day9, day10, day11, day12, day13, day14, day15, day16,
            day17, day18, day19, day20, day21, day22, day23, day24, day25]
    wanted = os.environ.get("ART_ADVENT", "all")
    wanted = list(range(1, 26)) if wanted == "all" else [int(n) for n in wanted.split(",") if n]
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

    for day in wanted:
        for o in hidden_first:
            show(o, False)
        for o in all_props:
            o.hide_render = True
        for o in family:
            show(o, True)
        plan = days[day]()
        for o in st["made"]:                               # the street is only there on its own days
            show(o, bool(plan.get("street")))
        for o in rm["shell"] + rm["table"]:                # and the room on its
            o.hide_render = not plan.get("room")
        for node, was in window_glow:
            node.inputs["Strength" if "Strength" in node.inputs else "Emission Strength"].default_value = was * plan.get("windows", 1.0)
        for o in plan["who"]:
            show(o, True)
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
        s.view_settings.exposure = base_exposure + plan.get("exposure", 0.0)
        bpy.context.view_layer.update()

        def on_screen(point):
            v = world_to_camera_view(s, cam, Vector(point))
            return [round(v.x, 4), round(1 - v.y, 4)]

        sky = dict(plan.get("sky") or {})
        for key in ("star", "glory", "shine"):
            if key in sky:
                point, size = sky[key]
                sky[key] = on_screen(point) + [size]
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
        st["lamp"].data.energy = 420
        for o in temp:
            bpy.data.objects.remove(o, do_unlink=True)
        temp.clear()
    s.view_settings.exposure = base_exposure
    for node, was in window_glow:
        node.inputs["Strength" if "Strength" in node.inputs else "Emission Strength"].default_value = was
