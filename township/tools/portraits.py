#!/usr/bin/env python3
"""Turns the character sheets into the portraits the game shows, and writes them into js/packs/base/portraits.js.

    python3 township/tools/portraits.py            (needs Pillow)

A sheet (art/sheets/<who>.webp or .png) is one painting 1536 x 1024 on a clear background: the same figure three times, left to
right calm, glad, alarm. Each figure is cut out, lined up by its shoulders with the first (so that a change of mood does not make it
jump), and saved in art/portraits/. The game measures portraits in units, 480 to the width of a sheet; a picture holds DENSE pixels to
the unit, enough for sharp screens. To add someone, put a sheet beside the others and run this again.
"""
import base64, io, sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
from PIL import Image, ImageChops, ImageStat

HERE = Path(__file__).resolve().parent.parent
MOODS = ["calm", "glad", "alarm"]
UNIT = 1536 / 480  # sheet pixels to a unit
DENSE = 3  # saved pixels to a unit
TALL = 200  # units kept, from the top of the head: the speech box covers the rest
ZOOM = {"captain": 1.12}  # somebody painted smaller than the rest
WIDE = 720  # room for one figure while it is being lined up, in sheet pixels


def clean(sheet):
    """Drops the faint haze that is left round a figure, and keeps soft edges soft."""
    img = sheet.convert("RGBA")
    if img.size != (1536, 1024):
        img = img.resize((1536, 1024), Image.LANCZOS)
    img.putalpha(img.split()[3].point(lambda a: max(0, min(255, round((a - 48) * 255 / 190)))))
    return img


def columns(img):
    """Where the three figures begin and end: the emptiest columns near each third."""
    w, h = img.size
    full = list(img.split()[3].resize((w, 1), Image.BOX).tobytes())
    cuts = [0]
    for third in (w // 3, 2 * w // 3):
        near = range(third - 90, third + 90)
        lo = min(full[x] for x in near)
        spots = [x for x in near if full[x] == lo]
        cuts.append(spots[len(spots) // 2])
    return [(cuts[0], cuts[1]), (cuts[1], cuts[2]), (cuts[2], w)]


def flat(img):
    out = Image.new("RGB", img.size, (27, 20, 36))
    out.paste(img, (0, 0), img)
    return out


def shift(first, other):
    """How far to move a figure so that it sits on the first one, judged on the shoulders and below: roughly, then to the pixel."""
    w, h = first.size
    a, b = flat(first).crop((0, h * 45 // 100, w, h)), flat(other).crop((0, h * 45 // 100, w, h))

    def miss(p, q, dx, dy):
        return sum(ImageStat.Stat(ImageChops.difference(p, ImageChops.offset(q, dx, dy))).mean)

    small = [i.resize((i.size[0] // 4, i.size[1] // 4), Image.BOX) for i in (a, b)]
    _, x, y = min((miss(*small, dx, dy), dx, dy) for dx in range(-20, 21) for dy in range(-4, 5))
    _, x, y = min((miss(a, b, dx, dy), dx, dy) for dx in range(x * 4 - 4, x * 4 + 5) for dy in range(y * 4 - 4, y * 4 + 5))
    return x, y


def cut(path):
    img, z = clean(Image.open(path)), ZOOM.get(path.stem, 1)
    boxes = []
    for x0, x1 in columns(img):
        b = img.crop((x0, 0, x1, img.size[1])).getbbox()
        boxes.append((x0 + b[0], b[1], x0 + b[2], b[3]))
    top, foot = min(b[1] for b in boxes), max(b[3] for b in boxes)
    figures = []
    for b in boxes:
        one = Image.new("RGBA", (WIDE, foot - top))
        one.paste(img.crop((b[0], top, b[2], foot)), ((WIDE - (b[2] - b[0])) // 2, 0))
        figures.append(one)
    lined = [figures[0]]
    for f in figures[1:]:
        moved = Image.new("RGBA", f.size)
        moved.paste(f, shift(figures[0], f))
        lined.append(moved)
    all_ = [f.getbbox() for f in lined]
    x0, x1 = min(b[0] for b in all_), max(b[2] for b in all_)
    w, h = -(-(x1 - x0) * z // UNIT), min(TALL, (foot - top) * z // UNIT)
    box = (x0, 0, x0 + round(w * UNIT / z), round(h * UNIT / z))
    return int(w), int(h), [f.crop(box).resize((int(w) * DENSE, int(h) * DENSE), Image.LANCZOS) for f in lined]


def make(path):
    w, h, figures = cut(path)
    out = []
    for f in figures:
        buf = io.BytesIO()
        f.save(buf, "WEBP", quality=84, alpha_quality=90, method=6)
        out.append(buf.getvalue())
    return path.stem, w, h, out


def main():
    sheets = sorted(p for p in (HERE / "art/sheets").iterdir() if p.suffix in (".webp", ".png"))
    if not sheets:
        sys.exit("No sheets in township/art/sheets")
    lines, total = [], 0
    with ProcessPoolExecutor(4) as pool:
        for who, w, h, pictures in pool.map(make, sheets):
            row = []
            for mood, data in zip(MOODS, pictures):
                total += len(data)
                (HERE / "art/portraits" / f"{who}-{mood}.webp").write_bytes(data)
                row.append(f'{mood}: "data:image/webp;base64,{base64.b64encode(data).decode()}"')
            lines.append(f"  {who}: {{ w: {w}, h: {h}, {', '.join(row)} }},")
            print(f"{who:12} {w} x {h}  {sum(map(len, pictures)) / 1024:.0f} KB")
    (HERE / "js/packs/base/portraits.js").write_text("// Made by tools/portraits.py from art/sheets. Do not edit: change a sheet and run it again.\nexport const portraits = {\n" + "\n".join(lines) + "\n};\n")
    print(f"{len(sheets)} people, {total / 1024:.0f} KB of pictures")


if __name__ == "__main__":
    main()
