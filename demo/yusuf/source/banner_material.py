from math import tau

import bpy
import numpy as np

from geometry import interpolate
from materials import gray_map
from standard import emblem_paths


def image_map(name, pixels, linear=False):
    rows, columns = pixels.shape[:2]
    image = bpy.data.images.new(name, width=columns, height=rows, alpha=False)
    image.colorspace_settings.name = 'Non-Color' if linear else 'sRGB'
    data = np.ones((rows, columns, 4), dtype=np.float32)
    data[:, :, :3] = pixels
    image.pixels.foreach_set(data.ravel())
    image.pack()
    return image


def distance_to_stitches(u, v, paths):
    distance = np.full(u.shape, 1, dtype=np.float32)
    for line in paths:
        points = interpolate(line, 2)
        for (u1, v1, r1), (u2, v2, r2) in zip(points, points[1:]):
            dx, dy = u2 - u1, (v2 - v1) * 3.6
            if dx * dx + dy * dy < 1e-10:
                continue
            part = np.clip(((u - u1) * dx + (v - v1) * 3.6 * dy) / (dx * dx + dy * dy), 0, 1)
            d = np.sqrt((u - u1 - part * dx) ** 2 + ((v - v1) * 3.6 - part * dy) ** 2)
            distance = np.minimum(distance, d - (r1 + (r2 - r1) * part))
    return distance


def banner_material(plain):
    mat = bpy.data.materials.new('Crimson sanjak and gold embroidery')
    mat.diffuse_color = (0.39, 0.34, 0.33, 1)
    if plain:
        return mat

    size = 768
    u, v = np.meshgrid((np.arange(size, dtype=np.float32) + 0.5) / size,
                       (np.arange(size, dtype=np.float32) + 0.5) / size)
    border = np.minimum(np.minimum(u, 1 - u), 2.0 * np.minimum(v, 1 - v))
    outer = np.clip((0.034 - border) * 600, 0, 1)
    inner = np.clip((0.005 - abs(border - 0.049)) * 600, 0, 1)
    distance = distance_to_stitches(u, v, emblem_paths())
    emblem = np.clip(0.5 - distance * 290, 0, 1)
    fold = 0.37 + 0.24 * u
    fold_edge = np.clip((0.011 - abs(v - fold)) * 540, 0, 1)
    lower_edge = np.clip((0.009 - abs(v - (0.91 - 0.28 * u))) * 540, 0, 1)
    gold = np.maximum.reduce([outer, inner, emblem, fold_edge, lower_edge])
    rng = np.random.default_rng(173)
    wales = 0.55 * np.sin(tau * u * 119) + 0.36 * np.sin(tau * (v * 202 + u * 0.4))
    warp = np.sin(tau * (81 * u - 212 * v)) * 0.2 + wales * 0.16
    variation = rng.normal(0, 0.018, wales.shape) + warp * 0.19
    silk = np.array([0.52, 0.053, 0.078]) * (0.94 + variation[:, :, None])
    thread = np.array([0.84, 0.64, 0.35]) * (
        0.94 + 0.11 * np.sin(tau * (u * 77 + v * 179)) + variation
    )[:, :, None]
    base = silk * (1 - gold[:, :, None]) + thread * gold[:, :, None]
    finish = np.dstack((np.ones_like(gold), 0.46 - gold * 0.045, gold * 0.70))
    tree = mat.node_tree
    shader = tree.nodes.get('Principled BSDF')
    color = tree.nodes.new('ShaderNodeTexImage')
    color.image = image_map('Crimson silk and gold couching', base)
    tree.links.new(color.outputs['Color'], shader.inputs['Base Color'])
    surface = tree.nodes.new('ShaderNodeTexImage')
    surface.image = image_map('Sanjak roughness and metalness', finish, True)
    channels = tree.nodes.new('ShaderNodeSeparateColor')
    tree.links.new(surface.outputs['Color'], channels.inputs['Color'])
    tree.links.new(channels.outputs['Green'], shader.inputs['Roughness'])
    tree.links.new(channels.outputs['Blue'], shader.inputs['Metallic'])
    texture = tree.nodes.new('ShaderNodeTexImage')
    texture.image = gray_map('Sanjak weave and relief', warp * 0.28 + gold * (0.26 + wales * 0.06),
                             0.63, True)
    normal = tree.nodes.new('ShaderNodeNormalMap')
    normal.inputs['Strength'].default_value = 0.67
    tree.links.new(texture.outputs['Color'], normal.inputs['Color'])
    tree.links.new(normal.outputs['Normal'], shader.inputs['Normal'])
    shader.inputs['Sheen Weight'].default_value = 0.46
    shader.inputs['Sheen Tint'].default_value = (0.18, 0.022, 0.045, 1)
    shader.inputs['Sheen Roughness'].default_value = 0.72
    return mat
