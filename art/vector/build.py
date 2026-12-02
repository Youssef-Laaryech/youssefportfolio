"""
Build the sokalary monogram, favicons and the social share card with VectorCraft.

    python art/vector/build.py            # everything
    python art/vector/build.py monogram   # just the mark and icons
    python art/vector/build.py og         # just the share card (needs art/capture/stills/og-lockup.png)

The mark: an italic Instrument Serif "S" cut clean in two by one diagonal stroke, the upper half
slid along the cut, the way a blade parts something without stopping. Fonts must be known to
VectorCraft first (art/vector/fonts, added once with text.addFontFiles).
"""
import json
import math
import subprocess
import sys
from pathlib import Path

CLI = r"C:\Program Files\VectorCraft\vectorcraft-cli.exe"
ROOT = Path(__file__).resolve().parents[2]
PUBLIC = ROOT / "public"
SRC = Path(__file__).resolve().parent
PAPER, INK, STEEL = "#e9e6df", "#060607", "#8d929c"


def run(steps, name):
    f = SRC / f".{name}.steps.json"
    f.write_text(json.dumps(steps, indent=1), encoding="utf-8")
    out = subprocess.run([CLI, "run", "--commands", str(f)], capture_output=True, text=True, encoding="utf-8")
    results = [json.loads(l) for l in out.stdout.splitlines() if l.startswith("{")]
    if out.returncode:
        sys.exit(f"{name}: {out.stderr.strip()}")
    f.unlink()
    return results


def p(x):
    return str(x).replace("\\", "/")


def half_plane(cx, cy, angle_deg, offset, side, far=2000):
    """Polygon covering one side of the line through (cx, cy) at angle (y down), pushed off it by offset."""
    a = math.radians(angle_deg)
    dx, dy = math.cos(a), -math.sin(a)  # along the cut (rising to the right)
    nx, ny = -dy * side, dx * side  # side = +1: below the line, -1: above it
    ox, oy = cx + nx * offset, cy + ny * offset
    pts = [
        (ox - dx * far, oy - dy * far),
        (ox + dx * far, oy + dy * far),
        (ox + dx * far + nx * far, oy + dy * far + ny * far),
        (ox - dx * far + nx * far, oy - dy * far + ny * far),
    ]
    return {"anchors": [{"x": round(x, 2), "y": round(y, 2)} for x, y in pts], "closed": True}


# ------------------------------------------------------------------ the mark

CUT_ANGLE = 31  # degrees, rising left to right


def mark(name, gap, slide, s_size=440, weight=0.0, exports=(), save=None):
    """
    Draw the mark on a 512 px artboard and export it.
    gap/slide: width of the cut and how far the upper half has slid along it (px at 512).
    weight: an outline stroke in the S's own colour, to hold small sizes together.
    """
    # measured: an Instrument Serif Italic S at 470 px set at (256, 400) has its centre at (262.05, 230.57)
    sc = s_size / 470
    x, y = 256 + (256 - 262.05) * sc, 256 + (400 - 230.57) * sc
    a = math.radians(CUT_ANGLE)
    steps = [
        {"command": "file.new", "params": {"width": 512, "height": 512, "units": "Pixels", "name": "sokalary mark"}},
        {"command": "shape.rectangle", "params": {"x": 0, "y": 0, "width": 512, "height": 512, "radius": 112}},
        {"command": "paint.setFill", "params": {"ids": ["$1.id"], "color": INK}},
        {"command": "paint.setStroke", "params": {"ids": ["$1.id"], "none": True}},
        {"command": "text.create", "params": {"x": round(x, 2), "y": round(y, 2), "text": "S", "size": s_size,
                                               "font": "Instrument Serif", "style": "Italic", "color": PAPER, "justify": "center"}},
        {"command": "select.set", "params": {"ids": ["$4.id"]}},
        {"command": "type.createOutlines", "params": {}},
        {"command": "object.ungroup", "params": {}},
        {"command": "object.move", "params": {"dx": 0, "dy": 0, "copy": True}},
        {"command": "path.create", "params": half_plane(256, 256, CUT_ANGLE, gap / 2, -1)},
        {"command": "path.create", "params": half_plane(256, 256, CUT_ANGLE, gap / 2, 1)},
    ]
    probe = run(steps + [{"command": "document.inspect", "params": {}}], name + "-probe")
    lower, upper, s_copy, s_orig, _bg = [n["id"] for n in probe[-1]["result"]["layers"][0]["children"]]
    n = len(steps)
    steps += [
        {"command": "object.pathfinder.intersect", "params": {"ids": [s_orig, upper]}},  # n: upper piece
        {"command": "object.pathfinder.intersect", "params": {"ids": [s_copy, lower]}},  # n+1: lower piece
        {"command": "object.move", "params": {"ids": [f"${n}.ids.0"], "dx": round(math.cos(a) * slide, 2), "dy": round(-math.sin(a) * slide, 2)}},
        {"command": "select.set", "params": {"ids": [f"${n}.ids.0", f"${n + 1}.ids.0"]}},
        {"command": "paint.setFill", "params": {"color": PAPER}},
    ]
    if weight:
        steps += [{"command": "paint.setStroke", "params": {"color": PAPER}},
                  {"command": "stroke.set", "params": {"weight": weight, "join": "round", "align": "center"}}]
    else:
        steps += [{"command": "paint.setStroke", "params": {"none": True}}]
    if save:
        steps.append({"command": "document.save", "params": {"path": p(save)}})
    for path, scale in exports:
        fmt = Path(path).suffix[1:]
        params = {"path": p(path), "format": fmt}
        if fmt == "svg":
            params.update(decimals=2, minify=True)
        else:
            params["scale"] = scale
        steps.append({"command": "document.export", "params": params})
    for r in run(steps, name):
        if r["command"] in ("document.export", "document.save"):
            print(" ", Path(r["result"]["path"]).name, r["result"]["bytes"], "bytes", r["result"]["warnings"] or "")


def monogram():
    PUBLIC.mkdir(exist_ok=True)
    # the full-size mark: a clean, generous cut
    mark("mark", gap=26, slide=30, save=SRC / "mark.vectorcraft", exports=[
        (PUBLIC / "icon-512.png", 1), (PUBLIC / "apple-touch-icon.png", 180 / 512)])
    # tab-size (the SVG is what browsers draw in the tab): a heavier S and a wider cut, or both vanish at 16–32 px
    mark("mark-small", gap=58, slide=52, s_size=470, weight=20, exports=[
        (PUBLIC / "favicon.svg", 1), (PUBLIC / "favicon-32.png", 32 / 512)])


# ------------------------------------------------------------------ the share card

def og():
    """1200 x 630 card: the contact page's lockup (a frame captured from the site), the mark and one line."""
    bg = ROOT / "art/capture/stills/og-lockup.png"
    if not bg.exists():
        sys.exit("capture the contact lockup first: /contact at 1200 x 630, canvas to art/capture/stills/og-lockup.png")
    steps = [
        {"command": "file.new", "params": {"width": 1200, "height": 630, "units": "Pixels", "name": "sokalary share card"}},
        {"command": "shape.rectangle", "params": {"x": -4, "y": -4, "width": 1208, "height": 638}},
        {"command": "paint.setFill", "params": {"ids": ["$1.id"], "color": "#000000"}},
        {"command": "paint.setStroke", "params": {"ids": ["$1.id"], "none": True}},
        # the frame is 1500 x 787: overscan a little so it covers the card edge to edge
        {"command": "file.place", "params": {"path": p(bg), "rect": [-2, -2, 1204, 634]}},
        {"command": "file.place", "params": {"path": p(PUBLIC / "favicon.svg"), "rect": [64, 54, 34, 34]}},
        {"command": "text.create", "params": {"x": 114, "y": 77, "text": "SOKALARY", "size": 14, "font": "JetBrains Mono", "color": STEEL}},
        {"command": "text.setStyle", "params": {"id": "$6.id", "tracking": 260}},
        {"command": "text.create", "params": {"x": 64, "y": 572, "text": "OFFENSIVE SECURITY  ·  DETECTION ENGINEERING  ·  INPT", "size": 14, "font": "JetBrains Mono", "color": STEEL}},
        {"command": "text.setStyle", "params": {"id": "$8.id", "tracking": 200}},
        {"command": "document.save", "params": {"path": p(SRC / "og.vectorcraft")}},
        {"command": "document.export", "params": {"path": p(PUBLIC / "og.jpg"), "format": "jpg", "scale": 1, "quality": 90}},
    ]
    for r in run(steps, "og"):
        if r["command"] in ("document.export", "document.save", "file.place"):
            res = r["result"]
            print(" ", r["command"], res.get("path") or res.get("name"), res.get("bytes", ""), res.get("warnings") or "")


if __name__ == "__main__":
    what = sys.argv[1] if len(sys.argv) > 1 else "all"
    if what in ("all", "monogram"):
        monogram()
    if what in ("all", "og"):
        og()
