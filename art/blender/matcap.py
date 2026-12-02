"""
Render the polished-steel matcap the site's blades and shards reflect.

    blender -b --factory-startup -P art/blender/matcap.py -- <out.jpg> [size]

A chrome sphere seen by an orthographic camera, so pixel (u, v) holds what a surface whose
view-space normal is (2u - 1, 2v - 1, …) reflects. The studio is built for a dark page: a black
floor, a dim sky with a bright band just above a crisp horizon (the line that runs down a polished
blade), a tall key strip upper left, a thin overhead strip and a cold rim from behind on the right.
"""
import math
import sys

import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = argv[0] if argv else "matcap.jpg"
SIZE = int(argv[1]) if len(argv) > 1 else 512

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def node_material(name):
    mat = bpy.data.materials.new(name)
    if not mat.node_tree:
        mat.use_nodes = True
    nt = mat.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    return mat, nt, out


# ---- the sphere
bpy.ops.mesh.primitive_uv_sphere_add(segments=128, ring_count=64, radius=1.0)
sphere = bpy.context.active_object
for p in sphere.data.polygons:
    p.use_smooth = True
steel, nt, out = node_material("steel")
b = nt.nodes.new("ShaderNodeBsdfPrincipled")
b.inputs["Base Color"].default_value = (0.86, 0.875, 0.9, 1)
b.inputs["Metallic"].default_value = 1.0
b.inputs["Roughness"].default_value = 0.11
nt.links.new(b.outputs[0], out.inputs[0])
sphere.data.materials.append(steel)

# ---- emissive strips (seen only in reflections)


def strip(name, loc, size, strength, tint=(1, 1, 1)):
    bpy.ops.mesh.primitive_plane_add(size=1.0, location=loc)
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = (size[0], size[1], 1)
    ob.rotation_euler = (Vector((0, 0, 0)) - Vector(loc)).to_track_quat("Z", "Y").to_euler()
    mat, nt, out = node_material(name)
    e = nt.nodes.new("ShaderNodeEmission")
    e.inputs["Color"].default_value = (*tint, 1)
    e.inputs["Strength"].default_value = strength
    nt.links.new(e.outputs[0], out.inputs[0])
    ob.data.materials.append(mat)
    ob.visible_camera = False
    return ob


strip("key", (-3.2, -3.6, 3.0), (1.1, 5.5), 9.0, (1.0, 0.98, 0.95))
strip("top", (0.4, -1.2, 6.0), (7.0, 0.45), 14.0)
strip("rim", (5.0, 3.2, 0.8), (0.5, 7.0), 12.0, (0.86, 0.9, 1.0))
strip("low", (-4.6, -2.4, -1.6), (0.3, 3.0), 2.2, (0.9, 0.93, 1.0))

# ---- the world: black floor, crisp horizon, dim sky
world = bpy.data.worlds.new("studio")
if not world.node_tree:
    world.use_nodes = True
wt = world.node_tree
for n in list(wt.nodes):
    wt.nodes.remove(n)
coord = wt.nodes.new("ShaderNodeTexCoord")
sep = wt.nodes.new("ShaderNodeSeparateXYZ")
mr = wt.nodes.new("ShaderNodeMapRange")
mr.inputs["From Min"].default_value = -1.0
mr.inputs["From Max"].default_value = 1.0
ramp = wt.nodes.new("ShaderNodeValToRGB")
els = ramp.color_ramp.elements
stops = [(0.0, 0.001), (0.44, 0.003), (0.467, 0.006), (0.473, 0.075), (0.52, 0.032), (0.7, 0.011), (1.0, 0.007)]
els[0].position, els[0].color = stops[0][0], (stops[0][1],) * 3 + (1,)
els[1].position, els[1].color = stops[-1][0], (stops[-1][1],) * 3 + (1,)
for pos, v in stops[1:-1]:
    e = els.new(pos)
    e.color = (v * 0.96, v * 0.98, v, 1)
bg = wt.nodes.new("ShaderNodeBackground")
wo = wt.nodes.new("ShaderNodeOutputWorld")
wt.links.new(coord.outputs["Generated"], sep.inputs[0])
wt.links.new(sep.outputs["Z"], mr.inputs["Value"])
wt.links.new(mr.outputs["Result"], ramp.inputs["Fac"])
wt.links.new(ramp.outputs["Color"], bg.inputs["Color"])
wt.links.new(bg.outputs[0], wo.inputs[0])
scene.world = world

# ---- camera: orthographic, the sphere exactly fills the frame
cam_data = bpy.data.cameras.new("cam")
cam_data.type = "ORTHO"
cam_data.ortho_scale = 2.0
cam = bpy.data.objects.new("cam", cam_data)
cam.location = (0, -10, 0)
cam.rotation_euler = (math.radians(90), 0, 0)
scene.collection.objects.link(cam)
scene.camera = cam

scene.render.engine = "CYCLES"
scene.cycles.samples = 256
scene.cycles.use_denoising = True
scene.render.resolution_x = SIZE
scene.render.resolution_y = SIZE
scene.render.film_transparent = False
scene.view_settings.view_transform = "Standard"
scene.view_settings.look = "None"
scene.render.image_settings.file_format = "JPEG"
scene.render.image_settings.quality = 92
scene.render.filepath = OUT
bpy.ops.render.render(write_still=True)
print("MATCAP", OUT)
