"""Single glTF 2.0 binary export for Yusuf."""

from pathlib import Path

import bpy


def export_glb(output_path):
    output_path = Path(output_path)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    desired = {
        'filepath': str(output_path),
        'export_format': 'GLB',
        'export_apply': True,
        'export_animations': True,
        'export_animation_mode': 'ACTIONS',
        'export_frame_range': True,
        'export_force_sampling': False,
        'export_anim_single_armature': True,
        'export_optimize_animation_size': True,
        'export_skins': True,
        'export_yup': True,
        'export_cameras': False,
        'export_lights': False,
        'export_extras': False,
        'export_materials': 'EXPORT',
        'export_normals': True,
        'export_tangents': False,
        'export_texcoords': True,
        'export_attributes': False,
        'export_image_format': 'WEBP',
        'export_image_quality': 85,
        'export_draco_mesh_compression_enable': False,
        'use_selection': False,
    }
    rna = bpy.ops.export_scene.gltf.get_rna_type()
    available = {prop.identifier for prop in rna.properties}
    kwargs = {key: value for key, value in desired.items() if key in available}
    result = bpy.ops.export_scene.gltf(**kwargs)
    if 'FINISHED' not in result:
        raise RuntimeError(f'glTF export did not finish: {result}')
    used = ', '.join(f'{key}={value!r}' for key, value in kwargs.items() if key != 'filepath')
    print(f'Export arguments: {used}')
    return output_path
