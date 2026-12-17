"""Turn raw Blender renders (art/build/*.png) into web assets (assets/*.webp).

- trims each image to its visible content (shared crop for animation frames)
- adds a bloom glow to bright areas (flames, the open gift's light)
- assembles frame sequences into horizontal sprite sheets
- exports WebP with alpha

Run with system python3 (needs Pillow):  python3 art/post.py
"""
import json
import math
import os
import sys

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageMath, ImageStat

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BUILD = os.path.join(ROOT, "art", "build")
ASSETS = os.path.join(ROOT, "assets")
os.makedirs(ASSETS, exist_ok=True)


def load(name):
    return Image.open(os.path.join(BUILD, name)).convert("RGBA")


def content_box(images, threshold=24):
    """Union bounding box of pixels whose alpha exceeds `threshold` (ignores faint shadow haze)."""
    box = None
    for im in images:
        a = im.getchannel("A").point(lambda v: 255 if v > threshold else 0)
        b = a.getbbox()
        if b is None:
            continue
        box = b if box is None else (min(box[0], b[0]), min(box[1], b[1]), max(box[2], b[2]), max(box[3], b[3]))
    return box


def square_crop(im, box, margin=0.06):
    """Crop to `box`, pad to a centered square with margin."""
    x0, y0, x1, y1 = box
    side = max(x1 - x0, y1 - y0)
    side = int(side * (1 + 2 * margin))
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    left, top = int(cx - side / 2), int(cy - side / 2)
    canvas = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    canvas.paste(im.crop((left, top, left + side, top + side)), (0, 0))
    return edge_fade(canvas)


def edge_fade(im, inner=0.78):
    """Fade alpha to zero toward the edges so faint floor shadows never end in a hard line."""
    w, h = im.size
    mask = Image.new("L", (w, h), 0)
    d = ImageDraw.Draw(mask)
    steps = 30
    for i in range(steps, -1, -1):
        t = i / steps  # 1 = outer edge
        rx, ry = w / 2 * (inner + (1 - inner) * t) * 1.18, h / 2 * (inner + (1 - inner) * t) * 1.18
        d.ellipse((w / 2 - rx, h / 2 - ry, w / 2 + rx, h / 2 + ry), fill=int(255 * (1 - t)))
    mask = mask.filter(ImageFilter.GaussianBlur(w / 40))
    im.putalpha(ImageChops.multiply(im.getchannel("A"), mask))
    return im


def bloom(im, threshold=200, radius=14, strength=1.0, tint=(255, 200, 120)):
    """Bright-pass -> blur -> composite a warm glow under and screen it over the image."""
    lum = im.convert("L")
    alpha = im.getchannel("A")
    bright = ImageChops.multiply(lum.point(lambda v: 255 if v >= threshold else int(v * 0.0)), alpha)
    glow_a = bright.filter(ImageFilter.GaussianBlur(radius))
    glow_a = glow_a.point(lambda v: min(255, int(v * 1.8 * strength)))
    glow = Image.new("RGBA", im.size, (*tint, 0))
    glow.putalpha(glow_a)
    out = Image.alpha_composite(glow, im)
    # Screen the glow onto the RGB so lit areas also brighten slightly.
    rgb = ImageChops.screen(out.convert("RGB"), Image.merge("RGB", [glow_a.point(lambda v: int(v * c / 255 * 0.45)) for c in tint]))
    rgb.putalpha(out.getchannel("A"))
    return rgb


def radial_glow(size, center, radius, color=(255, 205, 120), max_alpha=170):
    g = Image.new("RGBA", size, (*color, 0))
    mask = Image.new("L", size, 0)
    d = ImageDraw.Draw(mask)
    steps = 40
    for i in range(steps, 0, -1):
        r = radius * i / steps
        a = int(max_alpha * (1 - i / steps) ** 1.6)
        d.ellipse((center[0] - r, center[1] - r, center[0] + r, center[1] + r), fill=a)
    g.putalpha(mask.filter(ImageFilter.GaussianBlur(radius / 10)))
    return g


def night_haze(im, depth, color=(26, 40, 78), strength=0.62):
    """Aerial perspective: the further away something is, the more it takes on the colour of
    the night air — so each ridge stands a little paler than the one in front of it.
    `depth` is art/countdown.py's depth picture (black = near, white = far)."""
    far = depth.convert("L").point(lambda v: int(255 * strength * (v / 255) ** 1.25))
    far = far.filter(ImageFilter.GaussianBlur(1.2))
    hazed = Image.composite(Image.new("RGB", im.size, color), im.convert("RGB"), far)
    hazed.putalpha(im.getchannel("A"))
    return hazed


def divide(top, bottom):
    """top * 255 / bottom for two "L" pictures (a weighted average once both have been blurred)."""
    run = getattr(ImageMath, "lambda_eval", None)
    if run:
        return run(lambda a: a["convert"](a["min"](a["t"] * 255 / a["max"](a["b"], 1), 255), "L"), t=top, b=bottom)
    return ImageMath.eval("convert(min(t * 255 / max(b, 1), 255), 'L')", t=top, b=bottom)


def near_mask(depth, size):
    """How much of each pixel belongs to the near layer (the shelter, the rock behind it, the
    ground at our feet): white = near. `depth` is art/countdown.py's depth picture: black is
    16 m from the camera or nearer, white 420 m (stored with the usual screen curve, so grey 48
    is about 29 m and grey 62 about 35 m); its sky is transparent, and counts as far. Things
    stand wholly in one layer or the other; only the open ground passes gradually between."""
    solid = Image.new("RGBA", depth.size, (255, 255, 255, 255))
    solid.alpha_composite(depth.convert("RGBA"))
    d = solid.convert("L").resize(size, Image.BILINEAR)
    mask = d.point(lambda v: 255 if v <= 48 else 0 if v >= 62 else int(255 * (62 - v) / 14))
    return mask.filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(0.8))


def fill_behind(im, hole):
    """The far layer: `im` with the part marked in `hole` (white) painted over from what
    surrounds it — colours and transparency both — so that when the near layer shifts a little
    in front of it, more of the same shows at its edges rather than a gap. (The result is not
    looked at for long: all but a narrow band of it stays hidden.)"""
    keep = ImageChops.invert(hole)
    r, g, b, a = im.split()
    weight = ImageChops.multiply(a, keep)                    # colour counts where it is kept and not sky
    parts = [ImageChops.multiply(c, weight) for c in (r, g, b)]
    out = im.copy()
    known = keep.copy()
    guess = None
    for radius in (5, 12, 28, 64, 150):
        blur = ImageFilter.GaussianBlur(radius)
        w = weight.filter(blur)
        k = keep.filter(blur)
        guess = Image.merge("RGBA", [divide(c.filter(blur), w) for c in parts] + [divide(w, k)])
        newly = ImageChops.multiply(ImageChops.invert(known), k.point(lambda v: 255 if v > 26 else 0))
        out.paste(guess, (0, 0), newly)
        known = ImageChops.lighter(known, newly)
    out.paste(guess, (0, 0), ImageChops.invert(known))      # the middle, never seen
    return out


def flames_out(im, fx, fy):
    """`im` with the watch fire's rendered flames painted out, every bit of them down to the
    stones (countdown.js draws the fire there, alive). (fx, fy) is where the fire sits, as
    fractions of the picture. A flame is the white-hot part of the picture there, and a few
    pixels round it; the ring of stones and the logs stay. Done before the bloom, so no glow of
    the old flames is left standing under the new ones either."""
    w, h = im.size
    x, y = fx * w, fy * h
    box = (int(x - 0.008 * w), int(y - 0.012 * w), int(x + 0.009 * w), int(y + 0.0068 * w))
    r, g, b, _ = im.split()
    hot = ImageChops.darker(ImageChops.darker(r, g), b).point(lambda v: 255 if v > 200 else 0)
    hole = Image.new("L", im.size, 0)
    hole.paste(hot.crop(box), box[:2])
    return fill_behind(im, hole.filter(ImageFilter.MaxFilter(7)))


def tree_sprites(whole, far, near, near_a, size):
    """The trees cut out of the finished picture so countdown.js can sway them in the wind. Uses
    art/build/countdown-trees.png (art/countdown.py, ART_TREES): every tree painted a colour that
    says where it stands. Pixels whose colours are within a few metres of each other are one tree;
    a tree large enough to be seen moving becomes a sprite, from its top down to its foot, or to
    the top of anything drawn over it in a box (the figures that come and go, the living films),
    whichever is higher: below that it stays still in the picture. The sprite's place is painted
    out of its layer (far or near) so that, leaning, it uncovers more of what is behind it. Returns
    far, near and the sprites [(image, box in pixels, hinge row, near?)]."""
    W, H = size
    ids = load("countdown-trees.png").resize((W, H), Image.NEAREST)
    r, g, b, a = ids.split()
    tree = ImageChops.multiply(a.point(lambda v: 255 if v > 128 else 0), b.point(lambda v: 255 if v > 128 else 0))
    # The colours present, and which are one tree (union of colours within 6 steps: about 5 m).
    codes = {}
    rp, gp, tp = r.load(), g.load(), tree.load()
    step = 2                                                    # (every other pixel is enough to find them)
    for y in range(0, H, step):
        for x in range(0, W, step):
            if tp[x, y]:
                c = (rp[x, y], gp[x, y])
                codes[c] = codes.get(c, 0) + 1
    keys = sorted(codes)
    parent = {c: c for c in keys}

    def root(c):
        while parent[c] != c:
            parent[c] = parent[parent[c]]
            c = parent[c]
        return c
    for i, c in enumerate(keys):
        for d in keys[i + 1:]:
            if d[0] - c[0] > 6:
                break
            if abs(d[1] - c[1]) <= 6:
                parent[root(d)] = root(c)
    groups = {}
    for c in keys:
        groups.setdefault(root(c), []).append(c)
    # The boxes drawn over the picture: the stages' patches and the living films (fractions).
    boxes = []
    stages_file = os.path.join(BUILD, "countdown-stages.json")
    if os.path.exists(stages_file):
        boxes += list(json.load(open(stages_file)).values())
    for name in ("countdown-alive.json", "countdown-alive-field.json"):
        if exists(name):
            boxes.append(json.load(open(os.path.join(BUILD, name)))["box"])
    # Each tree large enough to be seen moving gets a number; one pass labels every pixel with it.
    big = [m for m in groups.values() if sum(codes[c] for c in m) * step * step >= 900][:254]
    number = {c: i + 1 for i, m in enumerate(big) for c in m}
    label = Image.new("L", (W, H), 0)
    lp = label.load()
    for y in range(H):
        for x in range(W):
            if tp[x, y]:
                n = number.get((rp[x, y], gp[x, y]))
                if n:
                    lp[x, y] = n
    sprites = []
    for i in range(1, len(big) + 1):
        mask = label.point(lambda v, i=i: 255 if v == i else 0)
        bbox = mask.getbbox()
        if not bbox:
            continue
        x0, y0, x1, y1 = bbox
        hinge = y1
        for fx0, fy0, fx1, fy1 in boxes:
            bx0, by0, bx1, by1 = fx0 * W, fy0 * H, fx1 * W, fy1 * H
            if bx0 < x1 and bx1 > x0 and by0 < hinge and by1 > y0:
                hinge = min(hinge, int(by0))
        if hinge - y0 < 60:
            continue                                            # nothing left above the still part worth swaying
        is_near = sum(ImageStat.Stat(near_a, mask).mean) > 128
        edge = mask.filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(0.8))
        cut = Image.new("L", (W, H), 0)
        cut.paste(edge.crop((0, 0, W, hinge)), (0, 0))
        pad = 3
        box = (max(0, x0 - pad), max(0, y0 - pad), min(W, x1 + pad), hinge)
        src = near if is_near else whole
        sprite = src.crop(box)
        sprite.putalpha(ImageChops.multiply(sprite.getchannel("A"), cut.crop(box)))
        sprites.append((sprite, box, hinge, is_near))
        # Painted out of its layer above the hinge: the far layer is filled from round about; the
        # near layer simply lets the far one show (which is filled behind everything near).
        hole = cut.point(lambda v: 255 if v > 8 else 0).filter(ImageFilter.MaxFilter(5))
        if is_near:
            near.putalpha(ImageChops.multiply(near.getchannel("A"), ImageChops.invert(hole)))
        else:
            far = fill_behind(far, hole)
        print(f"[post] tree {'near' if is_near else 'far'} box {box} hinge {hinge}")
    return far, near, sprites


def star_icon(size):
    """The countdown's app icon: the Star of Bethlehem over the dark hills."""
    big = size * 4
    im = Image.new("RGB", (big, big))
    d = ImageDraw.Draw(im)
    for y in range(big):                                     # night sky, paler towards the hills
        t = y / big
        d.line([(0, y), (big, y)], fill=(int(3 + 26 * t ** 1.5), int(8 + 42 * t ** 1.5), int(28 + 76 * t ** 1.3)))
    cx, cy = big * 0.5, big * 0.4
    glow = Image.new("L", (big, big), 0)
    g = ImageDraw.Draw(glow)
    for radius, level in ((0.34, 60), (0.2, 110), (0.1, 200)):
        g.ellipse((cx - big * radius, cy - big * radius, cx + big * radius, cy + big * radius), fill=level)
    glow = glow.filter(ImageFilter.GaussianBlur(big * 0.06))
    im = Image.composite(Image.new("RGB", (big, big), (255, 236, 196)), im, glow.point(lambda v: int(v * 0.75)))
    rays = Image.new("L", (big, big), 0)
    g = ImageDraw.Draw(rays)
    for dx, dy, length, half in ((0, 1, 0.42, 0.016), (0, -1, 0.3, 0.014), (1, 0, 0.26, 0.013), (-1, 0, 0.26, 0.013),
                                 (0.7, 0.7, 0.11, 0.009), (-0.7, 0.7, 0.11, 0.009), (0.7, -0.7, 0.11, 0.009), (-0.7, -0.7, 0.11, 0.009)):
        tip = (cx + dx * big * length, cy + dy * big * length)
        g.polygon([(cx - dy * big * half, cy + dx * big * half), tip, (cx + dy * big * half, cy - dx * big * half)], fill=255)
    g.ellipse((cx - big * 0.035, cy - big * 0.035, cx + big * 0.035, cy + big * 0.035), fill=255)
    rays = rays.filter(ImageFilter.GaussianBlur(big * 0.004))
    im = Image.composite(Image.new("RGB", (big, big), (255, 250, 236)), im, rays)
    d = ImageDraw.Draw(im)                                   # the hills and the shelter's roof, dark against the sky
    hills = [(0, big)] + [(x, big * (0.84 - 0.05 * math.sin(x / big * 5.2 + 0.6) - 0.025 * math.sin(x / big * 13))) for x in range(0, big + 1, 8)] + [(big, big)]
    d.polygon(hills, fill=(7, 9, 20))
    d.polygon([(big * 0.36, big * 0.8), (big * 0.5, big * 0.715), (big * 0.64, big * 0.8), (big * 0.64, big * 0.9), (big * 0.36, big * 0.9)], fill=(16, 12, 14))
    d.rectangle((big * 0.455, big * 0.8, big * 0.545, big * 0.9), fill=(255, 196, 110))
    return im.resize((size, size), Image.LANCZOS)


def gift_icon(size):
    """The app's icon: the wrapped present on the page's wine-red night."""
    im = Image.new("RGB", (size, size))
    d = ImageDraw.Draw(im)
    for y in range(size):
        t = y / size
        d.line([(0, y), (size, y)], fill=(int(58 - 34 * t), int(13 - 8 * t), int(23 - 13 * t)))
    gift = Image.open(os.path.join(ASSETS, "gift.webp")).convert("RGBA")
    side = int(size * 0.74)
    gift = gift.resize((side, side), Image.LANCZOS)
    im.paste(gift, ((size - side) // 2, (size - side) // 2 + int(size * 0.02)), gift)
    return im


def save(im, name, size):
    im = im.resize((size, size), Image.LANCZOS) if im.width != size else im
    path = os.path.join(ASSETS, name)
    im.save(path, "WEBP", quality=86, method=6)
    print(f"[post] {name}  {im.width}x{im.height}  {os.path.getsize(path) // 1024} KB")


def sprite(frames, name, size):
    sheet = Image.new("RGBA", (size * len(frames), size), (0, 0, 0, 0))
    for i, f in enumerate(frames):
        sheet.paste(f.resize((size, size), Image.LANCZOS), (i * size, 0))
    path = os.path.join(ASSETS, name)
    sheet.save(path, "WEBP", quality=84, method=6)
    print(f"[post] {name}  {len(frames)} frames of {size}px  {os.path.getsize(path) // 1024} KB")


def alive_frames(place="alive"):
    """A living loop: the shelter's (place "alive": art/countdown.py, ART_ALIVE) or the
    shepherds' field's ("watch": ART_ALIVE_FIELD). Each rendered frame is set into the still
    picture, finished exactly like it and cut out again; in-between frames are blended so the loop
    runs at 20 a second; art/film.py then makes each state's film from
    art/build/alive-film/<prefix><state>/. Also writes the film's soft-edged mask and prints its
    box for COUNTDOWN_LAND.<place> in countdown.js."""
    shelter = place == "alive"
    meta_name = "countdown-alive.json" if shelter else "countdown-alive-field.json"
    if not exists(meta_name):
        return
    raw = load("countdown-land.png")
    if not shelter:
        raw = flames_out(raw, 0.2133, 0.6610)             # (the frames have none; nor may their margins)
    depth = load("countdown-depth.png").resize(raw.size, Image.BILINEAR)
    meta = json.load(open(os.path.join(BUILD, meta_name)))
    W, H = 2560, 1440
    k = W / raw.width
    fx0, fy0, fx1, fy1 = meta["box"]
    # The part of the raw picture the frames cover, and a margin so the glow has room.
    bx, by = round(fx0 * raw.width), round(fy0 * raw.height)
    pad = 48
    steps = 4                                               # 5 rendered frames a second -> 20 shown
    states = ("base", "shepherds-manger", "magi-manger") if shelter else ("shepherds", "flock")
    prefix = "" if shelter else "watch-"
    made = {}
    for state in states:
        names = [f"alive/{prefix}{state}-{i:03d}.png" for i in range(meta["frames"])]
        if not exists(*names):
            continue
        out_dir = os.path.join(BUILD, "alive-film", prefix + state)
        os.makedirs(out_dir, exist_ok=True)
        done = []
        for name in names:
            frame = load(name)
            region = (max(0, bx - pad), max(0, by - pad), min(raw.width, bx + frame.width + pad), min(raw.height, by + frame.height + pad))
            piece = raw.crop(region)
            piece.paste(frame, (bx - region[0], by - region[1]))
            piece = night_haze(piece, depth.crop(region))
            piece = bloom(piece, threshold=236, radius=max(6, raw.width // 260), strength=0.6, tint=(255, 190, 110))
            piece = piece.crop((bx - region[0], by - region[1], bx - region[0] + frame.width, by - region[1] + frame.height))
            # To the size it has in the finished picture; a film's sides must be even numbers.
            w, h = int(frame.width * k) // 2 * 2, int(frame.height * k) // 2 * 2
            done.append(piece.convert("RGB").resize((w, h), Image.LANCZOS))
        n = 0
        for i, a in enumerate(done):
            b = done[(i + 1) % len(done)]
            for j in range(steps):
                (a if j == 0 else Image.blend(a, b, j / steps)).save(os.path.join(out_dir, f"{n:04d}.png"))
                n += 1
        made[state] = (n, done[0].size)
        print(f"[post] {place} {state}: {n} frames {done[0].size[0]}x{done[0].size[1]} in {out_dir}")
    if not made:
        return
    w, h = next(iter(made.values()))[1]
    x0, y0 = round(bx * k), round(by * k)
    feather = 22
    edge = Image.new("L", (w, h), 0)
    edge.paste(255, (feather, feather, w - (0 if x0 + w >= W - 2 else feather), h - feather))
    edge = edge.filter(ImageFilter.GaussianBlur(feather / 2.2))
    mask = Image.new("RGBA", (w, h), (255, 255, 255, 0))
    if shelter:
        # Soft at the edges, and only what stands in the near layer (the film rides on it).
        near_a = near_mask(load("countdown-depth.png").resize(raw.size, Image.BILINEAR), (W, H)).filter(ImageFilter.MaxFilter(9))
        mask.putalpha(ImageChops.multiply(edge, near_a.crop((x0, y0, x0 + w, y0 + h))))
    else:
        mask.putalpha(edge)                                 # the field lies wholly in the far layer
    name = "countdown-alive-mask.webp" if shelter else "countdown-watch-mask.webp"
    path = os.path.join(ASSETS, name)
    mask.save(path, "WEBP", quality=90, method=6)
    print(f"[post] {name}  {w}x{h}  {os.path.getsize(path) // 1024} KB"
          f"  box: [{x0 / W:.4f}, {y0 / H:.4f}, {(x0 + w) / W:.4f}, {(y0 + h) / H:.4f}]")


def night_sky(size, seed, notes):
    """The sky behind a day of the Advent calendar (art/advent.py renders none): deep blue paling
    to the horizon, stars, and whatever `notes` asks for — `dawn` (first light low down),
    `star` (x, y, size: the Star of Bethlehem), `glory` (x, y, size: the angel's light) and
    `host` (the heavenly host: a multitude of small lights) and `many` (stars past counting, with
    the Milky Way)."""
    import random
    w, h = size
    rng = random.Random(seed)
    top, low = (5, 8, 26), (30, 46, 96)
    if notes.get("dawn"):
        top, low = ((16, 26, 62), (86, 104, 160)) if notes.get("bright") else ((9, 14, 40), (52, 70, 128))
    column = Image.new("RGB", (1, h))
    for y in range(h):
        t = (y / (h * 0.72)) ** 1.6 if y < h * 0.72 else 1.0
        rgb = [top[i] + (low[i] - top[i]) * min(1.0, t) for i in range(3)]
        if notes.get("dawn"):                      # warmth where the sun will come
            k = max(0.0, (y - h * (0.38 - notes.get("rise", 0.0))) / (h * 0.34))     # `rise`: the light stands higher
            k = min(1.0, k) ** 1.5 * (0.95 if notes.get("bright") else 0.6)
            rgb = [rgb[i] + ((255, 176, 112)[i] - rgb[i]) * k for i in range(3)]
        column.putpixel((0, y), tuple(int(v) for v in rgb))
    sky = column.resize((w, h), Image.BILINEAR).convert("RGBA")

    stars = Image.new("RGBA", size, (0, 0, 0, 0))
    d = ImageDraw.Draw(stars)
    count = 500 if notes.get("dawn") else 420 if notes.get("many") else 1500
    for _ in range(count):
        x, y = rng.uniform(0, w), rng.uniform(0, h * 0.8)
        b = rng.random() ** 3
        r = (0.5 + 1.5 * b) * w / 1920
        a = int((70 + 185 * b) * (1 - 0.6 * y / (h * 0.8)) * (0.45 if notes.get("dawn") else 1.0))
        tint = rng.choice([(255, 255, 255), (210, 225, 255), (255, 240, 215)])
        d.ellipse((x - r, y - r, x + r, y + r), fill=(*tint, a))
    sky = Image.alpha_composite(sky, stars.filter(ImageFilter.GaussianBlur(0.6 * w / 1920)))

    if notes.get("many"):
        # Stars past counting (Genesis 15:5): the Milky Way, a river of faint stars and soft light
        # slanting up the sky, and many more stars over all of it.
        band = Image.new("RGBA", size, (0, 0, 0, 0))
        fine = Image.new("RGBA", size, (0, 0, 0, 0))
        d = ImageDraw.Draw(fine)
        slope, x_mid, y_mid = -0.55, w * 0.56, h * 0.3
        for _ in range(240):
            t = rng.uniform(-0.75, 0.75) * w
            off = rng.gauss(0, 0.045) * w
            x, y = x_mid + t - off * slope * 0.5, y_mid + t * slope + off
            r = rng.uniform(0.03, 0.085) * w
            tint = rng.choice([(150, 170, 230), (190, 190, 225), (225, 205, 190)])
            band = Image.alpha_composite(band, radial_glow(size, (x, y), r, color=tint, max_alpha=int(rng.uniform(9, 20))))
        for _ in range(9000):
            t = rng.uniform(-0.8, 0.8) * w
            off = rng.gauss(0, 0.06) * w
            if abs(off) < 0.012 * w and rng.random() < 0.55:        # the dark lane down its middle
                continue
            x, y = x_mid + t - off * slope * 0.5, y_mid + t * slope + off
            if not (0 <= x < w and 0 <= y < h * 0.8):
                continue
            b = rng.random() ** 4
            r = (0.35 + 0.8 * b) * w / 1920
            d.ellipse((x - r, y - r, x + r, y + r), fill=(235, 238, 255, int((45 + 150 * b) * (1 - 0.5 * y / (h * 0.8)))))
        for _ in range(4200):                              # most of them faint; a few great ones
            x, y = rng.uniform(0, w), rng.uniform(0, h * 0.8)
            b = rng.random() ** 7
            r = (0.3 + 1.9 * b) * w / 1920
            tint = rng.choice([(255, 255, 255), (205, 222, 255), (255, 236, 205)])
            d.ellipse((x - r, y - r, x + r, y + r), fill=(*tint, int((22 + 233 * b) * (1 - 0.55 * y / (h * 0.8)))))
        sky = Image.alpha_composite(sky, band.filter(ImageFilter.GaussianBlur(10 * w / 1920)))
        sky = Image.alpha_composite(sky, fine.filter(ImageFilter.GaussianBlur(0.45 * w / 1920)))

    if notes.get("host"):
        lights = Image.new("RGBA", size, (0, 0, 0, 0))
        gx, gy = (notes["glory"][0] * w, notes["glory"][1] * h) if notes.get("glory") else (w / 2, h * 0.2)
        for _ in range(170):
            # Gathered about the glory, thinning outwards in a great arc over the fields.
            ang, far = rng.uniform(0, 2 * math.pi), rng.random() ** 0.7 * w * (0.62 if notes.get("wide") else 0.5)
            x, y = gx + math.cos(ang) * far, gy + math.sin(ang) * far * 0.42
            if not (0 < x < w and 0 < y < h * 0.74):
                continue
            r = rng.uniform(5, 15) * w / 1920 * (1.25 - far / w)
            lights = Image.alpha_composite(lights, radial_glow(size, (x, y), r * 3.4, color=(255, 232, 178), max_alpha=int(rng.uniform(120, 230))))
            ImageDraw.Draw(lights).ellipse((x - r * 0.3, y - r * 0.3, x + r * 0.3, y + r * 0.3), fill=(255, 252, 240, 255))
        sky = Image.alpha_composite(sky, lights)

    if notes.get("glory"):
        x, y, k = notes["glory"]
        for radius, alpha, color in ((0.6, 120, (255, 226, 170)), (0.28, 200, (255, 240, 205)), (0.1, 255, (255, 252, 240))):
            sky = Image.alpha_composite(sky, radial_glow(size, (x * w, y * h), radius * k * w, color=color, max_alpha=alpha))

    if notes.get("star"):
        x, y, k = notes["star"]
        cx, cy = x * w, y * h
        sky = Image.alpha_composite(sky, radial_glow(size, (cx, cy), 0.2 * k * w, color=(190, 210, 255), max_alpha=70))
        sky = Image.alpha_composite(sky, radial_glow(size, (cx, cy), 0.05 * k * w, color=(255, 248, 230), max_alpha=255))
        rays = Image.new("RGBA", size, (0, 0, 0, 0))
        d = ImageDraw.Draw(rays)
        for length, breadth, ang in ((0.2, 0.0045, 90), (0.2, 0.0045, 270), (0.11, 0.0035, 0), (0.11, 0.0035, 180),
                                     (0.05, 0.0025, 45), (0.05, 0.0025, 135), (0.05, 0.0025, 225), (0.05, 0.0025, 315)):
            a = math.radians(ang)
            tip = (cx + math.cos(a) * length * k * w, cy - math.sin(a) * length * k * w)
            side = (math.sin(a) * breadth * k * w, math.cos(a) * breadth * k * w)
            d.polygon([(cx - side[0], cy - side[1]), tip, (cx + side[0], cy + side[1])], fill=(255, 250, 238, 235))
        sky = Image.alpha_composite(sky, rays.filter(ImageFilter.GaussianBlur(1.3 * w / 1920)))
        core = Image.new("RGBA", size, (0, 0, 0, 0))
        r = 0.006 * k * w
        ImageDraw.Draw(core).ellipse((cx - r, cy - r, cx + r, cy + r), fill=(255, 255, 255, 255))
        sky = Image.alpha_composite(sky, core.filter(ImageFilter.GaussianBlur(r / 3)))
    return sky


# What the scroll says, in the consonants a scribe of that age wrote (no vowel points, no verse
# numbers), from Isaiah: 7:14-15 and 11:1-2; 9:1-2 and 40:3; 9:5-6 (Hebrew numbering) — the virgin
# shall conceive, the people that walked in darkness, unto us a child is born.
SCROLL_COLUMNS = [
    "לכן יתן אדני הוא לכם אות הנה העלמה הרה וילדת בן וקראת שמו עמנו אל חמאה ודבש יאכל לדעתו מאוס ברע ובחור בטוב "
    "ויצא חטר מגזע ישי ונצר משרשיו יפרה ונחה עליו רוח יהוה רוח חכמה ובינה רוח עצה וגבורה רוח דעת ויראת יהוה",
    "העם ההלכים בחשך ראו אור גדול ישבי בארץ צלמות אור נגה עליהם הרבית הגוי לו הגדלת השמחה שמחו לפניך כשמחת בקציר "
    "קול קורא במדבר פנו דרך יהוה ישרו בערבה מסלה לאלהינו",
    "כי ילד ילד לנו בן נתן לנו ותהי המשרה על שכמו ויקרא שמו פלא יועץ אל גבור אבי עד שר שלום "
    "לםרבה המשרה ולשלום אין קץ על כסא דוד ועל ממלכתו להכין אתה ולסעדה במשפט ובצדקה מעתה ועד עולם קנאת יהוה צבאות תעשה זאת",
]


def scroll_text():
    """art/build/scroll-text.png: three columns of Hebrew on bare skin, read from the right,
    the letters hanging from lines scored across as a scribe ruled them."""
    import random
    from PIL import ImageFont
    # (New Peninim's square letters, thick across and thin down, are the nearest here to a scribe's hand.)
    font_path = next((p for p in ("/System/Library/Fonts/Supplemental/NewPeninimMT.ttc", "/System/Library/Fonts/SFHebrew.ttf", "/System/Library/Fonts/Supplemental/Raanana.ttc",
                                  "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf") if os.path.exists(p)), None)
    W, H = 2400, 1300
    im = Image.new("RGB", (W, H), (255, 255, 255))
    d = ImageDraw.Draw(im)
    rng = random.Random(7)
    size = 72
    font = ImageFont.truetype(font_path, size, index=3 if font_path.endswith("NewPeninimMT.ttc") else 0) if font_path else ImageFont.load_default()   # (its bold: a reed pen's weight)
    margin, gap, top, pitch = 150, 110, 115, 97
    col_w = (W - 2 * margin - 2 * gap) // 3
    ink = (38, 26, 16)
    for c, text in enumerate(SCROLL_COLUMNS):
        right = W - margin - c * (col_w + gap)
        lines, line = [], ""
        for word in text.split():
            trial = (line + " " + word).strip()
            if d.textlength(trial[::-1], font=font) > col_w and line:
                lines.append(line)
                line = word
            else:
                line = trial
        lines.append(line)
        for i, ln in enumerate(lines):
            y = top + i * pitch
            if y > H - 180:
                break
            d.line([(right - col_w, y), (right, y)], fill=(226, 214, 196), width=2)      # the scored line
            shown = ln[::-1]                                # drawn left to right, so turned about
            x = right - d.textlength(shown, font=font)
            d.text((x + rng.uniform(-3, 3), y + 4 + rng.uniform(-2, 2)), shown, font=font, fill=ink)
    im = im.filter(ImageFilter.GaussianBlur(0.8))           # ink sinks into the skin a little
    os.makedirs(BUILD, exist_ok=True)
    path = os.path.join(BUILD, "scroll-text.png")
    im.save(path)
    print(f"[post] scroll-text.png  {W}x{H}")


def tablet_text():
    """art/build/tablet-text.png: what Zechariah wrote on the writing tablet (Luke 1:63), "John is
    his name", as a stylus leaves it in wax: thin strokes, not quite even. Black on white; the
    render turns it into scratches."""
    from PIL import ImageFont
    import random
    font_path = next((p for p in ("/System/Library/Fonts/Supplemental/NewPeninimMT.ttc", "/System/Library/Fonts/SFHebrew.ttf",
                                  "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf") if os.path.exists(p)), None)
    W, H = 1600, 1120
    im = Image.new("L", (W, H), 255)
    rng = random.Random(3)
    font = ImageFont.truetype(font_path, 300) if font_path else ImageFont.load_default()
    x = W - 170
    for word in ("יוחנן", "שמו"):                              # right to left, a word at a time, each a little off the line
        layer = Image.new("L", (W, H), 255)
        d = ImageDraw.Draw(layer)
        shown = word[::-1]
        width = d.textlength(shown, font=font)
        x -= width
        d.text((x, H * 0.34 + rng.uniform(-18, 18)), shown, font=font, fill=0)
        im = ImageChops.darker(im, layer.rotate(rng.uniform(-2.0, 2.0), fillcolor=255, center=(x + width / 2, H / 2)))
        x -= 150
    im = im.filter(ImageFilter.GaussianBlur(1.2))
    path = os.path.join(BUILD, "tablet-text.png")
    im.convert("RGB").save(path)
    print(f"[post] tablet-text.png  {W}x{H}")


def decree_text():
    """art/build/decree-text.png: Caesar's decree as Luke gives it (2:1, 2:3), in Greek capitals
    with no spaces between the words, as public notices of the time were written."""
    from PIL import ImageFont
    font_path = next((p for p in ("/System/Library/Fonts/Supplemental/Times New Roman.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf") if os.path.exists(p)), None)
    W, H = 1000, 1360
    im = Image.new("RGB", (W, H), (176, 146, 100))
    d = ImageDraw.Draw(im)
    ink = (36, 22, 12)
    head = ImageFont.truetype(font_path, 118) if font_path else ImageFont.load_default()
    body = ImageFont.truetype(font_path, 92) if font_path else ImageFont.load_default()
    y = 70
    for line in ("ΔΟΓΜΑ", "ΚΑΙΣΑΡΟΣ", "ΑΥΓΟΥΣΤΟΥ"):
        d.text(((W - d.textlength(line, font=head)) / 2, y), line, font=head, fill=ink)
        y += 138
    y += 40
    text = "ΑΠΟΓΡΑΦΕΣΘΑΙΠΑΣΑΝΤΗΝΟΙΚΟΥΜΕΝΗΝΚΑΙΠΟΡΕΥΕΣΘΑΙΠΑΝΤΑΣΑΠΟΓΡΑΦΕΣΘΑΙΕΚΑΣΤΟΝΕΙΣΤΗΝΕΑΥΤΟΥΠΟΛΙΝ"
    line = ""
    for ch in text:
        if d.textlength(line + ch, font=body) > W - 150:
            d.text((80, y), line, font=body, fill=ink)
            y += 108
            line = ""
        line += ch
    d.text((80, y), line, font=body, fill=ink)
    im = im.filter(ImageFilter.GaussianBlur(0.9))
    os.makedirs(BUILD, exist_ok=True)
    im.save(os.path.join(BUILD, "decree-text.png"))
    print(f"[post] decree-text.png  {W}x{H}")


def advent_pictures(days=None):
    """assets/advent-NN.webp (and NNb, the same moment a breath later) from art/build."""
    # Since 2026-12-17 the calendar's pictures are photographs (art/advent-photo-prompts.md), not
    # these renders: writing over them takes the owner's say-so, given as ART_ADVENT_REPLACE_PHOTOS=1.
    if os.environ.get("ART_ADVENT_REPLACE_PHOTOS") != "1":
        sys.exit("[post] advent: assets/advent-NN.webp are photographs now; not replacing them with renders "
                 "(set ART_ADVENT_REPLACE_PHOTOS=1 to do it anyway).")
    notes =json.load(open(os.path.join(BUILD, "advent.json"))) if exists("advent.json") else {}
    W, H = 1600, 900
    for day in range(1, 26):
        key = f"{day:02d}"
        if days and day not in days:
            continue
        first = None
        for suffix in ("", "b"):
            if not exists(f"advent-{key}{suffix}.png") or (suffix and first is None):
                continue
            land = load(f"advent-{key}{suffix}.png")
            land = bloom(land, threshold=236, radius=max(6, land.width // 240), strength=0.6, tint=(255, 190, 110))
            sky = night_sky(land.size, 1000 + day, notes.get(key, {}))
            im = Image.alpha_composite(sky, land)
            # The great lights spill a little over the land in front of them.
            shine = notes.get(key, {}).get("shine")       # a light inside the picture itself (the angel, indoors)
            if shine:
                x, y, k = shine
                for radius, alpha in ((0.5, 90), (0.22, 150), (0.08, 230)):
                    im = Image.alpha_composite(im, radial_glow(land.size, (x * land.width, y * land.height), radius * k * land.width, color=(255, 240, 205), max_alpha=alpha))
            spill = notes.get(key, {}).get("glory") or notes.get(key, {}).get("star")
            if spill:
                x, y, k = spill
                glow = radial_glow(land.size, (x * land.width, y * land.height), 0.3 * k * land.width, color=(255, 236, 196), max_alpha=46)
                im = Image.alpha_composite(im, glow)
            # Darkened a little at the corners, so the eye stays in the middle of the door.
            shade = Image.new("L", (64, 36), 0)
            ImageDraw.Draw(shade).ellipse((-14, -10, 78, 46), fill=255)
            shade = shade.filter(ImageFilter.GaussianBlur(9)).resize(im.size, Image.BILINEAR)
            dark = Image.new("RGBA", im.size, (4, 6, 16, 255))
            im = Image.composite(im, Image.blend(im, dark, 0.5), shade).convert("RGB").resize((W, H), Image.LANCZOS)
            # The second picture is only ever a breath away from the first: where the render
            # came out further off (a lamp in a small room), it is drawn back towards it.
            if suffix == "":
                first = im
            else:
                from PIL import ImageStat
                apart = sum(ImageStat.Stat(ImageChops.difference(first, im)).mean) / 3
                if apart > 2.5:
                    im = Image.blend(first, im, 2.5 / apart)
            path = os.path.join(ASSETS, f"advent-{key}{suffix}.webp")
            im.save(path, "WEBP", quality=80, method=6)
            print(f"[post] advent-{key}{suffix}.webp  {W}x{H}  {os.path.getsize(path) // 1024} KB")


def exists(*names):
    return all(os.path.exists(os.path.join(BUILD, n)) for n in names)


def main():
    # `python3 art/post.py hero countdown` rebuilds only those; with no names, everything that
    # has a render in art/build. (Never rebuild a picture nobody asked for: an old render lying
    # in art/build would silently replace the art on the live page.)
    only = set(sys.argv[1:])
    want = lambda scene: not only or scene in only

    if want("gift") and exists("gift.png", "gift-open.png"):
        closed, opened = load("gift.png"), load("gift-open.png")
        box = content_box([closed, opened])
        save(square_crop(closed, box), "gift.webp", 440)
        o = square_crop(opened, box)
        # Light pouring out of the box: radial glow behind, bloom on top.
        bright_box = o.convert("L").point(lambda v: 255 if v > 235 else 0).getbbox()
        if bright_box:
            c = ((bright_box[0] + bright_box[2]) / 2, (bright_box[1] + bright_box[3]) / 2 - o.height * 0.12)
            o = Image.alpha_composite(radial_glow(o.size, c, o.width * 0.55), o)
        save(edge_fade(bloom(o, threshold=225, radius=o.width // 28, strength=1.2), inner=0.7), "gift-open.webp", 440)

    for still in ("latkes", "gelt", "gelt-coin"):
        if want(still.split("-")[0]) and exists(f"{still}.png"):
            im = load(f"{still}.png")
            save(square_crop(im, content_box([im])), f"{still}.webp", 400 if still != "gelt-coin" else 160)

    if want("hero") and exists("hero.png"):
        im = load("hero.png")
        x0, y0, x1, y1 = content_box([im])
        pad = int((x1 - x0) * 0.06)
        x0, y0, x1, y1 = x0 - pad, y0 - pad, x1 + pad, y1 + pad
        # Grow the box to the header's fixed 1000x475 aspect (index.html declares that size).
        w, h = 1000, 475
        if (x1 - x0) / (y1 - y0) < w / h:
            grow = (y1 - y0) * w / h - (x1 - x0)
            x0, x1 = x0 - grow / 2, x1 + grow / 2
        else:
            grow = (x1 - x0) * h / w - (y1 - y0)
            y0, y1 = y0 - grow / 2, y1 + grow / 2
        canvas = Image.new("RGBA", (int(x1 - x0), int(y1 - y0)), (0, 0, 0, 0))
        canvas.paste(im, (int(-x0), int(-y0)))
        im = bloom(canvas, threshold=235, radius=max(4, canvas.width // 180), strength=0.8)
        im = edge_fade(im, inner=0.93)
        im = im.resize((w, h), Image.LANCZOS)
        im.save(os.path.join(ASSETS, "hero.webp"), "WEBP", quality=86, method=6)
        print(f"[post] hero.webp  {im.width}x{im.height}  {os.path.getsize(os.path.join(ASSETS, 'hero.webp')) // 1024} KB")

    if want("share") and exists("share.png", "share-countdown.png", "countdown-strip.png"):
        # Screenshots taken by art/share.js. Link previews want plain JPEGs, 1200x630.
        for name in ("share", "share-countdown"):
            im = load(f"{name}.png").convert("RGB").resize((1200, 630), Image.LANCZOS)
            path = os.path.join(ASSETS, f"{name}.jpg")
            im.save(path, "JPEG", quality=84, optimize=True, progressive=True)
            print(f"[post] {name}.jpg  {im.width}x{im.height}  {os.path.getsize(path) // 1024} KB")
        # The countdown button's background: the band of the picture with the shelter in it.
        im = load("countdown-strip.png").convert("RGB")
        w, h = im.size
        im = im.crop((0, int(h * 0.36), w, int(h * 0.86))).resize((1280, 400), Image.LANCZOS)
        path = os.path.join(ASSETS, "countdown-strip.webp")
        im.save(path, "WEBP", quality=78, method=6)
        print(f"[post] countdown-strip.webp  {im.width}x{im.height}  {os.path.getsize(path) // 1024} KB")

    # The Advent calendar's door: the render cut down the middle into its two leaves, the foot
    # of each a little darker where damp and dirt have got into the wood.
    if want("door") and exists("door.png"):
        im = load("door.png").convert("RGB")
        shade = Image.linear_gradient("L").resize(im.size)                    # black at the top, white at the foot
        shade = shade.point(lambda v: 255 - int(max(0, v - 150) * 0.9))
        im = ImageChops.multiply(im, Image.merge("RGB", (shade, shade, shade)))
        half = im.width // 2
        for name, box in (("advent-door-left.webp", (0, 0, half, im.height)), ("advent-door-right.webp", (half, 0, im.width, im.height))):
            leaf = im.crop(box)
            path = os.path.join(ASSETS, name)
            leaf.save(path, "WEBP", quality=84, method=6)
            print(f"[post] {name}  {leaf.width}x{leaf.height}  {os.path.getsize(path) // 1024} KB")

    # `python3 art/post.py decree`: the writing on Caesar's decree.
    if "decree" in only:
        decree_text()
        return

    # `python3 art/post.py tablet`: the writing on Zechariah's tablet (art/advent.py asks for it).
    if "tablet" in only:
        tablet_text()
        return

    # `python3 art/post.py scroll`: the writing on the prophet's scroll (art/advent.py asks for it).
    if "scroll" in only:
        scroll_text()
        return

    # `python3 art/post.py advent` (or `advent 3 12`: just those days): the calendar's pictures.
    if "advent" in only:
        advent_pictures([int(n) for n in only if n.isdigit()])
        return

    if "alive" in only and exists("countdown-land.png", "countdown-depth.png", "countdown-alive.json"):
        alive_frames()
    if "watch" in only and exists("countdown-land.png", "countdown-depth.png", "countdown-alive-field.json"):
        alive_frames("watch")

    if (want("countdown") or "trees" in only) and exists("countdown-land.png"):
        # Bethlehem for the Christmas countdown: the whole 16:9 frame, sky left transparent
        # (countdown.js draws the sky and the star behind it).
        raw = load("countdown-land.png")
        depth = load("countdown-depth.png").resize(raw.size, Image.BILINEAR) if exists("countdown-depth.png") else None
        W, H = 2560, 1440

        def finish(im):
            if depth is not None:
                im = night_haze(im, depth)
            # A light bloom lets the lamps, the fire and the lit windows glow.
            im = bloom(im, threshold=236, radius=max(6, im.width // 260), strength=0.6, tint=(255, 190, 110))
            return im.resize((W, H), Image.LANCZOS)

        # The watch fire's rendered flames are painted out: countdown.js draws the fire, alive
        # and smaller, where they stood (COUNTDOWN_LAND.fire).
        fx, fy = 0.2133, 0.6610
        raw = flames_out(raw, fx, fy)

        # Two layers, so countdown.js can move the near things a little against the far ones.
        whole = finish(raw)
        near_a = near_mask(depth, (W, H)) if depth is not None else Image.new("L", (W, H), 0)
        near = whole.copy()
        near.putalpha(ImageChops.multiply(whole.getchannel("A"), near_a))
        # What is wholly near is painted over in the far layer — and a few pixels beyond, so no
        # outline of a roof or a tree is left behind in it.
        hole = near_a.point(lambda v: 255 if v >= 250 else 0).filter(ImageFilter.MaxFilter(9))
        far = fill_behind(whole, hole)
        if exists("countdown-trees.png"):
            # The trees that sway in the wind: cut out, packed side by side into one picture, and
            # listed for COUNTDOWN_LAND.trees in countdown.js.
            far, near, sprites = tree_sprites(whole, far, near, near_a, (W, H))
            sprites.sort(key=lambda t: (t[3], t[1][3]))         # far ones first, then from the back forwards
            sheet = Image.new("RGBA", (sum(t[0].width + 2 for t in sprites) or 1, max([t[0].height for t in sprites] or [1])), (0, 0, 0, 0))
            listed, x = [], 0
            for img, (bx0, by0, bx1, by1), hinge, is_near in sprites:
                sheet.paste(img, (x, 0))
                listed.append(f"{{ at: [{x}, 0, {img.width}, {img.height}], box: [{bx0 / W:.4f}, {by0 / H:.4f}, {bx1 / W:.4f}, {by1 / H:.4f}]{', near: true' if is_near else ''} }}")
                x += img.width + 2
            path = os.path.join(ASSETS, "countdown-trees.webp")
            sheet.save(path, "WEBP", quality=86, method=6)
            print(f"[post] countdown-trees.webp  {sheet.width}x{sheet.height}  {os.path.getsize(path) // 1024} KB")
            print("[post] trees: [\n        " + ",\n        ".join(listed) + ",\n    ]")
        for layer, name in ((far, "countdown-land.webp"), (near, "countdown-near.webp")):
            path = os.path.join(ASSETS, name)
            layer.save(path, "WEBP", quality=82, method=6)
            print(f"[post] {name}  {W}x{H}  {os.path.getsize(path) // 1024} KB")
        near_wide = near_a.filter(ImageFilter.MaxFilter(9))

        # The figures that come and go through Advent. Each stage was rendered only inside its
        # box; it is set into the full picture, finished exactly like it, and cut out again as
        # a patch with soft edges. Copy the printed boxes into COUNTDOWN_LAND.patches in
        # countdown.js.
        stages_file = os.path.join(BUILD, "countdown-stages.json")
        stages = json.load(open(stages_file)) if os.path.exists(stages_file) else {}
        for name, (fx0, fy0, fx1, fy1) in stages.items():
            if not exists(f"countdown-{name}.png"):
                continue
            stage = load(f"countdown-{name}.png")
            inset = 4                                   # stay clear of the border of the rendered region
            box = (int(fx0 * raw.width) + inset, int(fy0 * raw.height) + inset, int(fx1 * raw.width) - inset, int(fy1 * raw.height) - inset)
            whole = raw.copy()
            whole.paste(stage.crop(box), box[:2])
            if box[0] / raw.width < fx < box[2] / raw.width and box[1] / raw.height < fy < box[3] / raw.height:
                whole = flames_out(whole, fx, fy)       # this patch covers the watch fire: its flames go too
            whole = finish(whole)
            k = W / raw.width
            x0, y0, x1, y1 = int(box[0] * k) + 1, int(box[1] * k) + 1, int(box[2] * k) - 1, int(box[3] * k) - 1
            patch = whole.crop((x0, y0, x1, y1))
            feather = 18
            edge = Image.new("L", patch.size, 0)
            edge.paste(255, (feather, feather, patch.width - feather, patch.height - feather))
            edge = edge.filter(ImageFilter.GaussianBlur(feather / 2.2))
            patch.putalpha(ImageChops.multiply(patch.getchannel("A"), edge))
            if name.endswith("-manger"):                # in the shelter: this patch rides on the near layer
                patch.putalpha(ImageChops.multiply(patch.getchannel("A"), near_wide.crop((x0, y0, x1, y1))))
            path = os.path.join(ASSETS, f"countdown-{name}.webp")
            patch.save(path, "WEBP", quality=84, method=6)
            print(f"[post] countdown-{name}.webp  {patch.width}x{patch.height}  {os.path.getsize(path) // 1024} KB"
                  f"  box: [{x0 / W:.4f}, {y0 / H:.4f}, {x1 / W:.4f}, {y1 / H:.4f}]")

    if want("icons"):
        # App icons for "Add to Home Screen" (manifest.webmanifest, countdown.webmanifest).
        for name, draw in (("icon", gift_icon), ("icon-countdown", star_icon)):
            for size in (192, 512):
                path = os.path.join(ASSETS, f"{name}-{size}.png")
                draw(size).save(path, "PNG", optimize=True)
                print(f"[post] {name}-{size}.png  {os.path.getsize(path) // 1024} KB")

    hanukkah = [f"hanukkah_{i}.png" for i in range(9)]
    if want("hanukkah") and exists(*hanukkah):
        # The Hanukkah countdown: the same view of the windowsill nine times (no candles, then
        # one more each night). Each keeps its whole frame, so the flames stay where
        # art/build/hanukkah.json says (copy those into HANUKKAH_ART.flames in hanukkah.js). The
        # top and the sides fade away, so the picture melts into the dark screen around it.
        W, H = 1920, 1080
        fade = Image.new("L", (W, H), 255)
        d = ImageDraw.Draw(fade)
        top, side = int(H * 0.10), int(W * 0.07)
        for i in range(top):
            d.line((0, i, W, i), fill=int(255 * (i / top) ** 1.5))
        sides = Image.new("L", (W, H), 255)
        ds = ImageDraw.Draw(sides)
        for i in range(side):
            v = int(255 * (i / side) ** 1.5)
            ds.line((i, 0, i, H), fill=v)
            ds.line((W - 1 - i, 0, W - 1 - i, H), fill=v)
        fade = ImageChops.multiply(fade, sides)
        for n, name in enumerate(hanukkah):
            im = bloom(load(name).resize((W, H), Image.LANCZOS), threshold=205, radius=14, strength=1.25)
            if n == 8:
                # The button on the page: a wide slice across the flames, the menorah to the
                # right of it so the words on the left have the dark wall behind them.
                strip = im.crop((int(W * 0.06), int(H * 0.345), int(W * 0.70), int(H * 0.345) + int(W * 0.64 / 4.4))).convert("RGB")
                strip = strip.resize((1000, round(1000 * strip.height / strip.width)), Image.LANCZOS)
                path = os.path.join(ASSETS, "hanukkah-strip.webp")
                strip.save(path, "WEBP", quality=80, method=6)
                print(f"[post] hanukkah-strip.webp  {strip.width}x{strip.height}  {os.path.getsize(path) // 1024} KB")
            im.putalpha(fade)
            path = os.path.join(ASSETS, f"hanukkah-{n}.webp")
            im.save(path, "WEBP", quality=84, method=6)
            print(f"[post] hanukkah-{n}.webp  {W}x{H}  {os.path.getsize(path) // 1024} KB")

    menorah = [f"menorah_{i}.png" for i in range(10)]
    if want("menorah") and exists(*menorah):
        frames = [load(n) for n in menorah]
        box = content_box(frames)
        frames = [bloom(square_crop(f, box), threshold=215, radius=10, strength=1.3) for f in frames]
        sprite(frames, "menorah-sprite.webp", 360)
        save(frames[-1], "menorah.webp", 360)

    dreidel = [f"dreidel_{i:02d}.png" for i in range(24)]
    if want("dreidel") and exists(*dreidel):
        frames = [load(n) for n in dreidel]
        box = content_box(frames)
        sprite([square_crop(f, box) for f in frames], "dreidel-sprite.webp", 300)


if __name__ == "__main__":
    sys.exit(main())
