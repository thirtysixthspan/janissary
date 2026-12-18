from math import cos, exp, pi, sin, tau

import bpy

from geometry import focus, mesh, tube, volume
from rig import STAFF_FOOT


def pole(mats):
    x, y, _z = STAFF_FOOT
    volume('Ash staff', [
        (0.021, x, y, 0.031, 0.032), (0.101, x, y, 0.035, 0.036),
        (0.853, x, y, 0.036, 0.032), (1.559, x, y, 0.034, 0.032),
        (2.235, x, y, 0.033, 0.030), (2.681, x, y, 0.032, 0.030),
        (2.741, x, y, 0.026, 0.025),
    ], mats['wood'], 36, 4)
    for low, high, radius in [(0.001, 0.072, 0.037), (2.25, 2.283, 0.036),
                               (2.565, 2.602, 0.037), (2.635, 2.687, 0.043)]:
        volume('Brass staff ferrule', [
            (low, x, y, radius * 0.83, radius * 0.83), (low + 0.008, x, y, radius, radius),
            (high - 0.008, x, y, radius, radius), (high, x, y, radius * 0.85, radius * 0.85),
        ], mats['brass'], 32, 3)
    volume('Cast staff finial', [
        (2.684, x, y, 0.025, 0.025), (2.719, x, y, 0.035, 0.033),
        (2.749, x, y, 0.048, 0.026), (2.776, x, y, 0.036, 0.023),
        (2.814, x, y, 0.021, 0.017), (2.84, x, y, 0.006, 0.007),
        (2.853, x, y, 0.001, 0.001),
    ], mats['brass'], 36, 4)
    for z in (2.456, 2.592):
        tube('Crimson staff lashing', [
            (x + 0.035 * cos(t), y + 0.033 * sin(t), z + index * 0.00015, 0.006, 1)
            for index, t in enumerate(step * tau / 42 for step in range(85))
        ], mats['silk_dark'], 9, 1)
        tube('Lashing knot', [(x - 0.028, y, z, 0.009, 0.8), (x - 0.056, y + 0.010, z, 0.011, 0.8),
                             (x - 0.079, y + 0.018, z - 0.009, 0.006, 1)], mats['silk_dark'])


def silk_surface(u, v, offset=0):
    x, y, _z = STAFF_FOOT
    width = 0.057 + 0.31 * sin(v * pi * 0.74) ** 0.78
    inside = 0.032 + 0.035 * v
    pleat = sin(8.5 * u + 6.1 * v) * 0.047 + sin(14 * u - 4.2 * v) * 0.026
    crease = v - (0.37 + 0.24 * u)
    reverse = v - (0.91 - 0.28 * u)
    drape = (0.085 * exp(-((crease - 0.026) / 0.057) ** 2)
             - 0.069 * exp(-((reverse - 0.018) / 0.053) ** 2)) * u
    return (
        x - inside - width * u - 0.016 * sin(6.3 * v) * u,
        y + (u * 0.86 + v * 0.18) * pleat + 0.067 * v + drape + offset,
        2.65 - v * 1.48 - u * (0.19 + 0.41 * v) + 0.034 * sin(6.7 * v) * u,
    )


def cloth(name, coordinates, faces, material, rig, double_sided=False):
    obj = mesh(name, [silk_surface(*point) for point in coordinates], faces, material)
    uv = obj.data.uv_layers.new()
    for polygon in obj.data.polygons:
        for index, loop in zip(polygon.vertices, polygon.loop_indices):
            uv.data[loop].uv = coordinates[index][:2]
    if double_sided:
        material.use_backface_culling = False
    obj.shape_key_add(name='Woven rest')
    for key, phase in [('Wind sine', 0), ('Wind cosine', pi / 2)]:
        morph = obj.shape_key_add(name=key)
        morph.slider_min = -1
        for index, (u, v, _offset) in enumerate(coordinates):
            influence = u * (0.45 + 0.55 * u) * min(1, v * 7)
            morph.data[index].co.y += influence * 0.042 * sin(12 * u + 10 * v + phase)
            morph.data[index].co.x += influence * 0.004 * cos(12 * u + 10 * v + phase)
    rig.bind(obj, 'Staff')
    return obj


def quad_grid(rows, columns):
    return [(i * columns + j, (i + 1) * columns + j,
             (i + 1) * columns + j + 1, i * columns + j + 1)
            for i in range(rows - 1) for j in range(columns - 1)]


def emblem_paths():
    crescent = [(0.54 + 0.223 * cos(a), 0.291 + 0.083 * sin(a),
                 0.012 + 0.038 * sin(index / 42 * pi) ** 1.3)
                for index, a in enumerate((step / 42 - 0.5) * 4.63 for step in range(43))]
    center = (0.34, 0.294)
    stars = [
        (center[0] + (0.111 if i % 2 == 0 else 0.042) * cos(a),
         center[1] + (0.033 if i % 2 == 0 else 0.012) * sin(a), 0.035)
        for i, a in enumerate(pi / 2 + step * tau / 10 for step in range(11))
    ]
    curl = [[(0.40, 0.388, 0.017), (0.56, 0.392, 0.023), (0.65, 0.421, 0.020),
             (0.53, 0.442, 0.021), (0.35, 0.454, 0.018), (0.28, 0.483, 0.027),
             (0.47, 0.48, 0.017)],
            [(0.60, 0.398, 0.015), (0.71, 0.412, 0.017), (0.72, 0.431, 0.021)],
            [(0.57, 0.421, 0.017), (0.49, 0.429, 0.020), (0.45, 0.444, 0.021)]]
    return [crescent, stars] + curl


def banner(material, rig):
    faces = quad_grid(91, 49)
    coordinates = [(u / 48, v / 90, 0) for v in range(91) for u in range(49)]
    parts = [cloth('Heavy crimson silk', coordinates, faces, material, rig, True)]
    focus('BannerFocus', silk_surface(0.52, 0.39))
    return parts


def build_standard(mats, banner_finish, rig):
    before = set(bpy.context.collection.objects)
    pole(mats)
    rig.bind_new(before, 'Staff')
    return banner(banner_finish, rig)
