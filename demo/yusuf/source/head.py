from math import cos, exp, pi, sin, tau
from random import Random

import bpy

from geometry import focus, interpolate, lens, oval, strand_bundle, tube, volume


HEAD_PIVOT = (0, 0.012, 1.88)
EYES = ((-0.081, -0.176, 2.085), (0.081, -0.176, 2.085))
_rng = Random(810)


def face_shape(point, angle):
    x, y, z = point
    front = max(0, -sin(angle)) ** 2.5
    cheeks = 0.027 * exp(-((abs(x) - 0.097) / 0.056) ** 2 - ((z - 2.038) / 0.048) ** 2)
    brow = 0.034 * exp(-((abs(x) - 0.072) / 0.065) ** 2 - ((z - 2.122) / 0.025) ** 2)
    socket = 0.023 * exp(-((abs(x) - 0.084) / 0.04) ** 2 - ((z - 2.087) / 0.028) ** 2)
    bridge = 0.069 * exp(-(x / 0.033) ** 2 - ((z - 2.071) / 0.066) ** 2)
    nose = 0.054 * exp(-(x / 0.044) ** 2 - ((z - 2.038) / 0.026) ** 2)
    muzzle = 0.042 * exp(-(x / 0.064) ** 2 - ((z - 1.985) / 0.05) ** 2)
    alae = 0.039 * exp(-((abs(x) - 0.034) / 0.022) ** 2 - ((z - 2.033) / 0.017) ** 2)
    forehead = sum(exp(-((z - ridge) / 0.0032) ** 2) for ridge in (2.153, 2.169, 2.184))
    creases = 0.0039 * forehead * exp(-(x / 0.085) ** 4)
    surface = y - front * (cheeks + brow + bridge + nose + muzzle + alae - socket - creases)
    orbit = exp(-((abs(x) - 0.081) / 0.059) ** 4 - ((z - 2.085) / 0.033) ** 4) * front
    return x, surface + orbit * (-0.182 - surface), z


def face(mats):
    head = volume('Sculpted head', [
        (1.824, 0, 0.018, 0.066, 0.079), (1.854, 0, 0.003, 0.109, 0.121),
        (1.899, 0, -0.011, 0.142, 0.141), (1.963, 0, -0.008, 0.163, 0.148),
        (2.033, 0, 0, 0.177, 0.161), (2.092, 0, 0.006, 0.179, 0.163),
        (2.148, 0, 0.013, 0.174, 0.168), (2.207, 0, 0.018, 0.154, 0.153),
        (2.261, 0, 0.019, 0.072, 0.085), (2.278, 0, 0.02, 0.003, 0.003),
    ], mats['skin'], 104, 10, face_shape)
    coloring = head.data.color_attributes.new(name='Complexion', type='FLOAT_COLOR', domain='POINT')
    for vertex, sample in zip(head.data.vertices, coloring.data):
        x, y, z = vertex.co
        cheeks = exp(-((abs(x) - 0.117) / 0.068) ** 2 - ((z - 2.025) / 0.061) ** 2)
        beard = exp(-((z - 1.897) / 0.066) ** 2)
        sockets = exp(-((abs(x) - 0.080) / 0.040) ** 2 - ((z - 2.093) / 0.025) ** 2)
        front = max(0, min(1, -y * 6))
        sample.color = (1 - 0.13 * beard - 0.12 * sockets * front,
                        1 - 0.17 * cheeks * front - 0.23 * beard - 0.16 * sockets * front,
                        1 - 0.22 * cheeks * front - 0.26 * beard - 0.23 * sockets * front, 1)
    for side in (-1, 1):
        oval('Ear', (side * 0.169, -0.002, 2.056), (0.039, 0.039, 0.067), mats['skin'],
             rotation=side * 0.14)
        oval('Concha', (side * 0.191, -0.026, 2.056), (0.017, 0.012, 0.031), mats['skin_shade'])
        tube('Helix', [(side * x, y, z, radius, 0.75) for x, y, z, radius in [
            (0.186, -0.02, 2.014, 0.006), (0.202, -0.029, 2.045, 0.007),
            (0.201, -0.028, 2.083, 0.009), (0.184, -0.023, 2.106, 0.007),
            (0.167, -0.02, 2.09, 0.005),
        ]], mats['skin'])
        lens('Nostril', side * 0.031, -0.251, 2.024, 0.010, 0.004, 0.003, mats['skin_shade'],
             direction=side * 0.2)
    lens('Mouth corner and seam', 0, -0.196, 1.972, 0.053, 0.009, 0.015, mats['dark'])
    lens('Lower lip', 0, -0.205, 1.966, 0.047, 0.009, 0.014, mats['lip'])


def eyelids(mats, index):
    x, y, z = EYES[index]
    side = (-1, 1)[index]
    lens('Sclera', x, y + 0.004, z, 0.040, 0.013, 0.018, mats['sclera'], side * 0.12)
    for upper in (False, True):
        sign = 1 if upper else -1
        points = [(x + side * h, y - depth, z + sign * rise, radius, 0.9)
                  for h, depth, rise, radius in [
                      (-0.042, 0.003, 0.0, 0.003),
                      (-0.023, 0.015, 0.012, 0.006),
                      (0.004, 0.019, 0.014, 0.006),
                      (0.026, 0.013, 0.013, 0.007),
                      (0.045, 0.005, 0.004, 0.003),
                  ]]
        tube('Upper lid' if upper else 'Lower lid', points,
             mats['skin_shade'] if upper else mats['skin'], 10)
    tube('Set brow', [(x + side * h, y - depth, z + rise, radius, 0.6)
                      for h, depth, rise, radius in [
                          (-0.05, 0.016, 0.015, 0.009),
                          (-0.026, 0.015, 0.029, 0.016),
                          (0.014, 0.007, 0.035, 0.014),
                          (0.043, 0.001, 0.029, 0.008),
                          (0.058, -0.009, 0.021, 0.002),
                      ]], mats['hair'])


def pupils(mats, index):
    x, y, z = EYES[index]
    lens('Brown iris', x, y - 0.0135, z + 0.001, 0.017, 0.013, 0.008, mats['iris'])
    lens('Pupil', x, y - 0.0215, z + 0.001, 0.0085, 0.008, 0.002, mats['pupil'])
    lens('Corneal catchlight', x - 0.005, y - 0.024, z + 0.007, 0.0028, 0.0025,
         0.001, mats['sclera'])


def beard(mats):
    volume('Squared chin beard', [
        (1.805, 0, -0.119, 0.044, 0.056),
        (1.817, 0, -0.127, 0.073, 0.076),
        (1.869, 0, -0.137, 0.098, 0.091),
        (1.918, 0, -0.137, 0.091, 0.070),
        (1.945, 0, -0.122, 0.072, 0.060),
    ], mats['hair'], 44, 4)
    chin = [[], []]
    for index in range(140):
        x = _rng.uniform(-0.092, 0.092)
        y = -0.212 + 4 * x * x
        z = _rng.uniform(1.887, 1.932)
        width = _rng.uniform(0.0011, 0.0020)
        chin[int(index % 5 == 0)].append([
            (x, y + 0.009, z, width, 1),
            (x * 1.05, y - 0.014, z - 0.042, width, 1),
            (x * 0.83, y + 0.008, z - 0.072, width, 1),
            (x * 0.65, y + 0.018, z - 0.097, 0.0006, 1),
        ])
    for index, paths in enumerate(chin):
        strand_bundle('Chin whiskers', paths, mats['hair_grey' if index else 'hair_warm'])
    for side in (-1, 1):
        tube('Beard side', [(side * x, y, z, r, squash) for x, y, z, r, squash in [
            (0.163, -0.054, 2.047, 0.016, 0.64), (0.155, -0.084, 1.986, 0.034, 0.72),
            (0.128, -0.122, 1.924, 0.036, 0.8), (0.083, -0.154, 1.875, 0.033, 0.9),
            (0.038, -0.149, 1.831, 0.013, 0.86),
        ]], mats['hair'], 24, 6)
        locks = [(side * x, y, z, r, squash) for x, y, z, r, squash in [
            (0.006, -0.220, 2.007, 0.011, 0.70), (0.049, -0.223, 2.002, 0.027, 0.77),
            (0.082, -0.218, 1.973, 0.031, 0.83), (0.107, -0.205, 1.928, 0.027, 0.77),
            (0.139, -0.198, 1.889, 0.022, 0.73), (0.177, -0.177, 1.882, 0.011, 0.74),
            (0.203, -0.157, 1.894, 0.001, 0.74),
        ]]
        tube('Drooping mustache', locks, mats['hair'], 32, 6)
        whiskers = [[], [], []]
        centerline = interpolate(locks, 4)
        for index in range(135):
            theta = _rng.uniform(-pi, pi)
            start = _rng.randrange(0, 8)
            end = _rng.randrange(17, len(centerline) + 1)
            radius = _rng.uniform(0.00055, 0.0011)
            points = []
            for step in range(start, end, 2):
                x, y, z, width, squash = centerline[step]
                a = theta + 0.12 * sin(step * 0.23 + index)
                before = centerline[max(0, step - 1)]
                after = centerline[min(step + 1, len(centerline) - 1)]
                dx, dz = after[0] - before[0], after[2] - before[2]
                norm = max(0.0001, (dx * dx + dz * dz) ** 0.5)
                offset = 1.02 * width * sin(a)
                points.append((x - dz / norm * offset, y - 1.06 * width * squash * cos(a),
                               z + dx / norm * offset, radius, 0.84))
            x, y, z, _, squash = points[-1]
            points.append((x + side * 0.004, y - 0.0006, z - 0.002, radius * 0.18, squash))
            whiskers[index % 3].append(points)
        for paths, key in zip(whiskers, ('hair', 'hair_warm', 'hair_grey')):
            strand_bundle('Mustache hairs', paths, mats[key], 5, 1)



def felt_fold(point, angle):
    x, y, z = point
    front = max(0, -sin(angle))
    rear = max(0, sin(angle))
    ridge = sin(angle * 9 + (z - 2.25) * 8) * 0.006
    return x + ridge * cos(angle), y + ridge * sin(angle), z + 0.014 * front - 0.041 * rear


def headdress(mats):
    volume('Tall felt börk', [
        (2.176, 0, 0.017, 0.165, 0.159), (2.195, 0, 0.018, 0.189, 0.178),
        (2.269, 0, 0.043, 0.198, 0.181), (2.362, 0, 0.069, 0.198, 0.197),
        (2.449, 0, 0.084, 0.208, 0.193), (2.492, 0, 0.096, 0.209, 0.161),
        (2.526, 0, 0.107, 0.170, 0.112), (2.538, 0, 0.111, 0.075, 0.043),
        (2.539, 0, 0.112, 0.004, 0.004),
    ], mats['felt'], 72, 5, felt_fold)
    volume('Felt tail draped down the back', [
        (1.981, 0, 0.211, 0.139, 0.009), (2.002, 0, 0.217, 0.177, 0.021),
        (2.099, 0, 0.217, 0.177, 0.03), (2.212, 0, 0.209, 0.174, 0.036),
        (2.315, 0, 0.228, 0.166, 0.053), (2.392, 0, 0.248, 0.134, 0.052),
        (2.449, 0, 0.253, 0.131, 0.046), (2.483, 0, 0.248, 0.111, 0.015),
    ], mats['felt'], 64, 5, lambda p, a: (p[0], p[1] + 0.010 * sin(39 * p[0]) *
                                          (1 - 0.8 * (p[2] - 1.98) / 0.42), p[2] + 0.008 * cos(a * 5)))

    for row in range(3):
        band = []
        for index in range(65):
            angle = index * tau / 64
            band.append((0.194 * cos(angle), 0.021 + 0.179 * sin(angle),
                         2.222 + row * 0.009 + 0.032 * max(0, -sin(angle)),
                         0.0052, 1))
        tube('Woven gilt cap band', band, mats['gold'], 9, 1)

    volume('Dented brass kaşıklık', [
        (2.172, 0, -0.157, 0.014, 0.012), (2.196, 0, -0.172, 0.026, 0.023),
        (2.241, 0, -0.175, 0.035, 0.030), (2.306, 0, -0.168, 0.032, 0.027),
        (2.375, 0, -0.157, 0.039, 0.032), (2.420, 0, -0.146, 0.047, 0.033),
        (2.453, 0, -0.132, 0.045, 0.032), (2.466, 0, -0.124, 0.026, 0.021),
    ], mats['brass'], 40, 4, lambda p, a: (p[0], p[1] + 0.005 *
                                         exp(-((p[2] - 2.398) / 0.022) ** 2) * max(0, -sin(a)), p[2]))
    for z, y, width in [(2.201, -0.172, 0.033), (2.257, -0.172, 0.039),
                        (2.375, -0.155, 0.044), (2.451, -0.133, 0.049)]:
        oval('Ferrule collar', (0, y, z), (width, width * 0.85, 0.009), mats['patina'])
        oval('Ferrule lip', (0, y, z + 0.005), (width * 1.03, width * 0.87, 0.005), mats['brass'])

    plumage = [[], []]
    for index in range(130):
        x = _rng.uniform(-1, 1)
        length = _rng.random()
        spread = _rng.uniform(-1, 1)
        plumage[int(index % 4 == 0)].append([
            (x * 0.016, -0.128 + spread * 0.016, 2.452, 0.002, 1),
            (x * 0.052, -0.115 + spread * 0.036, 2.575 + length * 0.05, 0.005, 0.85),
            (x * 0.081, -0.079 + spread * 0.062, 2.652 + length * 0.052 - abs(x) * 0.035,
             0.006, 0.85),
            (x * 0.116 + 0.024, -0.037 + spread * 0.081, 2.641 + length * 0.048 - abs(x) * 0.065,
             0.004, 0.8),
            (x * 0.126 + 0.032, -0.03 + spread * 0.093, 2.560 + length * 0.079, 0.0006, 1),
        ])
    for index, paths in enumerate(plumage):
        strand_bundle('Feather barbs', paths, mats['plume_light' if index else 'plume'], 5, 2)


def build_head(mats, rig):
    before = set(bpy.context.collection.objects)
    face(mats)
    beard(mats)
    headdress(mats)
    for index in range(2):
        eyelids(mats, index)
    if mats['skin'].name != 'Matte clay':
        from complexion import project_complexion
        project_complexion(set(bpy.context.collection.objects) - before, mats['skin'])
    rig.bind_new(before, 'Head')
    for index, name in enumerate(('Eye.L', 'Eye.R')):
        before = set(bpy.context.collection.objects)
        pupils(mats, index)
        rig.bind_new(before, name)
    for obj in bpy.context.collection.objects:
        if obj.type == 'MESH' and any(g.name in ('Head', 'Eye.L', 'Eye.R') for g in obj.vertex_groups):
            for vertex in obj.data.vertices:
                vertex.co.x *= 1.14
    focus('FaceFocus', (0, -0.17, 2.105))
