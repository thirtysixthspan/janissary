from math import atan2, cos, exp, sin
from random import Random

import bpy


def sculpt_grip(parts, right, material):
    bpy.ops.object.select_all(action='DESELECT')
    for part in parts:
        part.select_set(True)
    palm = next(obj for obj in parts if obj.name.startswith('Gripping palm'))
    bpy.context.view_layer.objects.active = palm
    bpy.ops.object.join()
    palm.name = 'Right grip' if right else 'Left grip and forearm'
    palm.data.remesh_voxel_size = 0.0024
    bpy.ops.object.voxel_remesh()
    soften = palm.modifiers.new('Skin transitions', 'SMOOTH')
    soften.factor = 0.84
    soften.iterations = 7
    bpy.ops.object.modifier_apply(modifier=soften.name)
    reduce = palm.modifiers.new('Preserve knuckle silhouette', 'DECIMATE')
    reduce.ratio = 0.12
    bpy.ops.object.modifier_apply(modifier=reduce.name)
    palm.data.materials.clear()
    palm.data.materials.append(material)
    uv = palm.data.uv_layers.active or palm.data.uv_layers.new()
    for poly in palm.data.polygons:
        poly.use_smooth = True
        for loop in poly.loop_indices:
            x, y, z = palm.data.vertices[palm.data.loops[loop].vertex_index].co
            uv.data[loop].uv = (x * 1.32, (z + y * 0.64) * 1.82)

    marks = palm.data.color_attributes.new(name='Grip complexion', type='BYTE_COLOR', domain='POINT')
    palm.data.color_attributes.active_color = marks
    rng = Random(422)
    scars = [(rng.uniform(-0.035, 0.159), rng.uniform(1.378, 1.495),
              rng.uniform(0.009, 0.032), rng.uniform(0.005, 0.017)) for _ in range(43)]
    for vertex, sample in zip(palm.data.vertices, marks.data):
        x, y, z = vertex.co
        s = 0
        if not right and x > -0.098:
            cover = exp(-(((x - 0.050) / 0.11) ** 2 + ((z - 1.431) / 0.075) ** 2) * 0.8)
            mottle = sum(exp(-((x - cx) / rx) ** 2 - ((z - cz) / rz) ** 2)
                         for cx, cz, rx, rz in scars)
            s = min(0.90, cover * (0.5 + mottle * 0.66)) * min(1, max(0, (-y - 0.426) / 0.043))
        fold = min(1, max(0, (-y - 0.45) / 0.043)) * min(1, max(0, (-x - 0.3) / 0.05))
        ridges = (0.5 + 0.5 * cos(812 * z + 37 * x + sin(atan2(y + 0.435, x + 0.39)))) ** 6
        accent = 1 - 0.11 * fold * ridges
        sample.color = (accent * (1 - 0.16 * s), accent * (1 - 0.70 * s), accent * (1 - 0.68 * s), 1)
    return palm
