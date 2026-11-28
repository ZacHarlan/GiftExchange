"""The landing page's picture: the Christmas tree in a firelit room at night -> room.png (16:9).

A painted fireplace with a fire burning, stockings and a garland on the mantel, a wreath
above it; the decorated tree and its presents (the same tree as hero.py); a window with snow
falling outside. Lit only by the fire, the candles and the tree's own lights.
Lengths are in the tree's units (it is 4.8 tall): about 0.45 m each.
    ART_SAMPLES=48 ART_SCALE=40 bash art/render.sh room     # a quick look
"""
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *  # noqa: E402,F403
import animals  # noqa: E402  (blended(): soft organic volumes)
import countdown as land  # noqa: E402  (stone walls, natural materials, strands)
import hero  # noqa: E402  (the tree and its presents)

from mathutils import noise  # noqa: E402

OUT = out_dir()
WALL_Y = 3.7                       # the back wall
FIRE_X = -6.0                      # centre of the fireplace
WINDOW_X = 6.4


def wood_floor():
    """Wide oak boards running towards the wall, waxed enough to hold the reflections of the lights."""
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, -6, 0))
    o = bpy.context.object
    o.name = "Floor"
    o.scale = (44, 30, 1)
    m = principled("Boards", (0.1, 0.05, 0.022), roughness=0.3, specular=0.5)
    nt = m.node_tree
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Rotation"].default_value = (0, 0, math.radians(90))
    brick = nt.nodes.new("ShaderNodeTexBrick")
    brick.offset = 0.37
    brick.inputs["Color1"].default_value = (0.07, 0.033, 0.014, 1)
    brick.inputs["Color2"].default_value = (0.125, 0.06, 0.026, 1)
    brick.inputs["Mortar"].default_value = (0.02, 0.01, 0.005, 1)
    brick.inputs["Scale"].default_value = 1.0
    brick.inputs["Mortar Size"].default_value = 0.012
    brick.inputs["Brick Width"].default_value = 7.0
    brick.inputs["Row Height"].default_value = 0.62
    grain = nt.nodes.new("ShaderNodeTexNoise")
    grain.inputs["Scale"].default_value = 3.0
    grain.inputs["Detail"].default_value = 9.0
    stretch = nt.nodes.new("ShaderNodeMapping")
    stretch.inputs["Scale"].default_value = (22.0, 0.5, 1.0)
    mix = nt.nodes.new("ShaderNodeMixRGB")
    mix.blend_type = "MULTIPLY"
    mix.inputs["Fac"].default_value = 0.55
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.25
    bump.inputs["Distance"].default_value = 0.02
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
    nt.links.new(mp.outputs["Vector"], brick.inputs["Vector"])
    nt.links.new(tc.outputs["Object"], stretch.inputs["Vector"])
    nt.links.new(stretch.outputs["Vector"], grain.inputs["Vector"])
    nt.links.new(brick.outputs["Color"], mix.inputs["Color1"])
    nt.links.new(grain.outputs["Color"], mix.inputs["Color2"])
    nt.links.new(mix.outputs["Color"], bsdf(m).inputs["Base Color"])
    nt.links.new(brick.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf(m).inputs["Normal"])
    # Object coordinates of a scaled plane run -0.5..0.5: undo the scale so boards keep their size.
    bpy.ops.object.transform_apply(scale=True)
    assign(o, m)


def walls(mats):
    """Deep red plaster above a dark panelled dado."""
    plaster = land.varied("WallRed", (0.1, 0.014, 0.018), (0.2, 0.035, 0.035), roughness=0.85, bump=0.25, bump_scale=5.0, tex_scale=0.6, per_object=0.0)
    oak = land.varied("Panelling", (0.05, 0.024, 0.01), (0.13, 0.065, 0.028), roughness=0.5, bump=0.4, bump_scale=30.0, tex_scale=4.0)
    assign(cube("BackWall", (48, 0.4, 16), (0, WALL_Y + 0.2, 8)), plaster)
    assign(cube("Dado", (48, 0.12, 2.5), (0, WALL_Y - 0.06, 1.25)), oak)
    assign(cube("DadoRail", (48, 0.26, 0.16), (0, WALL_Y - 0.13, 2.56), bevel=0.04), oak)
    assign(cube("Skirting", (48, 0.2, 0.42), (0, WALL_Y - 0.1, 0.21), bevel=0.03), oak)
    for i in range(-14, 15):                                         # raised panels
        assign(cube("Panel", (1.25, 0.08, 1.55), (i * 1.62, WALL_Y - 0.14, 1.36), bevel=0.05), oak)
    return oak


def flame_material():
    """Fire: white-gold at the root, orange, then red and thinning to nothing at the tip."""
    m = bpy.data.materials.new("Flames")
    nt = m.node_tree
    nt.nodes.clear()
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (1.0, 0.62, 0.18, 1)
    ramp.color_ramp.elements[1].position = 0.9
    ramp.color_ramp.elements[1].color = (0.8, 0.07, 0.005, 1)
    mid = ramp.color_ramp.elements.new(0.35)
    mid.color = (1.0, 0.3, 0.03, 1)
    fade = nt.nodes.new("ShaderNodeValToRGB")
    fade.color_ramp.elements[0].position = 0.1
    fade.color_ramp.elements[0].color = (1, 1, 1, 1)
    fade.color_ramp.elements[1].position = 1.0
    fade.color_ramp.elements[1].color = (0, 0, 0, 1)
    emit = nt.nodes.new("ShaderNodeEmission")
    emit.inputs["Strength"].default_value = 5.0
    clear = nt.nodes.new("ShaderNodeBsdfTransparent")
    mix = nt.nodes.new("ShaderNodeMixShader")
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(tc.outputs["Generated"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["Z"], ramp.inputs["Fac"])
    nt.links.new(sep.outputs["Z"], fade.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], emit.inputs["Color"])
    nt.links.new(fade.outputs["Color"], mix.inputs["Fac"])
    nt.links.new(clear.outputs["BSDF"], mix.inputs[1])
    nt.links.new(emit.outputs["Emission"], mix.inputs[2])
    nt.links.new(mix.outputs["Shader"], out.inputs["Surface"])
    return m


def fireplace(mats, rng):
    """A painted timber surround with slate slips and hearth, a sooty brick firebox, and the fire."""
    x0, x1 = FIRE_X - 2.7, FIRE_X + 2.7
    front = WALL_Y - 1.5
    mid_y = (front + WALL_Y) / 2
    depth = WALL_Y - front

    paint = principled("MantelPaint", (0.62, 0.56, 0.46), roughness=0.38)
    add_bump(paint, scale=60.0, strength=0.04, detail=2.0)
    slate = land.varied("Slate", (0.012, 0.014, 0.016), (0.05, 0.055, 0.06), roughness=0.3, bump=0.3, bump_scale=14.0, tex_scale=2.0, per_object=0.3)
    fy = front + 0.12                                                # face of the surround
    for sx in (-1, 1):                                               # pilasters on plinths, with capitals
        x = FIRE_X + sx * 2.3
        assign(cube("Pilaster", (0.8, 0.34, 3.6), (x, fy, 2.2), bevel=0.02), paint)
        assign(cube("PilasterPanel", (0.5, 0.06, 2.9), (x, fy - 0.18, 2.3), bevel=0.03), paint)
        assign(cube("Plinth", (0.96, 0.44, 0.5), (x, fy - 0.03, 0.25), bevel=0.03), paint)
        assign(cube("Capital", (0.98, 0.46, 0.2), (x, fy - 0.04, 4.02), bevel=0.04), paint)
        assign(cube("Slip", (0.42, 0.2, 3.3), (FIRE_X + sx * 1.7, fy + 0.04, 1.65), bevel=0.01), slate)
    assign(cube("Frieze", (5.4, 0.34, 0.75), (FIRE_X, fy, 3.72), bevel=0.02), paint)
    assign(cube("FriezePanel", (3.2, 0.06, 0.42), (FIRE_X, fy - 0.18, 3.72), bevel=0.03), paint)
    assign(cube("SlipTop", (3.8, 0.2, 0.42), (FIRE_X, fy + 0.04, 3.12), bevel=0.01), slate)
    assign(cube("Cornice", (5.9, 0.6, 0.14), (FIRE_X, fy - 0.1, 4.2), bevel=0.05), paint)
    plaster = bpy.data.materials["WallRed"]
    assign(cube("ChimneyBreast", (6.2, depth - 0.3, 12.6), (FIRE_X, mid_y + 0.15, 3.4 + 6.3), bevel=0.03), plaster)    # above the opening
    brick = land.varied("SootyBrick", (0.012, 0.008, 0.006), (0.07, 0.035, 0.022), roughness=0.95, bump=0.8, bump_scale=10.0, tex_scale=3.0, per_object=0.0)
    for sx in (-1, 1):
        assign(cube("FireboxSide", (0.12, depth, 3.0), (FIRE_X + sx * 1.52, mid_y, 1.5)), brick)
    assign(cube("Firebox", (3.0, 0.2, 3.2), (FIRE_X, WALL_Y - 0.1, 1.6)), brick)
    assign(cube("FireboxFloor", (3.0, depth, 0.12), (FIRE_X, mid_y, 0.06)), brick)
    assign(cube("Hearth", (6.4, 1.5, 0.2), (FIRE_X, front - 0.6, 0.1), bevel=0.03), slate)
    assign(cube("Mantel", (6.5, depth + 0.55, 0.26), (FIRE_X, mid_y - 0.28, 4.4), bevel=0.05), paint)
    # The fire: split logs on iron dogs, and flames.
    iron = principled("Iron", (0.02, 0.02, 0.022), metallic=1.0, roughness=0.5)
    for sx in (-1, 1):
        assign(cube("FireDog", (0.08, 1.2, 0.3), (FIRE_X + sx * 0.8, mid_y - 0.05, 0.27)), iron)
        assign(cylinder("DogFinial", 0.07, 0.9, (FIRE_X + sx * 0.8, front + 0.12, 0.6), verts=12), iron)
    char = land.varied("CharredLog", (0.004, 0.003, 0.002), (0.05, 0.022, 0.01), roughness=0.95, bump=1.0, bump_scale=30.0, tex_scale=8.0)
    for i, (dx, dy, dz, yaw) in enumerate(((-0.1, 0.0, 0.5, 4), (0.15, 0.3, 0.52, -7), (0.0, 0.14, 0.82, 10))):
        log = land.tube("Log", [(FIRE_X + dx - 1.15, mid_y + dy, dz), (FIRE_X + dx + 1.15, mid_y + dy + math.sin(deg(yaw)) * 0.4, dz + 0.04)],
                        0.19 - 0.02 * i, char, resolution=4)
    flames = flame_material()
    waver = bpy.data.textures.get("Waver") or bpy.data.textures.new("Waver", "CLOUDS")
    waver.noise_scale = 0.35
    for i in range(16):
        fx = FIRE_X + rng.uniform(-0.95, 0.95)
        h = rng.uniform(0.7, 1.9) * (1 - 0.4 * abs(fx - FIRE_X))
        lean = rng.uniform(-0.12, 0.12)
        f = animals.blended("Flame", [
            ((fx, mid_y + rng.uniform(-0.2, 0.3), 0.72), (rng.uniform(0.13, 0.22), 0.11, 0.26)),
            ((fx + lean, mid_y + 0.1, 0.72 + h * 0.4), (0.1, 0.07, h * 0.36)),
            ((fx + lean * 2.2, mid_y + 0.1, 0.72 + h * 0.8), (0.045, 0.04, h * 0.3)),
        ], resolution=0.035)
        bend = f.modifiers.new("Waver", "DISPLACE")
        bend.texture, bend.texture_coords, bend.direction, bend.strength, bend.mid_level = waver, "GLOBAL", "X", 0.22, 0.5
        assign(f, flames)
        f.visible_shadow = False
    embers = principled("Embers", (1.0, 0.3, 0.05), emission=(1.0, 0.25, 0.03), emission_strength=9.0)
    for i in range(26):
        e = land.sphere("Ember", rng.uniform(0.04, 0.09), (FIRE_X + rng.uniform(-1.1, 1.1), mid_y + rng.uniform(-0.4, 0.4), 0.16), scale=(1, 1, 0.6), segments=8)
        assign(e, embers)
    point_light("FireGlow", (FIRE_X, front + 0.5, 1.2), 3000, (1.0, 0.42, 0.1), radius=0.45)
    area_light("FireThrow", (FIRE_X, front + 0.2, 1.4), (FIRE_X + 3.0, -6.0, 0.8), 2000, 2.2, (1.0, 0.48, 0.14))
    return front


def greenery(points, mat, rng, radius=0.17, needles=900):
    """A rope of fir: overlapping tufts strung along a line."""
    line = spline_points(points, 14)
    for i, p in enumerate(line[::2]):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=radius * rng.uniform(0.8, 1.15), location=p)
        tuft = bpy.context.object
        tuft.name = "Fir"
        assign(tuft, mat)
        land.strands(tuft, mat, needles // 6, 0.2, seed=i + 1, children=6, thickness=0.011, random_dir=0.45)
    return line


def mantel_dressing(mats, rng, front):
    fir = bpy.data.materials["Needles"]            # the tree's own (it is built first)
    top = 4.53
    # A garland along the mantel's edge, dipping between three fixings, with lights and berries.
    edge = front - 0.42
    line = greenery([(FIRE_X - 3.3, edge, top - 1.0), (FIRE_X - 3.15, edge + 0.1, top + 0.12), (FIRE_X - 1.5, edge + 0.3, top + 0.16),
                     (FIRE_X, edge + 0.25, top + 0.14), (FIRE_X + 1.5, edge + 0.3, top + 0.16), (FIRE_X + 3.15, edge + 0.1, top + 0.12),
                     (FIRE_X + 3.3, edge, top - 1.0)], fir, rng)
    bulb = principled("GarlandBulb", (1, 0.8, 0.5), emission=(1.0, 0.62, 0.25), emission_strength=22)
    berry = principled("Berry", (0.5, 0.01, 0.02), roughness=0.15, coat=1.0)
    for i, p in enumerate(line[3::5]):
        b = land.sphere("Bulb", 0.035, tuple(p + Vector((rng.uniform(-0.08, 0.08), -0.17, rng.uniform(-0.08, 0.08)))), segments=10)
        assign(b, bulb)
        b.visible_shadow = False
    for p in line[1::4]:
        for k in range(3):
            assign(land.sphere("Berry", 0.045, tuple(p + Vector((rng.uniform(-0.1, 0.1), -0.16, rng.uniform(-0.12, 0.08)))), segments=10), berry)
    # Stockings.
    felt = [principled("FeltRed", (0.42, 0.02, 0.03), roughness=0.95, sheen=0.3), principled("FeltGreen", (0.03, 0.16, 0.07), roughness=0.95, sheen=0.3)]
    cuff = principled("Cuff", (0.8, 0.77, 0.7), roughness=1.0, sheen=0.5)
    for i, dx in enumerate((-1.75, -0.2, 1.4)):
        x, y, z = FIRE_X + dx, front - 0.42, 3.2
        sock = animals.blended("Stocking", [
            ((x, y, z + 0.45), (0.2, 0.13, 0.5)), ((x, y, z + 0.05), (0.19, 0.13, 0.3)),
            ((x + 0.17, y, z - 0.2), (0.32, 0.13, 0.19)), ((x + 0.36, y, z - 0.2), (0.17, 0.125, 0.16)),
        ], resolution=0.03)
        assign(sock, felt[i % 2])
        band = animals.blended("StockingCuff", [((x, y, z + 0.82), (0.25, 0.17, 0.17))], resolution=0.03)
        assign(band, cuff)
        animals.grow(band, cuff, 1600, 0.035, 14, 0.004, clump=0.2, seed=i + 3, spread=0.5)
        land.tube("Loop", [(x - 0.12, y + 0.05, z + 0.9), (x - 0.16, y + 0.1, z + 1.12)], 0.012, cuff, resolution=3)
    # Candles in brass sticks, burning.
    wax = principled("Wax", (0.82, 0.74, 0.58), roughness=0.5)
    brass = gold("Brass", roughness=0.3)
    for dx, h in ((-2.45, 0.95), (-2.05, 0.65), (2.2, 0.8), (2.6, 1.1)):
        x, y = FIRE_X + dx, front + 0.45
        assign(cylinder("Stick", 0.17, 0.07, (x, y, top + 0.035), verts=24), brass)
        assign(cylinder("StickStem", 0.05, 0.22, (x, y, top + 0.16), verts=16), brass)
        assign(cylinder("Candle", 0.062, h, (x, y, top + 0.27 + h / 2), verts=20), wax)
        fl = land.sphere("CandleFlame", 0.035, (x, y, top + 0.27 + h + 0.085), scale=(0.8, 0.8, 2.2), segments=12)
        assign(fl, mats["flame"])
        fl.visible_shadow = False
        point_light("CandleLight", (x, y - 0.08, top + 0.27 + h + 0.1), 55, (1.0, 0.6, 0.25), radius=0.04)
    # A wreath on the chimney breast.
    cx, cz, R = FIRE_X, 6.6, 0.95
    ring = [(cx + R * math.cos(a), front - 0.2, cz + R * math.sin(a)) for a in [2 * math.pi * k / 16 for k in range(17)]]
    wl = greenery(ring, fir, rng, radius=0.2, needles=1100)
    for i, p in enumerate(wl[2::5]):
        b = land.sphere("WreathBulb", 0.035, tuple(p + Vector((0, -0.2, 0))), segments=10)
        assign(b, bulb)
        b.visible_shadow = False
    for p in wl[4::7]:
        assign(land.sphere("WreathBerry", 0.055, tuple(p + Vector((rng.uniform(-0.06, 0.06), -0.19, rng.uniform(-0.06, 0.06)))), segments=10), berry)
    ribbon = principled("WreathRibbon", (0.5, 0.02, 0.03), roughness=0.4, sheen=0.5)
    for sx in (-1, 1):                                               # a simple bow: two loops, two tails
        loop = land.sphere("BowLoop", 0.2, (cx + sx * 0.2, front - 0.42, cz - R + 0.05), scale=(1.15, 0.35, 0.62), segments=20)
        loop.rotation_euler = (0, deg(sx * -18), 0)
        assign(loop, ribbon)
        land.tube("BowTail", [(cx + sx * 0.03, front - 0.42, cz - R), (cx + sx * 0.2, front - 0.44, cz - R - 0.35), (cx + sx * 0.28, front - 0.42, cz - R - 0.62)],
                  0.045, ribbon, resolution=3)
    assign(land.sphere("BowKnot", 0.085, (cx, front - 0.46, cz - R + 0.03), segments=14), ribbon)


def window(mats, rng, oak):
    """A tall sash window: a snowy night outside (painted flat behind the glazing bars), a candle on
    the sill, heavy curtains."""
    w, z0, z1 = 3.3, 2.75, 8.6
    paint = principled("WindowPaint", (0.5, 0.46, 0.4), roughness=0.5)
    # Outside: deep blue dusk-dark, a snowy hedge line, flakes falling.
    night = bpy.data.materials.new("NightOutside")
    nt = night.node_tree
    nt.nodes.clear()
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = (0.07, 0.13, 0.3, 1)
    ramp.color_ramp.elements[1].color = (0.012, 0.03, 0.1, 1)
    emit = nt.nodes.new("ShaderNodeEmission")
    emit.inputs["Strength"].default_value = 1.1
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(tc.outputs["Generated"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["Z"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], emit.inputs["Color"])
    nt.links.new(emit.outputs["Emission"], out.inputs["Surface"])
    assign(cube("Outside", (w, 0.04, z1 - z0), (WINDOW_X, WALL_Y - 0.02, (z0 + z1) / 2)), night)
    snow = principled("Snow", (0.75, 0.82, 0.95), roughness=0.6, emission=(0.16, 0.22, 0.4), emission_strength=0.4)
    # Firs beyond the garden: dark shapes against the night, the nearer ones a shade darker.
    fir_near = principled("FirNear", (0.01, 0.02, 0.03), roughness=1.0, specular=0.0, emission=(0.012, 0.03, 0.07), emission_strength=1.0)
    fir_far = principled("FirFar", (0.02, 0.04, 0.07), roughness=1.0, specular=0.0, emission=(0.03, 0.06, 0.14), emission_strength=1.0)
    for i in range(7):
        x = WINDOW_X - w / 2 + (w * (i + 0.5) / 7) + rng.uniform(-0.2, 0.2)
        h = rng.uniform(1.6, 3.4)
        bpy.ops.mesh.primitive_cone_add(vertices=14, radius1=min(h * 0.3, w / 9), radius2=0.0, depth=h, location=(x, WALL_Y - 0.05, z0 + h / 2))
        bpy.context.object.scale = (1, 0.02, 1)
        bpy.context.object.visible_shadow = False
        assign(bpy.context.object, fir_far if i % 2 else fir_near)
    flake = principled("Flake", (1, 1, 1), emission=(0.8, 0.88, 1.0), emission_strength=1.6)
    for i in range(70):
        f = land.sphere("Flake", rng.uniform(0.012, 0.028), (WINDOW_X + rng.uniform(-w / 2 + 0.1, w / 2 - 0.1), WALL_Y - 0.09, rng.uniform(z0 + 0.1, z1 - 0.1)), segments=6)
        assign(f, flake)
    # Frame, sash bars, sill with a drift of snow outside it.
    for sx in (-1, 1):
        assign(cube("Jamb", (0.3, 0.5, z1 - z0 + 0.3), (WINDOW_X + sx * (w / 2 + 0.15), WALL_Y - 0.1, (z0 + z1) / 2), bevel=0.04), paint)
        assign(cube("Stile", (0.09, 0.1, z1 - z0), (WINDOW_X + sx * w / 6, WALL_Y - 0.16, (z0 + z1) / 2)), paint)
    assign(cube("Head", (w + 0.9, 0.55, 0.34), (WINDOW_X, WALL_Y - 0.12, z1 + 0.17), bevel=0.05), paint)
    assign(cube("Sill", (w + 1.0, 0.95, 0.2), (WINDOW_X, WALL_Y - 0.3, z0 - 0.1), bevel=0.05), paint)
    for k in range(1, 4):
        assign(cube("Bar", (w, 0.1, 0.09), (WINDOW_X, WALL_Y - 0.16, z0 + (z1 - z0) * k / 4)), paint)
    assign(cube("MeetingRail", (w, 0.14, 0.2), (WINDOW_X, WALL_Y - 0.18, (z0 + z1) / 2)), paint)
    assign(land.sphere("SillSnow", 1.0, (WINDOW_X, WALL_Y - 0.06, z0), scale=(w / 2, 0.04, 0.22)), snow)
    area_light("Moon", (WINDOW_X, WALL_Y - 0.6, 6.0), (WINDOW_X - 3.0, -3.0, 0.0), 420, 3.0, (0.5, 0.65, 1.0))
    # A candle on the sill.
    wax = bpy.data.materials["Wax"]
    assign(cylinder("SillCandle", 0.09, 0.75, (WINDOW_X - 0.8, WALL_Y - 0.4, z0 + 0.375), verts=20), wax)
    fl = land.sphere("SillFlame", 0.04, (WINDOW_X - 0.8, WALL_Y - 0.4, z0 + 0.86), scale=(0.8, 0.8, 2.2), segments=12)
    assign(fl, mats["flame"])
    fl.visible_shadow = False
    point_light("SillLight", (WINDOW_X - 0.8, WALL_Y - 0.5, z0 + 0.9), 90, (1.0, 0.6, 0.25), radius=0.04)
    # Curtains: heavy velvet in deep folds, drawn back to either side.
    velvet = principled("Velvet", (0.03, 0.085, 0.05), roughness=0.9, sheen=1.0)
    for sx in (-1, 1):
        nx, nz, width = 46, 30, 1.5
        verts, faces = [], []
        for k in range(nz + 1):
            fz = k / nz
            for i in range(nx + 1):
                u = i / nx
                gather = 0.62 + 0.38 * fz ** 0.6                     # caught in a little lower down
                x = WINDOW_X + sx * (w / 2 + 0.55 + (u - 0.5) * width * gather)
                y = WALL_Y - 0.55 + 0.13 * math.sin(u * 23 + 0.4 * math.sin(fz * 3)) + 0.03 * noise.noise(Vector((u * 4, fz * 5, sx)))
                verts.append((x, y, 0.12 + (z1 + 0.5 - 0.12) * fz))
        for k in range(nz):
            for i in range(nx):
                a = k * (nx + 1) + i
                faces.append((a, a + 1, a + nx + 2, a + nx + 1))
        c = land.mesh_object("Curtain", verts, faces)
        sol = c.modifiers.new("Thick", "SOLIDIFY")
        sol.thickness = 0.04
        assign(c, velvet)
    pole = land.tube("CurtainPole", [(WINDOW_X - w / 2 - 1.7, WALL_Y - 0.5, z1 + 0.62), (WINDOW_X + w / 2 + 1.7, WALL_Y - 0.5, z1 + 0.62)], 0.07, gold("PoleBrass", roughness=0.3), resolution=3)


def rug(rng):
    wool = land.varied("Rug", (0.06, 0.008, 0.012), (0.17, 0.03, 0.028), roughness=1.0, bump=0.6, bump_scale=50.0, tex_scale=1.2, per_object=0.0)
    o = cylinder("Rug", 5.4, 0.05, (0, 0.2, 0.03), verts=96)
    o.scale = (1.0, 0.62, 1.0)
    assign(o, wool)
    border = principled("RugBorder", (0.3, 0.2, 0.07), roughness=1.0)
    ring = land.tube("RugEdge", [(5.3 * math.cos(a), 0.2 + 5.3 * 0.62 * math.sin(a), 0.05) for a in [2 * math.pi * k / 40 for k in range(40)]], 0.045, border, resolution=4)
    ring.data.splines[0].use_cyclic_u = True
    inner = land.tube("RugBand", [(4.5 * math.cos(a), 0.2 + 4.5 * 0.62 * math.sin(a), 0.045) for a in [2 * math.pi * k / 40 for k in range(40)]], 0.03, border, resolution=4)
    inner.data.splines[0].use_cyclic_u = True
    animals.grow(o, wool, 30000, 0.035, 8, 0.006, clump=0.1, seed=4, spread=0.6)


def room():
    reset()
    setup_render(res=1800, samples=256)
    s = bpy.context.scene
    s.render.resolution_x, s.render.resolution_y = 3200, 1800
    s.render.film_transparent = False
    s.view_settings.look = "AgX - Medium High Contrast"
    s.view_settings.exposure = -0.1
    world(0.01, 0.012, 0.02, 1.0)
    rng = random.Random(21)
    mats = land.materials()

    # The tree first: hero.py shifts everything in the scene back a little when it places it.
    hero.build_tree_and_gifts(random.Random(12))

    wood_floor()
    oak = walls(mats)
    front = fireplace(mats, rng)
    mantel_dressing(mats, rng, front)
    window(mats, rng, oak)
    rug(rng)

    # A few more presents.
    import gift
    extra = (gift.wrapping_paper((0.03, 0.1, 0.07), (1.0, 0.75, 0.3), "Pine", scale=12), gift.satin("GoldRibbon2", (1.0, 0.68, 0.18)))
    hero.place(hero.closed_gift(*extra, loop_yaw=20), (3.3, 1.2, 0), 25, (0.8, 0.8, 0.9))
    hero.place(hero.closed_gift(gift.wrapping_paper((0.4, 0.02, 0.04), (0.9, 0.9, 0.85), "Scarlet", scale=11), extra[1], loop_yaw=-30), (-2.9, 1.5, 0), -20, (0.7, 0.7, 0.6))

    # Just enough soft light from the room in front to read the presents, as if from a lamp.
    area_light("Lamp", (3.5, -9.0, 5.5), (0, 0.5, 1.5), 260, 6.0, (1.0, 0.78, 0.55))
    # Framed with the tree whole in the upper three quarters and open floor beneath it, where the
    # page sets its title.
    camera((0.0, -11.6, 2.4), (0.0, 0.9, 1.6), lens=25)
    render(os.path.join(OUT, "room.png"))


if __name__ == "__main__":
    room()
