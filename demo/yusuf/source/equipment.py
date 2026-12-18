from math import cos, pi, sin, tau

from geometry import interpolate, mesh, oval, tube, volume


def axe_surface(name, outline, y, mats):
    points = interpolate(outline + [outline[0]], 5)[:-1]
    count = len(points)
    cx = sum(x for x, _z in points) / count
    cz = sum(z for _x, z in points) / count
    vertices = []
    for side in (-1, 1):
        vertices.extend((x, y, z) for x, z in points)
        vertices.extend((cx + (x - cx) * 0.87, y + side * 0.018, cz + (z - cz) * 0.78)
                        for x, z in points)
        vertices.append((cx, y + side * 0.025, cz))
    stride = 2 * count + 1
    bevel = []
    flats = []
    for side in range(2):
        shift = side * stride
        for index in range(count):
            next_index = (index + 1) % count
            rim = (shift + index, shift + next_index, shift + count + next_index, shift + count + index)
            center = (shift + count + index, shift + count + next_index, shift + count * 2)
            bevel.append(rim[::-1] if side else rim)
            flats.append(center[::-1] if side else center)
    obj = mesh(name, vertices, bevel + flats, mats['edge'])
    obj.data.materials.append(mats['steel'])
    for polygon in obj.data.polygons[len(bevel):]:
        polygon.material_index = 1
    for polygon in obj.data.polygons:
        polygon.use_smooth = False


def axe(mats):
    x = 0.451
    y = -0.145
    tube('Axe handle', [
        (x + 0.020, y + 0.036, 0.643, 0.020, 0.93), (x + 0.017, y + 0.023, 0.784, 0.025, 0.88),
        (x, y, 0.921, 0.021, 0.92), (x - 0.029, y - 0.008, 1.075, 0.021, 0.92),
        (x - 0.043, y - 0.007, 1.229, 0.024, 0.87),
    ], mats['wood'], 30, 6)
    for x_offset, y_offset, z in [(0.020, 0.029, 0.668), (-0.010, 0, 0.985),
                                 (-0.031, -0.008, 1.129), (-0.041, 0, 1.211)]:
        oval('Handle cap and rings', (x + x_offset, y + y_offset, z),
             (0.027, 0.025, 0.015), mats['brass'])
    loop = tube('Leather belt loop', [
        (0.267, -0.138, 1.27, 0.023, 0.38), (0.316, -0.139, 1.213, 0.024, 0.38),
        (0.366, -0.103, 1.139, 0.026, 0.42), (0.407, -0.071, 1.059, 0.026, 0.43),
        (0.437, -0.037, 1.039, 0.027, 0.44), (0.425, 0.018, 1.065, 0.025, 0.44),
        (0.359, 0.057, 1.165, 0.025, 0.43), (0.295, 0.064, 1.252, 0.022, 0.43),
    ], mats['leather'], 18, 5)
    for vertex in loop.data.vertices:
        weight = min(1, max(0, (1.26 - vertex.co.z) / 0.17))
        vertex.co.y -= 0.127 * weight
        vertex.co.x += 0.037 * weight
    for side_y in (-1, 1):
        oval('Axe loop rivet', (0.398, side_y * 0.082 - 0.096, 1.132),
             (0.012, 0.009, 0.012), mats['brass'], 16, 8)
    volume('Forged eye', [
        (0.743, x + 0.008, y + 0.019, 0.038, 0.032), (0.763, x + 0.008, y + 0.015, 0.042, 0.041),
        (0.843, x, y + 0.012, 0.043, 0.043), (0.874, x, y + 0.012, 0.035, 0.034),
    ], mats['steel'], 32, 4)
    axe_surface('Forged crescent and bevel', [
        (x - 0.018, 0.847), (x - 0.101, 0.863), (x - 0.165, 0.929),
        (x - 0.177, 0.889), (x - 0.173, 0.815), (x - 0.141, 0.746),
        (x - 0.079, 0.685), (x - 0.045, 0.687), (x - 0.026, 0.754), (x + 0.014, 0.777),
    ], y + 0.023, mats)
    axe_surface('Forged upper counterblade', [
        (x + 0.014, 0.836), (x + 0.077, 0.851), (x + 0.112, 0.925),
        (x + 0.129, 0.908), (x + 0.129, 0.857), (x + 0.159, 0.808),
        (x + 0.162, 0.736), (x + 0.127, 0.716), (x + 0.068, 0.758), (x + 0.019, 0.77),
    ], y + 0.019, mats)
