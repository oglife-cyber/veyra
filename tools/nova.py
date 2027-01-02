"""Generates the futuristic "Nova" wallpapers (portrait and wide). Run: python3 tools/nova.py"""
import os
import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ASSETS = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "app/assets/ui")


def nova(name, w, h, seed):
    rng = np.random.default_rng(seed)
    y = np.linspace(0, 1, h)
    stops = [0, .45, .68, 1]
    colors = [(3, 4, 14), (12, 10, 38), (34, 16, 66), (3, 4, 12)]
    sky = np.stack([np.interp(y, stops, [c[i] for c in colors]) for i in range(3)], 1)
    img = np.repeat(sky[:, None, :], w, 1).astype(np.float32)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)

    def glow(cx, cy, rx, ry, color, strength):
        a = np.exp(-(((xx - cx * w) / (rx * w)) ** 2 + ((yy - cy * h) / (ry * h)) ** 2)) * strength
        return img + (np.array(color, np.float32) - img) * a[..., None]

    img = glow(.15, .22, .45, .16, (90, 50, 220), .55)
    img = glow(.92, .40, .40, .18, (0, 170, 200), .40)
    img = glow(.5, .68, .75, .06, (255, 60, 200), .60)
    for _ in range(w * h // 2600):
        px, py = rng.integers(0, w - 2), int(rng.random() * h * .66)
        img[py:py + 2, px:px + 2] += (255 - img[py:py + 2, px:px + 2]) * rng.random() ** 3
    base = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))

    lines = Image.new("RGB", (w, h))
    d = ImageDraw.Draw(lines)
    horizon, cx = int(h * .70), w / 2
    for i in range(1, 22):  # floor grid, closer lines spread apart
        gy = horizon + (h - horizon) * (i / 21) ** 2.1
        d.line([(0, gy), (w, gy)], fill=(int(60 + 150 * i / 21), 60, 230), width=2)
    step = max(w, h) / 9
    for k in range(-14, 15):
        d.line([(cx + k * step * .12, horizon), (cx + k * step * 1.5, h)], fill=(0, 190, 220), width=2)
    d.line([(0, horizon), (w, horizon)], fill=(255, 120, 230), width=4)
    r = min(w, h) * .42
    for k, (start, end, color, width) in enumerate([(190, 350, (0, 240, 210), 5), (200, 300, (170, 110, 255), 3), (10, 120, (255, 63, 212), 2)]):
        rr = r * (1 + k * .13)
        d.arc([cx - rr, h * .26 - rr, cx + rr, h * .26 + rr], start, end, fill=color, width=width)
    halo = lines.filter(ImageFilter.GaussianBlur(9))
    out = ImageChops.screen(ImageChops.screen(base, halo), Image.eval(lines, lambda v: int(v * .7)))
    # keep the floor calm so text and the bottom bar stay readable
    shade = np.asarray(out, np.float32)
    fade = np.clip((yy - horizon) / (h - horizon), 0, 1)[..., None]
    shade = shade * (1 - .45 * fade) + rng.normal(0, 1.2, shade.shape)
    Image.fromarray(np.clip(shade, 0, 255).astype(np.uint8)).save(f"{ASSETS}/{name}.jpg", quality=86, optimize=True)


nova("nova", 1080, 2160, 3)
nova("nova-wide", 2400, 1350, 5)
