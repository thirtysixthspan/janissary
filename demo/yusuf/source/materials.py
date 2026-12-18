"""Surface material authoring, Cycles baking, and packed texture setup for Yusuf."""

import math

import bpy

import figure

TAU = 2.0 * math.pi
UV_TILE_SCALE = 2.0
ORM_RESOLUTION = 256

SPECS = {
    'skin_olive': {'kind': 'skin', 'res': 1024, 'rough': 0.64, 'bump': (0.36, 0.055)},
    'skin_shadow': {'kind': 'skin', 'res': 256, 'rough': 0.70, 'bump': (0.32, 0.050)},
    'skin_scarred': {'kind': 'skin_scar', 'res': 512, 'rough': 0.66, 'bump': (0.55, 0.080)},
    'burn_scar': {'kind': 'burn', 'res': 512, 'rough': 0.60, 'bump': (0.65, 0.090)},
    'hair_grey': {'kind': 'hair_grey', 'res': 512, 'rough': 0.76, 'bump': (0.32, 0.045)},
    'hair_dark': {'kind': 'hair_dark', 'res': 256, 'rough': 0.78, 'bump': (0.30, 0.040)},
    'eye_white': {'kind': 'eye_white', 'res': 256, 'rough': 0.28, 'bump': (0.06, 0.030)},
    'eye_iris': {'kind': 'eye_iris', 'res': 256, 'rough': 0.08, 'bump': (0.08, 0.035)},
    'pupil': {'kind': 'pupil', 'res': 256, 'rough': 0.05, 'bump': (0.06, 0.030)},
    'felt_white': {'kind': 'felt', 'res': 512, 'rough': 0.90, 'bump': (0.55, 0.080), 'sheen': (0.32, 0.72)},
    'kaftan_green': {'kind': 'wool', 'res': 1024, 'rough': 0.86, 'bump': (0.50, 0.065), 'sheen': (0.30, 0.68)},
    'kaftan_lining': {'kind': 'lining', 'res': 256, 'rough': 0.89, 'bump': (0.50, 0.065), 'sheen': (0.14, 0.78)},
    'sash_crimson': {'kind': 'silk', 'res': 512, 'rough': 0.58, 'bump': (0.42, 0.060), 'sheen': (0.46, 0.44)},
    'banner_crimson': {'kind': 'banner_silk', 'res': 1024, 'rough': 0.52, 'bump': (0.45, 0.065), 'sheen': (0.58, 0.36)},
    'gold_thread': {'kind': 'gold_thread', 'res': 1024, 'rough': 0.36, 'bump': (0.80, 0.120)},
    'gold_dark': {'kind': 'gold_dark', 'res': 256, 'rough': 0.50, 'bump': (0.55, 0.080)},
    'brass': {'kind': 'brass', 'res': 512, 'rough': 0.38, 'bump': (0.55, 0.075)},
    'leather_brown': {'kind': 'leather', 'res': 512, 'rough': 0.58, 'bump': (0.62, 0.090)},
    'leather_dark': {'kind': 'leather_dark', 'res': 256, 'rough': 0.66, 'bump': (0.55, 0.080)},
    'wood': {'kind': 'wood', 'res': 512, 'rough': 0.68, 'bump': (0.60, 0.090)},
    'steel': {'kind': 'steel', 'res': 512, 'rough': 0.32, 'bump': (0.40, 0.060)},
    'iron_dark': {'kind': 'iron', 'res': 256, 'rough': 0.56, 'bump': (0.50, 0.080)},
    'trouser_brown': {'kind': 'trouser', 'res': 512, 'rough': 0.88, 'bump': (0.52, 0.070), 'sheen': (0.16, 0.78)},
    'plume_red': {'kind': 'plume', 'res': 256, 'rough': 0.76, 'bump': (0.50, 0.080), 'sheen': (0.18, 0.60)},
}

SHEEN_TINTS = {
    'felt_white': (0.92, 0.89, 0.80),
    'kaftan_green': (0.35, 0.68, 0.42),
    'kaftan_lining': (0.22, 0.45, 0.28),
    'sash_crimson': (0.82, 0.32, 0.30),
    'banner_crimson': (0.86, 0.34, 0.30),
    'trouser_brown': (0.48, 0.38, 0.28),
    'plume_red': (0.72, 0.26, 0.24),
}


def _sheen_tint(name, weight):
    tint = SHEEN_TINTS.get(name, (1.0, 1.0, 1.0))
    amount = max(0.0, min(1.0, weight))
    return tuple(channel * amount for channel in tint)

_occlusion_group = None


def _linear(rgb):
    return tuple(figure.srgb_to_linear(channel) for channel in rgb)


def _scale_color(color, factor, add=0.0):
    return tuple(min(1.0, max(0.0, value * factor + add)) for value in color[:3])


def _mix_rgb(a, b, factor):
    return tuple(a[i] * (1.0 - factor) + b[i] * factor for i in range(3))


def _m(nt, op, a, b=None, c=None, clamp=False):
    node = nt.nodes.new('ShaderNodeMath')
    node.operation = op
    node.use_clamp = clamp
    for index, value in enumerate((a, b, c)):
        if value is None:
            continue
        if isinstance(value, (int, float)):
            node.inputs[index].default_value = value
        else:
            nt.links.new(value, node.inputs[index])
    return node.outputs[0]


def _clamp01(nt, value):
    return _m(nt, 'MINIMUM', _m(nt, 'MAXIMUM', value, 0.0), 1.0)


def _remap(nt, value, from_min, from_max, to_min, to_max):
    node = nt.nodes.new('ShaderNodeMapRange')
    node.clamp = True
    nt.links.new(value, node.inputs['Value'])
    node.inputs['From Min'].default_value = from_min
    node.inputs['From Max'].default_value = from_max
    node.inputs['To Min'].default_value = to_min
    node.inputs['To Max'].default_value = to_max
    return node.outputs['Result']


def _color_mix(nt, factor, dark, light):
    node = nt.nodes.new('ShaderNodeMixRGB')
    node.blend_type = 'MIX'
    node.use_clamp = True
    if isinstance(factor, (int, float)):
        node.inputs['Fac'].default_value = factor
    else:
        nt.links.new(factor, node.inputs['Fac'])
    for name, value in (('Color1', dark), ('Color2', light)):
        if isinstance(value, tuple):
            node.inputs[name].default_value = (*value[:3], 1.0)
        else:
            nt.links.new(value, node.inputs[name])
    return node.outputs['Color']


def _tiled_noise(nt, u, v, scale, detail=2.0, roughness=0.5, distortion=0.0, seed=0.0):
    ax = _m(nt, 'ADD', _m(nt, 'MULTIPLY', u, TAU), TAU * (seed + 0.13))
    ay = _m(nt, 'ADD', _m(nt, 'MULTIPLY', v, TAU), TAU * (seed * 0.37 + 0.29))
    cx = _m(nt, 'COSINE', ax)
    sx = _m(nt, 'SINE', ax)
    cy = _m(nt, 'COSINE', ay)
    sy = _m(nt, 'SINE', ay)
    combine = nt.nodes.new('ShaderNodeCombineXYZ')
    nt.links.new(cx, combine.inputs['X'])
    nt.links.new(sx, combine.inputs['Y'])
    nt.links.new(cy, combine.inputs['Z'])
    noise = nt.nodes.new('ShaderNodeTexNoise')
    noise.noise_dimensions = '4D'
    nt.links.new(combine.outputs['Vector'], noise.inputs['Vector'])
    nt.links.new(sy, noise.inputs['W'])
    noise.inputs['Scale'].default_value = scale
    noise.inputs['Detail'].default_value = detail
    noise.inputs['Roughness'].default_value = roughness
    noise.inputs['Distortion'].default_value = distortion
    return noise.outputs['Factor']


def _ridge(nt, coordinate, frequency, phase=0.0):
    value = _m(nt, 'MULTIPLY', coordinate, frequency * math.pi)
    if phase:
        value = _m(nt, 'ADD', value, phase)
    return _m(nt, 'ABSOLUTE', _m(nt, 'SINE', value))


def _wave(nt, coordinate, cycles, phase=0.0):
    value = _m(nt, 'MULTIPLY', coordinate, TAU * cycles)
    if phase:
        value = _m(nt, 'ADD', value, phase)
    return _m(nt, 'SINE', value)


def _wire(nt, value, socket):
    if isinstance(value, (int, float)):
        socket.default_value = value
    elif isinstance(value, tuple):
        socket.default_value = (*value[:3], 1.0)
    else:
        nt.links.new(value, socket)


def _principled(nt, base_color, roughness, metallic, bump_height, bump_strength, bump_distance, sheen=None):
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    _wire(nt, base_color, bsdf.inputs['Base Color'])
    _wire(nt, roughness, bsdf.inputs['Roughness'])
    _wire(nt, metallic, bsdf.inputs['Metallic'])
    bump = nt.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = bump_strength
    bump.inputs['Distance'].default_value = bump_distance
    nt.links.new(bump_height, bump.inputs['Height'])
    nt.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    if sheen is not None:
        weight, sheen_roughness, tint = sheen
        bsdf.inputs['Sheen Weight'].default_value = weight
        bsdf.inputs['Sheen Roughness'].default_value = sheen_roughness
        bsdf.inputs['Sheen Tint'].default_value = (*tint[:3], 1.0)
    return out, bsdf


def _surface_graph(mat, spec, palette):
    rgb, base_metal, base_rough = palette
    base = _linear(rgb)
    name = mat.name
    nt = mat.node_tree
    nt.nodes.clear()
    coords = nt.nodes.new('ShaderNodeTexCoord')
    split = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(coords.outputs['UV'], split.inputs['Vector'])
    u = split.outputs['X']
    v = split.outputs['Y']
    n_low = _tiled_noise(nt, u, v, 3.0, detail=2.0, roughness=0.52, seed=0.11)
    n_mid = _tiled_noise(nt, u, v, 13.0, detail=3.0, roughness=0.56, seed=0.37)
    n_fine = _tiled_noise(nt, u, v, 54.0, detail=2.0, roughness=0.62, seed=0.73)
    n_micro = _tiled_noise(nt, u, v, 120.0, detail=1.0, roughness=0.55, seed=0.91)
    kind = spec['kind']
    rough = spec['rough']
    metal = base_metal
    height = n_fine
    ao_cavity = 0.12
    light = _scale_color(base, 1.18, 0.012)
    dark = _scale_color(base, 0.78)
    color_factor = _remap(nt, n_mid, 0.32, 0.68, 0.0, 1.0)
    color = _color_mix(nt, color_factor, dark, base)
    color = _color_mix(nt, _remap(nt, n_low, 0.35, 0.72, 0.0, 0.55), color, light)

    if kind == 'skin':
        warm = (min(1.0, base[0] * 1.24 + 0.01), min(1.0, base[1] * 1.10), min(1.0, base[2] * 1.02))
        olive = (base[0] * 0.80, base[1] * 0.84, base[2] * 0.76)
        mottling = _remap(nt, n_mid, 0.30, 0.70, 0.0, 1.0)
        color = _color_mix(nt, mottling, olive, warm)
        pores = _remap(nt, n_fine, 0.25, 0.75, 0.0, 1.0)
        height = _m(nt, 'ADD', _m(nt, 'MULTIPLY', pores, 0.55), _m(nt, 'MULTIPLY', n_mid, 0.45))
        rough = _m(nt, 'ADD', rough, _m(nt, 'MULTIPLY', _m(nt, 'SUBTRACT', n_mid, 0.5), 0.16))
        ao_cavity = 0.10
    elif kind == 'skin_scar':
        warm = (min(1.0, base[0] * 1.12 + 0.012), min(1.0, base[1] * 0.96), min(1.0, base[2] * 0.90))
        olive = (base[0] * 0.84, base[1] * 0.80, base[2] * 0.74)
        mottling = _remap(nt, n_mid, 0.28, 0.72, 0.0, 1.0)
        color = _color_mix(nt, mottling, olive, warm)
        scar_waves = _wave(nt, _m(nt, 'ADD', _m(nt, 'MULTIPLY', u, 3.0), _m(nt, 'MULTIPLY', v, 2.0)), 7.0, 0.3)
        scar_band = _remap(nt, scar_waves, 0.55, 0.85, 0.0, 1.0)
        scar_light = (min(1.0, base[0] * 1.35 + 0.03), base[1] * 1.12, base[2] * 1.03)
        color = _color_mix(nt, _m(nt, 'MULTIPLY', scar_band, 0.72), color, scar_light)
        height = _m(nt, 'ADD', _m(nt, 'MULTIPLY', n_fine, 0.45), _m(nt, 'MULTIPLY', scar_band, 0.55))
        rough = _m(nt, 'ADD', rough, _m(nt, 'MULTIPLY', n_mid, 0.12), clamp=True)
        ao_cavity = 0.16
    elif kind == 'burn':
        crust = (base[0] * 0.46, base[1] * 0.52, base[2] * 0.44)
        inflamed = (min(1.0, base[0] * 1.18 + 0.02), min(1.0, base[1] * 1.12), min(1.0, base[2] * 1.08))
        mottling = _remap(nt, n_mid, 0.28, 0.68, 0.0, 1.0)
        color = _color_mix(nt, mottling, crust, inflamed)
        scales = _ridge(nt, _m(nt, 'ADD', _m(nt, 'MULTIPLY', u, 3.0), v), 26.0)
        color = _color_mix(nt, _remap(nt, scales, 0.55, 0.98, 0.0, 0.35), color, base)
        height = _m(nt, 'ADD', _m(nt, 'MULTIPLY', scales, 0.55), _m(nt, 'MULTIPLY', n_fine, 0.45))
        rough = _m(nt, 'ADD', rough, _m(nt, 'MULTIPLY', _m(nt, 'SUBTRACT', n_fine, 0.5), 0.18), clamp=True)
        ao_cavity = 0.22
    elif kind == 'hair_grey':
        strand_a = _wave(nt, _m(nt, 'SUBTRACT', v, _m(nt, 'MULTIPLY', n_low, 0.08)), 220.0, 0.2)
        strand_b = _wave(nt, _m(nt, 'ADD', u, _m(nt, 'MULTIPLY', n_mid, 0.04)), 140.0, 0.7)
        strands = _m(nt, 'ADD', _m(nt, 'MULTIPLY', strand_a, 0.52), _m(nt, 'MULTIPLY', strand_b, 0.48), clamp=True)
        strands01 = _remap(nt, strands, -0.8, 0.8, 0.0, 1.0)
        dark_hair = (base[0] * 0.42, base[1] * 0.42, base[2] * 0.42)
        grey_hair = (min(1.0, base[0] * 1.55 + 0.02), min(1.0, base[1] * 1.55 + 0.02), min(1.0, base[2] * 1.5 + 0.015))
        color = _color_mix(nt, strands01, dark_hair, grey_hair)
        fleck = _remap(nt, n_fine, 0.62, 0.82, 0.0, 0.50)
        color = _color_mix(nt, fleck, color, (0.64, 0.63, 0.60))
        height = _m(nt, 'ADD', _m(nt, 'MULTIPLY', strands01, 0.78), _m(nt, 'MULTIPLY', n_fine, 0.22))
        rough = _m(nt, 'ADD', rough, _m(nt, 'MULTIPLY', _m(nt, 'SUBTRACT', n_mid, 0.5), 0.14), clamp=True)
        ao_cavity = 0.18
    elif kind == 'hair_dark':
        strands = _m(nt, 'ADD', _m(nt, 'MULTIPLY', _wave(nt, v, 190.0, 0.4), 0.52), _m(nt, 'MULTIPLY', _wave(nt, u, 124.0, 0.1), 0.48), clamp=True)
        strands01 = _remap(nt, strands, -0.8, 0.8, 0.0, 1.0)
        color = _color_mix(nt, strands01, _scale_color(base, 0.52), _scale_color(base, 1.32, 0.01))
        height = _m(nt, 'ADD', _m(nt, 'MULTIPLY', strands01, 0.75), _m(nt, 'MULTIPLY', n_fine, 0.25))
        ao_cavity = 0.16
    elif kind == 'eye_white':
        color = _color_mix(nt, _remap(nt, n_low, 0.3, 0.7, 0.0, 0.35), _scale_color(base, 0.90), base)
        height = _m(nt, 'MULTIPLY', n_fine, 0.12)
        ao_cavity = 0.04
    elif kind == 'eye_iris':
        vein = _wave(nt, _m(nt, 'ADD', _m(nt, 'MULTIPLY', u, 4.0), _m(nt, 'MULTIPLY', n_low, 0.08)), 9.0, 0.2)
        veins = _remap(nt, vein, -0.2, 0.8, 0.0, 0.38)
        color = _color_mix(nt, veins, _scale_color(base, 0.68), _scale_color(base, 1.28, 0.01))
        height = _m(nt, 'MULTIPLY', n_fine, 0.18)
        ao_cavity = 0.03
    elif kind == 'pupil':
        color = _color_mix(nt, _remap(nt, n_mid, 0.35, 0.65, 0.0, 0.25), (0.002, 0.002, 0.002), base)
        height = _m(nt, 'MULTIPLY', n_fine, 0.08)
        ao_cavity = 0.02
    elif kind in ('felt', 'wool', 'trouser', 'lining'):
        if kind == 'felt':
            nap = _tiled_noise(nt, u, v, 150.0, detail=3.0, roughness=0.72, seed=0.47)
            fiber = _ridge(nt, _m(nt, 'ADD', _m(nt, 'MULTIPLY', u, 1.0), _m(nt, 'MULTIPLY', v, 0.8)), 88.0)
            height = _m(nt, 'ADD', _m(nt, 'MULTIPLY', nap, 0.55), _m(nt, 'ADD', _m(nt, 'MULTIPLY', n_fine, 0.25), _m(nt, 'MULTIPLY', fiber, 0.20)))
            dim = _scale_color(base, 0.86)
            warm_light = _scale_color(base, 1.06, 0.015)
            color = _color_mix(nt, _remap(nt, _m(nt, 'ADD', _m(nt, 'MULTIPLY', n_low, 0.6), _m(nt, 'MULTIPLY', n_mid, 0.4)), 0.30, 0.72, 0.0, 0.62), dim, base)
            color = _color_mix(nt, _remap(nt, nap, 0.35, 0.78, 0.0, 0.40), color, warm_light)
            rough = _m(nt, 'ADD', rough, _m(nt, 'MULTIPLY', _m(nt, 'SUBTRACT', nap, 0.5), 0.08), clamp=True)
            ao_cavity = 0.15
        else:
            diagonal_coord = _m(nt, 'ADD', u, v)
            diagonal = _ridge(nt, diagonal_coord, {'wool': 44.0, 'trouser': 32.0, 'lining': 30.0}[kind], 0.0)
            warp = _ridge(nt, u, 72.0 if kind == 'wool' else 56.0)
            weft = _ridge(nt, v, 72.0 if kind == 'wool' else 56.0)
            interlace = _m(nt, 'ADD', _m(nt, 'MULTIPLY', _wave(nt, _m(nt, 'ADD', u, v), 22.0 if kind == 'wool' else 16.0), 0.5), 0.5)
            weave = _m(nt, 'ADD', _m(nt, 'MULTIPLY', diagonal, 0.45), _m(nt, 'ADD', _m(nt, 'MULTIPLY', warp, _m(nt, 'MULTIPLY', interlace, 0.25)), _m(nt, 'MULTIPLY', weft, _m(nt, 'MULTIPLY', _m(nt, 'SUBTRACT', 1.0, interlace), 0.25))))
            height = _m(nt, 'ADD', _m(nt, 'MULTIPLY', weave, 0.68), _m(nt, 'MULTIPLY', n_fine, 0.32))
            if kind == 'lining':
                color = _color_mix(nt, _remap(nt, weave, 0.20, 0.85, 0.0, 0.66), _scale_color(base, 0.64), _scale_color(base, 1.24, 0.008))
            elif kind == 'trouser':
                color = _color_mix(nt, _remap(nt, weave, 0.20, 0.85, 0.0, 0.62), _scale_color(base, 0.70), _scale_color(base, 1.24, 0.008))
                color = _color_mix(nt, _remap(nt, n_mid, 0.35, 0.72, 0.0, 0.35), color, _scale_color(base, 1.34, 0.012))
            else:
                color = _color_mix(nt, _remap(nt, weave, 0.18, 0.88, 0.0, 0.70), _scale_color(base, 0.68), _scale_color(base, 1.26, 0.006))
                color = _color_mix(nt, _remap(nt, n_low, 0.36, 0.72, 0.0, 0.25), color, _scale_color(base, 1.36, 0.010))
            rough = _m(nt, 'ADD', rough, _m(nt, 'MULTIPLY', _m(nt, 'SUBTRACT', n_fine, 0.5), 0.12), clamp=True)
            ao_cavity = 0.24 if kind != 'lining' else 0.20
    elif kind in ('silk', 'banner_silk'):
        weave_u = _ridge(nt, u, 150.0 if kind == 'banner_silk' else 128.0)
        weave_v = _ridge(nt, v, 150.0 if kind == 'banner_silk' else 128.0)
        satin = _m(nt, 'ADD', _m(nt, 'MULTIPLY', _wave(nt, _m(nt, 'ADD', u, v), 62.0 if kind == 'banner_silk' else 52.0), 0.5), 0.5)
        slub = _tiled_noise(nt, u, v, 26.0, detail=2.0, roughness=0.55, seed=0.61, distortion=0.25)
        height = _m(nt, 'ADD', _m(nt, 'MULTIPLY', _m(nt, 'ADD', _m(nt, 'MULTIPLY', weave_u, 0.5), _m(nt, 'MULTIPLY', weave_v, 0.5)), 0.42), _m(nt, 'ADD', _m(nt, 'MULTIPLY', satin, 0.23), _m(nt, 'MULTIPLY', slub, 0.35)))
        color = _color_mix(nt, _remap(nt, _m(nt, 'ADD', _m(nt, 'MULTIPLY', satin, 0.5), _m(nt, 'MULTIPLY', slub, 0.5)), 0.25, 0.78, 0.0, 0.55), _scale_color(base, 0.76), _scale_color(base, 1.16, 0.006))
        color = _color_mix(nt, _remap(nt, n_low, 0.34, 0.70, 0.0, 0.28), color, _scale_color(base, 1.28, 0.010))
        rough = _m(nt, 'ADD', rough, _m(nt, 'MULTIPLY', _m(nt, 'SUBTRACT', slub, 0.5), 0.12), clamp=True)
        ao_cavity = 0.16
    elif kind == 'plume':
        barb = _ridge(nt, _m(nt, 'SUBTRACT', v, _m(nt, 'MULTIPLY', n_low, 0.12)), 82.0)
        shaft = _ridge(nt, _m(nt, 'ADD', _m(nt, 'MULTIPLY', v, 0.5), _m(nt, 'MULTIPLY', u, 2.0)), 22.0)
        height = _m(nt, 'ADD', _m(nt, 'MULTIPLY', barb, 0.55), _m(nt, 'MULTIPLY', _m(nt, 'ADD', _m(nt, 'MULTIPLY', shaft, 0.5), _m(nt, 'MULTIPLY', n_fine, 0.5)), 0.45))
        color = _color_mix(nt, _remap(nt, _m(nt, 'ADD', _m(nt, 'MULTIPLY', barb, 0.45), _m(nt, 'MULTIPLY', n_mid, 0.55)), 0.25, 0.78, 0.0, 0.65), _scale_color(base, 0.62), _scale_color(base, 1.30, 0.012))
        ao_cavity = 0.20
    elif kind in ('leather', 'leather_dark'):
        crease_wave = _wave(nt, _m(nt, 'ADD', _m(nt, 'MULTIPLY', u, 2.0), _m(nt, 'MULTIPLY', v, 0.6)), 7.0, 0.2)
        crease = _remap(nt, _m(nt, 'ABSOLUTE', crease_wave), 0.0, 1.0, 1.0, 0.0)
        crease = _remap(nt, crease, 0.68, 1.0, 0.0, 1.0)
        grain = _tiled_noise(nt, u, v, 42.0, detail=3.0, roughness=0.66, seed=0.39, distortion=0.18)
        height = _m(nt, 'ADD', _m(nt, 'MULTIPLY', grain, 0.48), _m(nt, 'ADD', _m(nt, 'MULTIPLY', n_micro, 0.22), _m(nt, 'MULTIPLY', crease, 0.30)))
        color = _color_mix(nt, _remap(nt, n_mid, 0.28, 0.72, 0.0, 0.72), _scale_color(base, 0.62), base)
        scuff = _remap(nt, n_low, 0.58, 0.80, 0.0, 0.60 if kind == 'leather' else 0.30)
        color = _color_mix(nt, scuff, color, (min(1.0, base[0] * 1.42 + 0.02), min(1.0, base[1] * 1.38 + 0.015), min(1.0, base[2] * 1.32 + 0.01)))
        color = _color_mix(nt, _m(nt, 'MULTIPLY', crease, 0.45), color, _scale_color(base, 0.48))
        rough = _m(nt, 'ADD', rough, _m(nt, 'ADD', _m(nt, 'MULTIPLY', _m(nt, 'SUBTRACT', grain, 0.5), 0.18), _m(nt, 'MULTIPLY', scuff, 0.10)), clamp=True)
        ao_cavity = 0.22
    elif kind == 'wood':
        grain_warp = _tiled_noise(nt, u, v, 5.0, detail=2.0, roughness=0.55, seed=0.23)
        grain_phase = _m(nt, 'ADD', _m(nt, 'MULTIPLY', u, TAU * 11.0), _m(nt, 'MULTIPLY', grain_warp, 8.0))
        grain_band = _m(nt, 'ADD', _m(nt, 'MULTIPLY', _m(nt, 'SINE', grain_phase), 0.5), 0.5)
        pore = _ridge(nt, u, 86.0, 0.3)
        height = _m(nt, 'ADD', _m(nt, 'MULTIPLY', grain_band, 0.48), _m(nt, 'ADD', _m(nt, 'MULTIPLY', pore, 0.22), _m(nt, 'MULTIPLY', n_fine, 0.30)))
        color = _color_mix(nt, _remap(nt, grain_band, 0.16, 0.86, 0.0, 0.80), _scale_color(base, 0.56), _scale_color(base, 1.28, 0.008))
        color = _color_mix(nt, _remap(nt, n_low, 0.34, 0.74, 0.0, 0.38), color, _scale_color(base, 1.42, 0.012))
        color = _color_mix(nt, _m(nt, 'MULTIPLY', _remap(nt, pore, 0.55, 0.95, 0.0, 1.0), 0.30), color, _scale_color(base, 0.42))
        rough = _m(nt, 'ADD', rough, _m(nt, 'MULTIPLY', _m(nt, 'SUBTRACT', grain_band, 0.5), 0.16), clamp=True)
        ao_cavity = 0.20
    elif kind in ('steel', 'iron'):
        brush_u = _ridge(nt, u, 120.0 if kind == 'steel' else 64.0)
        brush_v = _ridge(nt, v, 92.0 if kind == 'steel' else 48.0)
        brush = _m(nt, 'ADD', _m(nt, 'MULTIPLY', brush_u, 0.55), _m(nt, 'MULTIPLY', brush_v, 0.45))
        if kind == 'steel':
            height = _m(nt, 'ADD', _m(nt, 'MULTIPLY', brush, 0.60), _m(nt, 'MULTIPLY', n_fine, 0.40))
            color = _color_mix(nt, _remap(nt, brush, 0.18, 0.86, 0.0, 0.62), _scale_color(base, 0.66), _scale_color(base, 1.24, 0.018))
            color = _color_mix(nt, _remap(nt, n_mid, 0.30, 0.72, 0.0, 0.28), color, _scale_color(base, 0.78, 0.0))
            rough = _m(nt, 'ADD', rough, _m(nt, 'MULTIPLY', _m(nt, 'SUBTRACT', brush, 0.5), 0.14), clamp=True)
            metal = _m(nt, 'ADD', base_metal, _m(nt, 'MULTIPLY', _m(nt, 'SUBTRACT', brush, 0.5), 0.10), clamp=True)
        else:
            pits = _remap(nt, n_mid, 0.54, 0.82, 0.0, 1.0)
            height = _m(nt, 'ADD', _m(nt, 'MULTIPLY', brush, 0.32), _m(nt, 'ADD', _m(nt, 'MULTIPLY', n_fine, 0.38), _m(nt, 'MULTIPLY', pits, 0.30)))
            color = _color_mix(nt, _remap(nt, n_mid, 0.25, 0.75, 0.0, 0.62), _scale_color(base, 0.58), _scale_color(base, 1.28, 0.008))
            color = _color_mix(nt, _m(nt, 'MULTIPLY', pits, 0.55), color, (0.16, 0.10, 0.07))
            rough = _m(nt, 'ADD', rough, _m(nt, 'MULTIPLY', pits, 0.22), clamp=True)
            metal = _m(nt, 'SUBTRACT', base_metal, _m(nt, 'MULTIPLY', pits, 0.32), clamp=True)
        ao_cavity = 0.18
    elif kind in ('brass', 'gold_dark'):
        patina_noise = _tiled_noise(nt, u, v, 9.0, detail=4.0, roughness=0.62, seed=0.53, distortion=0.28)
        patina_fine = _tiled_noise(nt, u, v, 46.0, detail=3.0, roughness=0.58, seed=0.77)
        patina = _remap(nt, _m(nt, 'ADD', _m(nt, 'MULTIPLY', patina_noise, 0.62), _m(nt, 'MULTIPLY', patina_fine, 0.38)), 0.42, 0.72, 0.0, 1.0)
        if kind == 'gold_dark':
            patina = _m(nt, 'ADD', _m(nt, 'MULTIPLY', patina, 0.55), 0.45)
        scratch = _ridge(nt, _m(nt, 'ADD', u, _m(nt, 'MULTIPLY', v, 2.0)), 46.0)
        height = _m(nt, 'ADD', _m(nt, 'ADD', _m(nt, 'MULTIPLY', patina_fine, 0.34), _m(nt, 'MULTIPLY', n_micro, 0.16)), _m(nt, 'ADD', _m(nt, 'MULTIPLY', scratch, 0.28), _m(nt, 'MULTIPLY', patina, 0.22)))
        bright = _scale_color(base, 1.30, 0.012)
        dark_brass = _scale_color(base, 0.58)
        patina_color = (base[0] * 0.32, base[1] * 0.40, base[2] * 0.26)
        color = _color_mix(nt, _remap(nt, scratch, 0.2, 0.88, 0.0, 0.55), dark_brass, bright)
        color = _color_mix(nt, _m(nt, 'MULTIPLY', patina, 0.72 if kind == 'brass' else 0.85), color, patina_color)
        rough = _m(nt, 'ADD', rough, _m(nt, 'ADD', _m(nt, 'MULTIPLY', patina, 0.24), _m(nt, 'MULTIPLY', _m(nt, 'SUBTRACT', scratch, 0.5), 0.08)), clamp=True)
        metal = _m(nt, 'SUBTRACT', base_metal, _m(nt, 'ADD', _m(nt, 'MULTIPLY', patina, 0.34), _m(nt, 'MULTIPLY', _m(nt, 'SUBTRACT', 1.0, scratch), 0.06)), clamp=True)
        ao_cavity = 0.22
    elif kind == 'gold_thread':
        twist_a = _ridge(nt, _m(nt, 'ADD', u, v), 32.0)
        twist_b = _ridge(nt, _m(nt, 'SUBTRACT', u, v), 32.0)
        braid = _m(nt, 'ADD', _m(nt, 'MULTIPLY', twist_a, 0.58), _m(nt, 'MULTIPLY', twist_b, 0.42))
        valley = _m(nt, 'SUBTRACT', 1.0, braid)
        glint = _tiled_noise(nt, u, v, 38.0, detail=2.0, roughness=0.55, seed=0.29)
        height = _m(nt, 'ADD', _m(nt, 'MULTIPLY', braid, 0.72), _m(nt, 'ADD', _m(nt, 'MULTIPLY', n_fine, 0.16), _m(nt, 'MULTIPLY', glint, 0.12)))
        bright = _scale_color(base, 1.28, 0.020)
        deep = (base[0] * 0.48, base[1] * 0.42, base[2] * 0.30)
        color = _color_mix(nt, _remap(nt, braid, 0.20, 0.90, 0.0, 0.82), deep, bright)
        color = _color_mix(nt, _remap(nt, glint, 0.36, 0.74, 0.0, 0.30), color, _scale_color(base, 1.46, 0.030))
        color = _color_mix(nt, _m(nt, 'MULTIPLY', valley, 0.38), color, (base[0] * 0.34, base[1] * 0.34, base[2] * 0.22))
        rough = _m(nt, 'ADD', rough, _m(nt, 'ADD', _m(nt, 'MULTIPLY', valley, 0.20), _m(nt, 'MULTIPLY', _m(nt, 'SUBTRACT', glint, 0.5), 0.09)), clamp=True)
        metal = _m(nt, 'SUBTRACT', base_metal, _m(nt, 'MULTIPLY', valley, 0.26), clamp=True)
        ao_cavity = 0.28
    else:
        raise RuntimeError(f'Unknown material kind {kind} for {name}')

    sheen_spec = spec.get('sheen')
    sheen = None
    if sheen_spec is not None:
        sheen = (sheen_spec[0], sheen_spec[1], _sheen_tint(name, sheen_spec[0]))
    bump_strength, bump_distance = spec['bump']
    out, bsdf = _principled(nt, color, rough, metal, height, bump_strength, bump_distance, sheen)
    occlusion = _clamp01(nt, _m(nt, 'SUBTRACT', 1.0, _m(nt, 'MULTIPLY', _m(nt, 'SUBTRACT', 1.0, height), ao_cavity)))
    return {
        'out': out,
        'bsdf': bsdf,
        'base_color': color,
        'roughness': rough,
        'metallic': metal,
        'height': height,
        'ao': occlusion,
        'sheen': sheen,
    }


def _bake_target(nt):
    texture = nt.nodes.new('ShaderNodeTexImage')
    nt.nodes.active = texture
    texture.select = True
    return texture


def _bake_image(nt, target, image, bake_type, emission=None, bsdf=None, out=None, margin=4):
    target.image = image
    nt.nodes.active = target
    target.select = True
    if bake_type == 'NORMAL':
        for link in list(out.inputs['Surface'].links):
            nt.links.remove(link)
        nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    else:
        for link in list(out.inputs['Surface'].links):
            nt.links.remove(link)
        nt.links.new(emission.outputs['Emission'], out.inputs['Surface'])
    bpy.ops.object.bake(type=bake_type, margin=margin)
    image.update()


def _bake_material(name, spec, palette, plane, scene):
    target_mat = bpy.data.materials.get(name)
    if target_mat is None:
        raise RuntimeError(f'Material {name} is not defined')
    bake_mat = bpy.data.materials.new(f'Bake_{name}')
    sock = _surface_graph(bake_mat, spec, palette)
    nt = bake_mat.node_tree
    target = _bake_target(nt)
    emission = nt.nodes.new('ShaderNodeEmission')
    emission.inputs['Strength'].default_value = 1.0
    out = sock['out']
    bsdf = sock['bsdf']

    plane.data.materials.clear()
    plane.data.materials.append(bake_mat)
    bpy.context.view_layer.objects.active = plane
    plane.select_set(True)

    res = spec['res']
    images = {}
    images['base'] = bpy.data.images.new(f'yusuf_{name}_basecolor', width=res, height=res, alpha=False)
    images['base'].colorspace_settings.name = 'sRGB'
    images['base'].alpha_mode = 'NONE'
    images['normal'] = bpy.data.images.new(f'yusuf_{name}_normal', width=res, height=res, alpha=False)
    images['normal'].colorspace_settings.name = 'Non-Color'
    images['normal'].alpha_mode = 'NONE'
    images['orm'] = bpy.data.images.new(f'yusuf_{name}_orm', width=ORM_RESOLUTION, height=ORM_RESOLUTION, alpha=False)
    images['orm'].colorspace_settings.name = 'Non-Color'
    images['orm'].alpha_mode = 'NONE'

    margin = 6 if res >= 512 else 4
    nt.links.new(sock['base_color'], emission.inputs['Color'])
    _bake_image(nt, target, images['base'], 'EMIT', emission=emission, bsdf=bsdf, out=out, margin=margin)

    combine = nt.nodes.new('ShaderNodeCombineColor')
    _wire(nt, sock['ao'], combine.inputs['Red'])
    _wire(nt, sock['roughness'], combine.inputs['Green'])
    _wire(nt, sock['metallic'], combine.inputs['Blue'])
    for link in list(emission.inputs['Color'].links):
        nt.links.remove(link)
    nt.links.new(combine.outputs['Color'], emission.inputs['Color'])
    _bake_image(nt, target, images['orm'], 'EMIT', emission=emission, bsdf=bsdf, out=out, margin=4)

    _bake_image(nt, target, images['normal'], 'NORMAL', emission=emission, bsdf=bsdf, out=out, margin=margin)

    for image in images.values():
        image.pack()

    plane.data.materials.clear()
    if bake_mat.users == 0:
        bpy.data.materials.remove(bake_mat)
    _finalize_material(target_mat, images, spec)
    return images


def _occlusion_node_group():
    global _occlusion_group
    if _occlusion_group is not None:
        return _occlusion_group
    group = bpy.data.node_groups.get('glTF Material Output')
    if group is None:
        group = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')
        group.interface.new_socket(name='Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
    _occlusion_group = group
    return group


def _finalize_material(mat, images, spec):
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    out.location = (520, 0)
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.location = (220, 0)
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    base_node = nt.nodes.new('ShaderNodeTexImage')
    base_node.name = 'BaseColor'
    base_node.image = images['base']
    base_node.interpolation = 'Linear'
    base_node.location = (-360, 240)
    nt.links.new(base_node.outputs['Color'], bsdf.inputs['Base Color'])

    normal_node = nt.nodes.new('ShaderNodeTexImage')
    normal_node.name = 'Normal'
    normal_node.image = images['normal']
    normal_node.interpolation = 'Linear'
    normal_node.location = (-360, -160)
    normal_map = nt.nodes.new('ShaderNodeNormalMap')
    normal_map.location = (-80, -160)
    normal_map.inputs['Strength'].default_value = 0.9
    nt.links.new(normal_node.outputs['Color'], normal_map.inputs['Color'])
    nt.links.new(normal_map.outputs['Normal'], bsdf.inputs['Normal'])

    orm_node = nt.nodes.new('ShaderNodeTexImage')
    orm_node.name = 'ORM'
    orm_node.image = images['orm']
    orm_node.interpolation = 'Linear'
    orm_node.location = (-360, -480)
    separate = nt.nodes.new('ShaderNodeSeparateColor')
    separate.location = (-80, -480)
    nt.links.new(orm_node.outputs['Color'], separate.inputs['Color'])
    nt.links.new(separate.outputs['Green'], bsdf.inputs['Roughness'])
    nt.links.new(separate.outputs['Blue'], bsdf.inputs['Metallic'])

    occlusion = nt.nodes.new('ShaderNodeGroup')
    occlusion.node_tree = _occlusion_node_group()
    occlusion.name = 'glTF Material Output'
    occlusion.location = (220, -480)
    nt.links.new(separate.outputs['Red'], occlusion.inputs['Occlusion'])

    sheen = spec.get('sheen')
    if sheen is not None:
        bsdf.inputs['Sheen Weight'].default_value = sheen[0]
        bsdf.inputs['Sheen Roughness'].default_value = sheen[1]
        bsdf.inputs['Sheen Tint'].default_value = (*_sheen_tint(mat.name, sheen[0]), 1.0)
    mat.use_backface_culling = False


def _assign_uvs(objects):
    for obj in objects:
        mesh = obj.data
        if mesh is None or obj.type != 'MESH':
            continue
        uv_layer = mesh.uv_layers.get('UVMap') or mesh.uv_layers.new(name='UVMap')
        vertices = mesh.vertices
        loops = mesh.loops
        for poly in mesh.polygons:
            normal = poly.normal
            ax, ay, az = abs(normal.x), abs(normal.y), abs(normal.z)
            for loop_index in poly.loop_indices:
                vertex = vertices[loops[loop_index].vertex_index]
                if ax >= ay and ax >= az:
                    u, v = vertex.co.y, vertex.co.z
                elif ay >= ax and ay >= az:
                    u, v = vertex.co.x, vertex.co.z
                else:
                    u, v = vertex.co.x, vertex.co.y
                uv_layer.data[loop_index].uv = (u * UV_TILE_SCALE, v * UV_TILE_SCALE)


def finish_scene(objects):
    """Assign UVs, build procedural materials, bake packed textures, and install glTF PBR maps."""
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 4
    scene.cycles.use_denoising = False
    scene.view_settings.view_transform = 'Standard'
    scene.view_settings.look = 'None'
    bpy.context.scene.render.bake.margin = 4
    bpy.context.scene.render.bake.use_clear = True
    bpy.context.scene.render.bake.normal_space = 'TANGENT'

    _assign_uvs(objects)

    bpy.ops.mesh.primitive_plane_add(size=1.0, location=(12.0, 12.0, 0.0))
    plane = bpy.context.active_object
    plane.name = 'MaterialBakePlane'
    if not plane.data.uv_layers:
        plane.data.uv_layers.new(name='UVMap')
    plane.select_set(True)
    bpy.context.view_layer.objects.active = plane

    images = {}
    try:
        for name, spec in SPECS.items():
            palette = figure.PALETTE[name]
            images[name] = _bake_material(name, spec, palette, plane, scene)
    finally:
        mesh = plane.data
        bpy.data.objects.remove(plane, do_unlink=True)
        if mesh.users == 0:
            bpy.data.meshes.remove(mesh)
        for material in list(bpy.data.materials):
            if material.users == 0:
                bpy.data.materials.remove(material)
    total_images = sum(len(entries) for entries in images.values())
    print(f'Material bakes: {len(images)} materials, {total_images} packed textures')
    return images
