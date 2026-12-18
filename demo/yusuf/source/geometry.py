from math import cos, pi, sin, tau

import bpy
from mathutils import Vector


def mesh(name, vertices, faces, material, rings=None):
    data = bpy.data.meshes.new(name)
    data.from_pydata(vertices, [], faces)
    data.update()
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(material)
    if rings:
        rows, columns = rings
        uv = data.uv_layers.new()
        for polygon in data.polygons:
            indices = list(polygon.vertices)
            closes_seam = 0 in [index % columns for index in indices] and columns - 1 in [
                index % columns for index in indices
            ]
            for index, loop in zip(indices, polygon.loop_indices):
                row, column = divmod(index, columns)
                u = 1 if closes_seam and column == 0 else column / columns
                uv.data[loop].uv = (u, row / (rows - 1))
    for polygon in data.polygons:
        polygon.use_smooth = True
    return obj


def panels(rows, sides):
    return [
        (row * sides + column, row * sides + (column + 1) % sides,
         (row + 1) * sides + (column + 1) % sides, (row + 1) * sides + column)
        for row in range(rows - 1) for column in range(sides)
    ]


def interpolate(controls, steps):
    values = []
    for index in range(len(controls) - 1):
        p0 = controls[max(0, index - 1)]
        p1 = controls[index]
        p2 = controls[index + 1]
        p3 = controls[min(len(controls) - 1, index + 2)]
        for step in range(steps):
            t = step / steps
            values.append(tuple(a + 0.5 * t * (b - z + t * (
                2 * z - 5 * a + 4 * b - c + t * (3 * a - z - 3 * b + c)
            )) for z, a, b, c in zip(p0, p1, p2, p3)))
    return values + [controls[-1]]


def volume(name, profile, material, sides=48, steps=3, deform=None):
    samples = interpolate(profile, steps)
    vertices = []
    for height, x, y, width, depth in samples:
        for side in range(sides):
            angle = side * tau / sides
            point = (x + cos(angle) * max(0.001, width),
                     y + sin(angle) * max(0.001, depth), height)
            vertices.append(deform(point, angle) if deform else point)
    faces = panels(len(samples), sides)
    faces += [tuple(reversed(range(sides))), tuple(range(len(vertices) - sides, len(vertices)))]
    return mesh(name, vertices, faces, material, (len(samples), sides))


def oval(name, center, radii, material, sides=28, rings=16, rotation=0):
    x, y, z = center
    rx, ry, rz = radii
    profile = [(z - rz * cos(i * pi / rings), x, y,
                rx * sin(i * pi / rings), ry * sin(i * pi / rings))
               for i in range(rings + 1)]

    def turn(point, _angle):
        px, py, pz = point
        return (x + (px - x) * cos(rotation) + (pz - z) * sin(rotation), py,
                z + (pz - z) * cos(rotation) - (px - x) * sin(rotation))

    return volume(name, profile, material, sides, 1, turn if rotation else None)


def tube_data(points, sides, steps):
    samples = interpolate(points, steps)
    vertices = []
    for index, (x, y, z, radius, squash) in enumerate(samples):
        center = Vector((x, y, z))
        before = Vector(samples[max(0, index - 1)][:3])
        after = Vector(samples[min(index + 1, len(samples) - 1)][:3])
        tangent = (after - before).normalized()
        axis_hint = Vector((0, 1, 0))
        if abs(tangent.dot(axis_hint)) > 0.96:
            axis_hint = Vector((0, 0, 1))
        right = axis_hint.cross(tangent).normalized()
        up = tangent.cross(right)
        for side in range(sides):
            angle = side * tau / sides
            vertices.append(tuple(center + max(radius, 0.0005) *
                                  (cos(angle) * right + sin(angle) * up * squash)))
    faces = panels(len(samples), sides)
    faces += [tuple(reversed(range(sides))), tuple(range(len(vertices) - sides, len(vertices)))]
    return vertices, faces, len(samples)


def tube(name, points, material, sides=14, steps=4):
    vertices, faces, rows = tube_data(points, sides, steps)
    return mesh(name, vertices, faces, material, (rows, sides))


def strand_bundle(name, paths, material, sides=6, steps=2):
    vertices = []
    faces = []
    for points in paths:
        tips, surfaces, _rows = tube_data(points, sides, steps)
        offset = len(vertices)
        vertices.extend(tips)
        faces.extend(tuple(offset + index for index in face) for face in surfaces)
    return mesh(name, vertices, faces, material)


def focus(name, point):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.location = point
    return obj


def lens(name, x, y, z, width, height, thickness, material, direction=0):
    obj = oval(name, (0, 0, 0), (width, thickness, height), material)
    for vertex in obj.data.vertices:
        px, py, pz = vertex.co
        vertex.co = (x + px * cos(direction) - py * sin(direction),
                     y + px * sin(direction) + py * cos(direction), z + pz)
    return obj
