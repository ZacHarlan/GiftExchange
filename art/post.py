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

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageMath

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

    if want("countdown") and exists("countdown-land.png"):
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

        # Two layers, so countdown.js can move the near things a little against the far ones.
        whole = finish(raw)
        near_a = near_mask(depth, (W, H)) if depth is not None else Image.new("L", (W, H), 0)
        near = whole.copy()
        near.putalpha(ImageChops.multiply(whole.getchannel("A"), near_a))
        # What is wholly near is painted over in the far layer — and a few pixels beyond, so no
        # outline of a roof or a tree is left behind in it.
        far = fill_behind(whole, near_a.point(lambda v: 255 if v >= 250 else 0).filter(ImageFilter.MaxFilter(9)))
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
