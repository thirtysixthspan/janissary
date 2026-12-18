from math import cos, exp, sin, tau
from math import pi

import bpy

from geometry import focus, interpolate, mesh, oval, tube, volume
from rig import smooth_step
from grip import sculpt_grip





def folds(point, angle, amount, waves, shift, bottom):
    x, y, z = point
    ripple = amount * sin(waves * angle + shift * z) + amount * 0.4 * sin(
        (waves + 3) * angle - 7 * z
    )
    return x + ripple * cos(angle), y + ripple * sin(angle), z + bottom * cos(3 * angle)


def boot(mats, x, turn):
    def shape(p, angle):
        rx = p[0] - x
        return x + rx * cos(turn) - p[1] * sin(turn), rx * sin(turn) + p[1] * cos(turn), p[2]

    for name, material, profile in [
        ('Worn stitched outsole', 'sole', [
            (0.002, x, -0.080, 0.135, 0.249), (0.016, x, -0.080, 0.141, 0.254),
            (0.031, x, -0.082, 0.144, 0.251), (0.041, x, -0.083, 0.140, 0.242),
        ]),
        ('Boot vamp and shaft', 'leather', [
            (0.034, x, -0.082, 0.137, 0.237), (0.061, x, -0.075, 0.141, 0.239),
            (0.100, x, -0.072, 0.134, 0.220), (0.143, x, -0.050, 0.121, 0.176),
            (0.174, x, -0.016, 0.109, 0.131), (0.227, x, 0.009, 0.106, 0.115),
            (0.286, x, 0.011, 0.124, 0.123), (0.331, x, 0.012, 0.127, 0.127),
        ]),
        ('Cuffed leather top', 'leather_wear', [
            (0.278, x, 0.007, 0.124, 0.121), (0.300, x, 0.01, 0.134, 0.131),
            (0.332, x, 0.01, 0.133, 0.133), (0.342, x, 0.01, 0.127, 0.128),
        ]),
    ]:
        volume(name, profile, mats[material], 54, 4,
               lambda p, a: shape(folds(p, a, 0.003, 5, 25, 0.001), a))

    for row in range(3):
        stitch = []
        for index in range(60):
            angle = index * tau / 59
            stitch.append((*shape((x + 0.139 * cos(angle), -0.079 + 0.241 * sin(angle),
                                   0.043 + row * 0.007), angle), 0.0013, 1))
        tube('Welt stitching', stitch, mats['leather_wear'], 5, 1)
    for x_local, z in [(-0.055, 0.248), (0.048, 0.248), (0.012, 0.195)]:
        center = shape((x + x_local, -0.102 - (0.25 - z) * 0.77, z), 0)
        oval('Boot stud', center, (0.011, 0.007, 0.011), mats['steel'], 12, 8)
    for index in range(14):
        angle = index * tau / 14
        center = shape((x + 0.106 * cos(angle), -0.08 + 0.192 * sin(angle), 0.007), angle)
        oval('Iron hobnail', center, (0.007, 0.007, 0.006), mats['steel'], 10, 5)


def lower_body(mats):
    for side in (-1, 1):
        x = side * 0.207
        boot(mats, x, side * 0.19)
        volume('Gathered şalvar leg', [
            (0.291, x, 0.005, 0.096, 0.095), (0.353, x, 0.020, 0.121, 0.127),
            (0.441, x, 0.036, 0.172, 0.170), (0.550, x - side * 0.009, 0.036, 0.182, 0.178),
            (0.685, x - side * 0.033, 0.036, 0.175, 0.174),
            (0.835, x - side * 0.045, 0.032, 0.169, 0.164),
            (0.955, x - side * 0.066, 0.023, 0.151, 0.169),
        ], mats['trousers'], 60, 5, lambda p, a: folds(p, a, 0.017, 6, 19 * side, 0.005))

    lower = [
        (0.652, 0, 0.028, 0.419, 0.279), (0.669, 0, 0.028, 0.422, 0.281),
        (0.775, 0, 0.030, 0.403, 0.269), (0.934, 0, 0.025, 0.353, 0.246),
        (1.074, 0, 0.024, 0.327, 0.215), (1.241, 0, 0.026, 0.306, 0.199),
        (1.345, 0, 0.029, 0.307, 0.206),
    ]
    rows = interpolate(lower, 4)
    sides = 81
    vertices = []
    faces = []
    for height, x, y, width, depth in rows:
        gap = 0.027 + 0.18 * smooth_step((1.25 - height) / 0.60)
        for column in range(sides):
            angle = -pi / 2 + gap + (tau - 2 * gap) * column / (sides - 1)
            point = (x + width * cos(angle), y + depth * sin(angle), height)
            vertices.append(folds(point, angle, 0.013, 8, 5, 0.009))
    for row in range(len(rows) - 1):
        for column in range(sides - 1):
            a = row * sides + column
            faces.append((a, a + 1, a + sides + 1, a + sides))
    coat = mesh('Lined open kaftan', vertices, faces, mats['wool'], (len(rows), sides))
    coat.data.materials.append(mats['wool_dark'])
    lining = coat.modifiers.new('Turned lining', 'SOLIDIFY')
    lining.thickness = 0.009
    lining.material_offset = 1
    bpy.context.view_layer.objects.active = coat
    bpy.ops.object.modifier_apply(modifier=lining.name)
    for edge in [vertices[::sides], vertices[sides - 1::sides], vertices[:sides]]:
        tube('Kaftan bound edge', [(*point, 0.0055, 0.8) for point in edge], mats['binding'], 8, 1)
    tube('Bound rear centre seam', [
        (0.0, 0.314, 0.67, 0.0032, 0.8), (0.0, 0.303, 0.77, 0.0038, 0.8),
        (0.0, 0.279, 0.93, 0.0038, 0.8), (0.0, 0.247, 1.08, 0.0038, 0.8),
        (0.0, 0.228, 1.21, 0.0035, 0.8),
    ], mats['binding'], 8, 3)


def sash(mats):
    volume('Wrapped crimson sash', [
        (1.195, 0, 0.015, 0.317, 0.232), (1.207, 0, 0.015, 0.336, 0.251),
        (1.241, 0, 0.015, 0.338, 0.258), (1.281, 0, 0.015, 0.336, 0.257),
        (1.328, 0, 0.015, 0.331, 0.252), (1.345, 0, 0.015, 0.316, 0.239),
    ], mats['silk'], 72, 5, lambda p, a: folds(p, a, 0.007, 5, 43, 0.013))
    for index in range(3):
        tube('Sash overlap', [
            (0.33 * cos(a), 0.015 + 0.255 * sin(a), 1.224 + index * 0.043 + 0.012 * sin(a * 2),
             0.008, 0.66) for a in (step * tau / 73 for step in range(74))
        ], mats['silk_dark'], 8, 1)
    oval('First sash knot', (0.113, -0.233, 1.284), (0.100, 0.059, 0.070), mats['silk_dark'],
         rotation=-0.29)
    oval('Second sash knot', (0.159, -0.250, 1.263), (0.061, 0.057, 0.072), mats['silk'],
         rotation=0.4)
    for side in (-1, 1):
        x = 0.15 + side * 0.044
        volume('Silk sash tail', [
            (0.835 + side * 0.037, x + 0.065, -0.285, 0.048, 0.012),
            (0.860 + side * 0.035, x + 0.066, -0.287, 0.056, 0.017),
            (0.996, x + 0.029, -0.269, 0.049, 0.021), (1.134, x + 0.01, -0.255, 0.044, 0.025),
            (1.243, x, -0.247, 0.028, 0.022),
        ], mats['silk' if side == 1 else 'silk_dark'], 42, 5,
               lambda p, a: folds(p, a, 0.006, 7, 17, 0.009))


def torso(mats, rig):
    body = volume('Tailored wool bodice', [
        (1.267, 0, 0.026, 0.285, 0.185), (1.351, 0, 0.018, 0.307, 0.208),
        (1.481, 0, 0.016, 0.334, 0.221), (1.613, 0, 0.026, 0.369, 0.221),
        (1.734, 0, 0.026, 0.364, 0.206), (1.817, 0, 0.031, 0.323, 0.178),
        (1.881, 0, 0.033, 0.199, 0.138), (1.905, 0, 0.034, 0.139, 0.105),
    ], mats['wool'], 76, 5, lambda p, a: folds(p, a, 0.006, 7, 42, 0.006))
    rig.bind(body, 'Chest', lambda vertex: smooth_step((vertex.co.z - 1.32) / 0.20))
    before = set(bpy.context.collection.objects)
    volume('Thick neck', [
        (1.754, 0, 0.023, 0.137, 0.129), (1.825, 0, 0.021, 0.128, 0.113),
        (1.904, 0, 0.022, 0.119, 0.102), (1.965, 0, 0.023, 0.113, 0.101),
    ], mats['skin'], 56, 4)
    volume('Standing collar and inner lining', [
        (1.817, 0, 0.021, 0.162, 0.136), (1.847, 0, 0.019, 0.156, 0.131),
        (1.885, 0, 0.018, 0.158, 0.131), (1.920, 0, 0.021, 0.142, 0.122),
    ], mats['wool_dark'], 54, 4)
    points = [(0.145 * cos(a), 0.021 + 0.120 * sin(a), 1.912 + 0.011 * sin(a),
               0.008, 0.72) for a in (step * tau / 64 for step in range(65))]
    tube('Bound collar edge', points, mats['binding'], 12, 1)
    for z in (1.525, 1.623, 1.721):
        for sign in (-1, 1):
            for row in (-1, 1):
                tube('Braided frogging', [
                    (0, -0.221, z + row * 0.008, 0.008, 0.83),
                    (sign * 0.063, -0.217, z + row * 0.008, 0.008, 0.83),
                    (sign * 0.115, -0.208, z + row * 0.010, 0.007, 0.83),
                    (sign * 0.15, -0.187, z + row * 0.003, 0.006, 0.83),
                ], mats['gold'], 10)
            oval('Brass frog end', (sign * 0.144, -0.197, z), (0.021, 0.013, 0.016), mats['brass'])
        oval('Brass fastening', (0, -0.232, z), (0.019, 0.017, 0.019), mats['brass'])
    tube('Kaftan front seam', [(0, -0.208, 1.377, 0.007, 1), (0, -0.221, 1.552, 0.007, 1),
                               (0, -0.214, 1.720, 0.006, 1), (0, -0.135, 1.838, 0.005, 1)],
         mats['wool_dark'])
    rig.bind_new(before, 'Chest')


def sleeve(mats, rig, right):
    shoulder_z = 1.744 if right else 1.748
    centers = [
        (-0.200, 0.018, shoulder_z, 0.082, 0.91), (-0.336, -0.020, 1.697, 0.139, 0.93),
        (-0.425, -0.112, 1.563, 0.132, 0.93), (-0.419, -0.236, 1.546, 0.107, 0.99),
        (-0.391, -0.334, 1.602, 0.084, 0.95), (-0.375, -0.386, 1.676, 0.074, 0.96),
    ] if right else [
        (0.182, 0.016, shoulder_z, 0.090, 0.85), (0.330, -0.028, 1.685, 0.153, 0.93),
        (0.413, -0.150, 1.523, 0.136, 0.95), (0.376, -0.268, 1.422, 0.116, 0.96),
        (0.264, -0.374, 1.399, 0.097, 0.97), (0.145, -0.432, 1.409, 0.083, 1.01),
    ]
    obj = tube('Gathered sleeve', centers, mats['wool'], 48, 9)
    centers_by_row = [(obj.data.vertices[i].co + obj.data.vertices[i + 24].co) * 0.5
                      for i in range(0, len(obj.data.vertices), 48)]
    for vertex in obj.data.vertices:
        row, side = divmod(vertex.index, 48)
        t = row / 45
        center = centers_by_row[row]
        wave = 0.12 * sin(row * 0.81 + 1.8 * sin(side * tau / 48)) * exp(-((t - 0.68) / 0.34) ** 2)
        vertex.co += (vertex.co - center) * wave
    rig.bind(obj, 'Staff', lambda vertex: smooth_step((vertex.index // 48 - 5) / 40), 'Chest')
    x, y, z, radius, _squash = centers[-1]
    dx, dy, dz = [centers[-1][i] - centers[-2][i] for i in range(3)]
    cuff = tube('Turned cuff', [(x - dx * 0.11, y - dy * 0.11, z - dz * 0.11, radius * 1.02, 0.96),
                               (x + dx * 0.05, y + dy * 0.05, z + dz * 0.05, radius, 0.96)],
               mats['binding'], 40, 4)
    rig.bind(cuff, 'Staff')


def arms_and_hands(mats, rig):
    for right in (True, False):
        sleeve(mats, rig, right)
    before = set(bpy.context.collection.objects)
    forearm = [
        (0.177, -0.409, 1.407, 0.074, 0.88), (0.098, -0.452, 1.422, 0.075, 0.87),
        (-0.041, -0.486, 1.435, 0.069, 0.89), (-0.198, -0.484, 1.443, 0.048, 0.95),
        (-0.324, -0.444, 1.443, 0.045, 0.91),
    ]
    arm = tube('Exposed left forearm', forearm, mats['skin'], 64, 16)
    for right, z in [(True, 1.694), (False, 1.444)]:
        hand_start = set(bpy.context.collection.objects)
        side = -1 if right else 1
        x = -0.39
        y = -0.435
        oval('Gripping palm', (x + side * 0.042, y + 0.020, z),
             (0.056, 0.064, 0.081), mats['skin'], 36, 18, side * 0.16)
        oval('Knuckle pad', (x + side * 0.052, y - 0.009, z + 0.002),
             (0.045, 0.049, 0.072), mats['skin'], 32, 18, side * 0.08)
        for index in range(4):
            height = z + (1.5 - index) * 0.032
            reach = (0.90, 1, 0.96, 0.84)[index]
            profile = [
                (x + side * 0.078, y + 0.028, height, 0.021, 0.95),
                (x + side * 0.066, y - 0.032, height + 0.004, 0.022, 0.90),
                (x + side * 0.034, y - 0.061, height + 0.001, 0.017, 0.92),
                (x - side * 0.025 * reach, y - 0.050, height - 0.004, 0.014, 0.82),
                (x - side * 0.046 * reach, y - 0.031, height - 0.008, 0.008, 0.84),
            ]
            tube('Curled finger', profile, mats['skin'], 16, 5)
            oval('Finger nail', (x - side * 0.039 * reach, y - 0.049, height - 0.007),
                 (0.010, 0.004, 0.009), mats['scar'], 12, 7)
            if index % 2 == int(right):
                tube('Healed knuckle scar', [
                    (x + side * 0.072, y - 0.060, height - 0.006, 0.0012, 0.7),
                    (x + side * 0.053, y - 0.075, height + 0.004, 0.0023, 0.7),
                    (x + side * 0.044, y - 0.08, height + 0.008, 0.0010, 0.7),
                ], mats['scar'], 8, 3)
        tube('Thumb over grip', [
            (x + side * 0.035, y + 0.04, z - 0.06, 0.029, 0.96),
            (x - side * 0.039, y + 0.022, z + 0.014, 0.025, 0.90),
            (x - side * 0.055, y - 0.014, z + 0.047, 0.023, 0.92),
            (x - side * 0.049, y - 0.046, z + 0.049, 0.015, 0.93),
        ], mats['skin'], 18, 5)
        skin = [obj for obj in set(bpy.context.collection.objects) - hand_start
                if obj.data.materials[0] == mats['skin'] and obj.name.startswith(
                    ('Gripping palm', 'Knuckle pad', 'Curled finger', 'Thumb over grip'))]
        if not right:
            skin.append(arm)
        sculpt_grip(skin, right, mats['skin'])
    focus('HandsFocus', (-0.17, -0.43, 1.53))
    rig.bind_new(before, 'Staff')


def build_uniform(mats, rig):
    lower_body(mats)
    sash(mats)
    torso(mats, rig)
    arms_and_hands(mats, rig)
