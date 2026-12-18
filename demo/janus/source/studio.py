"""Authoring stills: renders the built figure from the reference angles for comparison.

Not part of the model build. `build.py --stills <dir>` calls `render_stills` after building,
so each refinement pass can set renders beside the Yusuf views. Rendering uses Cycles on
the CPU, because a sandboxed workspace may have no GPU for EEVEE or Workbench.
"""

import math
import os

import bpy
from mathutils import Euler, Vector

VIEWS = {
    "front": 0.0,
    "south-east": 28.0,
    "south-west": -28.0,
    "right": -90.0,
    "left": 90.0,
    "back": 180.0,
}

_ready = {"done": False}


def setup(samples=24, size=1024):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 4
    scene.render.resolution_x = size
    scene.render.resolution_y = size
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "None"
    if _ready["done"]:
        return
    world = scene.world or bpy.data.worlds.new("World")
    scene.world = world
    world.color = (0.03, 0.03, 0.035)
    for name, rot, energy, colour in (
        ("Key", (math.radians(50), 0, math.radians(-35)), 3.5, (1.0, 0.92, 0.82)),
        ("Fill", (math.radians(65), 0, math.radians(60)), 1.0, (0.8, 0.88, 1.0)),
        ("Rim", (math.radians(-60), 0, math.radians(180)), 2.0, (0.8, 0.9, 1.0)),
    ):
        data = bpy.data.lights.new(name, "SUN")
        data.energy = energy
        data.color = colour
        data.angle = math.radians(8)
        obj = bpy.data.objects.new(name, data)
        obj.rotation_euler = Euler(rot)
        scene.collection.objects.link(obj)
    _ready["done"] = True


def _camera(name, ortho_scale, target, distance, yaw_deg, pitch_deg):
    cam_data = bpy.data.cameras.new(name)
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = ortho_scale
    cam = bpy.data.objects.new(name, cam_data)
    bpy.context.scene.collection.objects.link(cam)
    yaw = math.radians(yaw_deg)
    pitch = math.radians(pitch_deg)
    # A positive yaw moves the viewpoint toward the figure's left (+X), which is how the
    # south-east view sees him: face turned toward the viewer's right.
    direction = Vector((math.sin(yaw) * math.cos(pitch), -math.cos(yaw) * math.cos(pitch), math.sin(pitch)))
    cam.location = Vector(target) + direction * distance
    look = (Vector(target) - cam.location).normalized()
    cam.rotation_euler = look.to_track_quat("-Z", "Y").to_euler()
    return cam


def render_stills(out_dir, size=1024, views=None, pitch=8.0, prefix="", samples=24):
    os.makedirs(out_dir, exist_ok=True)
    setup(samples, size)
    scene = bpy.context.scene
    for name, yaw in (views or VIEWS).items():
        cam = _camera("Cam_" + name, 2.62, (0, 0, 1.21), 6.0, yaw, pitch)
        scene.camera = cam
        scene.render.filepath = os.path.join(out_dir, prefix + name + ".png")
        bpy.ops.render.render(write_still=True)
        print("still", scene.render.filepath)


def render_closeup(out_dir, name, target, scale, yaw, pitch=5.0, size=768, samples=24):
    os.makedirs(out_dir, exist_ok=True)
    setup(samples, size)
    scene = bpy.context.scene
    cam = _camera("Close_" + name, scale, target, 3.0, yaw, pitch)
    scene.camera = cam
    scene.render.filepath = os.path.join(out_dir, name + ".png")
    bpy.ops.render.render(write_still=True)
    print("still", scene.render.filepath)
