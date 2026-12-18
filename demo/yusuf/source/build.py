import argparse
import sys
from pathlib import Path

import bpy
from mathutils import Vector

SOURCE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(SOURCE))

from equipment import axe
from banner_material import banner_material
from head import build_head
from materials import create_palette, shade_contacts
from rig import Rig
from standard import build_standard
from uniform import build_uniform


def join_by_material():
    groups = {}
    for obj in sorted(bpy.context.collection.objects, key=lambda item: item.name):
        if (obj.type != 'MESH' or obj.data.shape_keys or obj.data.color_attributes or
                len(obj.data.materials) != 1):
            continue
        key = obj.data.materials[0].name, bool(obj.parent)
        groups.setdefault(key, []).append(obj)
    for (material, skinned), objects in groups.items():
        if len(objects) < 2:
            continue
        bpy.ops.object.select_all(action='DESELECT')
        for obj in objects:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = objects[0]
        bpy.ops.object.join()
        objects[0].name = material + (' skin' if skinned else ' details')


def render_stills(destination):
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.display.shading.light = 'STUDIO'
    scene.display.shading.color_type = 'MATERIAL'
    scene.display.shading.show_cavity = True
    scene.display.shading.cavity_type = 'BOTH'
    scene.display.shading.show_shadows = True
    scene.render.film_transparent = True
    scene.render.resolution_x = 660
    scene.render.resolution_y = 850
    scene.render.resolution_percentage = 100
    data = bpy.data.cameras.new('Orthographic study')
    data.type = 'ORTHO'
    data.ortho_scale = 3.18
    camera = bpy.data.objects.new('Orthographic study', data)
    bpy.context.collection.objects.link(camera)
    scene.camera = camera
    target = Vector((-0.17, -0.12, 1.385))
    destination.mkdir(parents=True, exist_ok=True)
    for name, position in [('front', (-0.17, -6, 1.385)), ('profile', (-6, -0.12, 1.385)),
                           ('rear', (-0.17, 6, 1.385))]:
        camera.location = position
        camera.rotation_euler = (target - camera.location).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = str(destination / (name + '.png'))
        bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(camera, do_unlink=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--output', type=Path)
    parser.add_argument('--stills', type=Path)
    parser.add_argument('--plain', action='store_true')
    args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])
    shipped = SOURCE.parent / 'yusuf.glb'
    if args.plain and args.output and args.output.resolve() == shipped:
        parser.error('A plain study needs a separate scratch output.')
    output = args.output or (Path('temp/yusuf-plain.glb') if args.plain else shipped)
    print('Blender', bpy.app.version_string, bpy.app.build_hash.decode())
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mats = create_palette(args.plain)
    rig = Rig()
    build_uniform(mats, rig)
    build_head(mats, rig)
    axe(mats)
    banner = build_standard(mats, banner_material(args.plain), rig)
    if not args.plain:
        shade_contacts()
    join_by_material()
    rig.animate(banner)
    if args.stills:
        render_stills(args.stills)
    output.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=str(output.resolve()), export_format='GLB', export_skins=True,
        export_animations=True, export_animation_mode='SCENE', export_frame_range=True,
        export_frame_step=2, export_force_sampling=True, export_anim_single_armature=True,
        export_morph=True, export_morph_normal=True, export_image_format='AUTO',
        export_try_sparse_sk=True, export_optimize_animation_size=True, export_vertex_color='ACTIVE',
    )


if __name__ == '__main__':
    main()
