"""
Build the katana for the "Sheathe" section and export it for the site.

    blender -b --factory-startup -P art/blender/katana.py -- <out.bin> [preview.png]

Units are centimetres. The sword stands along +Y: tip at y = 70, pommel at y = -27.
The edge faces +X, the flats face ±Z. Proportions follow a real uchigatana:
70 cm blade (nagasa) with a centred curve (torii-zori), a shinogi ridge, an iori-mune spine and a
fukura-curved point; a silver collar (habaki), spacers (seppa), a guard (tsuba) pierced with two
hitsu-ana, a collar (fuchi), a 23 cm handle (tsuka) and a pommel (kashira).

The .bin it writes is read by src/gl/katana.ts:
    header  'KTN1', uint32 vertexCount, uint32 indexCount, float32 min[3], float32 max[3]
    uint16  position[V*3]   quantised inside min..max
    int8    normal[V*4]     xyz normalised to ±127, w = part id
    uint16  sa[V*2]         s = 0 pommel → 1 tip, a = across the blade (0 spine → 1 edge) or around the handle
    uint16  index[I]
Part ids: 0 blade, 1 habaki, 2 seppa, 3 tsuba, 4 fuchi, 5 tsuka, 6 kashira.
"""
import math
import struct
import sys
from collections import defaultdict

import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = argv[0] if argv else "katana.bin"
PREVIEW = argv[1] if len(argv) > 1 else None

bpy.ops.wm.read_factory_settings(use_empty=True)

Y_POMMEL, Y_TIP = -27.0, 70.0
Y_YOKOTE = 66.4  # where the point (kissaki) begins
SORI = 1.65  # curvature of the blade, cm
AXIS_X = 1.55  # the handle's axis sits under the middle of the blade's base


def s_of(y):
    return (y - Y_POMMEL) / (Y_TIP - Y_POMMEL)


def bow(y):
    """Centre-line offset toward the edge: the blade bows out on the edge side, the handle follows gently."""
    if y >= 0:
        k = min(y, Y_TIP) / Y_TIP
        return SORI * 4 * k * (1 - k)
    return SORI * 4 / Y_TIP * y * 0.45


def mesh_object(name, verts, faces, s_vals, a_vals):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.update()
    for key, vals in (("s", s_vals), ("a", a_vals)):
        at = me.attributes.new(key, "FLOAT", "POINT")
        at.data.foreach_set("value", vals)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def loft(rings, cap_start=False, cap_end=False, closed=True):
    """Quads between consecutive rings of equal length; optional fan caps."""
    verts, faces = [], []
    n = len(rings[0])
    for r in rings:
        verts.extend(r)
    for j in range(len(rings) - 1):
        for i in range(n if closed else n - 1):
            a = j * n + i
            b = j * n + (i + 1) % n
            faces.append((a, b, b + n, a + n))
    for cap, ring_i in ((cap_start, 0), (cap_end, len(rings) - 1)):
        if not cap:
            continue
        ring = rings[ring_i]
        c = Vector((0, 0, 0))
        for p in ring:
            c += Vector(p)
        c /= n
        verts.append(tuple(c))
        ci = len(verts) - 1
        for i in range(n):
            a = ring_i * n + i
            b = ring_i * n + (i + 1) % n
            faces.append((b, a, ci) if ring_i == 0 else (a, b, ci))
    return verts, faces


# ---------------------------------------------------------------- blade

# (fraction across from spine 0 → edge 1, fraction of half-thickness)
SECTION = [
    (1.00, 0.00),  # ha: the cutting edge
    (0.62, 0.66),
    (0.27, 1.00),  # shinogi ridge
    (0.08, 0.86),
    (0.03, 0.45),
    (-0.005, 0.00),  # iori-mune apex
    (0.03, -0.45),
    (0.08, -0.86),
    (0.27, -1.00),
    (0.62, -0.66),
]


def blade_section(y, grow=1.0, extra=0.0):
    """Points of the blade's cross-section at height y, plus the 'across' fraction of each."""
    base_w, top_w = 3.1, 2.15
    k_len = max(0.0, min(1.0, (y - 4.0) / (Y_YOKOTE - 4.0)))
    w = base_w + (top_w - base_w) * k_len
    t = 0.37 + (0.255 - 0.37) * k_len
    spine, edge = 0.0, w
    if y > Y_YOKOTE:
        k = min(1.0, (y - Y_YOKOTE) / (Y_TIP - Y_YOKOTE))
        spine = 0.2 * w * k ** 1.6
        edge = 0.2 * w + 0.8 * w * math.sqrt(max(0.0, 1 - k * k))
        t *= 1 - 0.85 * k ** 1.5
    x0 = AXIS_X - base_w / 2 + bow(y)
    width = edge - spine
    mid = spine + width / 2
    pts, across = [], []
    for f, zf in SECTION:
        x = spine + f * width
        x = mid + (x - mid) * grow
        pts.append((x0 + x, y, zf * (t * grow + extra)))
        across.append(f)
    return pts, across


def build_blade():
    ys = []
    y = 0.55
    while y < Y_YOKOTE:
        ys.append(y)
        y += 0.9
    ys.append(Y_YOKOTE)
    for i in range(1, 12):
        ys.append(Y_YOKOTE + (Y_TIP - Y_YOKOTE) * (1 - (1 - i / 12) ** 1.4))
    rings, s_vals, a_vals = [], [], []
    for y in ys:
        pts, across = blade_section(y)
        rings.append(pts)
        s_vals += [s_of(y)] * len(pts)
        a_vals += across
    verts, faces = loft(rings)
    # the point: one apex vertex
    tip_x = AXIS_X - 3.1 / 2 + 0.2 * 2.15
    verts.append((tip_x, Y_TIP, 0.0))
    s_vals.append(1.0)
    a_vals.append(0.2)
    ti = len(verts) - 1
    n = len(SECTION)
    last = (len(rings) - 1) * n
    for i in range(n):
        faces.append((last + i, last + (i + 1) % n, ti))
    return mesh_object("blade", verts, faces, s_vals, a_vals)


def build_habaki():
    rings, s_vals, a_vals = [], [], []
    ys = [0.55, 1.4, 2.6, 3.9]
    for j, y in enumerate(ys):
        grow = 1.16 - 0.03 * j
        pts, across = blade_section(y, grow=grow, extra=0.16 - 0.03 * j)
        rings.append(pts)
        s_vals += [s_of(y)] * len(pts)
        a_vals += across
    # top lip: step back in to the blade so there is no gap
    inner, across = blade_section(3.9)
    rings.append(inner)
    s_vals += [s_of(3.9)] * len(inner)
    a_vals += across
    verts, faces = loft(rings, cap_start=True)
    s_vals.append(s_of(0.55))
    a_vals.append(0.5)
    return mesh_object("habaki", verts, faces, s_vals, a_vals)


# ---------------------------------------------------------------- fittings


def oval(cx, cz, rx, rz, y, n=48, square=2.0):
    """A superellipse ring (square > 2 squares the corners)."""
    pts = []
    for i in range(n):
        th = 2 * math.pi * i / n
        c, s = math.cos(th), math.sin(th)
        x = math.copysign(abs(c) ** (2 / square), c) * rx
        z = math.copysign(abs(s) ** (2 / square), s) * rz
        pts.append((cx + x, y, cz + z))
    return pts


def prism(name, y0, y1, rx, rz, square=2.0, n=48, bevel=0.0, s_override=None):
    cx = AXIS_X + bow((y0 + y1) / 2)
    rings = [oval(cx, 0, rx, rz, y0, n, square), oval(cx, 0, rx, rz, y1, n, square)]
    verts, faces = loft(rings, cap_start=True, cap_end=True)
    sv = s_of((y0 + y1) / 2) if s_override is None else s_override
    ob = mesh_object(name, verts, faces, [sv] * len(verts), [0.5] * len(verts))
    if bevel:
        m = ob.modifiers.new("bevel", "BEVEL")
        m.width = bevel
        m.segments = 3
        m.limit_method = "ANGLE"
    return ob


def build_tsuba():
    plate = prism("tsuba", -0.25, 0.3, 3.95, 3.6, square=3.2, n=96)
    # two hitsu-ana either side of the tang, long along the blade's width
    for side in (-1, 1):
        cut = prism("hitsu", -2, 2, 0.55 if side < 0 else 0.42, 0.24, square=2.6, n=32, s_override=s_of(0))
        for v in cut.data.vertices:
            v.co.z += side * 2.45
            v.co.x += -0.1 * side
        cut.hide_render = True
        cut.hide_set(True)
        b = plate.modifiers.new("hole", "BOOLEAN")
        b.operation = "DIFFERENCE"
        b.object = cut
        b.solver = "EXACT"
    m = plate.modifiers.new("bevel", "BEVEL")
    m.width = 0.1
    m.segments = 3
    m.limit_method = "ANGLE"
    return plate


def build_tsuka():
    rings, s_vals, a_vals = [], [], []
    n = 40
    y0, y1 = -2.0, -25.0
    steps = 28
    for j in range(steps + 1):
        k = j / steps
        y = y0 + (y1 - y0) * k
        waist = 1 - 0.07 * math.sin(math.pi * k)  # slightly hourglass, like a real tsuka
        cx = AXIS_X + bow(y)
        pts = oval(cx, 0, 1.52 * waist, 1.12 * waist, y, n, square=2.3)
        rings.append(pts)
        s_vals += [s_of(y)] * n
        a_vals += [i / n for i in range(n)]
    verts, faces = loft(rings)
    return mesh_object("tsuka", verts, faces, s_vals, a_vals)


def build_kashira():
    rings, s_vals = [], []
    n = 40
    prof = [(-24.9, 1.0), (-25.6, 1.03), (-26.3, 0.97), (-26.75, 0.8), (-27.0, 0.45)]
    for y, sc in prof:
        cx = AXIS_X + bow(y)
        rings.append(oval(cx, 0, 1.58 * sc, 1.18 * sc, y, n, square=2.3))
        s_vals += [s_of(y)] * n
    verts, faces = loft(rings, cap_end=True)
    s_vals.append(0.0)
    return mesh_object("kashira", verts, faces, s_vals, [0.5] * len(verts))


blade = build_blade()
habaki = build_habaki()
seppa_a = prism("seppa_a", 0.3, 0.55, 1.95, 1.3, square=2.2, bevel=0.05)
tsuba = build_tsuba()
seppa_b = prism("seppa_b", -0.5, -0.25, 1.95, 1.3, square=2.2, bevel=0.05)
fuchi = prism("fuchi", -2.05, -0.5, 1.66, 1.24, square=2.3, bevel=0.12)
tsuka = build_tsuka()
kashira = build_kashira()

PARTS = [
    (blade, 0, 9.0),
    (habaki, 1, 30.0),
    (seppa_a, 2, 40.0),
    (seppa_b, 2, 40.0),
    (tsuba, 3, 40.0),
    (fuchi, 4, 40.0),
    (tsuka, 5, 50.0),
    (kashira, 6, 40.0),
]

# ---------------------------------------------------------------- export


def export(path):
    dg = bpy.context.evaluated_depsgraph_get()
    pos, nrm, part_of, sa, idx = [], [], [], [], []
    for ob, part, thresh in PARTS:
        ev = ob.evaluated_get(dg)
        m = ev.to_mesh()
        m.calc_loop_triangles()
        mw = ob.matrix_world
        co = [mw @ v.co for v in m.vertices]
        s_at, a_at = m.attributes.get("s"), m.attributes.get("a")

        def attr(at, tri, k):
            if at is None:
                return 0.5
            if at.domain == "CORNER":
                return at.data[tri.loops[k]].value
            return at.data[tri.vertices[k]].value

        tris = list(m.loop_triangles)
        fn = []
        for t in tris:
            a, b, c = (co[i] for i in t.vertices)
            fn.append((b - a).cross(c - a))
        around = defaultdict(list)
        for ti, t in enumerate(tris):
            for vi in t.vertices:
                around[vi].append(ti)
        cos_t = math.cos(math.radians(thresh))
        seen = {}
        for ti, t in enumerate(tris):
            n0 = fn[ti].normalized()
            for k, vi in enumerate(t.vertices):
                acc = Vector((0, 0, 0))
                for tj in around[vi]:
                    if fn[tj].length > 1e-12 and fn[tj].normalized().dot(n0) >= cos_t:
                        acc += fn[tj]
                nn = acc.normalized() if acc.length > 1e-12 else n0
                key = (vi, round(nn.x, 2), round(nn.y, 2), round(nn.z, 2))
                if key not in seen:
                    seen[key] = len(pos)
                    pos.append(co[vi])
                    nrm.append(nn)
                    part_of.append(part)
                    sa.append((attr(s_at, t, k), attr(a_at, t, k)))
                idx.append(seen[key])
        ev.to_mesh_clear()

    lo = Vector((min(p.x for p in pos), min(p.y for p in pos), min(p.z for p in pos)))
    hi = Vector((max(p.x for p in pos), max(p.y for p in pos), max(p.z for p in pos)))
    span = hi - lo
    V, I = len(pos), len(idx)
    assert V < 65536, V
    q = lambda v, a, b: max(0, min(65535, round((v - a) / (b - a) * 65535))) if b > a else 0
    with open(path, "wb") as f:
        f.write(b"KTN1")
        f.write(struct.pack("<II", V, I))
        f.write(struct.pack("<6f", lo.x, lo.y, lo.z, hi.x, hi.y, hi.z))
        f.write(b"".join(struct.pack("<3H", q(p.x, lo.x, hi.x), q(p.y, lo.y, hi.y), q(p.z, lo.z, hi.z)) for p in pos))
        f.write(b"".join(struct.pack("<4b", *(max(-127, min(127, round(c * 127))) for c in n), pt) for n, pt in zip(nrm, part_of)))
        f.write(b"".join(struct.pack("<2H", q(s, 0, 1), q(a, 0, 1)) for s, a in sa))
        f.write(struct.pack("<%dH" % I, *idx))
    print("KATANA", path, "vertices", V, "triangles", I // 3, "bbox", tuple(lo), tuple(hi), "span", tuple(span))


export(OUT)

# ---------------------------------------------------------------- preview render


def material(name):
    mat = bpy.data.materials.new(name)
    if not mat.node_tree:
        mat.use_nodes = True
    nodes = mat.node_tree.nodes
    if "Principled BSDF" not in nodes:
        b = nodes.new("ShaderNodeBsdfPrincipled")
        b.name = "Principled BSDF"
        o = nodes.get("Material Output") or nodes.new("ShaderNodeOutputMaterial")
        mat.node_tree.links.new(b.outputs[0], o.inputs[0])
    return mat


def preview(path):
    scene = bpy.context.scene
    steel = material("steel")
    bsdf = steel.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (0.8, 0.82, 0.86, 1)
    bsdf.inputs["Metallic"].default_value = 1.0
    bsdf.inputs["Roughness"].default_value = 0.16
    dark = material("dark")
    d = dark.node_tree.nodes["Principled BSDF"]
    d.inputs["Base Color"].default_value = (0.03, 0.03, 0.035, 1)
    d.inputs["Roughness"].default_value = 0.45
    d.inputs["Metallic"].default_value = 0.6
    for ob, part, _ in PARTS:
        ob.data.materials.append(steel if part in (0, 1) else dark)
        for p in ob.data.polygons:
            p.use_smooth = True

    rig = bpy.data.objects.new("rig", None)
    scene.collection.objects.link(rig)
    for ob, _, _ in PARTS:
        ob.parent = rig
    rig.rotation_euler = (math.radians(90), 0, 0)  # our +Y (tip) → Blender's +Z; our +Z (a flat) → Blender's -Y

    cam_data = bpy.data.cameras.new("cam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = 104
    cam = bpy.data.objects.new("cam", cam_data)
    scene.collection.objects.link(cam)
    # look at the flats: our +Z → Blender -Y after the rig turn
    cam.location = (1.5, -120, 21.5)
    cam.rotation_euler = (math.radians(90), 0, 0)
    scene.camera = cam

    for loc, size, energy in (((-40, -60, 60), (80, 6), 6000), ((50, -40, 20), (6, 90), 3500), ((0, 40, 30), (60, 60), 1500)):
        ld = bpy.data.lights.new("strip", "AREA")
        ld.shape = "RECTANGLE"
        ld.size, ld.size_y = size
        ld.energy = energy
        lo = bpy.data.objects.new("strip", ld)
        lo.location = loc
        direction = Vector((1.5, 0, 21.5)) - Vector(loc)
        lo.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        scene.collection.objects.link(lo)

    world = bpy.data.worlds.new("w")
    if not world.node_tree:
        world.use_nodes = True
    bg = world.node_tree.nodes.get("Background") or world.node_tree.nodes.new("ShaderNodeBackground")
    bg.inputs["Color"].default_value = (0.012, 0.012, 0.014, 1)
    out = world.node_tree.nodes.get("World Output") or world.node_tree.nodes.new("ShaderNodeOutputWorld")
    world.node_tree.links.new(bg.outputs[0], out.inputs[0])
    scene.world = world
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 48
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 520
    scene.render.resolution_y = 1100
    scene.render.filepath = path
    scene.render.image_settings.file_format = "PNG"
    bpy.ops.render.render(write_still=True)
    print("PREVIEW", path)


if PREVIEW:
    preview(PREVIEW)
