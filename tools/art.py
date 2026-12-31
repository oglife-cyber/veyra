"""Generates Veyra's icon and wallpapers (original, procedural). Run: python3 tools/art.py"""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES = f"{ROOT}/app/res"
ASSETS = f"{ROOT}/app/assets/ui"

# ---------- icon: a "V" made of two ribbons of light with a guiding star ----------
DEFS = """<defs>
<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1B1F45"/><stop offset="1" stop-color="#070912"/></linearGradient>
<linearGradient id="l" x1="0" y1="0" x2="0.6" y2="1"><stop offset="0" stop-color="#B59CFF"/><stop offset="1" stop-color="#6A45F5"/></linearGradient>
<linearGradient id="r" x1="1" y1="0" x2="0.3" y2="1"><stop offset="0" stop-color="#8CFFE3"/><stop offset="1" stop-color="#12B8C9"/></linearGradient>
</defs>"""
MARK = """<path d="M27 32 Q33 28 40 32 L58 68 L54 80 Q49 81 46 76 Z" fill="url(#l)"/>
<path d="M81 32 Q75 28 68 32 L50 68 L54 80 Q59 81 62 76 Z" fill="url(#r)"/>
<path d="M54 25 Q55.6 34.4 65 36 Q55.6 37.6 54 47 Q52.4 37.6 43 36 Q52.4 34.4 54 25Z" fill="#fff"/>"""


def svg(body, view="0 0 108 108"):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{view}" width="100%" height="100%">{DEFS}{body}</svg>'


def render(page, markup, size, path):
    page.set_viewport_size({"width": size, "height": size})
    page.set_content(f"<body style='margin:0;width:{size}px;height:{size}px'>{markup}</body>")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    page.screenshot(path=path, omit_background=True)


def icons():
    full = svg('<rect width="108" height="108" rx="24" fill="url(#bg)"/>' + MARK, "0 0 108 108")
    with sync_playwright() as p:
        b = p.chromium.launch()
        page = b.new_page()
        for dpi, scale in {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}.items():
            render(page, svg(MARK), int(108 * scale), f"{RES}/drawable-{dpi}/ic_fg.png")
            render(page, svg('<rect width="108" height="108" fill="url(#bg)"/>'), int(108 * scale), f"{RES}/drawable-{dpi}/ic_bg.png")
        render(page, full, 512, f"{ROOT}/art/icon-512.png")
        render(page, full, 192, f"{ASSETS}/icon.png")
        b.close()


# ---------- wallpapers: layered aurora over mountains and water ----------
W, H = 1080, 2160


def lerp_rows(stops):
    ys = np.linspace(0, 1, H)
    cols = [np.interp(ys, [s[0] for s in stops], [s[1][i] for s in stops]) for i in range(3)]
    return np.repeat(np.stack(cols, 1)[:, None, :], W, 1)


def noise1d(rng, n, cells):
    pts = rng.random(cells + 2)
    x = np.linspace(0, cells, n)
    i = x.astype(int)
    t = x - i
    t = t * t * (3 - 2 * t)
    return pts[i] * (1 - t) + pts[i + 1] * t


def ridge(rng, base, amp):
    y = np.zeros(W)
    for cells, a in ((4, 1), (11, .45), (31, .16), (97, .05)):
        y += (noise1d(rng, W, cells) - .5) * a
    return base * H + y * amp * H


def wallpaper(name, sky, aurora, mountains, stars, seed):
    rng = np.random.default_rng(seed)
    img = lerp_rows(sky).astype(np.float32)
    yy = np.arange(H)[:, None].astype(np.float32)
    xs = np.linspace(0, 1, W)
    for color, centre, height, strength, phase in aurora:
        wave = centre * H + np.sin(xs * 5.3 + phase) * 110 + (noise1d(rng, W, 7) - .5) * 260
        d = yy - wave[None, :]
        glow = np.where(d < 0, np.exp(-(d / (height * H)) ** 2), np.exp(-(d / (height * H * .18)) ** 2))
        rays = .55 + .45 * noise1d(rng, W, 90)
        alpha = (glow * rays[None, :] * strength)[..., None]
        img = img + (np.array(color, np.float32) - img) * alpha
    for _ in range(stars):
        x, y = rng.integers(2, W - 2), int(rng.random() ** 1.6 * H * .55)
        a = rng.random() ** 2
        img[y:y + 2, x:x + 2] += (255 - img[y:y + 2, x:x + 2]) * a
    ridges = []
    for i, (color, base, amp) in enumerate(mountains):
        line = ridge(rng, base, amp)
        mask = np.clip(yy - line[None, :], 0, 1)[..., None]
        fade = np.clip((yy - line[None, :]) / (H * .16), 0, 1)[..., None]
        haze = np.array(sky[-2][1], np.float32)
        layer = np.array(color, np.float32) + (haze - np.array(color, np.float32)) * fade * (.35 - .1 * i)
        img = img * (1 - mask) + layer * mask
        ridges.append(line)
    # lake: mirrored, darkened and rippled reflection of the scene
    top = int(H * .80)
    depth = H - top
    src = img[max(0, top - depth):top][::-1].copy()
    for row in range(depth):
        shift = int(np.sin(row * .23) * (1 + row / 60) + rng.normal(0, 1.2))
        img[top + row] = np.roll(src[row % len(src)], shift, axis=0) * (.72 - .3 * row / depth)
    img += rng.normal(0, 1.4, img.shape)  # dither against banding
    out = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))
    out.save(f"{ASSETS}/{name}.jpg", quality=86, optimize=True)


def main():
    os.makedirs(ASSETS, exist_ok=True)
    os.makedirs(f"{ROOT}/art", exist_ok=True)
    icons()
    wallpaper("aurora",
              [(0, (5, 7, 20)), (.45, (17, 22, 55)), (.7, (44, 50, 96)), (1, (12, 16, 34))],
              [((124, 92, 255), .34, .17, .72, .4), ((46, 230, 197), .44, .12, .68, 2.2), ((90, 170, 255), .25, .09, .35, 4.1)],
              [((40, 45, 90), .66, .15), ((22, 27, 56), .72, .11), ((9, 12, 26), .78, .07)], 1500, 7)
    wallpaper("dawn",
              [(0, (149, 170, 235)), (.4, (205, 193, 240)), (.68, (255, 215, 196)), (1, (190, 185, 224))],
              [((255, 255, 255), .30, .10, .45, 1.1), ((255, 170, 190), .46, .10, .50, 3.0)],
              [((150, 146, 205), .66, .15), ((107, 106, 170), .72, .11), ((66, 68, 122), .78, .07)], 0, 11)


if __name__ == "__main__":
    main()
