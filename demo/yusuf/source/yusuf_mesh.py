"""Small mesh-building helpers shared by the Yusuf build scripts.

Everything is generated from plain vertex/face lists so the build depends only
on bpy, bmesh, mathutils and the standard library.
"""

import math

import bpy
from mathutils import Matrix, Vector


def link(obj):
    bpy.context.collection.objects.link(obj)
    return obj


def mesh_object(name, verts, faces, mat=None, smooth=True):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.validate()
    if smooth:
        for poly in me.polygons:
            poly.use_smooth = True
    ob = bpy.data.objects.new(name, me)
    link(ob)
    if mat is not None:
        me.materials.append(mat)
    return ob


def subsurf(ob, levels=1):
    mod = ob.modifiers.new("Subd", "SUBSURF")
    mod.levels = levels
    mod.render_levels = levels
    return ob


def shade_smooth(ob):
    for poly in ob.data.polygons:
        poly.use_smooth = True
    return ob


def place(ob, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1)):
    ob.location = loc
    ob.rotation_euler = rot
    ob.scale = scale
    return ob


def _ring_faces(rows, cols, closed=True, flip=False):
    faces = []
    for j in range(rows - 1):
        for i in range(cols if closed else cols - 1):
            i2 = (i + 1) % cols
            a = j * cols + i
            b = j * cols + i2
            c = (j + 1) * cols + i2
            d = (j + 1) * cols + i
            faces.append((a, b, c, d) if not flip else (a, d, c, b))
    return faces


def lathe(name, profile, mat, segments=32, ex=1.0, ey=1.0, cap_bottom=True, cap_top=True):
    """Revolve a (radius, z) profile around Z, optionally squashed to an ellipse."""
    verts = []
    for radius, z in profile:
        for i in range(segments):
            angle = 2 * math.pi * i / segments
            verts.append(Vector((radius * math.cos(angle) * ex, radius * math.sin(angle) * ey, z)))
    faces = _ring_faces(len(profile), segments)
    if cap_bottom:
        faces.append(tuple(range(segments - 1, -1, -1)))
    if cap_top:
        top = (len(profile) - 1) * segments
        faces.append(tuple(range(top, top + segments)))
    return mesh_object(name, verts, faces, mat)


def sphere(name, mat, loc=(0, 0, 0), scale=(1, 1, 1), rot=(0, 0, 0), segments=24, rings=12):
    verts = []
    for j in range(rings + 1):
        phi = math.pi * j / rings
        z = math.cos(phi)
        r = math.sin(phi)
        for i in range(segments):
            angle = 2 * math.pi * i / segments
            verts.append(Vector((r * math.cos(angle), r * math.sin(angle), z)))
    faces = _ring_faces(rings + 1, segments)
    ob = mesh_object(name, verts, faces, mat)
    mat_rot = Matrix.Rotation(rot[2], 4, "Z") @ Matrix.Rotation(rot[1], 4, "Y") @ Matrix.Rotation(rot[0], 4, "X")
    mat_scale = Matrix.Diagonal(Vector((scale[0], scale[1], scale[2], 1.0)))
    ob.data.transform(mat_scale)
    ob.data.transform(mat_rot)
    ob.data.transform(Matrix.Translation(Vector(loc)))
    return ob


def ellipsoid_cap(name, mat, center, scale, cut=0.0, segments=24, rings=12):
    """A sphere with everything below local z=cut removed (open bottom)."""
    verts = []
    rows = []
    for j in range(rings + 1):
        phi = math.pi * j / rings
        z = math.cos(phi)
        if z < cut:
            continue
        r = math.sin(phi)
        row = []
        for i in range(segments):
            angle = 2 * math.pi * i / segments
            row.append(len(verts))
            verts.append(Vector((r * math.cos(angle), r * math.sin(angle), z)))
        rows.append(row)
    faces = []
    for j in range(len(rows) - 1):
        for i in range(segments):
            i2 = (i + 1) % segments
            faces.append((rows[j][i], rows[j][i2], rows[j + 1][i2], rows[j + 1][i]))
    ob = mesh_object(name, verts, faces, mat)
    ob.data.transform(Matrix.Diagonal(Vector((scale[0], scale[1], scale[2], 1.0))))
    ob.data.transform(Matrix.Translation(Vector(center)))
    return ob


def box(name, mat, loc=(0, 0, 0), size=(1, 1, 1), rot=(0, 0, 0), bevel=0.0, bevel_segments=2):
    sx, sy, sz = (s / 2 for s in size)
    verts = [
        Vector((-sx, -sy, -sz)), Vector((sx, -sy, -sz)), Vector((sx, sy, -sz)), Vector((-sx, sy, -sz)),
        Vector((-sx, -sy, sz)), Vector((sx, -sy, sz)), Vector((sx, sy, sz)), Vector((-sx, sy, sz)),
    ]
    faces = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    ob = mesh_object(name, verts, faces, mat, smooth=False)
    if bevel > 0:
        mod = ob.modifiers.new("Bevel", "BEVEL")
        mod.width = bevel
        mod.segments = bevel_segments
        mod.limit_method = "ANGLE"
    place(ob, loc=loc, rot=rot)
    return ob


def _frames(points):
    tangents = []
    for i in range(len(points)):
        if i == 0:
            t = points[1] - points[0]
        elif i == len(points) - 1:
            t = points[-1] - points[-2]
        else:
            t = points[i + 1] - points[i - 1]
        if t.length < 1e-12:
            t = Vector((0, 0, 1))
        tangents.append(t.normalized())
    seed = tangents[0].cross(Vector((0, 1, 0)))
    if seed.length < 1e-6:
        seed = tangents[0].cross(Vector((1, 0, 0)))
    normals = [seed.normalized()]
    for i in range(1, len(points)):
        n = normals[-1] - tangents[i] * normals[-1].dot(tangents[i])
        if n.length < 1e-8:
            n = tangents[i].cross(Vector((0, 1, 0)))
            if n.length < 1e-8:
                n = tangents[i].cross(Vector((1, 0, 0)))
        normals.append(n.normalized())
    return tangents, normals


def tube(name, points, radii, mat, sides=10, cap=True):
    """A round tube swept along a polyline with per-point radius."""
    pts = [Vector(p) for p in points]
    if isinstance(radii, (int, float)):
        radii = [float(radii)] * len(pts)
    tangents, normals = _frames(pts)
    verts = []
    for i, p in enumerate(pts):
        n = normals[i]
        b = tangents[i].cross(n).normalized()
        for k in range(sides):
            angle = 2 * math.pi * k / sides
            verts.append(p + (math.cos(angle) * n + math.sin(angle) * b) * radii[i])
    faces = _ring_faces(len(pts), sides)
    if cap:
        faces.append(tuple(range(sides - 1, -1, -1)))
        top = (len(pts) - 1) * sides
        faces.append(tuple(range(top, top + sides)))
    return mesh_object(name, verts, faces, mat)


def ribbon(name, points, widths, mat, normal_hint=(0, 1, 0)):
    """A flat strip swept along a polyline, width across the surface normal."""
    pts = [Vector(p) for p in points]
    if isinstance(widths, (int, float)):
        widths = [float(widths)] * len(pts)
    tangents, _ = _frames(pts)
    hint = Vector(normal_hint)
    verts = []
    for i, p in enumerate(pts):
        side = tangents[i].cross(hint)
        if side.length < 1e-8:
            side = tangents[i].cross(Vector((0, 0, 1)))
        side.normalize()
        verts.extend([p - side * widths[i] / 2, p + side * widths[i] / 2])
    faces = []
    for i in range(len(pts) - 1):
        a = i * 2
        faces.append((a, a + 1, a + 3, a + 2))
    return mesh_object(name, verts, faces, mat)


def join(objects, name):
    bpy.ops.object.select_all(action="DESELECT")
    for ob in objects:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    joined = bpy.context.view_layer.objects.active
    joined.name = name
    joined.data.name = name
    return joined


def apply_modifiers(ob):
    bpy.context.view_layer.objects.active = ob
    for mod in list(ob.modifiers):
        bpy.ops.object.modifier_apply(modifier=mod.name)
    return ob
