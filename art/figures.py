"""People for the Nativity in countdown.py: Mary, Joseph, three shepherds and the three Magi.

Each body, face, pair of hands and head of hair comes from MakeHuman, through its Blender
add-on MPFB (install "MPFB" from Blender's extensions, then its "MakeHuman system assets"
pack; both are free and the assets are CC0, public domain; nothing of theirs is kept in this
repo). The person is shaped (age, build), given a skin and hair, and posed on MakeHuman's own
skeleton, which has every finger joint. Then they are dressed by us: a tunic fitted to the body,
a skirt and a mantle that are real cloth, dropped onto the figure and left to fall under gravity
so the folds are true.

Run on its own for a studio look at the figures:
    Blender -b --factory-startup -P art/figures.py -- art/build
    ART_ONLY=Mary,Joseph ...    just those (not cached), side by side

Dress follows what ordinary people of first-century Judea wore: an ankle-length wool tunic tied
with a cord, a rectangular wool mantle over the shoulders or head, bare feet or sandals, men
bearded, heads wrapped against the night cold. Cloth is undyed or earth-dyed.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *  # noqa: E402,F403

import bmesh  # noqa: E402
from mathutils import Matrix  # noqa: E402


def select_only(*objs):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[-1]


# ---------------------------------------------------------------------------
# The body: MakeHuman, through MPFB
# ---------------------------------------------------------------------------

_MPFB = {}


def mpfb():
    """MPFB's services, with the add-on switched on (it is off under --factory-startup)."""
    if not _MPFB:
        try:
            bpy.ops.preferences.addon_enable(module="bl_ext.blender_org.mpfb")
            from bl_ext.blender_org.mpfb.services.humanservice import HumanService
            from bl_ext.blender_org.mpfb.services.locationservice import LocationService
            from bl_ext.blender_org.mpfb.services.targetservice import TargetService
        except Exception as e:
            raise SystemExit(f"[art] MPFB (the MakeHuman add-on) is not installed in Blender: {e}\n"
                             "      Blender > Preferences > Get Extensions > MPFB, then in MPFB: Apply assets > "
                             "Library settings > install the 'MakeHuman system assets' pack.")
        _MPFB.update(human=HumanService, data=LocationService.get_user_data(), targets=TargetService)
        if not os.path.isdir(os.path.join(_MPFB["data"], "skins")):
            raise SystemExit("[art] MPFB has no asset pack: install the 'MakeHuman system assets' pack from within MPFB.")
    return _MPFB["human"], _MPFB["data"]


def tinted(mat, sat=1.0, value=1.0, tint=(1, 1, 1)):
    """Shifts the colour of a material that takes it from a picture (a skin, a head of hair)."""
    nt = mat.node_tree
    for link in list(nt.links):
        if link.to_socket.name == "Base Color" and link.to_node.type == "BSDF_PRINCIPLED":
            hsv = nt.nodes.new("ShaderNodeHueSaturation")
            hsv.inputs["Saturation"].default_value, hsv.inputs["Value"].default_value = sat, value
            mix = nt.nodes.new("ShaderNodeMixRGB")
            mix.blend_type = "MULTIPLY"
            mix.inputs["Fac"].default_value = 1.0
            mix.inputs["Color2"].default_value = (*tint, 1)
            nt.links.new(link.from_socket, hsv.inputs["Color"])
            nt.links.new(hsv.outputs["Color"], mix.inputs["Color1"])
            nt.links.new(mix.outputs["Color"], link.to_socket)
    return mat


def human(look):
    """A MakeHuman person standing at the origin facing -y, with skin, eyes, brows, lashes and
    (if asked) hair, on MakeHuman's default skeleton. Returns (body, rig, other parts)."""
    service, data = mpfb()
    body = service.create_human(macro_detail_dict=look["body"])
    _MPFB["targets"].bake_targets(body)            # the shaping becomes the mesh itself, so it can be measured
    skin, skin_tint = look["skin"]
    service.set_character_skin(os.path.join(data, "skins", skin, skin + ".mhmat"), body, skin_type="MAKESKIN")
    tinted(body.material_slots[0].material, **skin_tint)
    rig = service.add_builtin_rig(body, "default")
    parts = []
    wanted = [("Eyes", "eyes/high-poly/high-poly.mhclo"), ("Eyebrows", "eyebrows/eyebrow001/eyebrow001.mhclo"),
              ("Eyelashes", "eyelashes/eyelashes01/eyelashes01.mhclo")]
    if look.get("hair"):
        wanted.append(("Hair", f"hair/{look['hair'][0]}/{look['hair'][0]}.mhclo"))
    for kind, path in wanted:
        before = set(bpy.data.objects)
        service.add_mhclo_asset(os.path.join(data, path), body, asset_type=kind, subdiv_levels=0)
        new = [o for o in bpy.data.objects if o not in before]
        for o in new:
            o["part"] = kind
            if kind in ("Hair", "Eyebrows") and look.get("hair") and o.material_slots:
                tinted(o.material_slots[0].material, **look["hair"][1])
        parts += new
    bpy.context.view_layer.update()
    return body, rig, parts


# Our names for the parts of the body, and MakeHuman's bones for them. A limb there is two
# bones end to end (the second lets the forearm or thigh twist), so "where a bone points" is
# the joint of the next part down, not its own tail.
BONES = {"hips": "spine05", "spine": "spine03", "chest": "spine02", "neck": "neck01", "head": "head"}
LIMBS = {"thigh": ("upperleg01", "lowerleg01"), "shin": ("lowerleg01", "foot"), "foot": ("foot", None),
         "upper_arm": ("upperarm01", "lowerarm01"), "forearm": ("lowerarm01", "wrist"), "hand": ("wrist", "finger3-1")}


def joint(rig, name):
    return rig.matrix_world @ rig.pose.bones[name].head


def turn(rig, name, axis, angle):
    """Turns a bone about its own joint, round an axis given in world space (angle in radians)."""
    bpy.context.view_layer.update()
    pb = rig.pose.bones[name]
    M = rig.matrix_world @ pb.matrix
    T = Matrix.Translation(M.translation)
    pb.matrix = rig.matrix_world.inverted() @ (T @ Matrix.Rotation(angle, 4, Vector(axis).normalized()) @ T.inverted() @ M)
    bpy.context.view_layer.update()


def aim(rig, name, target):
    """Swings a part of a limb ("thigh.L", "hand.R", ...) about its joint until it points at
    `target` (world space)."""
    part, side = name.split(".")
    bone, nxt = LIMBS[part]
    bpy.context.view_layer.update()
    pb = rig.pose.bones[f"{bone}.{side}"]
    M = rig.matrix_world @ pb.matrix
    head = M.translation.copy()
    end = joint(rig, f"{nxt}.{side}") if nxt else rig.matrix_world @ pb.tail
    R = (end - head).rotation_difference(Vector(target) - head).to_matrix().to_4x4()
    T = Matrix.Translation(head)
    pb.matrix = rig.matrix_world.inverted() @ (T @ R @ T.inverted() @ M)
    bpy.context.view_layer.update()


def pitch(rig, name, degrees):
    """Tips a part forward (towards -y, the way the figure faces) about its own joint. The spine,
    chest and neck are each two bones in MakeHuman: the bend is shared between them."""
    if "." in name:
        part, side = name.split(".")
        bones = [f"{LIMBS[part][0]}.{side}"]
    else:
        bones = {"spine": ["spine04", "spine03"], "chest": ["spine02", "spine01"], "neck": ["neck01", "neck02"]}.get(name, [BONES[name]])
    for b in bones:
        turn(rig, b, (1, 0, 0), math.radians(degrees / len(bones)))


def shoulder(rig, side):
    return joint(rig, f"upperarm01.{side}")


def reach(rig, side, target, pole):
    """Bends an arm at the elbow so the wrist arrives at `target`; `pole` says which way the elbow points."""
    S, E, W = (joint(rig, f"{b}.{side}") for b in ("upperarm01", "lowerarm01", "wrist"))
    L1, L2 = (E - S).length, (W - E).length
    P = Vector(target)
    d = min((P - S).length, (L1 + L2) * 0.995)
    axis = (P - S).normalized()
    P = S + axis * d
    a = (L1 * L1 - L2 * L2 + d * d) / (2 * d)
    r = math.sqrt(max(0.0, L1 * L1 - a * a))
    out = Vector(pole) - Vector(pole).dot(axis) * axis
    aim(rig, f"upper_arm.{side}", S + axis * a + out.normalized() * r)
    aim(rig, f"forearm.{side}", P)
    return P


def palm_normal(rig, side):
    """Which way the palm faces, from the knuckles."""
    along = (rig.matrix_world @ rig.pose.bones[f"finger3-1.{side}"].tail) - joint(rig, f"finger3-1.{side}")
    across = joint(rig, f"finger2-1.{side}") - joint(rig, f"finger5-1.{side}")
    return along.cross(across).normalized() * (1 if side == "L" else -1)


def palm_to(rig, side, toward):
    """Turns the forearm and hand about their own length until the palm faces `toward` (a
    direction in world space) as nearly as it can: most of the turn in the forearm, the rest at
    the wrist, as in a real arm."""
    pointing = joint(rig, f"finger3-1.{side}") - joint(rig, f"wrist.{side}")
    for bone, nxt, share in (("lowerarm02", "wrist", 0.6), ("wrist", "finger3-1", 1.0)):
        axis = (joint(rig, f"{nxt}.{side}") - joint(rig, f"{bone}.{side}")).normalized()
        flat = lambda v: v - v.dot(axis) * axis
        a, b = flat(palm_normal(rig, side)), flat(Vector(toward))
        if a.length < 1e-4 or b.length < 1e-4:
            continue
        turn(rig, f"{bone}.{side}", axis, a.angle(b) * (1 if a.cross(b).dot(axis) > 0 else -1) * share)
        aim(rig, f"hand.{side}", joint(rig, f"wrist.{side}") + pointing)       # turning the forearm must not swing the hand away


def curl(rig, side, amount=1.0):
    """A hand at rest: every finger joint bent a little towards the palm, the little finger
    most, the thumb drawn in. amount 0 leaves the fingers straight, 2 makes a loose grip."""
    for finger, degrees in ((2, 20), (3, 24), (4, 28), (5, 32)):
        for part, share in ((1, 0.9), (2, 1.1), (3, 0.7)):
            name = f"finger{finger}-{part}.{side}"
            along = ((rig.matrix_world @ rig.pose.bones[name].tail) - joint(rig, name)).normalized()
            turn(rig, name, along.cross(palm_normal(rig, side)), math.radians(degrees * share * amount))
    for part in (2, 3):
        name = f"finger1-{part}.{side}"
        along = ((rig.matrix_world @ rig.pose.bones[name].tail) - joint(rig, name)).normalized()
        turn(rig, name, along.cross(palm_normal(rig, side)), math.radians(12 * amount))


def grip_point(rig, side):
    """Where a staff held upright in a curled hand runs: the centre of the arc each finger makes
    round it (through its knuckle, its last joint and its tip), taken over the four fingers.
    Measured after the fingers are curled, so the staff goes through the hand, not beside it."""
    centres = []
    for f in (2, 3, 4, 5):
        a = joint(rig, f"finger{f}-1.{side}")
        b = joint(rig, f"finger{f}-3.{side}")
        c = rig.matrix_world @ rig.pose.bones[f"finger{f}-3.{side}"].tail
        ab, ac = b - a, c - a
        n = ab.cross(ac)
        if n.length_squared < 1e-12:
            continue                                # a straight finger has no centre
        centre = a + (n.cross(ab) * ac.length_squared + ac.cross(n) * ab.length_squared) / (2 * n.length_squared)
        if (centre - a).length < 0.06:              # a finger that hardly bends (the index, often) would put it far off
            centres.append(centre)
    return sum(centres, Vector()) / len(centres) if centres else None


def close_grip(rig, side, centre, reach=0.032):
    """Closes the fingers of a hand round a staff standing upright at `centre`: each finger the
    resting curl left short of it (the index and little finger, often, which then stick out as
    if pointing) is bent further, a little at a time, until its tip comes round to the staff
    (within `reach` of its middle, across), or bending it no longer brings it nearer."""
    def gap(f):
        tip = rig.matrix_world @ rig.pose.bones[f"finger{f}-3.{side}"].tail
        return math.hypot(tip.x - centre.x, tip.y - centre.y)
    for f in (2, 3, 4, 5):
        for _ in range(10):
            before = gap(f)
            if before < reach:
                break
            saved = {p: rig.pose.bones[f"finger{f}-{p}.{side}"].matrix.copy() for p in (1, 2, 3)}
            for part, share in ((1, 0.9), (2, 1.1), (3, 0.7)):
                name = f"finger{f}-{part}.{side}"
                along = ((rig.matrix_world @ rig.pose.bones[name].tail) - joint(rig, name)).normalized()
                turn(rig, name, along.cross(palm_normal(rig, side)), math.radians(6 * share))
            bpy.context.view_layer.update()
            if gap(f) >= before:                   # past the staff, or turning away: undo the last step
                for p, m in saved.items():
                    rig.pose.bones[f"finger{f}-{p}.{side}"].matrix = m
                    bpy.context.view_layer.update()
                break


def mark_beard(body, eyes):
    """Marks where a beard grows, while the head is upright and easy to measure, going by
    MakeHuman's own markings of the face (lips, jaw, neck) rather than by proportion. Two
    weights for each point: "Beard" is how thick the growth is there (feathered where it
    climbs the cheek, so it has no hard edge; thin for the moustache and by the ear; full on
    the jaw), and "BeardFull" is the extra length on and under the chin. A cap of one even
    thickness with a sharp upper edge reads as a strap round the jaw, not a beard."""
    seen = [eyes.matrix_world @ v.co for v in eyes.data.vertices]
    eye = sum(seen, Vector()) / len(seen)
    co = [body.matrix_world @ v.co for v in body.data.vertices]
    skin = weights(body, ["body"])                                             # (not the teeth, tongue and other helpers inside)
    lips, jaw, neck = weights(body, ["lips"]), weights(body, ["jaw"]), weights(body, ["neck01", "neck02", "neck03"])
    face = [i for i in range(len(co)) if skin[i] > 0.5 and abs(co[i].x) < 0.11 and eye.z - 0.2 < co[i].z < eye.z and co[i].y < eye.y + 0.2]
    mouth = [co[i] for i in face if lips[i] > 0.3]
    lip_top, lip_low = max(v.z for v in mouth), min(v.z for v in mouth)
    chin = min(co[i].z for i in face if jaw[i] > 0.5 and abs(co[i].x) < 0.02 and co[i].y < eye.y + 0.03)
    front = min(v.y for v in mouth)
    normals = [v.normal for v in body.data.vertices]
    thick, full = body.vertex_groups.new(name="Beard"), body.vertex_groups.new(name="BeardFull")
    for i in face:
        v = co[i]
        back = (v.y - front) / 0.125                                           # 0 at the mouth, 1 just in front of the ear
        if lips[i] > 0.6 or neck[i] > 0.35 or back > 0.9 or v.z < chin - 0.03:
            continue
        top = lip_top + 0.012 + 0.05 * smoothstep01((back - 0.1) / 0.9)       # the cheek line: from beside the nose up to the ear
        if abs(v.x) < 0.03 and back < 0.2:                                     # under the nose: the moustache, down to the lip
            top = lip_top + 0.013
            if v.z > top:
                continue
        w = smoothstep01((top - v.z) / 0.02) * (1 - 0.6 * smoothstep01((back - 0.55) / 0.45))
        if v.z > lip_top - 0.002:
            w = min(w, 0.5)                                                    # the moustache lies closer than the beard
        if w <= 0.01:
            continue
        thick.add([i], w, "REPLACE")
        f = smoothstep01((lip_low - 0.012 - v.z) / 0.03) * smoothstep01((0.6 - back) / 0.4)
        if f > 0:
            full.add([i], f, "REPLACE")


def beard(body, mat, thickness=0.015, length=0.028):
    """The beard itself: the marked skin lifted off the face by its two weights, so it lies
    close and feathered on the cheeks and stands full on the chin."""
    select_only(body)
    bpy.ops.object.duplicate()
    h = bpy.context.object
    h.name = "Beard"
    grow, more = weights(h, ["Beard"]), weights(h, ["BeardFull"])
    bm = bmesh.new()
    bm.from_mesh(h.data)
    bm.verts.ensure_lookup_table()
    bm.normal_update()
    for v in bm.verts:
        v.co = v.co + v.normal * (0.002 + thickness * grow[v.index] + length * more[v.index])
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if grow[v.index] <= 0], context="VERTS")
    bm.to_mesh(h.data)
    bm.free()
    h.modifiers.clear()
    sm = h.modifiers.new("Smooth", "SMOOTH")
    sm.factor = 0.5
    sm.iterations = 4
    freeze(h)
    assign(h, mat)
    collide(h)
    return h


def name_parts(body):
    """Gives the body the handful of part names our cloth code (and countdown.py's living loop)
    looks for, summed from MakeHuman's bone weights."""
    alias = {"head": (("head", "jaw", "levator", "oculi", "orbicularis", "oris", "risorius", "special", "temporalis", "tongue", "eye"), ""),
             "neck": (("neck",), ""), "hips": (("spine05", "pelvis"), ""), "spine": (("spine04", "spine03"), ""),
             "chest": (("spine02", "spine01", "clavicle", "shoulder01", "breast"), "")}
    for sd in "LR":
        alias[f"hand.{sd}"] = (("wrist", "finger", "metacarpal"), sd)
        alias[f"forearm.{sd}"] = (("lowerarm",), sd)
        alias[f"upper_arm.{sd}"] = (("upperarm",), sd)
        alias[f"foot.{sd}"] = (("foot", "toe"), sd)
        alias[f"shin.{sd}"] = (("lowerleg",), sd)
        alias[f"thigh.{sd}"] = (("upperleg",), sd)
    names = {g.index: g.name for g in body.vertex_groups}
    sums = {a: {} for a in alias}
    for v in body.data.vertices:
        for g in v.groups:
            n = names[g.group]
            for a, (starts, sd) in alias.items():
                if n.startswith(starts) and (not sd or n.endswith("." + sd)):
                    sums[a][v.index] = sums[a].get(v.index, 0.0) + g.weight
    for g in [g for g in body.vertex_groups if g.name in alias]:
        body.vertex_groups.remove(g)
    for a, ws in sums.items():
        vg = body.vertex_groups.new(name=a)
        for i, w in ws.items():
            vg.add([i], min(1.0, w), "REPLACE")


# ---------------------------------------------------------------------------
# Hair, cloth and what is carried
# ---------------------------------------------------------------------------

def freeze(obj):
    """Bakes every modifier (pose, cloth, …) into the mesh as it stands on the current frame."""
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(obj.evaluated_get(dg))
    old = obj.data
    obj.modifiers.clear()
    obj.data = me
    if old.users == 0:
        bpy.data.meshes.remove(old)
    for p in obj.data.polygons:
        p.use_smooth = True
    return obj


def weights(obj, names):
    """Per-vertex summed weight of the named bone groups."""
    idx = {obj.vertex_groups[n].index for n in names if n in obj.vertex_groups}
    return [sum(g.weight for g in v.groups if g.group in idx) for v in obj.data.vertices]


def hair(body, group, mat, lift=0.012):
    """A cap of hair (or a beard) grown from a marked patch of the head."""
    select_only(body)
    bpy.ops.object.duplicate()
    h = bpy.context.object
    h.name = group
    keep = weights(h, [group])
    bm = bmesh.new()
    bm.from_mesh(h.data)
    bm.verts.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if keep[v.index] < 0.5], context="VERTS")
    bm.to_mesh(h.data)
    bm.free()
    h.modifiers.clear()
    out = h.modifiers.new("Lift", "DISPLACE")
    out.strength = lift
    out.mid_level = 0.0
    sm = h.modifiers.new("Smooth", "SMOOTH")
    sm.factor = 0.5
    sm.iterations = 3
    freeze(h)
    assign(h, mat)
    collide(h)
    return h


def tunic(body, mat, neckline=0.4):
    """A close-fitting garment over torso and arms: the body's own surface, let out a little."""
    select_only(body)
    bpy.ops.object.duplicate()
    t = bpy.context.object
    t.name = "Tunic"
    skin = weights(t, ["head", "hand.L", "hand.R", "foot.L", "foot.R", "shin.L", "shin.R"])     # (the thighs stay: MakeHuman counts the hips with them)
    neck = weights(t, ["neck"])
    bm = bmesh.new()
    bm.from_mesh(t.data)
    bm.verts.ensure_lookup_table()
    drop = [v for v in bm.verts if skin[v.index] > 0.45 or neck[v.index] > neckline]
    bmesh.ops.delete(bm, geom=drop, context="VERTS")
    bm.to_mesh(t.data)
    bm.free()
    out = t.modifiers.new("LetOut", "DISPLACE")
    out.strength = 0.016
    out.mid_level = 0.0
    sm = t.modifiers.new("Smooth", "SMOOTH")
    sm.factor = 0.6
    sm.iterations = 6
    freeze(t)
    assign(t, mat)
    return t


def grid_cloth(name, width, length, nx, ny, origin, pin, hole=None):
    """A flat rectangle of cloth lying level. `pin(x, y)` says which points are held in place;
    `hole(x, y)` cuts an opening (the slot a mantle needs to sit round the neck)."""
    verts, faces = [], []
    for j in range(ny + 1):
        for i in range(nx + 1):
            verts.append((origin[0] - width / 2 + width * i / nx, origin[1] + length * j / ny, origin[2]))
    for j in range(ny):
        for i in range(nx):
            a = j * (nx + 1) + i
            cx = (verts[a][0] + verts[a + nx + 2][0]) / 2
            cy = (verts[a][1] + verts[a + nx + 2][1]) / 2
            if hole and hole(cx, cy):
                continue
            faces.append((a, a + 1, a + nx + 2, a + nx + 1))
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    vg = o.vertex_groups.new(name="Pin")
    held = [k for k, v in enumerate(verts) if pin(v[0], v[1])]
    if held:
        vg.add(held, 1.0, "REPLACE")
    return o


def along_spine(rig, distance):
    """The point `distance` up the spine from the hip joint, following the spine's own bend,
    and the way the spine runs there. A bowed figure's waist is forward of the hips, not above."""
    chain = [joint(rig, n) for n in ("spine05", "spine04", "spine03", "spine02", "spine01")]
    for a, b in zip(chain, chain[1:]):
        step = (b - a).length
        if distance <= step or b is chain[-1]:
            return a + (b - a).normalized() * distance, (b - a).normalized()
        distance -= step


def ring_frame(axis):
    """Two directions at right angles to `axis` and to each other: across the body, and front to back."""
    u = Vector((1, 0, 0)) - axis * axis.x
    u.normalize()
    return u, axis.cross(u)


def waist_outline(body, origin, axis, segs=96, ease=0.007):
    """The outline of the torso where the plane through `origin` square to the spine (`axis`)
    cuts it: its centre, and how far the body reaches from it in each of `segs` directions
    (plus a little ease, so cloth lies on it rather than in it). Cutting square to the spine
    matters: a level cut through a bowed torso is a long oval that the body does not fill."""
    torso = weights(body, ["hips", "spine", "chest"])
    u, w = ring_frame(axis)
    band = [v.co - origin for v in body.data.vertices if abs((v.co - origin).dot(axis)) < 0.018 and torso[v.index] > 0.5]
    flat = [(d.dot(u), d.dot(w)) for d in band]
    cu = (min(f[0] for f in flat) + max(f[0] for f in flat)) / 2
    cw = (min(f[1] for f in flat) + max(f[1] for f in flat)) / 2
    reach = [0.0] * segs
    for fu, fw in flat:
        a = math.atan2(fw - cw, fu - cu) % (2 * math.pi)
        k = int(a / (2 * math.pi) * segs) % segs
        reach[k] = max(reach[k], math.hypot(fu - cu, fw - cw))
    known = [r for r in reach if r > 0]
    typical = sum(known) / len(known)
    reach = [r if r > 0 else typical for r in reach]
    for _ in range(4):                                              # even out the jitter between neighbours
        reach = [(reach[k - 1] + 2 * reach[k] + reach[(k + 1) % segs]) / 4 for k in range(segs)]
    return origin + u * cu + w * cw, [r + ease for r in reach]


def smoothstep01(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def skirt_cloth(name, body, origin, axis, hem_z, hem_r, segs=96, rows=50, pleats=11, depth=0.07):
    """The skirt of a tunic. Its top edge follows the wearer's own waist, square to the spine
    and held there as a belt would hold it, so body and robe are one continuous garment; from
    there it runs down over the hips, turns to hang plumb, widens into soft pleats and is left
    to fall. Returns (cloth, the waist ring for the belt)."""
    centre, waist = waist_outline(body, origin, axis, segs)
    up = Vector((0, 0, 1))
    leans = []
    for r in range(rows + 1):                                       # which way each row faces: with the spine at the belt, plumb below the hips
        n = axis.lerp(up, smoothstep01(r / rows / 0.3))
        leans.append(n.normalized())
    step = (centre.z - hem_z) / sum(n.z for n in leans[1:])
    verts, faces = [], []
    at = centre.copy()
    for r in range(rows + 1):
        f = r / rows
        if r:
            at = at - leans[r] * step
        u, w = ring_frame(leans[r])
        open_out = smoothstep01(f / 0.3)                           # snug at the belt, full by the hips
        for s in range(segs):
            a = 2 * math.pi * s / segs
            full = (waist[s] + (hem_r - waist[s]) * f ** 0.8) * (1 + depth * math.sin(pleats * a + 0.7 * math.sin(3 * a)))
            rad = waist[s] * (1 - open_out) + max(full, waist[s]) * open_out
            verts.append(tuple(at + u * (rad * math.cos(a)) + w * (rad * math.sin(a))))
    for r in range(rows):
        for s in range(segs):
            a, b = r * segs + s, r * segs + (s + 1) % segs
            faces.append((a, b, b + segs, a + segs))
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    o.vertex_groups.new(name="Pin").add(list(range(segs * 3)), 1.0, "REPLACE")
    u, w = ring_frame(axis)
    low = centre - axis * 0.016
    ring = [tuple(low + u * ((waist[s] + 0.003) * math.cos(2 * math.pi * s / segs)) + w * ((waist[s] + 0.003) * math.sin(2 * math.pi * s / segs)))
            for s in range(0, segs, 6)]
    return o, ring, centre


def blouse(top, skirt, centre, axis, segs=96, reach=0.17):
    """Lets the tunic out over the belt, as a belted tunic does, until it is as full as the
    skirt just below: without this the skirt's gathered top stands out round a narrower torso
    like the rim of a tub, and upper and lower body look like two pieces that do not meet."""
    u, w = ring_frame(axis)

    def polar(co):
        d = co - centre
        return d.dot(axis), math.hypot(d.dot(u), d.dot(w)), int((math.atan2(d.dot(w), d.dot(u)) % (2 * math.pi)) / (2 * math.pi) * segs) % segs

    rim = [0.0] * segs
    for v in skirt.data.vertices:
        h, r, k = polar(v.co)
        if h > -0.04:
            rim[k] = max(rim[k], r)
    typical = sum(rim) / segs
    rim = [r or typical for r in rim]
    for _ in range(6):
        rim = [(rim[k - 1] + 2 * rim[k] + rim[(k + 1) % segs]) / 4 for k in range(segs)]
    torso = weights(top, ["hips", "spine", "chest"])
    for v in top.data.vertices:
        h, r, k = polar(v.co)
        if torso[v.index] <= 0.5 or not -0.03 < h < reach or r < 1e-4:
            continue
        t = 1 - smoothstep01((h - 0.02) / (reach - 0.02))
        more = max(0.0, rim[k] - 0.003 - r) * t * smoothstep01((torso[v.index] - 0.5) / 0.3)
        d = v.co - centre
        out = (u * d.dot(u) + w * d.dot(w)) / r
        v.co = v.co + out * more
    top.data.update()


def make_cloth(o, stiffness=10.0, bending=0.35, mass=0.22):
    mod = o.modifiers.new("Cloth", "CLOTH")
    st = mod.settings
    st.quality = 7
    st.mass = mass
    st.tension_stiffness = stiffness
    st.compression_stiffness = stiffness
    st.shear_stiffness = stiffness * 0.4
    st.bending_stiffness = bending
    st.air_damping = 4.0
    st.vertex_group_mass = "Pin"
    cs = mod.collision_settings
    cs.use_collision = True
    cs.distance_min = 0.016
    cs.collision_quality = 5
    cs.use_self_collision = False
    return mod


def collide(o, thickness=0.014):
    if not any(m.type == "COLLISION" for m in o.modifiers):
        o.modifiers.new("Collision", "COLLISION")
    o.collision.thickness_outer = thickness
    o.collision.cloth_friction = 14.0
    return o


def settle(cloths, frames):
    """Lets the cloth fall and come to rest, then keeps it as ordinary geometry."""
    s = bpy.context.scene
    s.frame_start = 1
    for c in cloths:
        c.modifiers["Cloth"].point_cache.frame_start = 1
        c.modifiers["Cloth"].point_cache.frame_end = frames
    for f in range(1, frames + 1):
        s.frame_set(f)
    for c in cloths:
        freeze(c)
        c["cloth"] = True
        collide(c)
    s.frame_set(1)


def polish(objs):
    """Once nothing more will fall on them: give cloth its thickness and smooth everything."""
    for o in objs:
        if o.type != "MESH":
            continue
        if o.name.split(".")[0] in ("Scalp", "Beard") and not o.data.materials[0].get("bumped"):
            add_bump(o.data.materials[0], scale=190.0, strength=0.5, detail=3.0, distortion=1.5)
            o.data.materials[0]["bumped"] = True
        for m in [m for m in o.modifiers if m.type == "COLLISION"]:
            o.modifiers.remove(m)
        if o.get("cloth"):
            sol = o.modifiers.new("Thick", "SOLIDIFY")
            sol.thickness = 0.007
        sub = o.modifiers.new("Subsurf", "SUBSURF")
        sub.levels = sub.render_levels = 1


def brow(body):
    """(crown, y of the front of the forehead) of a posed body: where a head covering should start."""
    top = max(v.co.z for v in body.data.vertices)
    head = [v.co for v in body.data.vertices if v.co.z > top - 0.2]
    crown = max(head, key=lambda v: v.z)
    upper = [v for v in head if v.z > top - 0.09]
    return crown, min(v.y for v in upper)


def ground_plane():
    bpy.ops.mesh.primitive_plane_add(size=8, location=(0, 0, -0.014))      # cloth rests a little off it: this brings hems to the ground
    g = bpy.context.object
    g.name = "ClothFloor"
    collide(g, 0.004)
    g.hide_render = True
    return g


def cloth_material(name, color, stripe=None):
    """Hand-woven wool: uneven colour, a visible weave, optionally a few darker woven stripes."""
    m = principled(name, color, roughness=0.82, sheen=0.5)
    nt = m.node_tree
    tc = nt.nodes.new("ShaderNodeTexCoord")
    blotch = nt.nodes.new("ShaderNodeTexNoise")
    blotch.inputs["Scale"].default_value = 6.0
    blotch.inputs["Detail"].default_value = 6.0
    shade = nt.nodes.new("ShaderNodeMixRGB")
    shade.blend_type = "MULTIPLY"
    shade.inputs["Fac"].default_value = 0.55
    shade.inputs["Color1"].default_value = (*color, 1)
    nt.links.new(tc.outputs["Object"], blotch.inputs["Vector"])
    nt.links.new(blotch.outputs["Fac"], shade.inputs["Color2"])
    out = shade.outputs["Color"]
    if stripe:
        wave = nt.nodes.new("ShaderNodeTexWave")
        wave.bands_direction = "Z"
        wave.inputs["Scale"].default_value = 2.2
        wave.inputs["Distortion"].default_value = 0.6
        ramp = nt.nodes.new("ShaderNodeValToRGB")
        ramp.color_ramp.elements[0].position = 0.86
        ramp.color_ramp.elements[1].position = 0.9
        band = nt.nodes.new("ShaderNodeMixRGB")
        band.inputs["Color2"].default_value = (*stripe, 1)
        nt.links.new(tc.outputs["Object"], wave.inputs["Vector"])
        nt.links.new(wave.outputs["Fac"], ramp.inputs["Fac"])
        nt.links.new(ramp.outputs["Color"], band.inputs["Fac"])
        nt.links.new(out, band.inputs["Color1"])
        out = band.outputs["Color"]
    nt.links.new(out, bsdf(m).inputs["Base Color"])
    weave = nt.nodes.new("ShaderNodeTexWave")
    weave.inputs["Scale"].default_value = 190.0
    weave.inputs["Distortion"].default_value = 2.0
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.35
    nt.links.new(tc.outputs["Object"], weave.inputs["Vector"])
    nt.links.new(weave.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf(m).inputs["Normal"])
    return m


def skin_material(name, color):
    m = principled(name, color, roughness=0.48, specular=0.4)
    b = bsdf(m)
    b.inputs["Subsurface Weight"].default_value = 0.22
    b.inputs["Subsurface Radius"].default_value = (0.9, 0.35, 0.2)
    b.inputs["Subsurface Scale"].default_value = 0.012
    add_bump(m, scale=420.0, strength=0.05, detail=2.0)
    # (Used by countdown.py for the child. Eyebrows and lips can be painted through "Brow" / "Lip" attributes.)
    nt = m.node_tree
    out = None
    for attr_name, paint, amount in (("Brow", (0.03, 0.018, 0.012), 0.7), ("Lip", (color[0] * 0.8, color[1] * 0.5, color[2] * 0.5), 0.6)):
        attr = nt.nodes.new("ShaderNodeAttribute")
        attr.attribute_name = attr_name
        gain = nt.nodes.new("ShaderNodeMath")
        gain.operation = "MULTIPLY"
        gain.inputs[1].default_value = amount
        mix = nt.nodes.new("ShaderNodeMixRGB")
        mix.inputs["Color1"].default_value = (*color, 1)
        mix.inputs["Color2"].default_value = (*paint, 1)
        nt.links.new(attr.outputs["Fac"], gain.inputs[0])
        nt.links.new(gain.outputs["Value"], mix.inputs["Fac"])
        if out is not None:
            nt.links.new(out, mix.inputs["Color1"])
        out = mix.outputs["Color"]
    nt.links.new(out, b.inputs["Base Color"])
    return m


def strands(obj, mat, count, length, curl=0.0, children=24, seed=1, thickness=0.0035):
    """Real hair (or a fleece) growing from every face of `obj`."""
    if mat.name not in [s.name for s in obj.material_slots]:
        obj.data.materials.append(mat)
    obj.modifiers.new("Strands", "PARTICLE_SYSTEM")
    ps = obj.particle_systems[-1]
    ps.seed = seed
    pt = ps.settings
    pt.type = "HAIR"
    pt.count = count
    pt.hair_length = length
    pt.emit_from = "FACE"
    pt.use_advanced_hair = True
    pt.normal_factor = 0.01
    pt.factor_random = 0.004
    pt.child_type = "INTERPOLATED"
    pt.rendered_child_count = children
    pt.child_length = 1.0
    pt.clump_factor = 0.3
    pt.roughness_2 = 0.003
    pt.roughness_endpoint = 0.002
    if curl:
        pt.kink = "CURL"
        pt.kink_amplitude = curl
        pt.kink_frequency = 3.0
    pt.root_radius = 1.0
    pt.tip_radius = 0.25
    pt.radius_scale = thickness
    pt.material_slot = mat.name


def head_wrap(body, mat, rng, loops=6):
    """A length of cloth wound round the head, as a man would against the night cold."""
    crown, _ = brow(body)
    made = []
    for k in range(loops):
        z = crown.z - 0.105 + 0.085 * k / (loops - 1)
        ring = [v.co for v in body.data.vertices if abs(v.co.z - z) < 0.012 and (v.co - crown).length < 0.2]
        if len(ring) < 8:
            continue
        cx = (min(v.x for v in ring) + max(v.x for v in ring)) / 2
        cy = (min(v.y for v in ring) + max(v.y for v in ring)) / 2
        rx = (max(v.x for v in ring) - min(v.x for v in ring)) / 2 + 0.014
        ry = (max(v.y for v in ring) - min(v.y for v in ring)) / 2 + 0.014
        tilt, phase = rng.uniform(-0.016, 0.016), rng.uniform(0, 6.28)
        pts = [(cx + rx * math.cos(a), cy + ry * math.sin(a), z + tilt * math.sin(a + phase) + 0.004 * math.sin(3 * a + phase))
               for a in [2 * math.pi * i / 18 for i in range(18)]]
        o = curve_tube("Wrap", pts, 0.021 + rng.uniform(-0.003, 0.004), resolution=6, closed=True)
        o.data.materials.append(mat)
        made.append(o)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.085, location=(crown.x, crown.y + 0.01, crown.z - 0.03), segments=24, ring_count=12)
    cap = bpy.context.object
    cap.name = "WrapCrown"
    cap.scale = (1.0, 1.12, 0.62)
    for p in cap.data.polygons:
        p.use_smooth = True
    assign(cap, mat)
    return made + [cap]


def rope_belt(ring, mat):
    """A cord tied round the waist, lying on the cloth all the way round."""
    o = curve_tube("Belt", ring, 0.009, resolution=6, closed=True)
    o.data.materials.append(mat)
    return o


def root_of(objs, name):
    root = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(root)
    for o in objs:
        if o.parent is None:
            o.parent = root
    return root


def gift(kind, at, mats):
    """What the Magi brought: a casket of gold, a jar of frankincense, a flask of myrrh."""
    x, y, z = at
    if kind == "casket":
        box = cube("Casket", (0.17, 0.12, 0.085), (x, y, z + 0.0425), bevel=0.012)
        assign(box, mats["gold"])
        lid = cube("CasketLid", (0.18, 0.13, 0.03), (x, y, z + 0.1), bevel=0.014)
        assign(lid, mats["gold"])
        return [box, lid]
    made = []
    wide = 0.058 if kind == "jar" else 0.062
    for name, r, dz, sc, mat in (("Body", wide, wide * 1.15, (1, 1, 1.15), "alabaster" if kind == "jar" else "bronze"),
                                 ("Neck", wide * 0.42, wide * 2.35, (1, 1, 1.5), "alabaster" if kind == "jar" else "bronze"),
                                 ("Stopper", wide * 0.5, wide * 2.95, (1, 1, 0.7), "gold")):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=(x, y, z + dz), segments=24, ring_count=14)
        o = bpy.context.object
        o.name = f"Gift{name}"
        o.scale = sc
        for p in o.data.polygons:
            p.use_smooth = True
        assign(o, mats[mat])
        made.append(o)
    return made


# ---------------------------------------------------------------------------
# Poses
# ---------------------------------------------------------------------------

def kneel(rig, lean=5, sit=15):
    """On both knees, shins and insteps flat on the ground, the hips resting a little back
    from the knees (`sit` degrees) and the body inclined forward from the hips (`lean`)."""
    if lean:
        pitch(rig, "hips", lean)
    for side in ("L", "R"):
        hip = joint(rig, f"upperleg01.{side}")
        aim(rig, f"thigh.{side}", hip + Vector((0, -math.sin(math.radians(sit)), -math.cos(math.radians(sit)))))
        aim(rig, f"shin.{side}", joint(rig, f"lowerleg01.{side}") + Vector((0, 1, 0)))
        aim(rig, f"foot.{side}", joint(rig, f"foot.{side}") + Vector((0, 1, -0.22)))


def bow(rig, spine=0, chest=0, neck=0, head=0):
    for bone, angle in (("spine", spine), ("chest", chest), ("neck", neck), ("head", head)):
        if angle:
            pitch(rig, bone, angle)
    bpy.context.view_layer.update()


def pose_mary(rig):
    """Kneeling by the manger, her back straight and her head gently bowed to the child: one
    hand held out low towards him, the other at her heart."""
    kneel(rig, lean=3, sit=12)
    bow(rig, spine=1, chest=1, neck=9, head=12)
    s = shoulder(rig, "R")
    w = reach(rig, "R", (s.x + 0.05, s.y - 0.34, s.z - 0.2), (-0.5, 0.3, -1.0))
    aim(rig, "hand.R", w + Vector((0.02, -0.12, -0.07)))
    palm_to(rig, "R", (0.35, -0.2, -1.0))                  # open over the child, palm down
    s = shoulder(rig, "L")
    w = reach(rig, "L", (0.06, s.y - 0.17, s.z - 0.08), (0.6, 0.3, -1.0))
    aim(rig, "hand.L", w + Vector((-0.15, -0.01, 0.07)))
    palm_to(rig, "L", (0.0, 1.0, -0.2))                    # laid flat on her breast
    return {"kneel": True}


def pose_joseph(rig):
    """Standing over mother and child, staff in his right hand, left hand on his heart."""
    bow(rig, chest=6, neck=12, head=15)
    s = shoulder(rig, "R")
    w = reach(rig, "R", (s.x - 0.07, s.y - 0.27, s.z - 0.27), (-0.4, 0.5, -1.0))
    aim(rig, "hand.R", w + Vector((0.05, -0.1, -0.02)))
    palm_to(rig, "R", (1.0, 0.0, 0.0))                     # turned in, to close round the staff
    staff = w + Vector((0.02, -0.075, 0.0))                # (moved into the closed hand once the fingers are curled)
    s = shoulder(rig, "L")
    w = reach(rig, "L", (0.07, s.y - 0.15, s.z - 0.2), (0.6, 0.3, -1.0))
    aim(rig, "hand.L", w + Vector((-0.16, -0.01, 0.05)))
    palm_to(rig, "L", (0.0, 1.0, -0.2))
    return {"staff": staff, "staff_top": 1.9, "grip": "R"}


def pose_praying(rig):
    """A shepherd on his knees, hands pressed together."""
    kneel(rig)
    bow(rig, spine=3, chest=3, neck=9, head=9)
    for side, sx in (("L", 1), ("R", -1)):
        s = shoulder(rig, side)
        w = reach(rig, side, (sx * 0.03, s.y - 0.22, s.z - 0.24), (sx * 0.55, 0.3, -1.0))
        aim(rig, f"hand.{side}", Vector((sx * 0.012, w.y - 0.08, w.z + 0.17)))
        palm_to(rig, side, (-sx, 0.0, 0.0))                # palm to palm
    return {"kneel": True}


def pose_youth(rig):
    """A boy kneeling, hands resting on his thighs, looking at the child."""
    kneel(rig, lean=3)
    bow(rig, spine=2, chest=2, neck=8, head=6)
    for side, sx in (("L", 1), ("R", -1)):
        s = shoulder(rig, side)
        w = reach(rig, side, (sx * 0.11, s.y - 0.2, s.z - 0.36), (sx * 0.6, 0.6, -0.6))
        aim(rig, f"hand.{side}", w + Vector((-sx * 0.02, -0.12, -0.06)))
        palm_to(rig, side, (0.0, -0.3, -1.0))
    return {"kneel": True}


def pose_elder(rig):
    """An old shepherd standing bent over his staff, both hands on it."""
    bow(rig, spine=8, chest=9, neck=10, head=9)
    s = shoulder(rig, "R")
    w = reach(rig, "R", (-0.035, s.y - 0.31, s.z - 0.16), (-0.6, 0.3, -1.0))
    aim(rig, "hand.R", w + Vector((0.08, -0.06, -0.03)))
    staff = Vector((0.0, w.y - 0.055, w.z))
    s = shoulder(rig, "L")
    w2 = reach(rig, "L", (0.035, s.y - 0.31, s.z - 0.26), (0.6, 0.3, -1.0))
    aim(rig, "hand.L", w2 + Vector((-0.08, -0.06, -0.03)))
    return {"staff": staff, "staff_top": 1.62, "grip": "LR"}


def pose_offering(rig):
    """One of the Magi on his knees, holding out a casket in both hands."""
    kneel(rig)
    bow(rig, spine=3, chest=3, neck=9, head=10)
    for side, sx in (("L", 1), ("R", -1)):
        s = shoulder(rig, side)
        w = reach(rig, side, (sx * 0.1, s.y - 0.3, s.z - 0.25), (sx * 0.6, 0.3, -1.0))
        aim(rig, f"hand.{side}", w + Vector((-sx * 0.03, -0.12, 0.0)))
    return {"kneel": True, "gift": ("casket", Vector((0.0, s.y - 0.4, w.z - 0.01)))}


def pose_bearing(rig):
    """One of the Magi standing, head bowed, a jar of incense carried before him in both hands."""
    bow(rig, chest=6, neck=11, head=13)
    for side, sx in (("L", 1), ("R", -1)):
        s = shoulder(rig, side)
        w = reach(rig, side, (sx * 0.085, s.y - 0.27, s.z - 0.34), (sx * 0.6, 0.4, -1.0))
        aim(rig, f"hand.{side}", w + Vector((-sx * 0.04, -0.12, 0.0)))
    return {"gift": ("jar", Vector((0.0, s.y - 0.36, w.z - 0.07)))}


def pose_adoring(rig):
    """One of the Magi bowed low on his knees, his gift set down on the ground before him."""
    kneel(rig)
    bow(rig, spine=15, chest=11, neck=10, head=8)
    for side, sx in (("L", 1), ("R", -1)):
        s = shoulder(rig, side)
        w = reach(rig, side, (sx * 0.1, s.y - 0.17, s.z - 0.45), (sx * 0.6, 0.6, -0.6))
        aim(rig, f"hand.{side}", w + Vector((0.0, -0.1, -0.1)))
    return {"kneel": True, "gift": ("flask", Vector((0.08, s.y - 0.78, 0.0))), "gift_on_ground": True}


def pose_walking(staff):
    """Mid-stride, coming down from the fields: with a staff in the right hand, or arms loose."""
    def pose(rig):
        pitch(rig, "thigh.L", -21)
        pitch(rig, "shin.L", 15)
        pitch(rig, "thigh.R", 15)
        pitch(rig, "shin.R", 12)
        bow(rig, chest=5, neck=4)
        info = {"walk": True}
        s = shoulder(rig, "R")
        if staff:
            w = reach(rig, "R", (s.x - 0.05, s.y - 0.3, s.z - 0.3), (-0.4, 0.5, -1.0))
            aim(rig, "hand.R", w + Vector((0.05, -0.1, -0.02)))
            palm_to(rig, "R", (1.0, 0.0, 0.0))
            info.update(staff=w + Vector((0.02, -0.075, 0.0)), staff_top=1.8, grip="R")
        else:
            w = reach(rig, "R", (s.x - 0.05, s.y + 0.12, s.z - 0.52), (-0.5, 0.8, 0.0))
            aim(rig, "hand.R", w + Vector((0.0, 0.03, -0.15)))
        s = shoulder(rig, "L")
        w = reach(rig, "L", (s.x + 0.05, s.y - 0.14, s.z - 0.5), (0.5, 0.8, 0.0))
        aim(rig, "hand.L", w + Vector((0.0, -0.05, -0.15)))
        return info
    return pose


# ---------------------------------------------------------------------------
# The cast
# ---------------------------------------------------------------------------

def figure(name, pose, look, mats, seed=1):
    """One dressed person. `look`: body (MakeHuman's age, build, ...), skin (folder, tint),
    hair (style, tint) or None, beard (material name) or None, tunic, mantle (None |
    ("head"|"shoulders", width, length, material)), wrap (material of a head wrap or None),
    skirt_hem (radius), fingers (how far the hands close: 1 at rest)."""
    import random
    rng = random.Random(seed)
    before = set(bpy.data.objects)
    body, rig, parts = human(look)
    body.name = f"Body_{name}"
    H = max((body.matrix_world @ v.co).z for v in body.data.vertices)
    waist_above = look.get("waist", 0.61) * H - joint(rig, "spine05").z
    if look.get("beard"):
        mark_beard(body, next(o for o in parts if o.get("part") == "Eyes"))
    info = pose(rig)
    for side in ("L", "R"):
        curl(rig, side, 2.3 if side in info.get("grip", "") else look.get("fingers", 1.0))
    bpy.context.view_layer.update()
    if info.get("staff") is not None and info.get("grip") == "R":
        held = grip_point(rig, "R")                   # the staff stands in the closed hand, not beside it
        if held is not None:
            close_grip(rig, "R", held)
            print(f"[art] {name}: staff moved {(held - info['staff']).length * 100:.1f} cm into the hand")
            info["staff"] = held
    waist, spine = along_spine(rig, waist_above)
    # Keep everyone as they stand: bake the pose into the meshes and let the skeleton go.
    made = [body] + parts
    for o in made:
        for m in [m for m in o.modifiers if m.type == "SUBSURF"]:
            o.modifiers.remove(m)
        own = list(o.data.materials)
        freeze(o)
        if not len(o.data.materials):
            for m in own:
                o.data.materials.append(m)
    bpy.data.objects.remove(rig, do_unlink=True)
    for o in made:
        o.parent = None
    name_parts(body)
    caps = [beard(body, mats[look["beard"]], *look.get("beard_size", ()))] if look.get("beard") else []
    drop = min(v.co.z for v in body.data.vertices)     # rest on whatever is lowest: feet, or knees and insteps
    for o in made + caps:
        o.location.z -= drop
    bpy.context.view_layer.update()
    select_only(*made, *caps)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    waist = waist - Vector((0, 0, drop))
    waist_z = waist.z
    collide(body)
    for o in parts:
        if o.get("part") == "Hair":
            collide(o)

    floor = ground_plane()
    top = tunic(body, mats[look["tunic"]])
    collide(top)
    kneeling = bool(info.get("kneel"))
    skirt, ring, centre = skirt_cloth("Skirt", top, waist + spine * 0.02, spine, -0.22 if kneeling else 0.02, look.get("skirt_hem", 0.32))
    make_cloth(skirt, stiffness=7.5, bending=0.1 if kneeling else 0.28)
    settle([skirt], 55)
    blouse(top, skirt, centre, spine)
    assign(skirt, mats[look["tunic"]])
    rope_belt(ring, mats[look.get("belt", "rope")])

    mantle = None
    if look.get("mantle"):
        how, width, length, mat = look["mantle"]
        crown, front = brow(body)
        front += look.get("veil_back", 0.0)        # worn back from the brow, so the hair shows
        if how == "head":
            # Held over the crown and down to the hairline, so it cannot slip off a bowed head.
            mantle = grid_cloth("Mantle", width, length, int(width * 46), int(length * 46), (crown.x, front + 0.005, crown.z + 0.03 + look.get("veil_lift", 0.0)),
                                lambda x, y: abs(x - crown.x) < 0.07 and front + 0.005 <= y < crown.y + 0.07)
        else:
            # Laid across the shoulders with a slot for the neck, held where a brooch or knot would be.
            neck = [v.co for v in body.data.vertices if abs(v.co.z - (0.875 * H - drop)) < 0.012 and abs(v.co.x) < 0.1]
            nx_, ny_ = sum(v.x for v in neck) / len(neck), sum(v.y for v in neck) / len(neck)
            z = max(v.co.z for v in body.data.vertices if abs(v.co.x) > 0.1 and v.co.z < 0.9 * H - drop and abs(v.co.y - ny_) < 0.12) + 0.03
            mantle = grid_cloth("Mantle", width, length, int(width * 46), int(length * 46), (nx_, ny_ - length * 0.42, z),
                                lambda x, y: abs(abs(x - nx_) - 0.15) < 0.03 and abs(y - ny_) < 0.03,
                                hole=lambda x, y: abs(x - nx_) < 0.085 and y < ny_ + 0.085)
        make_cloth(mantle, stiffness=7.0, bending=look.get("mantle_bend", 0.2), mass=0.22)
        settle([mantle], look.get("mantle_frames", 72))
        assign(mantle, mats[mat])
        if look.get("mantle_ends"):                # a veil stops short of the belt: lower down it would tangle with the skirt
            bm = bmesh.new()
            bm.from_mesh(mantle.data)
            bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < waist_z + look["mantle_ends"]], context="VERTS")
            bm.to_mesh(mantle.data)
            bm.free()
    bpy.data.objects.remove(floor, do_unlink=True)

    # Hair and beards are close caps with a combed grain (see polish()): loose strands at this
    # size turned into bushes, and a strand "fleece" into spikes.
    if look.get("wrap"):
        head_wrap(body, mats[look["wrap"]], rng)
    if info.get("gift"):
        kind, at = info["gift"]
        gift(kind, at if info.get("gift_on_ground") else at - Vector((0, 0, drop)), mats)
    if look.get("circlet"):                        # a band of gold round the turban
        crown, _ = brow(body)
        ring = curve_tube("Circlet", [(crown.x + 0.105 * math.cos(a), crown.y + 0.012 + 0.118 * math.sin(a), crown.z - 0.075)
                                      for a in [2 * math.pi * i / 20 for i in range(20)]], 0.011, resolution=6, closed=True)
        ring.data.materials.append(mats["gold"])
    if info.get("staff") is not None:
        p = info["staff"] - Vector((0, 0, drop))
        top_z = info.get("staff_top", 1.85)
        staff = curve_tube("Staff", [(p.x, p.y, 0.0), (p.x + 0.01, p.y, top_z * 0.5), (p.x, p.y + 0.005, top_z - 0.1),
                                     (p.x + 0.02, p.y, top_z - 0.01), (p.x + 0.075, p.y, top_z - 0.03)], 0.019, resolution=12)
        staff.data.materials.append(mats["staff"])
    made = [o for o in bpy.data.objects if o not in before]
    polish(made)
    return root_of(made, name)


def figure_materials():
    return {
        "hair_dark": principled("HairDark", (0.018, 0.011, 0.007), roughness=0.85),
        "hair_brown": principled("HairBrown", (0.05, 0.027, 0.014), roughness=0.85),
        "hair_grey": principled("HairGrey", (0.3, 0.29, 0.27), roughness=0.85),
        "linen": cloth_material("Linen", (0.6, 0.53, 0.4)),
        "wool_cream": cloth_material("WoolCream", (0.62, 0.55, 0.42), stripe=(0.16, 0.1, 0.06)),
        "wool_blue": cloth_material("WoolBlue", (0.07, 0.12, 0.24)),
        "wool_brown": cloth_material("WoolBrown", (0.19, 0.1, 0.05)),
        "wool_ochre": cloth_material("WoolOchre", (0.38, 0.23, 0.09)),          # plain: bold stripes read as a costume
        "wool_grey": cloth_material("WoolGrey", (0.2, 0.18, 0.15)),
        "wool_rust": cloth_material("WoolRust", (0.3, 0.11, 0.05)),
        "wool_dark": cloth_material("WoolDark", (0.1, 0.075, 0.055), stripe=(0.3, 0.24, 0.16)),
        "fleece": principled("Fleece", (0.56, 0.5, 0.4), roughness=0.9),
        "rope": principled("Rope", (0.3, 0.22, 0.12), roughness=0.8),
        # The Magi: men of rank from the east, in deep-dyed cloth, belted and crowned with gold.
        "robe_crimson": cloth_material("RobeCrimson", (0.13, 0.008, 0.013)),
        "robe_indigo": cloth_material("RobeIndigo", (0.022, 0.02, 0.11)),
        "robe_green": cloth_material("RobeGreen", (0.012, 0.065, 0.04)),
        "silk_gold": cloth_material("SilkGold", (0.5, 0.33, 0.07)),
        "silk_white": cloth_material("SilkWhite", (0.62, 0.6, 0.55)),
        "silk_purple": cloth_material("SilkPurple", (0.2, 0.04, 0.2)),
        "gold": gold("GiftGold"),
        "alabaster": principled("Alabaster", (0.5, 0.44, 0.34), roughness=0.3),
        "bronze": principled("Bronze", (0.3, 0.17, 0.06), metallic=1.0, roughness=0.35),
        "staff": principled("Staff", (0.1, 0.055, 0.025), roughness=0.75),
    }


OLIVE = dict(sat=0.9, value=0.86, tint=(1.0, 0.86, 0.72))      # skins of the eastern Mediterranean, from MakeHuman's paler ones
TANNED = dict(sat=0.9, value=0.72, tint=(1.0, 0.82, 0.66))
DARK_HAIR = dict(sat=0.7, value=0.28, tint=(0.9, 0.8, 0.7))
BROWN_HAIR = dict(sat=0.9, value=0.55, tint=(1.0, 0.85, 0.7))
DARK_BROWN_HAIR = dict(sat=0.8, value=0.36, tint=(1.0, 0.82, 0.68))
GREY_HAIR = dict(sat=0.08, value=1.5, tint=(1.0, 0.98, 0.95))


def build(gender, age, weight=0.5, muscle=0.5, height=0.5, race=(0.15, 0.7, 0.15)):
    """MakeHuman's sliders: gender 0 a woman, 1 a man; age 0.5 is twenty-five, 1 is ninety."""
    return {"gender": gender, "age": age, "muscle": muscle, "weight": weight, "proportions": 0.7, "height": height,
            "cupsize": 0.4, "firmness": 0.6, "race": dict(zip(("asian", "caucasian", "african"), race))}


CAST = [
    # name, pose, look, seed
    ("Mary", pose_mary, dict(body=build(0.0, 0.42, weight=0.42, muscle=0.4, height=0.42), skin=("young_caucasian_female", OLIVE),
                             hair=("long01", BROWN_HAIR), tunic="linen", waist=0.615,
                             mantle=("head", 0.84, 0.95, "wool_blue"), veil_back=0.055, veil_lift=0.02, mantle_bend=0.06, mantle_frames=110, mantle_ends=0.05), 11),
    ("Joseph", pose_joseph, dict(body=build(1.0, 0.56, height=0.58), skin=("middleage_caucasian_male", OLIVE),
                                 hair=("short02", DARK_HAIR), beard="hair_dark", tunic="wool_brown", # head bare and no mantle: over his head it read as a
                                 ), 12),                                    # woman's veil, and across the shoulders it tangled in his staff arm
    # The shepherds wear the plain belted tunic of working men, heads wrapped against the cold.
    # (Cloaks draped over their bent arms came out torn, so they go without.)
    ("Shepherd", pose_praying, dict(body=build(1.0, 0.6, muscle=0.6), skin=("middleage_caucasian_male", TANNED),
                                    hair=("short03", DARK_BROWN_HAIR), beard="hair_brown", tunic="wool_grey",
                                    fingers=0.25), 13),                # hands pressed together: fingers nearly straight
    ("Youth", pose_youth, dict(body=build(1.0, 0.33, weight=0.4, muscle=0.4, height=0.4), skin=("young_caucasian_male", OLIVE),
                               hair=("short01", DARK_HAIR), tunic="wool_ochre", wrap="wool_rust"), 14),
    ("Elder", pose_elder, dict(body=build(1.0, 0.85, weight=0.45, muscle=0.35, height=0.45), skin=("old_caucasian_male", TANNED),
                               hair=("short01", GREY_HAIR), beard="hair_grey", tunic="wool_brown", wrap="linen"), 15),
    # The same two younger shepherds on their way down from the fields (countdown.py's "road" stage).
    ("ShepherdWalk", pose_walking(True), dict(body=build(1.0, 0.6, muscle=0.6), skin=("middleage_caucasian_male", TANNED),
                                              hair=("short03", DARK_BROWN_HAIR), beard="hair_brown", tunic="wool_grey"), 16),
    ("YouthWalk", pose_walking(False), dict(body=build(1.0, 0.33, weight=0.4, muscle=0.4, height=0.4), skin=("young_caucasian_male", OLIVE),
                                            hair=("short01", DARK_HAIR), tunic="wool_ochre", wrap="wool_rust"), 17),
    # The Magi at the manger on Epiphany (countdown.py's "magi-manger" stage), each with his gift.
    ("Melchior", pose_offering, dict(body=build(1.0, 0.8, height=0.5), skin=("old_caucasian_male", OLIVE),
                                     hair=("short01", GREY_HAIR), beard="hair_grey", tunic="robe_crimson",
                                     wrap="silk_gold", circlet=True, belt="gold"), 21),
    ("Caspar", pose_bearing, dict(body=build(1.0, 0.5, height=0.55, race=(0.7, 0.2, 0.1)), skin=("middleage_asian_male", dict(sat=1.0, value=0.9, tint=(1, 0.9, 0.8))),
                                  hair=("short01", DARK_HAIR), beard="hair_dark", tunic="robe_indigo",
                                  wrap="silk_white", circlet=True, belt="gold"), 22),
    ("Balthasar", pose_adoring, dict(body=build(1.0, 0.55, height=0.6, race=(0.05, 0.1, 0.85)), skin=("middleage_african_male", dict(sat=1.0, value=1.0, tint=(1, 1, 1))),
                                     hair=("short01", DARK_HAIR), beard="hair_dark", tunic="robe_green",
                                     wrap="silk_purple", circlet=True, belt="gold"), 23),
]


def people(only=None):
    """The cast, built once and kept in art/build/nativity-figures.blend (draping the cloth takes
    some minutes); rebuilt whenever this file changes. Call in an empty scene.
    Returns {name: root object}."""
    path = os.path.join(ART_DIR, "build", "nativity-figures.blend")
    wanted = [c for c in CAST if not only or c[0] in only]
    if not only and os.path.exists(path) and os.path.getmtime(path) >= os.path.getmtime(os.path.abspath(__file__)):
        with bpy.data.libraries.load(path) as (src, dst):
            dst.objects = list(src.objects)
        for o in dst.objects:
            bpy.context.collection.objects.link(o)
        print("[art] figures: reused " + path)
        return {c[0]: bpy.data.objects[c[0]] for c in CAST}
    before = set(bpy.data.objects)
    mats = figure_materials()
    for m in mats.values():
        m.use_fake_user = True                     # MPFB clears out materials nothing wears yet
    roots = {}
    for name, pose, look, seed in wanted:
        roots[name] = figure(name, pose, look, mats, seed)
        print(f"[art] figures: built {name}")
    if not only:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        bpy.data.libraries.write(path, {o for o in bpy.data.objects if o not in before}, fake_user=True)
        print("[art] figures: saved " + path)
    return roots


if __name__ == "__main__":
    # ART_ONLY=Mary,Joseph builds just those (not cached) for a quick look.
    only = [n for n in os.environ.get("ART_ONLY", "").split(",") if n]
    reset()
    setup_render(res=900, samples=int(os.environ.get("ART_SAMPLES", 64)))
    bpy.context.scene.render.resolution_x = 1500
    cast = people(only or None)
    spots = {"Mary": (-0.85, 0.2, 55), "Joseph": (0.2, 0.9, -15), "Shepherd": (-1.9, -0.5, 100),
             "Youth": (1.2, -0.6, -120), "Elder": (1.9, 0.5, -60), "ShepherdWalk": (-3.0, 0.0, 70), "YouthWalk": (3.0, 0.0, -70),
             "Melchior": (-1.0, -1.6, 150), "Caspar": (0.0, -1.9, 180), "Balthasar": (1.0, -1.6, -150)}
    for i, (name, root) in enumerate(cast.items()):
        x, y, yaw = spots[name]
        if only:                                   # a close look: side by side, turned a little (ART_YAW: all the same way)
            x, y, yaw = (i - (len(cast) - 1) / 2) * 0.95, 0.0, float(os.environ.get("ART_YAW", 22 - 44 * (i % 2)))
        root.location = (x, y, 0)
        root.rotation_euler = (0, 0, deg(yaw))
    shadow_catcher(size=20)
    world(0.02, 0.03, 0.06, 0.6)
    point_light("Lamp", (-0.2, -0.7, 0.35), 260, (1.0, 0.6, 0.25), radius=0.06)
    area_light("Fill", (-3.0, -5.0, 3.0), (0, 0, 1.0), 220, 4.0, (0.7, 0.8, 1.0))
    area_light("Warm", (2.0, -3.0, 1.2), (0, 0.3, 1.0), 260, 2.0, (1.0, 0.72, 0.42))
    if os.environ.get("ART_CAM"):                  # ART_CAM="x,y,z, tx,ty,tz, lens": e.g. a close look at a face
        c = [float(v) for v in os.environ["ART_CAM"].split(",")]
        camera(tuple(c[0:3]), tuple(c[3:6]), lens=c[6])
    elif only:
        camera((0, -3.6, 1.25), (0, 0, 0.95), lens=42)
    else:
        camera((0, -6.4, 1.3), (0, 0.2, 0.9), lens=40)
    render(os.path.join(out_dir(), "figures-test.png"))
