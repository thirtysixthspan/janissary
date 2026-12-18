"""Ambient-occlusion bake into vertex colours, and the glTF export.

Occlusion is baked with Cycles into each mesh's colour attribute, so creases and contact
areas (collar, sash edges and knots, armpits, boot tops, the grips) darken softly at vertex
resolution with no texture to band. The red channel holds occlusion; on skin the green and blue
channels hold feature masks the page reads (scarred knuckles, the powder burn, stubble).
"""

import bpy

import masks

SKIP_OCCLUSION = {"Banner", "Plume"}


def bake_occlusion(figure, samples=96, distance=0.22):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    world = scene.world or bpy.data.worlds.new("World")
    scene.world = world
    world.light_settings.distance = distance
    targets = []
    for obj, _, _ in figure.objects.values():
        if obj.type != "MESH" or obj.name in SKIP_OCCLUSION:
            continue
        mesh = obj.data
        attr = mesh.color_attributes.get("Occlusion") or mesh.color_attributes.new("Occlusion", "BYTE_COLOR", "POINT")
        mesh.color_attributes.active_color = attr
        targets.append(obj)
    for obj in bpy.context.view_layer.objects:
        obj.select_set(False)
    for obj in targets:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = targets[0]
    with bpy.context.temp_override(active_object=targets[0], selected_objects=targets):
        bpy.ops.object.bake(type="AO", target="VERTEX_COLORS")
    for obj in targets:
        masks.apply(obj)


def write_glb(figure, path):
    for obj in bpy.context.view_layer.objects:
        obj.select_set(False)
    figure.armature.select_set(True)
    for obj, _, _ in figure.objects.values():
        obj.select_set(True)
    bpy.context.view_layer.objects.active = figure.armature
    bpy.context.scene.frame_set(0)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_tangents=False,
        export_materials="EXPORT",
        export_image_format="WEBP",
        export_image_quality=88,
        export_vertex_color="ACTIVE",
        export_all_vertex_colors=False,
        export_active_vertex_color_when_no_material=True,
        export_extras=True,
        export_skins=True,
        export_def_bones=False,
        export_leaf_bone=False,
        export_rest_position_armature=True,
        export_animations=True,
        export_animation_mode="ACTIONS",
        export_force_sampling=True,
        export_optimize_animation_size=True,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=7,
        export_draco_position_quantization=14,
        export_draco_normal_quantization=10,
        export_draco_texcoord_quantization=12,
        export_draco_color_quantization=8,
        export_draco_generic_quantization=12,
    )
    print("wrote", path)
