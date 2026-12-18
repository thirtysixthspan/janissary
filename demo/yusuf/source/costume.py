"""Yusuf's börk, kaftan, sash, şalvar, and boots."""

import math

from mathutils import Matrix, Vector

import figure
from figure import (
    JOINTS,
    _apply_xform,
    _leg_weights,
    add_solidify,
    bind,
    chain_blend,
    create_object,
    ellipsoid,
    ellipse_loft,
    loft,
    merged,
    ring_points,
    torus,
    tube,
    z_blend,
)


def build_kaftan():
    objects = []

    torso_profile = [
        (1.02, 0.245, 0.178),
        (1.08, 0.262, 0.19),
        (1.16, 0.285, 0.202),
        (1.26, 0.315, 0.218),
        (1.36, 0.335, 0.225),
        (1.44, 0.325, 0.212),
        (1.5, 0.27, 0.178),
        (1.55, 0.165, 0.132),
        (1.58, 0.11, 0.1),
    ]
    torso_fold = lambda theta, z: 1.0 + 0.014 * math.sin(5.0 * theta + 0.8) * max(0.0, (1.4 - z) * 1.5)
    torso = create_object(
        'Costume_Kaftan_Torso',
        *ellipse_loft((0.0, 0.0), torso_profile, segments=36, squareness=2.4, fold=torso_fold),
        'kaftan_green',
    )
    bind(torso, z_blend([(1.03, 'pelvis'), (1.17, 'spine'), (1.31, 'chest')]))
    objects.append(torso)

    collar_profile = [
        (1.52, 0.15, 0.135),
        (1.55, 0.172, 0.152),
        (1.585, 0.15, 0.132),
        (1.60, 0.122, 0.11),
    ]
    collar = create_object(
        'Costume_Kaftan_Collar',
        *ellipse_loft((0.0, 0.006), collar_profile, segments=32, squareness=2.1),
        'kaftan_green',
    )
    bind(collar, 'chest')
    objects.append(collar)

    collar_trim = create_object(
        'Costume_Collar_Trim',
        *torus((0.0, 0.006, 1.598), (0.0, 0.0, 1.0), 0.124, 0.011, 28, 8),
        'gold_thread',
    )
    bind(collar_trim, 'chest')
    objects.append(collar_trim)

    segments = 60
    rows = 14
    verts = []
    for row in range(rows + 1):
        t = row / rows
        for index in range(segments):
            theta = 2.0 * math.pi * index / segments
            delta = math.atan2(math.sin(theta + math.pi / 2.0), math.cos(theta + math.pi / 2.0))
            split = max(0.0, 1.0 - abs(delta) / 0.44)
            hem_z = 0.57 + 0.29 * (split ** 1.2)
            z = 1.035 + (hem_z - 1.035) * t
            rx = 0.245 + (0.375 - 0.245) * t
            ry = 0.182 + (0.255 - 0.182) * t
            fold = 1.0 + 0.038 * math.sin(7.0 * theta + 1.1) * t + 0.018 * math.sin(3.0 * theta + 0.4) * t
            hem_wave = 0.012 * math.sin(5.0 * theta + 0.7) * (t * t)
            x = rx * fold * math.cos(theta)
            y = ry * fold * math.sin(theta)
            verts.append((x, y, z + hem_wave))
    faces = []
    for row in range(rows):
        for index in range(segments):
            nxt = (index + 1) % segments
            a = row * segments + index
            b = row * segments + nxt
            c = (row + 1) * segments + nxt
            d = (row + 1) * segments + index
            faces.append([a, d, c, b])
    skirt = create_object(
        'Costume_Kaftan_Skirt',
        verts,
        faces,
        ['kaftan_green', 'kaftan_lining'],
        recalc=False,
    )
    add_solidify(skirt, 0.018, material_offset=1, material_offset_rim=1)
    bind(skirt, 'pelvis')
    objects.append(skirt)

    binding_parts = []
    for side in (-1.0, 1.0):
        theta = -math.pi / 2.0 + side * 0.44
        points = []
        for t in (0.0, 0.34, 0.67, 1.0):
            z = 1.035 + (0.57 - 1.035) * t
            rx = 0.245 + (0.375 - 0.245) * t
            ry = 0.182 + (0.255 - 0.182) * t
            fold = 1.0 + 0.038 * math.sin(7.0 * theta + 1.1) * t + 0.018 * math.sin(3.0 * theta + 0.4) * t
            hem_wave = 0.012 * math.sin(5.0 * theta + 0.7) * (t * t)
            points.append((rx * fold * math.cos(theta), ry * fold * math.sin(theta), z + hem_wave))
        binding_parts.append(tuple(tube(points, [0.012, 0.013, 0.013, 0.012], segments=8, steps=4)))
    bv, bf, _ = merged(binding_parts)
    binding = create_object('Costume_Kaftan_Binding', bv, bf, 'kaftan_lining')
    bind(binding, 'pelvis')
    objects.append(binding)

    sleeve_specs = [
        ('R', JOINTS['shoulder.R'], JOINTS['elbow.R'], (-0.262, -0.268, 1.286), (-0.285, 0.0, 1.405), [0.125, 0.112, 0.082]),
        ('L', JOINTS['shoulder.L'], JOINTS['elbow.L'], (0.11, -0.25, 1.065), (0.285, 0.0, 1.405), [0.125, 0.112, 0.084]),
    ]
    for side, shoulder, elbow, cuff, shoulder_center, radii in sleeve_specs:
        sleeve_points = [shoulder, elbow, cuff]
        sleeve_parts = [tuple(tube(sleeve_points, radii, segments=16, steps=5))]
        sleeve_parts.append(ellipsoid(shoulder_center, (0.132, 0.132, 0.126)))
        sv, sf, _ = merged(sleeve_parts)
        sleeve = create_object(f'Costume_Sleeve_{side}', sv, sf, 'kaftan_green')
        bind(sleeve, chain_blend(sleeve_points, [f'upper_arm.{side}', f'forearm.{side}'], 0.28))
        objects.append(sleeve)

        cuff_axis = Vector(cuff) - Vector(elbow)
        cuff_center = Vector(cuff) - cuff_axis.normalized() * 0.012
        cuff_ring = create_object(
            f'Costume_Cuff_{side}',
            *torus(cuff_center, cuff_axis, radii[-1] + 0.008, 0.014, 18, 8),
            'kaftan_lining',
        )
        bind(cuff_ring, f'forearm.{side}')
        objects.append(cuff_ring)

    frogging_parts = []
    bar_heights = (1.405, 1.335, 1.265, 1.195)
    bar_halfwidths = (0.13, 0.132, 0.128, 0.108)
    for z, half in zip(bar_heights, bar_halfwidths):
        depth = -0.205 if z > 1.3 else -0.196
        frogging_parts.append(
            tuple(tube(
                [(-half, depth, z), (0.0, depth - 0.012, z), (half, depth, z)],
                [0.012, 0.013, 0.012],
                segments=8,
                steps=4,
            ))
        )
        for sign in (-1.0, 1.0):
            frogging_parts.append(tuple(ellipsoid((sign * (half + 0.004), depth - 0.004, z), (0.019, 0.015, 0.019))))
        frogging_parts.append(tuple(ellipsoid((0.0, depth - 0.018, z), (0.017, 0.013, 0.017))))
    for sign in (-1.0, 1.0):
        frogging_parts.append(tuple(tube(
            [(sign * 0.128, -0.197, 1.405), (sign * 0.13, -0.194, 1.315), (sign * 0.126, -0.188, 1.23)],
            [0.007, 0.007, 0.007],
            segments=6,
            steps=4,
        )))
    fv, ff, _ = merged(frogging_parts)
    frogging = create_object('Costume_Frogging', fv, ff, 'brass')
    bind(frogging, z_blend([(1.16, 'spine'), (1.3, 'chest')]))
    objects.append(frogging)
    return objects


def _strip_grid(top_center, bottom_center, width_top, width_bottom, cols, rows, wave):
    top = Vector(top_center)
    bottom = Vector(bottom_center)
    verts = []
    for row in range(rows + 1):
        t = row / rows
        center = top.lerp(bottom, t)
        width = width_top + (width_bottom - width_top) * t
        for col in range(cols + 1):
            u = col / cols - 0.5
            ripple = wave * math.sin(2.4 * math.pi * t + 0.7) * (1.0 - 0.4 * t)
            x = center.x + u * width + 0.012 * math.sin(2.0 * math.pi * t + col * 0.5)
            y = center.y - 0.018 * math.cos(u * math.pi) + ripple
            z = center.z + 0.008 * math.sin(2.0 * math.pi * t) * (1.0 - t)
            verts.append((x, y, z))
    faces = []
    stride = cols + 1
    for row in range(rows):
        for col in range(cols):
            a = row * stride + col
            b = a + 1
            c = (row + 1) * stride + col + 1
            d = (row + 1) * stride + col
            faces.append([a, d, c, b])
    return verts, faces


def build_sash():
    objects = []
    profile = [
        (0.96, 0.262, 0.194),
        (0.99, 0.282, 0.208),
        (1.035, 0.278, 0.203),
        (1.08, 0.286, 0.21),
        (1.112, 0.266, 0.196),
    ]
    wrap = create_object(
        'Costume_Sash_Wrap',
        *ellipse_loft((0.0, 0.0), profile, segments=32, squareness=2.15, fold=lambda theta, z: 1.0 + 0.012 * math.sin(3.0 * theta + 0.6)),
        'sash_crimson',
    )
    bind(wrap, 'pelvis')
    objects.append(wrap)

    knots = [
        ellipsoid((-0.005, -0.208, 1.032), (0.06, 0.04, 0.052), rot=(0.0, 0.25, 0.2)),
        ellipsoid((0.065, -0.214, 1.018), (0.055, 0.038, 0.048), rot=(0.0, -0.2, -0.2)),
    ]
    kv, kf, _ = merged(knots)
    knot_obj = create_object('Costume_Sash_Knots', kv, kf, 'sash_crimson')
    bind(knot_obj, 'pelvis')
    objects.append(knot_obj)

    for index, (top, bottom, wt, wb, cols, rows) in enumerate((
        ((-0.005, -0.21, 1.005), (-0.015, -0.265, 0.64), 0.09, 0.06, 4, 12),
        ((0.065, -0.21, 0.998), (0.055, -0.255, 0.70), 0.075, 0.048, 4, 12),
    )):
        verts, faces = _strip_grid(top, bottom, wt, wb, cols, rows, 0.022)
        tail = create_object(f'Costume_Sash_Tail_{index + 1}', verts, faces, 'sash_crimson', recalc=False)
        add_solidify(tail, 0.012)
        bind(tail, 'pelvis')
        objects.append(tail)
    return objects


def build_trousers():
    objects = []
    for side, sign in (('R', -1.0), ('L', 1.0)):
        hip = JOINTS[f'hip.{side}']
        knee = JOINTS[f'knee.{side}']
        ankle = JOINTS[f'ankle.{side}']
        points = [
            (sign * 0.158, 0.0, 0.945),
            (sign * 0.168, 0.0, 0.78),
            (sign * 0.17, knee[1], 0.54),
            (sign * 0.162, 0.0, 0.37),
            (sign * 0.155, 0.0, 0.3),
            (sign * 0.15, 0.0, 0.255),
            (sign * 0.15, 0.0, 0.225),
        ]
        radii = [0.178, 0.185, 0.148, 0.136, 0.122, 0.096, 0.076]
        leg = create_object(
            f'Costume_Trouser_{side}',
            *tube(points, radii, segments=18, steps=4),
            'trouser_brown',
        )
        bind(leg, _leg_weights(side))
        objects.append(leg)

    pelvis = create_object(
        'Costume_Trouser_Pelvis',
        *ellipsoid((0.0, 0.0, 0.898), (0.30, 0.185, 0.122)),
        'trouser_brown',
    )
    bind(pelvis, 'pelvis')
    objects.append(pelvis)
    return objects


def _place_foot(verts, foot_x, splay):
    matrix = (
        Matrix.Translation((foot_x, 0.0, 0.0))
        @ Matrix.Translation((0.0, 0.02, 0.0))
        @ Matrix.Rotation(splay, 4, 'Z')
        @ Matrix.Translation((0.0, -0.02, 0.0))
    )
    out = []
    for x, y, z in verts:
        v = matrix @ Vector((x, y, z))
        out.append((v.x, v.y, v.z))
    return out


def build_boots():
    objects = []
    for side, sign, foot_x in (('R', -1.0, -0.15), ('L', 1.0, 0.15)):
        splay = sign * 0.14
        parts = []

        shaft_profile = [
            (0.1, 0.092, 0.09),
            (0.16, 0.098, 0.096),
            (0.21, 0.096, 0.094),
            (0.238, 0.106, 0.102),
            (0.25, 0.1, 0.096),
        ]
        shaft_v, shaft_f = ellipse_loft((0.0, 0.02), shaft_profile, segments=20)
        parts.append((_place_foot(shaft_v, foot_x, splay * 0.35), shaft_f, 0))

        vamp = ellipsoid((0.0, -0.062, 0.082), (0.102, 0.17, 0.08))
        parts.append((_place_foot(vamp[0], foot_x, splay), vamp[1], 0))

        toe = ellipsoid((0.0, -0.2, 0.072), (0.078, 0.084, 0.058))
        parts.append((_place_foot(toe[0], foot_x, splay), toe[1], 0))

        tip = ellipsoid((0.0, -0.262, 0.086), (0.04, 0.048, 0.032))
        parts.append((_place_foot(tip[0], foot_x, splay), tip[1], 0))

        sole_v, sole_f = ellipse_loft((0.0, -0.078), [(0.0, 0.096, 0.184), (0.028, 0.106, 0.198), (0.042, 0.1, 0.186)], segments=24, squareness=2.8)
        parts.append((_place_foot(sole_v, foot_x, splay), sole_f, 1))

        heel_v, heel_f = ellipse_loft((0.0, 0.064), [(0.0, 0.074, 0.058), (0.05, 0.082, 0.064)], segments=18, squareness=2.6)
        parts.append((_place_foot(heel_v, foot_x, splay), heel_f, 1))

        cuff = torus((foot_x, 0.018, 0.244), (0.0, 0.0, 1.0), 0.102, 0.013, 20, 8)
        parts.append((cuff[0], cuff[1], 1))

        stud_positions = [
            (sign * 0.042, -0.155, 0.146),
            (sign * 0.066, -0.11, 0.158),
            (sign * 0.03, -0.2, 0.124),
            (sign * 0.078, -0.06, 0.13),
        ]
        for cx, cy, cz in stud_positions:
            sv, sf = ellipsoid((cx, cy, cz), (0.013, 0.013, 0.012))
            parts.append((_place_foot(sv, foot_x, splay), sf, 2))

        hobnails = [
            (0.04, -0.19), (-0.04, -0.19), (0.048, -0.1), (-0.048, -0.1),
            (0.045, 0.0), (-0.045, 0.0), (0.035, 0.055), (-0.035, 0.055),
        ]
        for cx, cy in hobnails:
            hv, hf = ellipsoid((cx, cy, 0.006), (0.012, 0.012, 0.009))
            parts.append((_place_foot(hv, foot_x, splay), hf, 2))

        verts, faces, face_mats = merged(parts)
        boot = create_object(
            f'Costume_Boot_{side}',
            verts,
            faces,
            ['leather_brown', 'leather_dark', 'iron_dark'],
            face_mats=face_mats,
        )
        bind(boot, f'foot.{side}')
        objects.append(boot)
    return objects


def build_bork():
    objects = []
    cap_profile = [
        (1.822, 0.168, 0.162),
        (1.85, 0.186, 0.178),
        (1.9, 0.176, 0.17),
        (1.98, 0.18, 0.172),
        (2.055, 0.196, 0.182),
        (2.1, 0.19, 0.176),
        (2.128, 0.145, 0.134),
        (2.146, 0.075, 0.07),
    ]
    cap_fold = lambda theta, z: 1.0 + 0.018 * math.sin(4.0 * theta + 0.5) * min(1.0, max(0.0, (z - 1.9) * 4.0))
    cap = create_object(
        'Costume_Bork_Cap',
        *ellipse_loft((0.0, 0.0), cap_profile, segments=32, squareness=2.15, fold=cap_fold),
        'felt_white',
    )
    bind(cap, 'head')
    objects.append(cap)

    cols = 26
    rows = 9
    verts = []
    for row in range(rows + 1):
        t = row / rows
        for col in range(cols + 1):
            frac = col / cols
            theta = math.pi * (0.12 + 0.88 * frac)
            bottom = 1.635 + 0.1 * abs(frac - 0.5) * 2.0
            z = 1.87 + (bottom - 1.87) * t
            radius_x = 0.188 + 0.045 * t
            radius_y = 0.18 + 0.042 * t
            wave = 1.0 + 0.02 * math.sin(5.0 * frac * math.pi) * t
            x = math.cos(theta) * radius_x * wave
            y = math.sin(theta) * radius_y * wave + 0.012
            verts.append((x, y, z))
    faces = []
    stride = cols + 1
    for row in range(rows):
        for col in range(cols):
            a = row * stride + col
            b = a + 1
            c = (row + 1) * stride + col + 1
            d = (row + 1) * stride + col
            faces.append([a, d, c, b])
    flap = create_object('Costume_Bork_Flap', verts, faces, 'felt_white', recalc=False)
    add_solidify(flap, 0.016)
    bind(flap, 'head')
    objects.append(flap)

    band_profile = [
        (1.842, 0.188, 0.18),
        (1.87, 0.198, 0.19),
        (1.898, 0.19, 0.182),
    ]
    band = create_object(
        'Costume_Bork_Band',
        *ellipse_loft((0.0, 0.0), band_profile, segments=32, squareness=2.15),
        'brass',
    )
    bind(band, 'head')
    objects.append(band)

    holder_parts = [
        ellipsoid((0.0, -0.188, 1.995), (0.052, 0.03, 0.118)),
        ellipsoid((0.0, -0.198, 2.135), (0.034, 0.03, 0.038)),
        ellipsoid((0.0, -0.196, 1.885), (0.035, 0.028, 0.052)),
        ellipsoid((0.0, -0.208, 1.998), (0.024, 0.016, 0.074)),
    ]
    for sign in (1.0, -1.0):
        holder_parts.append(ellipsoid((sign * 0.036, -0.19, 2.0), (0.014, 0.024, 0.095)))
    hv, hf, _ = merged(holder_parts)
    holder = create_object('Costume_Kasiklik_Holder', hv, hf, 'brass')
    bind(holder, 'head')
    objects.append(holder)

    dent = create_object('Costume_Kasiklik_Dent', *ellipsoid((0.0, -0.222, 1.998), (0.024, 0.011, 0.068)), 'gold_dark')
    bind(dent, 'head')
    objects.append(dent)

    plume_parts = []
    for index, (dx, dy, height, bend) in enumerate((
        (0.0, 0.0, 0.155, 0.02),
        (-0.032, 0.012, 0.14, 0.055),
        (0.034, 0.015, 0.14, 0.05),
        (0.0, 0.032, 0.125, 0.085),
    )):
        points = [
            (dx * 0.5, 0.0, 2.13),
            (dx * 0.8, 0.012 + dy * 0.5, 2.13 + height * 0.45),
            (dx, 0.03 + dy + bend, 2.13 + height * 0.8),
            (dx * 1.15, 0.07 + bend, 2.13 + height),
        ]
        plume_parts.append(tuple(tube(points, [0.03, 0.036, 0.026, 0.006], segments=10, steps=3)))
    pv, pf, _ = merged(plume_parts)
    plume = create_object('Costume_Plume', pv, pf, 'plume_red')
    bind(plume, 'head')
    objects.append(plume)

    socket = create_object(
        'Costume_Plume_Socket',
        *torus((0.0, 0.0, 2.144), (0.0, 0.0, 1.0), 0.046, 0.012, 20, 8),
        'brass',
    )
    bind(socket, 'head')
    objects.append(socket)
    return objects


def build_costume():
    objects = []
    objects.extend(build_bork())
    objects.extend(build_kaftan())
    objects.extend(build_sash())
    objects.extend(build_trousers())
    objects.extend(build_boots())
    return objects
