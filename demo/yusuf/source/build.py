"""Rebuild demo/yusuf/yusuf.glb from scratch.

Run headless from the repository root:

    "$BLENDER" --background --factory-startup --python-exit-code 1 \
        --python demo/yusuf/source/build.py -- --output demo/yusuf/yusuf.glb

With --render it also renders comparison stills into temp/yusuf-shots/.
It reads only files under demo/yusuf/source/ and writes the model (and,
with --render, scratch images).
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402

import yusuf_body  # noqa: E402
import yusuf_gear  # noqa: E402
import yusuf_materials  # noqa: E402
import yusuf_rig  # noqa: E402


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    args = {"output": "demo/yusuf/yusuf.glb", "render": False}
    i = 0
    while i < len(argv):
        if argv[i] == "--output" and i + 1 < len(argv):
            args["output"] = argv[i + 1]
            i += 2
        elif argv[i] == "--render":
            args["render"] = True
            i += 1
        else:
            i += 1
    return args


def clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for block in (bpy.data.meshes, bpy.data.materials, bpy.data.armatures, bpy.data.cameras, bpy.data.lights):
        for item in list(block):
            if item.users == 0:
                block.remove(item)


def bake_transforms(parts):
    for ob, _ in parts:
        if ob.type != "MESH":
            continue
        ob.data.transform(ob.matrix_world)
        ob.matrix_world = Matrix.Identity(4)
    # The evaluated depsgraph below must see the baked transforms, not the
    # pre-bake matrices, or beveled parts lose their placement.
    bpy.context.view_layer.update()


def apply_modifiers(parts):
    depsgraph = bpy.context.evaluated_depsgraph_get()
    for ob, _ in parts:
        if ob.type != "MESH" or not ob.modifiers:
            continue
        evaluated = ob.evaluated_get(depsgraph)
        new_mesh = bpy.data.meshes.new_from_object(evaluated)
        old = ob.data
        ob.modifiers.clear()
        ob.data = new_mesh
        bpy.data.meshes.remove(old)


def scale_group(group, pivot=(0, 0, 0), factor=(1, 1, 1)):
    matrix = (Matrix.Translation(Vector(pivot))
              @ Matrix.Diagonal(Vector((factor[0], factor[1], factor[2], 1.0)))
              @ Matrix.Translation(-Vector(pivot)))
    for ob, _ in group:
        if ob.type == "MESH":
            ob.data.transform(matrix)


def assemble(parts):
    for ob, spec in parts:
        if ob.type == "MESH":
            yusuf_rig.apply_weights(ob, spec)
    meshes = [ob for ob, _ in parts if ob.type == "MESH"]
    bpy.ops.object.select_all(action="DESELECT")
    for ob in meshes:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.join()
    figure = bpy.context.view_layer.objects.active
    figure.name = "Yusuf"
    figure.data.name = "Yusuf"
    return figure


def export_glb(path, figure, arm):
    bpy.ops.object.select_all(action="DESELECT")
    figure.select_set(True)
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_apply=False,
        export_yup=True,
        export_animations=True,
        export_animation_mode="ACTIONS",
        export_anim_single_armature=True,
        export_optimize_animation_size=True,
        export_skins=True,
        export_materials="EXPORT",
        export_cameras=False,
        export_lights=False,
        export_extras=False,
        export_draco_mesh_compression_enable=False,
    )


def setup_render():
    scene = bpy.context.scene
    for engine in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT", "CYCLES"):
        try:
            scene.render.engine = engine
            break
        except TypeError:
            continue
    if scene.render.engine == "CYCLES":
        scene.cycles.samples = 32
        scene.cycles.use_denoising = False
    scene.render.resolution_x = 480
    scene.render.resolution_y = 640
    scene.render.film_transparent = False
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    world = bpy.data.worlds.new("PreviewWorld") if not bpy.data.worlds else bpy.data.worlds[0]
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.008, 0.008, 0.01, 1)
        bg.inputs[1].default_value = 1.0

    def area(name, loc, rot, energy, color, size):
        light = bpy.data.lights.new(name, "AREA")
        light.energy = energy
        light.color = color
        light.size = size
        ob = bpy.data.objects.new(name, light)
        ob.location = loc
        ob.rotation_euler = rot
        bpy.context.collection.objects.link(ob)
        return ob

    area("key", (-1.8, -2.4, 2.8), (math.radians(50), 0, math.radians(-35)), 260, (1.0, 0.9, 0.76), 2.0)
    area("rim", (1.6, 2.4, 2.6), (math.radians(120), 0, math.radians(140)), 300, (0.7, 0.82, 1.0), 1.5)
    area("fill", (2.4, -1.8, 1.4), (math.radians(80), 0, math.radians(55)), 70, (0.85, 0.9, 1.0), 2.0)
    area("top", (0, 0.3, 3.6), (0, 0, 0), 60, (1.0, 0.98, 0.95), 2.5)
    camera_data = bpy.data.cameras.new("PreviewCamera")
    camera = bpy.data.objects.new("PreviewCamera", camera_data)
    bpy.context.collection.objects.link(camera)
    scene.camera = camera
    return camera


def render(camera, out_dir):
    os.makedirs(out_dir, exist_ok=True)
    scene = bpy.context.scene
    scene.render.resolution_x = 640
    scene.render.resolution_y = 860
    shots = {
        "front": ((0, -4.2, 1.15), (math.pi / 2, 0, 0), "ORTHO", 2.55),
        "right": ((-4.2, 0, 1.15), (math.pi / 2, 0, -math.pi / 2), "ORTHO", 2.55),
        "rear": ((0, 4.2, 1.15), (math.pi / 2, 0, math.pi), "ORTHO", 2.55),
        "left": ((4.2, 0, 1.15), (math.pi / 2, 0, math.pi / 2), "ORTHO", 2.55),
        "yaw-se": ((math.sin(math.radians(30)) * 4.2, -math.cos(math.radians(30)) * 4.2, 1.15),
                   (math.pi / 2, 0, math.radians(30)), "ORTHO", 2.55),
        "yaw-sw": ((math.sin(math.radians(-30)) * 4.2, -math.cos(math.radians(-30)) * 4.2, 1.15),
                   (math.pi / 2, 0, math.radians(-30)), "ORTHO", 2.55),
        "three-quarter": ((-2.4, -2.9, 1.5), (math.radians(78), 0, math.radians(-40)), "PERSP", 50),
    }
    for name, (loc, rot, kind, value) in shots.items():
        camera.location = loc
        camera.rotation_euler = rot
        camera.data.type = kind
        scene.render.film_transparent = kind == "ORTHO"
        if kind == "ORTHO":
            camera.data.ortho_scale = value
        else:
            camera.data.lens = value
        scene.render.filepath = os.path.join(out_dir, name + ".png")
        bpy.ops.render.render(write_still=True)
        print("rendered", scene.render.filepath)


def main():
    args = parse_args()
    clear_scene()
    yusuf_materials.reset_cache()
    parts = []
    head = []
    yusuf_body.build_head(head)
    torso = []
    yusuf_body.build_torso(torso)
    arms = []
    yusuf_body.build_arms(arms)
    legs = []
    yusuf_body.build_legs(legs)
    gear = []
    yusuf_gear.build_staff_banner(gear)
    yusuf_gear.build_axe(gear)
    parts = head + torso + arms + legs + gear
    bake_transforms(parts)
    scale_group(head, pivot=(0, 0.005, 1.64), factor=(1.16, 1.16, 1.16))
    scale_group(torso, pivot=(0, 0, 1.0), factor=(1.34, 1.06, 1.0))
    scale_group(legs, pivot=(0, 0, 0.3), factor=(1.36, 1.14, 1.05))
    apply_modifiers(parts)
    arm = yusuf_rig.build_armature()
    figure = assemble(parts)
    yusuf_rig.bind(figure, arm)
    yusuf_rig.animate(arm)
    os.makedirs(os.path.dirname(args["output"]) or ".", exist_ok=True)
    export_glb(args["output"], figure, arm)
    print("wrote", args["output"])
    if args["render"]:
        camera = setup_render()
        render(camera, "temp/yusuf-shots")


if __name__ == "__main__":
    main()
