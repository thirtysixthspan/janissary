from math import tau

import bpy
import numpy as np


def gray_map(name, field, strength, linear=False, tone=None):
    size = field.shape[0]
    pixels = np.empty((size, size, 4), dtype=np.float32)
    if linear:
        dx = (np.roll(field, -1, axis=1) - np.roll(field, 1, axis=1)) * strength
        dy = (np.roll(field, -1, axis=0) - np.roll(field, 1, axis=0)) * strength
        length = np.sqrt(1 + dx * dx + dy * dy)
        pixels[:, :, :3] = (np.stack((-dx, -dy, np.ones_like(dx)), axis=-1) /
                            length[:, :, None]) * 0.5 + 0.5
    else:
        tint = np.array([int(tone[index:index + 2], 16) / 255 for index in (0, 2, 4)])
        pixels[:, :, :3] = np.clip(0.97 + field * strength, 0.70, 1.04)[:, :, None] * tint
    pixels[:, :, 3] = 1
    image = bpy.data.images.new(name, width=size, height=size, alpha=False)
    image.colorspace_settings.name = 'Non-Color' if linear else 'sRGB'
    image.pixels.foreach_set(pixels.ravel())
    image.pack()
    return image


def linearize(channel):
    return ((channel + 0.055) / 1.055) ** 2.4 if channel > 0.04045 else channel / 12.92


def color(hexadecimal):
    return tuple(linearize(int(hexadecimal[index:index + 2], 16) / 255)
                 for index in (0, 2, 4)) + (1.0,)


def material(name, hexadecimal, roughness, metal=0, sheen=0, grain=None):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = color(hexadecimal)
    mat.use_backface_culling = True
    tree = mat.node_tree
    surface = tree.nodes.get('Principled BSDF')
    surface.inputs['Base Color'].default_value = mat.diffuse_color
    surface.inputs['Roughness'].default_value = roughness
    surface.inputs['Metallic'].default_value = metal
    surface.inputs['Sheen Weight'].default_value = sheen
    surface.inputs['Sheen Roughness'].default_value = 0.68
    surface.inputs['Sheen Tint'].default_value = mat.diffuse_color
    if grain:
        field, contrast, normal = grain
        tex = tree.nodes.new('ShaderNodeTexImage')
        tex.image = gray_map(name + ' colour', field[::2, ::2], contrast, tone=hexadecimal)
        tree.links.new(tex.outputs['Color'], surface.inputs['Base Color'])
        bump_tex = tree.nodes.new('ShaderNodeTexImage')
        bump_tex.image = normal
        bump = tree.nodes.new('ShaderNodeNormalMap')
        bump.inputs['Strength'].default_value = 0.42
        tree.links.new(bump_tex.outputs['Color'], bump.inputs['Color'])
        tree.links.new(bump.outputs[0], surface.inputs['Normal'])
    return mat


def create_palette(plain):
    size = 256
    rng = np.random.default_rng(119)
    u, v = np.meshgrid(np.arange(size) / size, np.arange(size) / size)
    noise = rng.normal(0, 0.15, (size, size))
    diagonal = np.sin(tau * (72 * u + 63 * v))
    cords = np.cos(tau * 58 * u) * np.cos(tau * 49 * v)
    fibers = np.sin(tau * 103 * u) * (0.8 + 0.2 * np.cos(tau * v * 9))
    grain = {
        'twill': (diagonal * 0.35 + cords * 0.32 + noise, 0.14, 0.24),
        'silk': (fibers * 0.3 + cords * 0.25 + noise * 0.3, 0.13, 0.14),
        'felt': (noise * 2 + cords * 0.12, 0.17, 0.18),
        'leather': (noise + np.sin(tau * (13 * u + 11 * v + 0.6 * cords)) * 0.28, 0.25, 0.3),
        'wood': (np.sin(tau * (23 * u + 0.55 * np.sin(tau * v))) * 0.6 + noise, 0.22, 0.22),
        'skin': (noise + np.sin(tau * (u * 12 + v * 17)) * 0.12, 0.19, 0.14),
        'metal': (fibers * 0.43 + noise * 0.45, 0.18, 0.11),
    }
    maps = {name: (field, tone, gray_map(name + ' normal', field, depth, True))
            for name, (field, tone, depth) in grain.items()} if not plain else {}
    definitions = {
        'wool': ('204627', 0.86, 0, 0.24, 'twill'),
        'wool_dark': ('172e26', 0.9, 0, 0.1, 'twill'),
        'binding': ('465c38', 0.86, 0, 0.12, 'twill'),
        'trousers': ('503a2a', 0.91, 0, 0.19, 'twill'),
        'silk': ('901925', 0.42, 0, 0.57, 'silk'),
        'silk_dark': ('64151d', 0.51, 0, 0.4, 'silk'),
        'felt': ('e8dfc7', 0.95, 0, 0.42, 'felt'),
        'felt_dark': ('aaa08a', 0.9, 0, 0.23, 'felt'),
        'leather': ('553b28', 0.68, 0, 0, 'leather'),
        'leather_wear': ('825e3d', 0.7, 0, 0, 'leather'),
        'sole': ('30251e', 0.92, 0, 0, 'leather'),
        'wood': ('795331', 0.68, 0, 0, 'wood'),
        'skin': ('ab7755', 0.73, 0, 0, 'skin'),
        'skin_shade': ('89553b', 0.78, 0, 0, 'skin'),
        'burn': ('864235', 0.78, 0, 0, 'skin'),
        'scar': ('be8471', 0.72, 0, 0, 'skin'),
        'lip': ('795044', 0.74, 0, 0, ''),
        'dark': ('281c18', 0.85, 0, 0, ''),
        'hair': ('3a3430', 0.8, 0, 0.1, ''),
        'hair_warm': ('4c4540', 0.83, 0, 0.1, ''),
        'hair_grey': ('77736c', 0.79, 0, 0.1, ''),
        'plume': ('801d31', 0.81, 0, 0.23, ''),
        'plume_light': ('b13d45', 0.83, 0, 0.3, ''),
        'brass': ('bb9555', 0.37, 0.74, 0, 'metal'),
        'patina': ('55462c', 0.68, 0.5, 0, 'metal'),
        'gold': ('c8a15e', 0.42, 0.72, 0.1, 'silk'),
        'steel': ('7e8386', 0.43, 0.84, 0, 'metal'),
        'edge': ('b2b6b5', 0.32, 0.9, 0, ''),
        'sclera': ('d6c5ac', 0.31, 0, 0, ''),
        'iris': ('62432a', 0.23, 0, 0, ''),
        'pupil': ('19130e', 0.17, 0, 0, ''),
    }
    if plain:
        clay = material('Matte clay', 'aaa5a0', 0.82)
        return dict.fromkeys(definitions, clay)
    return {key: material(key, tone, roughness, metal, sheen, maps.get(pattern))
            for key, (tone, roughness, metal, sheen, pattern) in definitions.items()}

def shade_contacts():
    from mathutils.bvhtree import BVHTree

    graph = bpy.context.evaluated_depsgraph_get()
    objects = [obj for obj in bpy.context.collection.objects if obj.type == 'MESH']
    pairs = [
        (('Right grip', 'Left grip and forearm'), ('Ash staff',)),
        (('Ash staff',), ('Right grip', 'Left grip and forearm')),
        (('Lined open kaftan', 'Tailored wool bodice'), ('Wrapped crimson sash',)),
        (('Gathered şalvar leg',), ('Lined open kaftan', 'Cuffed leather top')),
        (('Left grip and forearm',), ('Turned cuff',)),
    ]
    for receivers, occluders in pairs:
        trees = [BVHTree.FromObject(obj, graph) for obj in objects if obj.name.startswith(occluders)]
        for obj in objects:
            if not obj.name.startswith(receivers):
                continue
            colors = obj.data.color_attributes.active_color
            if not colors:
                colors = obj.data.color_attributes.new(name='Contact', type='BYTE_COLOR', domain='POINT')
                for sample in colors.data:
                    sample.color = (1, 1, 1, 1)
            for vertex, sample in zip(obj.data.vertices, colors.data):
                distance = min(tree.find_nearest(vertex.co)[3] for tree in trees)
                shade = 1 - 0.32 * np.exp(-(distance / 0.028) ** 2)
                r, g, b, a = sample.color
                sample.color = (r * shade, g * shade, b * shade, a)
