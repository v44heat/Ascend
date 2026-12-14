"""Draws the ASCEND mark (violet tile, two rising chevrons) into build/icon.png and build/icon.ico.

Run with: python3 scripts/make-icon.py   (needs Pillow). The outputs are committed, so a normal build never needs this.
"""
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "build"
SCALE = 4
BASE = 256 * SCALE
VIOLET = (108, 90, 224, 255)


def draw_mark(size: int) -> Image.Image:
    s = size * SCALE
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    ImageDraw.Draw(img).rounded_rectangle((0, 0, s - 1, s - 1), radius=int(s * 0.22), fill=VIOLET)

    def chevron(cy: float, colour: tuple[int, int, int, int]) -> None:
        nonlocal img
        layer = Image.new("RGBA", (s, s), (0, 0, 0, 0))
        d = ImageDraw.Draw(layer)
        w = s * 0.30
        h = s * 0.17
        thick = max(2, int(s * 0.075))
        cx = s / 2
        pts = [(cx - w, cy + h / 2), (cx, cy - h / 2), (cx + w, cy + h / 2)]
        d.line(pts, fill=colour, width=thick, joint="curve")
        r = thick / 2
        for x, y in (pts[0], pts[2]):
            d.ellipse((x - r, y - r, x + r, y + r), fill=colour)
        img = Image.alpha_composite(img, layer)

    chevron(s * 0.64, (255, 255, 255, 110))
    chevron(s * 0.44, (255, 255, 255, 255))
    return img.resize((size, size), Image.LANCZOS)


OUT.mkdir(exist_ok=True)
draw_mark(512).save(OUT / "icon.png")
sizes = [16, 24, 32, 48, 64, 128, 256]
draw_mark(256).save(OUT / "icon.ico", sizes=[(n, n) for n in sizes])
print("wrote", OUT / "icon.png", OUT / "icon.ico")
