"""Yusuf's crimson sanjak banner, staff, and belt axe."""

import math

from mathutils import Vector

import figure
import rig
from figure import (
    STAFF_X,
    STAFF_Y,
    bind,
    create_object,
    ellipsoid,
    ellipse_loft,
    extrude_polygon,
    merged,
    torus,
    tube,
)

INNER_TOP_Z = 2.14
INNER_BOTTOM_Z = 1.42
OUTER_TOP_Z = 2.10
OUTER_BOTTOM_Z = 0.57
BANNER_WIDTH = 0.4


def _in_circle(a, b, cx, cy, radius):
    return (a - cx) ** 2 + (b - cy) ** 2 <= radius ** 2


def _in_ellipse(a, b, cx, cy, rx, ry):
    return ((a - cx) / rx) ** 2 + ((b - cy) / ry) ** 2 <= 1.0


def _in_diamond(a, b, cx, cy, rx, ry):
    return abs(a - cx) / rx + abs(b - cy) / ry <= 1.0


def _in_star(a, b, cx, cy, outer, inner, points=5):
    angle = math.atan2(b - cy, a - cx)
    radius = math.hypot(a - cx, b - cy)
    sector = math.pi / points
    local = (angle + math.pi / 2.0) % (2.0 * sector)
    if local > sector:
        local = 2.0 * sector - local
    limit = inner + (outer - inner) * (1.0 - local / sector)
    return radius <= limit


def _is_gold(u, t):
    if t < 0.036 or t > 0.964 or u > 0.925 or u < 0.028:
        return True
    a = (u - 0.24) / 0.58
    b = (t - 0.09) / 0.46
    if not (0.0 <= a <= 1.0 and 0.0 <= b <= 1.0):
        return False
    if _in_circle(a, b, 0.29, 0.3, 0.23) and not _in_circle(a, b, 0.375, 0.255, 0.175):
        return True
    if _in_star(a, b, 0.64, 0.31, 0.145, 0.06):
        return True
    if _in_ellipse(a, b, 0.5, 0.64, 0.06, 0.115):
        return True
    if _in_ellipse(a, b, 0.39, 0.65, 0.055, 0.08) or _in_ellipse(a, b, 0.61, 0.65, 0.055, 0.08):
        return True
    if _in_ellipse(a, b, 0.37, 0.78, 0.038, 0.052) or _in_ellipse(a, b, 0.63, 0.78, 0.038, 0.052):
        return True
    if _in_diamond(a, b, 0.5, 0.45, 0.055, 0.055):
        return True
    if _in_diamond(a, b, 0.5, 0.84, 0.075, 0.07):
        return True
    return False


def _banner_point(u, t):
    z_in = INNER_TOP_Z + t * (INNER_BOTTOM_Z - INNER_TOP_Z)
    z_out = OUTER_TOP_Z + t * (OUTER_BOTTOM_Z - OUTER_TOP_Z)
    width = BANNER_WIDTH * (0.84 + 0.16 * math.sin(math.pi * t))
    inner_x = rig.BANNER_TIE_X
    outer_x = inner_x - width - 0.018 * math.sin(2.0 * math.pi * t * 2.0 + 0.4) * u
    x = inner_x + u * (outer_x - inner_x)
    z = z_in + u * (z_out - z_in) + 0.022 * (u ** 1.4) * math.sin(2.0 * math.pi * t * 2.2 + 0.5)
    fold = (0.012 + 0.048 * (u ** 0.85)) * min(1.0, u * 7.0)
    y = STAFF_Y + fold * (
        math.sin(2.0 * math.pi * (1.3 * u + 0.1 * math.sin(2.0 * math.pi * t)))
        + 0.35 * math.sin(2.0 * math.pi * (2.7 * u - 0.6 * t) + 0.8)
    ) * (0.55 + 0.45 * math.sin(math.pi * t))
    return x, y, z


def _smoothstep(edge0, edge1, value):
    if value <= edge0:
        return 0.0
    if value >= edge1:
        return 1.0
    t = (value - edge0) / (edge1 - edge0)
    return t * t * (3.0 - 2.0 * t)


def _banner_weights(u):
    ripple = u ** 1.35
    if ripple <= 0.0:
        return {'staff': 1.0}
    third = _smoothstep(0.52, 0.86, u)
    second = _smoothstep(0.18, 0.52, u) * (1.0 - third)
    first = max(0.0, 1.0 - second - third)
    weights = {'staff': 1.0 - ripple}
    for bone, share in zip(rig.BANNER_BONES, (first, second, third)):
        weight = ripple * share
        if weight > 0.0:
            weights[bone] = weight
    return weights


def bind_banner(banner, nu):
    stride = nu + 1
    groups = {}
    for vertex in banner.data.vertices:
        u = (vertex.index % stride) / nu
        weights = _banner_weights(u)
        total = sum(weights.values())
        for bone, weight in weights.items():
            weight /= total
            if weight <= 0.0:
                continue
            group = groups.get(bone)
            if group is None:
                group = banner.vertex_groups.new(name=bone)
                groups[bone] = group
            group.add([vertex.index], weight, 'REPLACE')


def build_banner():
    nu = 48
    nt = 120
    verts = []
    for j in range(nt + 1):
        t = j / nt
        for i in range(nu + 1):
            u = i / nu
            verts.append(_banner_point(u, t))
    faces = []
    face_mats = []
    stride = nu + 1
    for j in range(nt):
        for i in range(nu):
            a = j * stride + i
            b = a + 1
            c = (j + 1) * stride + i + 1
            d = (j + 1) * stride + i
            faces.append([a, b, c, d])
            u_center = (i + 0.5) / nu
            t_center = (j + 0.5) / nt
            face_mats.append(1 if _is_gold(u_center, t_center) else 0)
    banner = create_object(
        'Banner_Cloth',
        verts,
        faces,
        ['banner_crimson', 'gold_thread'],
        face_mats=face_mats,
        recalc=False,
    )
    bind_banner(banner, nu)
    return banner


def build_staff():
    shaft = tube(
        [(STAFF_X, STAFF_Y, 0.05), (STAFF_X, STAFF_Y, 1.2), (STAFF_X, STAFF_Y, 2.33)],
        [0.024, 0.0225, 0.021],
        segments=16,
        steps=2,
    )
    ferrule_profile = [
        (0.0, 0.018, 0.018),
        (0.012, 0.032, 0.032),
        (0.045, 0.029, 0.029),
        (0.085, 0.025, 0.025),
        (0.13, 0.027, 0.027),
        (0.165, 0.021, 0.021),
    ]
    ferrule = ellipse_loft((STAFF_X, STAFF_Y), ferrule_profile, segments=18)
    finial_profile = [
        (2.28, 0.029, 0.029),
        (2.31, 0.048, 0.048),
        (2.34, 0.032, 0.032),
        (2.375, 0.045, 0.045),
        (2.41, 0.034, 0.034),
        (2.44, 0.025, 0.025),
        (2.47, 0.033, 0.033),
        (2.495, 0.012, 0.012),
        (2.51, 0.003, 0.003),
    ]
    finial = ellipse_loft((STAFF_X, STAFF_Y), finial_profile, segments=16)
    tie_top = torus((STAFF_X, STAFF_Y, 2.14), (0.0, 0.0, 1.0), 0.032, 0.008, 18, 8)
    tie_bottom = torus((STAFF_X, STAFF_Y, 1.44), (0.0, 0.0, 1.0), 0.031, 0.007, 18, 8)
    parts = [
        (shaft[0], shaft[1], 0),
        (ferrule[0], ferrule[1], 1),
        (finial[0], finial[1], 1),
        (tie_top[0], tie_top[1], 1),
        (tie_bottom[0], tie_bottom[1], 1),
    ]
    verts, faces, face_mats = merged(parts)
    staff = create_object('Banner_Staff', verts, faces, ['wood', 'brass'], face_mats=face_mats)
    bind(staff, 'staff')
    return staff


def build_axe():
    objects = []
    top = Vector((0.315, -0.14, 1.045))
    bottom = Vector((0.39, -0.14, 0.52))
    direction = bottom - top

    shaft_v, shaft_f = tube([tuple(top), tuple(bottom)], [0.024, 0.025], segments=14, steps=3)
    pommel = ellipsoid(tuple(top + Vector((0.0, 0.0, 0.018))), (0.032, 0.032, 0.036))
    cap = ellipsoid(tuple(bottom - Vector((0.0, 0.0, 0.014))), (0.028, 0.028, 0.032))
    parts = [
        (shaft_v, shaft_f, 0),
        (pommel[0], pommel[1], 1),
        (cap[0], cap[1], 1),
    ]
    for frac in (0.06, 0.42, 0.9):
        center = top.lerp(bottom, frac)
        band = torus(center, direction, 0.03, 0.009, 16, 8)
        parts.append((band[0], band[1], 1))
    sv, sf, sm = merged(parts)
    shaft = create_object('Axe_Shaft', sv, sf, ['wood', 'brass'], face_mats=sm)
    bind(shaft, 'pelvis')
    objects.append(shaft)

    shaft_at_head = top.lerp(bottom, (1.045 - 0.68) / (1.045 - 0.52))
    blade_2d = [
        (-0.035, 0.065), (0.03, 0.09), (0.115, 0.075), (0.205, 0.03),
        (0.22, -0.045), (0.17, -0.13), (0.095, -0.15), (0.045, -0.075),
        (0.0, -0.04), (-0.03, -0.035), (-0.065, -0.06), (-0.065, 0.025),
        (-0.055, 0.075),
    ]
    poll_2d = [(-0.035, 0.038), (-0.09, 0.06), (-0.11, 0.005), (-0.06, -0.045), (-0.02, -0.025)]
    blade = extrude_polygon(blade_2d, 0.03, 'XZ', (shaft_at_head.x, -0.14, 0.68))
    poll = extrude_polygon(poll_2d, 0.026, 'XZ', (shaft_at_head.x, -0.14, 0.68))
    hv, hf, _ = merged([(blade[0], blade[1], 0), (poll[0], poll[1], 0)])
    head = create_object('Axe_Head', hv, hf, 'steel')
    bind(head, 'pelvis')
    objects.append(head)

    collar = torus((shaft_at_head.x, -0.14, 0.68), direction, 0.036, 0.012, 16, 8)
    collar_obj = create_object('Axe_Collar', *collar, 'brass')
    bind(collar_obj, 'pelvis')
    objects.append(collar_obj)

    loop_v, loop_f = tube(
        [
            (0.245, -0.045, 1.06),
            (0.27, -0.095, 1.02),
            (0.312, -0.125, 1.012),
            (0.332, -0.105, 1.045),
            (0.322, -0.06, 1.07),
        ],
        [0.011, 0.012, 0.012, 0.011, 0.01],
        segments=8,
        steps=4,
    )
    loop = create_object('Axe_BeltLoop', loop_v, loop_f, 'leather_dark')
    bind(loop, 'pelvis')
    objects.append(loop)
    return objects


def build_banner_and_equipment():
    return [build_banner(), build_staff(), *build_axe()]
