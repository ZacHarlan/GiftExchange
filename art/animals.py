"""Animals for the Nativity in countdown.py: Awassi sheep, the old fat-tailed breed of the region.

Each sheep is modelled as a body (blended volumes for barrel, chest, rump, neck, the muscle at the
top of each leg, and the broad tail), a separate head with a long convex nose and drooping ears,
slim lower legs with hooves, and a real fleece: tens of thousands of fine, crimped fibres growing
from the body, clumped into locks. Face and legs are brown and short-haired, as on the breed.

Run on its own for a close look in plain light:
    Blender -b --factory-startup -P art/animals.py -- art/build
"""
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *  # noqa: E402,F403


def blended(name, parts, resolution=0.022):
    """A smooth organic form from overlapping ellipsoids: (centre, radii) pairs that melt together."""
    mb = bpy.data.metaballs.new(name)
    mb.resolution = resolution
    mb.render_resolution = resolution
    mb.threshold = 0.6
    for centre, radii in parts:
        el = mb.elements.new(type="ELLIPSOID")
        el.co = centre
        el.radius = 2.0
        el.size_x, el.size_y, el.size_z = (r / 2.0 * 1.28 for r in radii)
        el.stiffness = 2.0
    o = bpy.data.objects.new(name, mb)
    bpy.context.collection.objects.link(o)
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.convert(target="MESH")
    o = bpy.context.object
    o.name = name
    sm = o.modifiers.new("Smooth", "SMOOTH")
    sm.factor = 0.8
    sm.iterations = 8
    for p in o.data.polygons:
        p.use_smooth = True
    xs = [v.co.x for v in o.data.vertices]
    zs = [v.co.z for v in o.data.vertices]
    print(f"[art] {name}: {len(o.data.vertices)} verts, x {min(xs):.2f}..{max(xs):.2f}, z {min(zs):.2f}..{max(zs):.2f}")
    return o


def fleece_material():
    """Raw wool: cream, a little yellowed and dusty, each fibre slightly different."""
    m = bpy.data.materials.get("Fleece") or principled("Fleece", (0.62, 0.56, 0.45), roughness=0.85, sheen=0.6)
    if m.get("built"):
        return m
    nt = m.node_tree
    info = nt.nodes.new("ShaderNodeHairInfo")
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = (0.33, 0.27, 0.19, 1)       # deep in the lock, and dirty
    ramp.color_ramp.elements[1].color = (0.76, 0.7, 0.58, 1)        # the weathered tips
    mix = nt.nodes.new("ShaderNodeMath")
    mix.operation = "MULTIPLY_ADD"
    mix.inputs[1].default_value = 0.3
    nt.links.new(info.outputs["Random"], mix.inputs[0])
    nt.links.new(info.outputs["Intercept"], mix.inputs[2])
    nt.links.new(mix.outputs[0], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf(m).inputs["Base Color"])
    m["built"] = True
    return m


def hide_material(name, color):
    """Short-haired hide (face, ears, legs)."""
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = principled(name, color, roughness=0.7, sheen=0.5)
    add_bump(m, scale=260.0, strength=0.25, detail=3.0)
    return m


def grow(obj, mat, count, length, children, thickness, crimp=0.0, clump=0.0, seed=1, spread=0.25):
    """Fibres of a set length growing straight out of every face of `obj`; crimp, clumping and
    a little roughness then give them the disorder of real wool or hair."""
    if os.environ.get("ART_NOFUR"):
        return
    if mat.name not in [s.name for s in obj.material_slots]:
        obj.data.materials.append(mat)
    obj.modifiers.new("Fibres", "PARTICLE_SYSTEM")
    ps = obj.particle_systems[-1]
    ps.seed = seed
    pt = ps.settings
    pt.type = "HAIR"
    pt.count = count
    pt.hair_length = length
    pt.hair_step = 5
    pt.emit_from = "FACE"
    pt.use_advanced_hair = False              # in this mode hair_length is the true length
    pt.distribution = "RAND"
    pt.child_type = "INTERPOLATED"
    pt.rendered_child_count = children
    pt.child_length = 1.0
    pt.clump_factor = clump
    pt.clump_shape = 0.2
    pt.roughness_1 = length * 0.25 * spread
    pt.roughness_1_size = 0.3
    pt.roughness_2 = length * 0.12
    pt.roughness_endpoint = length * 0.15 * spread
    if crimp:
        pt.kink = "CURL"
        pt.kink_amplitude = crimp
        pt.kink_frequency = 7.0
    pt.root_radius = 1.0
    pt.tip_radius = 0.45
    pt.radius_scale = thickness
    pt.material_slot = mat.name
    obj.show_instancer_for_render = True


def sheep(rng, lying=False, lamb=False):
    """One Awassi sheep standing (or lying, legs folded under it), facing +x. Returns its root.
    A lamb is small, leggy and short in the fleece."""
    before = set(bpy.data.objects)
    wool, face, hoof = fleece_material(), hide_material("SheepHide", (0.1, 0.055, 0.03)), hide_material("Hoof", (0.02, 0.016, 0.012))
    eye = bpy.data.materials.get("SheepEyeDark") or principled("SheepEyeDark", (0.01, 0.008, 0.006), roughness=0.05, coat=1.0)
    leg = 0.3 if not lamb else 0.37                 # lambs are all leg
    z = 0.26 if lying else leg + 0.27               # height of the spine's centre line
    k = 0.86 if lamb else 1.0                       # a lamb's barrel is slimmer

    body = blended("SheepBody", [
        ((0.0, 0, z), (0.36, 0.2 * k, 0.21 * k)),                   # barrel
        ((0.0, 0, z - 0.07), (0.3, 0.18 * k, 0.16 * k)),            # belly
        ((0.27, 0, z - 0.01), (0.19, 0.175 * k, 0.21 * k)),         # chest
        ((0.33, 0, z + 0.06), (0.13, 0.13 * k, 0.15 * k)),          # shoulders / withers
        ((-0.29, 0, z + 0.01), (0.2, 0.19 * k, 0.2 * k)),           # rump
        ((0.39, 0, z + 0.1), (0.14, 0.125, 0.15)),                  # base of the neck: deep and thick
        ((0.44, 0, z + 0.19), (0.11, 0.1, 0.11)),                   # neck
        ((-0.47, 0, z - 0.06), (0.06, 0.075, 0.13)),                # the fat tail
    ] + ([] if lying else [
        ((0.28, sy * 0.105, z - 0.17), (0.07, 0.055, 0.13)) for sy in (-1, 1)        # forearm muscle
    ] + [
        ((-0.3, sy * 0.115, z - 0.15), (0.095, 0.06, 0.16)) for sy in (-1, 1)        # thigh
    ]))
    assign(body, wool)
    grow(body, wool, 5200 if not lamb else 3800, 0.05 if not lamb else 0.028, 46, 0.0016, crimp=0.0035, clump=0.55,
         seed=rng.randrange(999), spread=0.3)

    # Head: long and narrow, with the convex "Roman" nose of the breed, carried a little low.
    hx, hz = 0.52, z + 0.25
    head = blended("SheepHead", [
        ((hx, 0, hz), (0.078, 0.064, 0.07)),                        # skull
        ((hx + 0.075, 0, hz - 0.03), (0.075, 0.05, 0.058)),         # bridge of the nose
        ((hx + 0.145, 0, hz - 0.075), (0.055, 0.04, 0.045)),        # muzzle
        ((hx + 0.18, 0, hz - 0.1), (0.032, 0.033, 0.03)),           # nose and lips
        ((hx - 0.03, 0, hz - 0.04), (0.07, 0.055, 0.07)),           # jaw into the neck
    ], resolution=0.011)
    assign(head, face)
    grow(head, face, 2600, 0.007, 22, 0.0012, seed=rng.randrange(999), spread=0.4)
    for sy in (-1, 1):
        # Ears: long, leaf-shaped, hanging down and out.
        bpy.ops.mesh.primitive_uv_sphere_add(radius=1.0, location=(hx - 0.045, sy * 0.085, hz - 0.035), segments=20, ring_count=10)
        ear = bpy.context.object
        ear.name = "Ear"
        ear.scale = (0.034, 0.011, 0.085)
        ear.rotation_euler = (deg(sy * -38), deg(18), 0)
        for p in ear.data.polygons:
            p.use_smooth = True
        assign(ear, face)
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.0115, location=(hx + 0.055, sy * 0.049, hz - 0.002), segments=12, ring_count=8)
        bpy.context.object.name = "SheepEye"
        assign(bpy.context.object, eye)

    def lower_leg(points):
        cd = bpy.data.curves.new("Leg", "CURVE")
        cd.dimensions = "3D"
        cd.bevel_depth = 0.021
        cd.bevel_resolution = 5
        cd.use_fill_caps = True
        sp = cd.splines.new("BEZIER")
        sp.bezier_points.add(len(points) - 1)
        for bp, (p, r) in zip(sp.bezier_points, points):
            bp.co = p
            bp.radius = r
            bp.handle_left_type = bp.handle_right_type = "AUTO"
        o = bpy.data.objects.new("Leg", cd)
        bpy.context.collection.objects.link(o)
        o.data.materials.append(face)
        return o

    if lying:
        for sy in (-1, 1):                                          # forelegs folded back under the chest
            lower_leg([((0.28, sy * 0.1, 0.08), 1.1), ((0.4, sy * 0.1, 0.04), 0.95), ((0.33, sy * 0.115, 0.03), 0.9)])
    else:
        for x, bend in ((0.28, 0.012), (-0.31, -0.03)):
            for sy in (-1, 1):
                lower_leg([((x, sy * 0.105, z - 0.2), 1.5), ((x + bend, sy * 0.105, leg * 0.55), 1.15),      # knee / hock
                           ((x + bend * 0.2, sy * 0.105, leg * 0.2), 0.95), ((x + 0.006, sy * 0.105, 0.035), 1.05)])
                bpy.ops.mesh.primitive_cone_add(vertices=12, radius1=0.027, radius2=0.022, depth=0.045, location=(x + 0.012, sy * 0.105, 0.02))
                bpy.context.object.name = "Hoof"
                assign(bpy.context.object, hoof)

    root = bpy.data.objects.new("Sheep", None)
    bpy.context.collection.objects.link(root)
    for o in [o for o in bpy.data.objects if o not in before and o is not root]:
        if o.parent is None:
            o.parent = root
    size = 0.56 if lamb else 1.0
    root.scale = (size, size, size)
    return root


def _tube(name, points, radius, mat, resolution=5):
    """A round limb through (point, relative radius) pairs."""
    cd = bpy.data.curves.new(name, "CURVE")
    cd.dimensions = "3D"
    cd.bevel_depth = radius
    cd.bevel_resolution = resolution
    cd.use_fill_caps = True
    sp = cd.splines.new("BEZIER")
    sp.bezier_points.add(len(points) - 1)
    for bp, (p, r) in zip(sp.bezier_points, points):
        bp.co = p
        bp.radius = r
        bp.handle_left_type = bp.handle_right_type = "AUTO"
    o = bpy.data.objects.new(name, cd)
    bpy.context.collection.objects.link(o)
    o.data.materials.append(mat)
    return o


def _ball(name, radius, loc, scale, mat, segments=24):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=radius, location=loc, segments=segments, ring_count=segments // 2)
    o = bpy.context.object
    o.name = name
    o.scale = scale
    for p in o.data.polygons:
        p.use_smooth = True
    assign(o, mat)
    return o


def camel(rng, step=0.0, rider=None, pack=True):
    """A dromedary walking, facing +x: one hump, a long curved neck carried forward, long legs
    with broad pads. `step` (-1..1) is where it is in its stride — camels pace, moving both legs
    of one side together. `rider` is the colour of a robed traveller seated behind the hump
    (None for a pack animal). Returns its root."""
    before = set(bpy.data.objects)
    coat = bpy.data.materials.get("CamelCoat")
    if coat is None:
        coat = principled("CamelCoat", (0.3, 0.19, 0.1), roughness=0.9, sheen=0.15)
        add_bump(coat, scale=90.0, strength=0.3, detail=4.0)
    dark = hide_material("CamelDark", (0.07, 0.045, 0.03))
    eye = bpy.data.materials.get("SheepEyeDark") or principled("SheepEyeDark", (0.01, 0.008, 0.006), roughness=0.05, coat=1.0)
    shank = hide_material("CamelShank", (0.17, 0.105, 0.055))        # short-haired legs, the colour of the coat in shade
    z = 1.58                                                        # centre line of the barrel
    lift = rng.uniform(-0.06, 0.06)                                 # how high this one carries its head
    body = blended("CamelBody", [
        ((0.0, 0, z), (0.6, 0.3, 0.34)),                            # barrel
        ((0.1, 0, z - 0.1), (0.42, 0.27, 0.28)),                    # deep in the chest, tucked up behind
        ((0.52, 0, z - 0.06), (0.3, 0.26, 0.36)),                   # chest
        ((0.62, 0, z + 0.1), (0.2, 0.2, 0.24)),                     # withers
        ((-0.56, 0, z + 0.02), (0.3, 0.26, 0.3)),                   # rump
        ((-0.05, 0, z + 0.4), (0.36, 0.2, 0.3)),                    # the hump
        ((-0.05, 0, z + 0.56), (0.2, 0.14, 0.16)),
        ((0.84, 0, z - 0.14), (0.2, 0.15, 0.2)),                    # the neck: low out of the chest ...
        ((1.02, 0, z - 0.06), (0.16, 0.115, 0.16)),
        ((1.16, 0, z + 0.1 + lift * 0.3), (0.13, 0.1, 0.16)),       # ... then up in a long curve
        ((1.24, 0, z + 0.3 + lift * 0.6), (0.11, 0.09, 0.16)),
        ((1.29, 0, z + 0.5 + lift), (0.1, 0.085, 0.15)),
    ] + [((0.5, sy * 0.17, z - 0.36), (0.11, 0.08, 0.28)) for sy in (-1, 1)]            # forearm
      + [((-0.6, sy * 0.17, z - 0.3), (0.17, 0.09, 0.36)) for sy in (-1, 1)],           # thigh
        resolution=0.036)
    assign(body, coat)
    grow(body, coat, 9000, 0.022, 30, 0.0016, crimp=0.002, clump=0.3, seed=rng.randrange(999), spread=0.5)

    hx, hz = 1.36, z + 0.66 + lift
    head = blended("CamelHead", [
        ((hx, 0, hz), (0.12, 0.085, 0.09)),                         # skull
        ((hx + 0.13, 0, hz - 0.03), (0.12, 0.066, 0.072)),          # the long face
        ((hx + 0.25, 0, hz - 0.065), (0.07, 0.058, 0.062)),         # muzzle and split lip
        ((hx + 0.19, 0, hz - 0.085), (0.09, 0.05, 0.045)),          # jaw
        ((hx - 0.07, 0, hz - 0.06), (0.09, 0.075, 0.1)),            # into the neck
    ], resolution=0.016)
    assign(head, coat)
    grow(head, coat, 2600, 0.012, 20, 0.0014, seed=rng.randrange(999), spread=0.5)
    for sy in (-1, 1):
        ear = _ball("Ear", 1.0, (hx - 0.07, sy * 0.075, hz + 0.075), (0.022, 0.012, 0.045), coat, 14)
        ear.rotation_euler = (deg(sy * -24), deg(-18), 0)
        _ball("CamelEye", 0.016, (hx + 0.07, sy * 0.066, hz + 0.022), (1, 1, 1), eye, 12)

    # Legs: long, with knobbly knees and a hock that bends backwards, ending in broad soft pads.
    for x, front in ((0.5, True), (-0.62, False)):
        for sy in (-1, 1):
            swing = step * sy * (0.2 if front else 0.22)            # both legs of a side move together
            up = max(0.0, swing) * 0.1                               # the leading foot is just leaving the ground
            foot = x + swing
            if front:
                knee = (x + swing * 0.5 + 0.02, z * 0.44)
                pts = [((x, sy * 0.17, z - 0.42), 1.7), ((knee[0], sy * 0.17, knee[1]), 1.15),
                       ((foot, sy * 0.17, 0.32 + up), 0.85), ((foot + 0.01, sy * 0.17, 0.08 + up), 1.0)]
            else:
                knee = (x + swing * 0.45 - 0.1, z * 0.43)            # the hock sits behind the line of the leg
                pts = [((x + 0.04, sy * 0.17, z - 0.42), 2.0), ((x + swing * 0.2 + 0.03, sy * 0.17, z * 0.6), 1.5),
                       ((knee[0], sy * 0.17, knee[1]), 1.1), ((foot - 0.03, sy * 0.17, 0.3 + up), 0.85),
                       ((foot, sy * 0.17, 0.08 + up), 1.0)]
            _tube("CamelLeg", pts, 0.062, shank)
            _ball("CamelKnee", 0.074, (knee[0], sy * 0.17, knee[1]), (1.0, 0.9, 1.2), shank, 14)
            _ball("CamelPad", 0.1, (foot + 0.04, sy * 0.17, 0.045 + up), (1.2, 0.95, 0.5), dark, 16)
    _tube("CamelTail", [((-0.84, 0, z + 0.1), 1.0), ((-0.93, 0, z - 0.2), 0.6), ((-0.92, 0.02, z - 0.55), 0.5)], 0.03, shank)
    _ball("TailTuft", 0.05, (-0.92, 0.02, z - 0.62), (0.8, 0.8, 1.6), dark, 12)

    # Harness: a woven saddle cloth hanging down both flanks, a rope halter, and bundles
    # roped on behind the hump.
    cloth_col = rng.choice([(0.16, 0.02, 0.02), (0.025, 0.04, 0.12), (0.2, 0.11, 0.025)])
    cloth = principled("SaddleCloth", cloth_col, roughness=0.95, sheen=0.1)
    add_bump(cloth, scale=140.0, strength=0.4, detail=2.0)
    blanket = blended("SaddleCloth", [
        ((-0.05, 0, z + 0.38), (0.42, 0.25, 0.32)),
        ((-0.05, 0, z + 0.05), (0.46, 0.335, 0.34)),
        ((-0.05, 0, z - 0.14), (0.4, 0.325, 0.2)),
    ], resolution=0.03)
    assign(blanket, cloth)
    rope = bpy.data.materials.get("Halter") or principled("Halter", (0.3, 0.2, 0.1), roughness=0.8)
    _tube("Halter", [((hx + 0.17, 0.062, hz - 0.03), 1), ((hx + 0.17, 0, hz + 0.045), 1), ((hx + 0.17, -0.062, hz - 0.03), 1),
                     ((hx + 0.17, 0, hz - 0.115), 1), ((hx + 0.17, 0.062, hz - 0.03), 1)], 0.008, rope, 3)
    _tube("Rein", [((hx + 0.15, 0.05, hz - 0.1), 1), ((0.9, 0.1, z + 0.2), 1), ((0.3, 0.14, z + 0.52), 1)], 0.007, rope, 3)
    if pack:
        leather = bpy.data.materials.get("PackLeather") or principled("PackLeather", (0.09, 0.05, 0.025), roughness=0.75)
        for sy in (-1, 1):
            for bx, bz, size, mat in ((-0.5, 0.1, (0.34, 0.2, 0.4), leather), (0.3, 0.02, (0.26, 0.16, 0.3), cloth)):
                bpy.ops.mesh.primitive_cube_add(size=1, location=(bx, sy * 0.36, z + bz))
                bag = bpy.context.object
                bag.name = "Pack"
                bag.scale = size
                bag.rotation_euler = (deg(sy * 10), deg(rng.uniform(-6, 6)), 0)
                bev = bag.modifiers.new("Bevel", "BEVEL")
                bev.width, bev.segments = 0.07, 4
                for p_ in bag.data.polygons:
                    p_.use_smooth = True
                assign(bag, mat)
            _tube("PackRope", [((-0.5, sy * 0.34, z - 0.1), 1), ((-0.5, sy * 0.47, z + 0.1), 1), ((-0.5, sy * 0.3, z + 0.34), 1),
                               ((-0.5, 0, z + 0.44), 1)], 0.009, rope, 3)

    if rider:
        # A traveller wrapped in a long cloak, a cloth wound round head and face against the
        # night wind. Seen across a valley: a shape, not a portrait.
        robe = principled("Robe", rider, roughness=0.95, sheen=0.1)
        add_bump(robe, scale=120.0, strength=0.3, detail=2.0)
        sz = z + 0.6
        prof = [(0.0, 0.92), (0.1, 0.9), (0.17, 0.8), (0.2, 0.66), (0.21, 0.4), (0.27, 0.16), (0.36, -0.02), (0.4, -0.3), (0.33, -0.5)]
        verts, faces, seg = [], [], 28
        for c in range(seg):
            a = 2 * math.pi * c / seg
            for r, h in prof:
                wide = 1.0 + 0.25 * abs(math.sin(a)) * (1 if h < 0.3 else 0.35)     # spread over the saddle, sideways
                verts.append((-0.3 + r * math.cos(a) * 0.82 + (0.1 if h < 0.2 else 0.0), r * math.sin(a) * wide, sz + h * 0.74))
        n = len(prof)
        for c in range(seg):
            c2 = (c + 1) % seg
            for k in range(n - 1):
                faces.append((c * n + k, c2 * n + k, c2 * n + k + 1, c * n + k + 1))
        me = bpy.data.meshes.new("Cloak")
        me.from_pydata(verts, [], faces)
        cloak = bpy.data.objects.new("Cloak", me)
        bpy.context.collection.objects.link(cloak)
        sub = cloak.modifiers.new("Subsurf", "SUBSURF")
        sub.levels = sub.render_levels = 2
        fold = cloak.modifiers.new("Folds", "DISPLACE")
        tex = bpy.data.textures.get("CloakFolds") or bpy.data.textures.new("CloakFolds", "CLOUDS")
        tex.noise_scale = 0.22
        fold.texture, fold.strength, fold.mid_level = tex, 0.07, 0.5
        for p_ in me.polygons:
            p_.use_smooth = True
        assign(cloak, robe)
        wrap = principled("HeadCloth", tuple(min(1.0, c * 0.6 + 0.2) for c in rider), roughness=0.95, sheen=0.1)
        skin = bpy.data.materials.get("RiderSkin") or principled("RiderSkin", (0.3, 0.17, 0.1), roughness=0.6)
        hz2 = sz + 0.76
        _ball("RiderFace", 0.09, (-0.275, 0, hz2), (0.95, 0.86, 1.1), skin, 20)
        hood = blended("HeadCloth", [
            ((-0.31, 0, hz2 + 0.035), (0.115, 0.115, 0.115)),        # wound round the head
            ((-0.31, 0, hz2 + 0.11), (0.125, 0.125, 0.055)),
            ((-0.36, 0, hz2 - 0.12), (0.1, 0.14, 0.1)),              # falling over the neck
        ], resolution=0.02)
        assign(hood, wrap)
        for sy in (-1, 1):                                          # legs under the robe, feet in soft boots
            _tube("RiderLeg", [((-0.2, sy * 0.3, sz + 0.02), 1.4), ((-0.02, sy * 0.36, sz - 0.25), 1.2), ((0.0, sy * 0.36, sz - 0.6), 0.9)], 0.07, robe)
            _ball("Boot", 1.0, (0.04, sy * 0.36, sz - 0.66), (0.12, 0.05, 0.06), dark, 12)

    root = bpy.data.objects.new("Camel", None)
    bpy.context.collection.objects.link(root)
    for o in [o for o in bpy.data.objects if o not in before and o is not root]:
        if o.parent is None:
            o.parent = root
    return root


def donkey(rng, pack=True):
    """A small grey pack donkey walking, facing +x: a long head carried low, tall ears, a pale
    muzzle and belly, thin legs and neat hooves, a tufted tail. Returns its root."""
    before = set(bpy.data.objects)
    coat = bpy.data.materials.get("DonkeyCoat")
    if coat is None:
        coat = principled("DonkeyCoat", (0.2, 0.17, 0.145), roughness=0.9, sheen=0.2)
        add_bump(coat, scale=110.0, strength=0.3, detail=4.0)
    pale = hide_material("DonkeyPale", (0.3, 0.27, 0.23))
    dark = hide_material("DonkeyDark", (0.045, 0.035, 0.03))
    eye = bpy.data.materials.get("SheepEyeDark") or principled("SheepEyeDark", (0.01, 0.008, 0.006), roughness=0.05, coat=1.0)
    z = 0.92                                                        # centre line of the barrel
    body = blended("DonkeyBody", [
        ((0.0, 0, z), (0.44, 0.23, 0.25)),                          # barrel
        ((0.02, 0, z - 0.07), (0.36, 0.22, 0.21)),                  # belly
        ((0.36, 0, z + 0.0), (0.22, 0.2, 0.25)),                    # chest and shoulder
        ((0.42, 0, z + 0.1), (0.15, 0.14, 0.17)),                   # withers
        ((-0.38, 0, z + 0.03), (0.23, 0.21, 0.24)),                 # rump
        ((0.56, 0, z + 0.16), (0.15, 0.11, 0.17)),                  # the neck, rising forward
        ((0.68, 0, z + 0.26), (0.13, 0.095, 0.15)),
        ((0.78, 0, z + 0.34), (0.11, 0.085, 0.12)),
    ] + [((0.36, sy * 0.12, z - 0.24), (0.085, 0.065, 0.2)) for sy in (-1, 1)]          # forearm
      + [((-0.42, sy * 0.13, z - 0.2), (0.12, 0.075, 0.25)) for sy in (-1, 1)],         # thigh
        resolution=0.03)
    assign(body, coat)
    grow(body, coat, 7000, 0.016, 26, 0.0015, crimp=0.001, clump=0.2, seed=rng.randrange(999), spread=0.45)

    hx, hz = 0.86, z + 0.37
    head = blended("DonkeyHead", [
        ((hx, 0, hz), (0.105, 0.085, 0.1)),                         # skull
        ((hx + 0.12, 0, hz - 0.07), (0.115, 0.07, 0.085)),          # the long face, carried low
        ((hx + 0.23, 0, hz - 0.15), (0.075, 0.062, 0.07)),          # muzzle
        ((hx + 0.1, 0, hz - 0.12), (0.09, 0.06, 0.06)),             # jaw
        ((hx - 0.06, 0, hz - 0.04), (0.09, 0.08, 0.11)),            # into the neck
    ], resolution=0.014)
    assign(head, coat)
    grow(head, coat, 2400, 0.01, 20, 0.0013, seed=rng.randrange(999), spread=0.5)
    for sy in (-1, 1):
        ear = _ball("DonkeyEar", 1.0, (hx - 0.05, sy * 0.062, hz + 0.17), (0.03, 0.016, 0.12), coat, 16)
        ear.rotation_euler = (deg(sy * -16), deg(-14 + sy * 5), 0)
        inner = _ball("DonkeyEarIn", 1.0, (hx - 0.04, sy * 0.066, hz + 0.17), (0.02, 0.012, 0.095), pale, 12)
        inner.rotation_euler = ear.rotation_euler
        _ball("DonkeyEye", 0.014, (hx + 0.05, sy * 0.066, hz + 0.012), (1, 1, 1), eye, 12)

    # Legs: slender, the near pair a step ahead of the far, each ending in a small dark hoof.
    for x, front in ((0.36, True), (-0.42, False)):
        for sy in (-1, 1):
            swing = sy * (0.11 if front else -0.12)
            up = 0.035 if swing > 0 and front else 0.0
            foot = x + swing
            if front:
                knee = (x + swing * 0.5 + 0.015, z * 0.47)
                pts = [((x, sy * 0.12, z - 0.3), 1.6), ((knee[0], sy * 0.12, knee[1]), 1.05), ((foot, sy * 0.12, 0.2 + up), 0.82), ((foot + 0.01, sy * 0.12, 0.06 + up), 0.9)]
            else:
                knee = (x + swing * 0.45 - 0.07, z * 0.46)
                pts = [((x + 0.03, sy * 0.13, z - 0.3), 1.9), ((x + swing * 0.2 + 0.03, sy * 0.13, z * 0.62), 1.4), ((knee[0], sy * 0.13, knee[1]), 1.0),
                       ((foot - 0.02, sy * 0.13, 0.2 + up), 0.8), ((foot, sy * 0.13, 0.06 + up), 0.9)]
            _tube("DonkeyLeg", pts, 0.04, coat)
            _ball("DonkeyHoof", 0.05, (foot + 0.015, sy * (0.12 if front else 0.13), 0.035 + up), (1.05, 0.9, 0.75), dark, 14)
    _tube("DonkeyTail", [((-0.6, 0, z + 0.14), 1.0), ((-0.68, 0, z - 0.1), 0.6), ((-0.67, 0.02, z - 0.36), 0.45)], 0.022, coat)
    _ball("DonkeyTailTuft", 0.035, (-0.67, 0.02, z - 0.44), (0.8, 0.8, 1.7), dark, 12)
    # A short upright mane along the crest of the neck.
    _tube("DonkeyMane", [((0.44, 0, z + 0.25), 1.0), ((0.6, 0, z + 0.36), 1.0), ((0.76, 0, z + 0.46), 0.8)], 0.022, dark)

    rope = bpy.data.materials.get("Halter") or principled("Halter", (0.3, 0.2, 0.1), roughness=0.8)
    _tube("DonkeyHalter", [((hx + 0.16, 0.06, hz - 0.08), 1), ((hx + 0.16, 0, hz - 0.015), 1), ((hx + 0.16, -0.06, hz - 0.08), 1),
                           ((hx + 0.16, 0, hz - 0.16), 1), ((hx + 0.16, 0.06, hz - 0.08), 1)], 0.007, rope, 3)
    if pack:
        cloth = principled("DonkeyBlanket", (0.22, 0.07, 0.04), roughness=0.95, sheen=0.1)
        add_bump(cloth, scale=140.0, strength=0.4, detail=2.0)
        blanket = blended("DonkeyBlanket", [((-0.02, 0, z + 0.08), (0.3, 0.25, 0.24)), ((-0.02, 0, z - 0.03), (0.28, 0.255, 0.2))], resolution=0.026)
        assign(blanket, cloth)
        leather = bpy.data.materials.get("PackLeather") or principled("PackLeather", (0.09, 0.05, 0.025), roughness=0.75)
        for sy in (-1, 1):
            bpy.ops.mesh.primitive_cube_add(size=1, location=(-0.06, sy * 0.3, z + 0.06))
            bag = bpy.context.object
            bag.name = "DonkeyPack"
            bag.scale = (0.34, 0.16, 0.3)
            bag.rotation_euler = (deg(sy * 9), deg(rng.uniform(-5, 5)), 0)
            bev = bag.modifiers.new("Bevel", "BEVEL")
            bev.width, bev.segments = 0.06, 4
            for p_ in bag.data.polygons:
                p_.use_smooth = True
            assign(bag, leather)
        _tube("DonkeyGirth", [((-0.06, 0.24, z - 0.2), 1), ((-0.06, 0.3, z + 0.1), 1), ((-0.06, 0, z + 0.3), 1), ((-0.06, -0.3, z + 0.1), 1), ((-0.06, -0.24, z - 0.2), 1)], 0.008, rope, 3)
    root = bpy.data.objects.new("Donkey", None)
    bpy.context.collection.objects.link(root)
    for o in bpy.data.objects:
        if o not in before and o is not root and o.parent is None:
            o.parent = root
    return root


if __name__ == "__main__":
    reset()
    setup_render(res=900, samples=int(os.environ.get("ART_SAMPLES", 96)))
    bpy.context.scene.render.resolution_x = 2200
    rng = random.Random(4)
    if os.environ.get("ART_TEST") == "donkey":
        for i, yaw in enumerate((15, -60, 200)):
            r = donkey(rng)
            r.location = ((i - 1) * 2.3, 0, 0)
            r.rotation_euler = (0, 0, deg(yaw))
        shadow_catcher(size=30)
        world(0.25, 0.27, 0.3, 1.0)
        area_light("Key", (5, -8, 6), (0, 0, 1.0), 3200, 8, (1, 0.95, 0.9))
        area_light("Fill", (-6, -6, 3), (0, 0, 1.0), 1100, 8, (0.85, 0.9, 1))
        camera((0, -9.0, 1.4), (0, 0, 0.8), lens=50)
        render(os.path.join(out_dir(), "donkey-test.png"))
        sys.exit(0)
    if os.environ.get("ART_TEST") == "camel":
        for i, (kw, yaw) in enumerate(((dict(step=0.8, rider=(0.22, 0.03, 0.04)), 15), (dict(step=-0.6, rider=(0.04, 0.06, 0.2)), 65),
                                       (dict(step=0.3, rider=None), -150))):
            r = camel(rng, **kw)
            r.location = ((i - 1) * 3.3, 0, 0)
            r.rotation_euler = (0, 0, deg(yaw))
        shadow_catcher(size=30)
        world(0.25, 0.27, 0.3, 1.0)
        area_light("Key", (5, -8, 6), (0, 0, 1.2), 4200, 8, (1, 0.95, 0.9))
        area_light("Fill", (-6, -6, 3), (0, 0, 1.2), 1400, 8, (0.85, 0.9, 1))
        camera((0, -13.5, 1.9), (0, 0, 1.45), lens=50)
        render(os.path.join(out_dir(), "camel-test.png"))
        sys.exit(0)
    for i, (kind, yaw) in enumerate(((dict(), 20), (dict(lying=True), -25), (dict(lamb=True), 150), (dict(), -70))):
        r = sheep(rng, **kind)
        r.location = ((i - 1.5) * 1.35, 0, 0)
        r.rotation_euler = (0, 0, deg(yaw))
    shadow_catcher(size=20)
    world(0.25, 0.27, 0.3, 1.0)
    area_light("Key", (3, -5, 4), (0, 0, 0.5), 1400, 5, (1, 0.95, 0.9))
    area_light("Fill", (-4, -4, 2), (0, 0, 0.5), 500, 5, (0.85, 0.9, 1))
    camera((0, -6.6, 1.0), (0, 0, 0.45), lens=50)
    render(os.path.join(out_dir(), "animals-test.png"))
