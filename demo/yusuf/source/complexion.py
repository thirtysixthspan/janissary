from pathlib import Path

import bpy
import numpy as np


def project_complexion(objects, skin):
    texture = bpy.data.images.load(str(Path(__file__).with_name('complexion.jpg')))
    texture.pack()
    mat = skin.copy()
    mat.name = 'Weathered complexion'
    surface = mat.node_tree.nodes.get('Principled BSDF')
    texture_node = surface.inputs['Base Color'].links[0].from_node
    texture_node.image = texture
    normal = surface.inputs['Normal'].links[0].from_node
    normal.inputs['Strength'].default_value = 0.10
    levels = [1.805, 1.86, 1.97, 2.014, 2.036, 2.085, 2.119, 2.19, 2.28]
    vertical = [0.025, 0.09, 0.263, 0.39, 0.432, 0.645, 0.714, 0.90, 0.99]
    projected = ('Sculpted head', 'Set brow', 'Upper lid', 'Lower lid', 'Lower lip',
                 'Squared chin beard', 'Drooping mustache', 'Beard side', 'Mouth corner')
    for obj in objects:
        if not obj.name.startswith(projected):
            continue
        obj.data.materials[0] = mat
        uv = obj.data.uv_layers.active
        for loop in obj.data.loops:
            x, y, z = obj.data.vertices[loop.vertex_index].co
            u = 0.5 + x * 2.22
            v = float(np.interp(z, levels, vertical))
            if obj.name.startswith('Squared chin beard'):
                v = 0.06 + (z - 1.81) * 0.7
            if obj.name.startswith('Drooping mustache'):
                v = 0.315 + (z - 1.995) * 1.12 + (y + 0.22) * 0.36
                u = 0.5 + (0.045 if x > 0 else -0.045) + x * 0.8
            if y > -0.015:
                t = min(1, (y + 0.015) / 0.15)
                v += (0.94 - v) * t
                u = 0.5 + (u - 0.5) * (1 - t * 0.6)
            uv.data[loop.index].uv = (min(0.90, max(0.10, u)), v)
