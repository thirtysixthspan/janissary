"""Shared mesh helpers plus Yusuf's body, head, face, and hands."""

import math

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

STAFF_X = -0.22
STAFF_Y = -0.34
RIGHT_GRIP_Z = 1.32
LEFT_GRIP_Z = 1.03
EYE_Z = 1.783
EYE_X = 0.062

JOINTS = {
    'shoulder.R': (-0.285, 0.0, 1.44),
    'elbow.R': (-0.335, -0.09, 1.21),
    'wrist.R': (-0.255, -0.275, 1.30),
    'hand.R': (STAFF_X, STAFF_Y, RIGHT_GRIP_Z),
    'shoulder.L': (0.285, 0.0, 1.44),
    'elbow.L': (0.235, -0.17, 1.13),
    'wrist.L': (-0.085, -0.315, 1.028),
    'hand.L': (STAFF_X, STAFF_Y, LEFT_GRIP_Z),
    'hip.R': (-0.135, 0.0, 0.92),
    'knee.R': (-0.148, -0.01, 0.50),
    'ankle.R': (-0.15, 0.0, 0.18),
    'foot.R': (-0.15, -0.20, 0.045),
    'hip.L': (0.135, 0.0, 0.92),
    'knee.L': (0.148, -0.01, 0.50),
    'ankle.L': (0.15, 0.0, 0.18),
    'foot.L': (0.15, -0.20, 0.045),
}

# name: (sRGB 0-255 base colour, metallic, roughness)
PALETTE = {
    'skin_olive': ((154, 104, 62), 0.0, 0.64),
    'skin_shadow': ((108, 70, 42), 0.0, 0.70),
    'skin_scarred': ((148, 96, 64), 0.0, 0.66),
    'burn_scar': ((168, 64, 46), 0.0, 0.60),
    'hair_grey': ((72, 70, 66), 0.0, 0.76),
    'hair_dark': ((38, 34, 30), 0.0, 0.78),
    'eye_white': ((230, 222, 204), 0.0, 0.28),
    'eye_iris': ((82, 50, 24), 0.0, 0.08),
    'pupil': ((12, 10, 8), 0.0, 0.05),
    'felt_white': ((230, 222, 200), 0.0, 0.90),
    'kaftan_green': ((22, 94, 48), 0.0, 0.86),
    'kaftan_lining': ((16, 56, 30), 0.0, 0.89),
    'sash_crimson': ((162, 24, 32), 0.0, 0.58),
    'banner_crimson': ((152, 20, 28), 0.0, 0.52),
    'gold_thread': ((204, 160, 58), 0.72, 0.36),
    'gold_dark': ((128, 92, 30), 0.50, 0.50),
    'brass': ((188, 142, 54), 0.78, 0.38),
    'leather_brown': ((108, 68, 36), 0.0, 0.58),
    'leather_dark': ((62, 40, 24), 0.0, 0.66),
    'wood': ((124, 82, 40), 0.0, 0.68),
    'steel': ((166, 170, 176), 0.80, 0.32),
    'iron_dark': ((80, 82, 86), 0.68, 0.56),
    'trouser_brown': ((80, 58, 36), 0.0, 0.88),
    'plume_red': ((142, 28, 30), 0.0, 0.76),
}

_materials = {}


def srgb_to_linear(channel):
    c = channel / 255.0
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def init_materials():
    _materials.clear()
    for name, (rgb, metallic, roughness) in PALETTE.items():
        mat = bpy.data.materials.new(name)
        r, g, b = (srgb_to_linear(c) for c in rgb)
        nodes = mat.node_tree.nodes
        bsdf = nodes.get('Principled BSDF')
        if bsdf is None:
            bsdf = nodes.new('ShaderNodeBsdfPrincipled')
            output = nodes.get('Material Output') or nodes.new('ShaderNodeOutputMaterial')
            mat.node_tree.links.new(bsdf.outputs['BSDF'], output.inputs['Surface'])
        bsdf.inputs['Base Color'].default_value = (r, g, b, 1.0)
        bsdf.inputs['Metallic'].default_value = metallic
        bsdf.inputs['Roughness'].default_value = roughness
        mat.diffuse_color = (r, g, b, 1.0)
        mat.metallic = metallic
        mat.roughness = roughness
        mat.use_backface_culling = False
        _materials[name] = mat


def material(name):
    return _materials[name]


def merged(parts):
    verts = []
    faces = []
    face_mats = []
    for part in parts:
        pv, pf = part[0], part[1]
        mats = part[2] if len(part) > 2 else 0
        offset = len(verts)
        verts.extend(pv)
        faces.extend([[offset + index for index in face] for face in pf])
        if isinstance(mats, int):
            face_mats.extend([mats] * len(pf))
        else:
            face_mats.extend(mats)
    return verts, faces, face_mats


def _apply_xform(verts, center=(0, 0, 0), rot=(0, 0, 0)):
    matrix = Matrix.Translation(center) @ Euler(rot, 'XYZ').to_matrix().to_4x4()
    result = []
    for x, y, z in verts:
        v = matrix @ Vector((x, y, z))
        result.append((v.x, v.y, v.z))
    return result


def ellipsoid(center, radii, segments=22, rings=14, rot=(0, 0, 0)):
    rx, ry, rz = radii
    local = [(0.0, 0.0, rz)]
    for j in range(1, rings):
        lat = math.pi / 2.0 - math.pi * j / rings
        cos_lat = math.cos(lat)
        sin_lat = math.sin(lat)
        for i in range(segments):
            lon = 2.0 * math.pi * i / segments
            local.append((rx * cos_lat * math.cos(lon), ry * cos_lat * math.sin(lon), rz * sin_lat))
    local.append((0.0, 0.0, -rz))
    verts = _apply_xform(local, center, rot)
    faces = []

    def ring_index(j, i):
        return 1 + (j - 1) * segments + (i % segments)

    bottom = 1 + (rings - 1) * segments
    for i in range(segments):
        faces.append([0, ring_index(1, i), ring_index(1, i + 1)])
    for j in range(1, rings - 1):
        for i in range(segments):
            faces.append([
                ring_index(j, i), ring_index(j + 1, i),
                ring_index(j + 1, i + 1), ring_index(j, i + 1),
            ])
    for i in range(segments):
        faces.append([bottom, ring_index(rings - 1, i + 1), ring_index(rings - 1, i)])
    return verts, faces


def ring_points(center, z, rx, ry, segments=24, squareness=2.0, fold=None):
    cx, cy = center
    points = []
    for i in range(segments):
        theta = 2.0 * math.pi * i / segments
        c = math.cos(theta)
        s = math.sin(theta)
        exponent = 2.0 / squareness
        px = math.copysign(abs(c) ** exponent, c) * rx
        py = math.copysign(abs(s) ** exponent, s) * ry
        if fold is not None:
            scale = fold(theta, z)
            px *= scale
            py *= scale
        points.append((cx + px, cy + py, z))
    return points


def loft(rings, close_ring=True, cap_bottom=True, cap_top=True):
    count = len(rings[0])
    verts = []
    for ring in rings:
        verts.extend(ring)
    faces = []
    ring_count = len(rings)
    width = count if close_ring else count - 1
    for j in range(ring_count - 1):
        for i in range(width):
            ni = (i + 1) % count
            faces.append([
                j * count + i, j * count + ni,
                (j + 1) * count + ni, (j + 1) * count + i,
            ])
    if close_ring and cap_bottom:
        faces.append([i for i in range(count - 1, -1, -1)])
    if close_ring and cap_top:
        base = (ring_count - 1) * count
        faces.append([base + i for i in range(count)])
    return verts, faces


def ellipse_loft(center, profile, segments=24, squareness=2.0, fold=None, rot=(0, 0, 0)):
    cx, cy = center
    rings = []
    for z, rx, ry in profile:
        rings.append(ring_points((cx, cy), z, rx, ry, segments, squareness, fold))
    verts, faces = loft(rings)
    if any(rot):
        verts = _apply_xform(verts, (0, 0, 0), rot)
    return verts, faces


def _catmull_point(p0, p1, p2, p3, t):
    t2 = t * t
    t3 = t2 * t
    return 0.5 * (
        (2.0 * p1) + (-p0 + p2) * t
        + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2
        + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3
    )


def _resample_path(points, radii, steps):
    pts = [Vector(p) for p in points]
    rad = [Vector((r, r, 0.0)) if isinstance(r, (int, float)) else Vector((r[0], r[1], 0.0)) for r in radii]
    if len(pts) == 2:
        out_p = []
        out_r = []
        for s in range(steps + 1):
            t = s / steps
            out_p.append(pts[0].lerp(pts[1], t))
            out_r.append(rad[0].lerp(rad[1], t))
        return out_p, out_r
    out_p = []
    out_r = []
    for i in range(len(pts) - 1):
        p0 = pts[max(i - 1, 0)]
        p1 = pts[i]
        p2 = pts[i + 1]
        p3 = pts[min(i + 2, len(pts) - 1)]
        r0 = rad[max(i - 1, 0)]
        r1 = rad[i]
        r2 = rad[i + 1]
        r3 = rad[min(i + 2, len(rad) - 1)]
        for s in range(steps):
            t = s / steps
            out_p.append(_catmull_point(p0, p1, p2, p3, t))
            out_r.append(_catmull_point(r0, r1, r2, r3, t))
    out_p.append(pts[-1])
    out_r.append(rad[-1])
    return out_p, out_r


def tube(points, radii, segments=12, steps=4, caps=True):
    sample_p, sample_r = _resample_path(points, radii, steps)
    tangents = []
    for i in range(len(sample_p)):
        if i == 0:
            tangent = sample_p[1] - sample_p[0]
        elif i == len(sample_p) - 1:
            tangent = sample_p[-1] - sample_p[-2]
        else:
            tangent = sample_p[i + 1] - sample_p[i - 1]
        tangents.append(tangent.normalized())
    first_t = tangents[0]
    reference = Vector((1.0, 0.0, 0.0))
    if abs(first_t.dot(reference)) > 0.9:
        reference = Vector((0.0, 1.0, 0.0))
    normal = (reference - first_t * reference.dot(first_t)).normalized()
    rings = []
    for i, point in enumerate(sample_p):
        tangent = tangents[i]
        if i > 0:
            normal = (normal - tangent * normal.dot(tangent))
            if normal.length < 1e-5:
                normal = Vector((0.0, 1.0, 0.0))
            normal.normalize()
        binormal = tangent.cross(normal).normalized()
        rx = sample_r[i].x
        ry = sample_r[i].y
        ring = []
        for k in range(segments):
            theta = 2.0 * math.pi * k / segments
            offset = normal * (rx * math.cos(theta)) + binormal * (ry * math.sin(theta))
            ring.append((point.x + offset.x, point.y + offset.y, point.z + offset.z))
        rings.append(ring)
    verts, faces = loft(rings, cap_bottom=caps, cap_top=caps)
    return verts, faces


def torus(center, axis, major, minor, major_segments=24, minor_segments=8):
    axis = Vector(axis).normalized()
    reference = Vector((0.0, 0.0, 1.0))
    if abs(axis.dot(reference)) > 0.9:
        reference = Vector((1.0, 0.0, 0.0))
    e1 = (reference - axis * reference.dot(axis)).normalized()
    e2 = axis.cross(e1).normalized()
    center = Vector(center)
    verts = []
    for j in range(major_segments):
        theta = 2.0 * math.pi * j / major_segments
        radial = e1 * math.cos(theta) + e2 * math.sin(theta)
        ring_center = center + radial * major
        for k in range(minor_segments):
            phi = 2.0 * math.pi * k / minor_segments
            offset = radial * (minor * math.cos(phi)) + axis * (minor * math.sin(phi))
            p = ring_center + offset
            verts.append((p.x, p.y, p.z))
    faces = []
    for j in range(major_segments):
        nj = (j + 1) % major_segments
        for k in range(minor_segments):
            nk = (k + 1) % minor_segments
            faces.append([
                j * minor_segments + k,
                j * minor_segments + nk,
                nj * minor_segments + nk,
                nj * minor_segments + k,
            ])
    return verts, faces


def extrude_polygon(points_2d, thickness, plane='XZ', origin=(0.0, 0.0, 0.0)):
    half = thickness / 2.0
    count = len(points_2d)
    ox, oy, oz = origin
    front = []
    back = []
    for a, b in points_2d:
        if plane == 'XZ':
            front.append((ox + a, oy - half, oz + b))
            back.append((ox + a, oy + half, oz + b))
        elif plane == 'XY':
            front.append((ox + a, oy + b, oz - half))
            back.append((ox + a, oy + b, oz + half))
        else:
            front.append((ox - half, oy + a, oz + b))
            back.append((ox + half, oy + a, oz + b))
    verts = front + back
    faces = [list(range(count)), list(range(count, 2 * count))[::-1]]
    for i in range(count):
        ni = (i + 1) % count
        faces.append([i, ni, count + ni, count + i])
    return verts, faces


def recalc_mesh(mesh):
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()


def create_object(name, verts, faces, mat_names, face_mats=None, recalc=True, smooth=True):
    if isinstance(mat_names, str):
        mat_names = [mat_names]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    for mat_name in mat_names:
        mesh.materials.append(material(mat_name))
    if face_mats is not None:
        for poly, index in zip(mesh.polygons, face_mats):
            poly.material_index = index
    if recalc:
        recalc_mesh(mesh)
    if smooth:
        for poly in mesh.polygons:
            poly.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def add_subsurf(obj, levels=1):
    modifier = obj.modifiers.new('Subdivision', 'SUBSURF')
    modifier.levels = levels
    modifier.render_levels = levels
    return modifier


def add_solidify(obj, thickness, material_offset=0, material_offset_rim=0):
    modifier = obj.modifiers.new('Solidify', 'SOLIDIFY')
    modifier.thickness = thickness
    modifier.offset = -1.0
    modifier.use_rim = True
    modifier.material_offset = material_offset
    modifier.material_offset_rim = material_offset_rim
    return modifier


def bind(obj, spec):
    mesh = obj.data
    all_indices = list(range(len(mesh.vertices)))
    if isinstance(spec, str):
        group = obj.vertex_groups.new(name=spec)
        group.add(all_indices, 1.0, 'REPLACE')
        return
    if isinstance(spec, dict):
        total = sum(spec.values()) or 1.0
        for bone, weight in spec.items():
            group = obj.vertex_groups.new(name=bone)
            group.add(all_indices, weight / total, 'REPLACE')
        return
    groups = {}
    for vertex in mesh.vertices:
        weights = spec((vertex.co.x, vertex.co.y, vertex.co.z))
        total = sum(weights.values()) or 1.0
        for bone, weight in weights.items():
            if weight <= 0.0:
                continue
            group = groups.get(bone)
            if group is None:
                group = obj.vertex_groups.new(name=bone)
                groups[bone] = group
            group.add([vertex.index], weight / total, 'REPLACE')


def z_blend(stops):
    ordered = sorted(stops, key=lambda item: item[0])

    def weights(value):
        z = value[2] if isinstance(value, (tuple, list)) or hasattr(value, '__len__') else value
        if z <= ordered[0][0]:
            return {ordered[0][1]: 1.0}
        if z >= ordered[-1][0]:
            return {ordered[-1][1]: 1.0}
        for index in range(len(ordered) - 1):
            z0, bone0 = ordered[index]
            z1, bone1 = ordered[index + 1]
            if z0 <= z <= z1:
                t = (z - z0) / (z1 - z0) if z1 > z0 else 0.0
                return {bone0: 1.0 - t, bone1: t}
        return {ordered[-1][1]: 1.0}

    return weights


def chain_blend(points, bones, blend=0.22):
    pts = [Vector(p) for p in points]
    lengths = [(pts[i + 1] - pts[i]).length for i in range(len(pts) - 1)]
    total = sum(lengths) or 1.0
    cumulative = [0.0]
    for length in lengths:
        cumulative.append(cumulative[-1] + length)
    boundaries = [cumulative[i] / total for i in range(1, len(pts) - 1)]

    def weights(point):
        p = Vector(point)
        best_dist = None
        best_s = 0.0
        for i in range(len(pts) - 1):
            a = pts[i]
            b = pts[i + 1]
            ab = b - a
            t = max(0.0, min(1.0, (p - a).dot(ab) / (ab.length_squared or 1.0)))
            closest = a + ab * t
            dist = (p - closest).length
            if best_dist is None or dist < best_dist:
                best_dist = dist
                best_s = cumulative[i] + t * lengths[i]
        s = best_s / total
        width = min(max(blend, 0.02), 0.9)
        for index, boundary in enumerate(boundaries):
            low = boundary - width / 2.0
            high = boundary + width / 2.0
            if s <= low:
                return {bones[index]: 1.0}
            if s < high:
                t = (s - low) / width
                t = t * t * (3.0 - 2.0 * t)
                return {bones[index]: 1.0 - t, bones[index + 1]: t}
        return {bones[-1]: 1.0}

    return weights


def _arm_weights(side):
    joints = JOINTS
    points = [joints[f'shoulder.{side}'], joints[f'elbow.{side}'], joints[f'wrist.{side}'], joints[f'hand.{side}']]
    return chain_blend(points, [f'upper_arm.{side}', f'forearm.{side}', f'hand.{side}'], 0.24)


def _leg_weights(side):
    joints = JOINTS
    points = [joints[f'hip.{side}'], joints[f'knee.{side}'], joints[f'ankle.{side}'], joints[f'foot.{side}']]
    return chain_blend(points, [f'thigh.{side}', f'shin.{side}', f'foot.{side}'], 0.18)


def build_head():
    objects = []
    skin = 'skin_olive'
    head_spec = 'head'

    skull = create_object('Body_Head', *ellipsoid((0.0, -0.012, 1.77), (0.158, 0.176, 0.19)), skin)
    bind(skull, head_spec)
    objects.append(skull)

    jaw = create_object('Body_Jaw', *ellipsoid((0.0, -0.05, 1.675), (0.126, 0.13, 0.1)), skin)
    bind(jaw, head_spec)
    objects.append(jaw)

    for side, sign in (('L', 1.0), ('R', -1.0)):
        cheek = create_object(
            f'Body_Cheek_{side}',
            *ellipsoid((sign * 0.085, -0.132, 1.73), (0.055, 0.055, 0.058)),
            skin,
        )
        bind(cheek, head_spec)
        objects.append(cheek)

        ear = create_object(
            f'Body_Ear_{side}',
            *ellipsoid((sign * 0.164, 0.008, 1.762), (0.032, 0.05, 0.065)),
            skin,
        )
        bind(ear, head_spec)
        objects.append(ear)

    nose_bridge = create_object('Body_NoseBridge', *ellipsoid((0.0, -0.168, 1.778), (0.026, 0.045, 0.062)), skin)
    bind(nose_bridge, head_spec)
    objects.append(nose_bridge)
    nose_tip = create_object('Body_NoseTip', *ellipsoid((0.0, -0.202, 1.732), (0.035, 0.04, 0.03)), skin)
    bind(nose_tip, head_spec)
    objects.append(nose_tip)
    nose_wings = []
    for sign in (1.0, -1.0):
        nose_wings.append(ellipsoid((sign * 0.023, -0.19, 1.722), (0.017, 0.022, 0.016)))
    nw, nf, _ = merged(nose_wings)
    wings = create_object('Body_NoseWings', nw, nf, skin)
    bind(wings, head_spec)
    objects.append(wings)

    for side, sign in (('L', 1.0), ('R', -1.0)):
        brow = create_object(
            f'Body_Brow_{side}',
            *ellipsoid((sign * 0.066, -0.163, 1.813), (0.066, 0.038, 0.025), rot=(0.0, -sign * 0.22, 0.0)),
            'hair_dark',
        )
        bind(brow, head_spec)
        objects.append(brow)

    lip = create_object('Body_Lip', *ellipsoid((0.0, -0.164, 1.665), (0.046, 0.02, 0.015)), 'skin_shadow')
    bind(lip, head_spec)
    objects.append(lip)

    mustache_parts = [
        ellipsoid((0.0, -0.19, 1.705), (0.06, 0.03, 0.032)),
    ]
    for sign in (1.0, -1.0):
        mustache_points = [
            (sign * 0.02, -0.196, 1.715),
            (sign * 0.075, -0.2, 1.692),
            (sign * 0.128, -0.172, 1.64),
            (sign * 0.152, -0.132, 1.565),
            (sign * 0.142, -0.12, 1.528),
        ]
        mustache_radii = [0.03, 0.036, 0.03, 0.022, 0.008]
        mustache_parts.append(tube(mustache_points, mustache_radii, segments=10, steps=4))
    mv, mf, _ = merged(mustache_parts)
    mustache = create_object('Body_Mustache', mv, mf, 'hair_grey')
    bind(mustache, head_spec)
    objects.append(mustache)

    beard_parts = [
        ellipsoid((0.0, -0.115, 1.612), (0.112, 0.085, 0.105)),
    ]
    for sign in (1.0, -1.0):
        beard_parts.append(ellipsoid((sign * 0.098, -0.09, 1.652), (0.055, 0.075, 0.09)))
        beard_parts.append(ellipsoid((sign * 0.148, -0.04, 1.722), (0.023, 0.052, 0.105)))
    bv, bf, _ = merged(beard_parts)
    beard = create_object('Body_Beard', bv, bf, 'hair_grey')
    bind(beard, head_spec)
    objects.append(beard)

    flecks = []
    for sign in (1.0, -1.0):
        flecks.append(ellipsoid((sign * 0.09, -0.175, 1.675), (0.016, 0.011, 0.02)))
        flecks.append(ellipsoid((sign * 0.04, -0.202, 1.615), (0.018, 0.011, 0.022)))
    fv, ff, _ = merged(flecks)
    flecks_obj = create_object('Body_BeardFlecks', fv, ff, 'hair_dark')
    bind(flecks_obj, head_spec)
    objects.append(flecks_obj)

    for side, sign in (('L', 1.0), ('R', -1.0)):
        sclera = create_object(
            f'Body_Eye_{side}_Sclera',
            *ellipsoid((sign * EYE_X, -0.162, EYE_Z), (0.035, 0.022, 0.019)),
            'eye_white',
        )
        bind(sclera, f'eye.{side}')
        objects.append(sclera)
        iris = create_object(
            f'Body_Eye_{side}_Iris',
            *ellipsoid((sign * EYE_X, -0.181, EYE_Z), (0.014, 0.008, 0.014)),
            'eye_iris',
        )
        bind(iris, f'eye.{side}')
        objects.append(iris)
        pupil = create_object(
            f'Body_Eye_{side}_Pupil',
            *ellipsoid((sign * EYE_X, -0.188, EYE_Z), (0.0065, 0.004, 0.0065)),
            'pupil',
        )
        bind(pupil, f'eye.{side}')
        objects.append(pupil)

    neck_profile = [
        (1.46, 0.1, 0.095),
        (1.54, 0.094, 0.09),
        (1.62, 0.09, 0.088),
        (1.68, 0.088, 0.086),
    ]
    neck = create_object('Body_Neck', *ellipse_loft((0.0, 0.005), neck_profile, segments=24), skin)
    bind(neck, z_blend([(1.47, 'chest'), (1.56, 'neck'), (1.65, 'head')]))
    objects.append(neck)
    return objects


def _hand_parts(side, grip_z):
    sign = -1.0 if side == 'R' else 1.0
    palm_x = STAFF_X + sign * 0.02
    parts = [ellipsoid((palm_x, STAFF_Y + 0.034, grip_z), (0.052, 0.046, 0.06), rot=(0.0, 0.0, sign * 0.22))]
    knuckle_x = STAFF_X + sign * 0.012
    for index, z_offset in enumerate((0.036, 0.012, -0.012, -0.034)):
        z = grip_z + z_offset
        radius = 0.017 - index * 0.0015
        points = [
            (STAFF_X + sign * 0.04, STAFF_Y + 0.028, z),
            (STAFF_X + sign * 0.036, STAFF_Y - 0.026, z),
            (knuckle_x, STAFF_Y - 0.042, z),
            (STAFF_X - sign * 0.032, STAFF_Y - 0.026, z),
            (STAFF_X - sign * 0.04, STAFF_Y + 0.008, z),
        ]
        parts.append(tube(points, [radius, radius, radius, radius * 0.92, radius * 0.75], segments=8, steps=3))
    thumb = [
        (STAFF_X + sign * 0.03, STAFF_Y + 0.025, grip_z + 0.05),
        (STAFF_X + sign * 0.024, STAFF_Y - 0.02, grip_z + 0.056),
        (STAFF_X, STAFF_Y - 0.036, grip_z + 0.048),
        (STAFF_X - sign * 0.026, STAFF_Y - 0.022, grip_z + 0.04),
    ]
    parts.append(tube(thumb, [0.019, 0.018, 0.016, 0.012], segments=8, steps=3))
    return parts


def build_hands():
    objects = []
    for side in ('R', 'L'):
        grip_z = RIGHT_GRIP_Z if side == 'R' else LEFT_GRIP_Z
        parts = _hand_parts(side, grip_z)
        verts, faces, _ = merged(parts)
        hand = create_object(f'Body_Hand_{side}', verts, faces, 'skin_scarred')
        bind(hand, f'hand.{side}')
        objects.append(hand)

    # Exposed wrist leading into the right hand, and the scarred left forearm.
    wrist_r = create_object(
        'Body_Wrist_R',
        *tube(
            [(-0.256, -0.278, 1.295), (-0.242, -0.3, 1.305), (-0.228, -0.315, 1.312)],
            [0.05, 0.048, 0.045],
            segments=12,
            steps=3,
        ),
        'skin_olive',
    )
    bind(wrist_r, _arm_weights('R'))
    objects.append(wrist_r)

    sleeve_end_l = (0.11, -0.25, 1.065)
    wrist_l = JOINTS['wrist.L']
    mid_l = ((sleeve_end_l[0] + wrist_l[0]) / 2.0, (sleeve_end_l[1] + wrist_l[1]) / 2.0, (sleeve_end_l[2] + wrist_l[2]) / 2.0)
    forearm = create_object(
        'Body_Forearm_L',
        *tube(
            [sleeve_end_l, mid_l, (wrist_l[0], wrist_l[1], wrist_l[2]), (-0.118, -0.326, 1.023)],
            [0.06, 0.056, 0.049, 0.043],
            segments=14,
            steps=4,
        ),
        'skin_olive',
    )
    bind(forearm, 'forearm.L')
    objects.append(forearm)

    burn_parts = []
    burn_normal = Vector((0.0, -0.78, 0.63)).normalized()
    burn_turn = (math.atan2(0.78, 0.63), 0.0, 0.0)
    for cx, rx, across, depth in (
        (0.075, 0.03, 0.026, 0.016),
        (0.048, 0.032, 0.03, 0.017),
        (0.018, 0.034, 0.032, 0.018),
        (-0.012, 0.034, 0.031, 0.018),
        (-0.042, 0.03, 0.028, 0.017),
        (-0.068, 0.026, 0.024, 0.016),
    ):
        s = (sleeve_end_l[0] - cx) / (sleeve_end_l[0] - wrist_l[0])
        cy = sleeve_end_l[1] + (wrist_l[1] - sleeve_end_l[1]) * s
        cz = sleeve_end_l[2] + (wrist_l[2] - sleeve_end_l[2]) * s
        radius = 0.06 + (0.049 - 0.06) * s
        center = Vector((cx, cy, cz)) + burn_normal * (radius * 0.93)
        burn_parts.append(ellipsoid((center.x, center.y, center.z), (rx, across, depth), rot=burn_turn))
    bv, bf, _ = merged(burn_parts)
    burn = create_object('Body_Burn_L', bv, bf, 'burn_scar')
    bind(burn, 'forearm.L')
    objects.append(burn)

    direction = Vector(wrist_l) - Vector(JOINTS['elbow.L'])
    bracelet_center = Vector(wrist_l) + direction.normalized() * 0.042
    bracelet = create_object(
        'Body_Bracelet_L',
        *torus(bracelet_center, direction, 0.052, 0.009, 20, 8),
        'brass',
    )
    bind(bracelet, 'forearm.L')
    objects.append(bracelet)

    # Right sleeve end wrist band overlap is hidden by the cuff from costume.
    return objects


def build_figure():
    objects = []
    objects.extend(build_head())
    objects.extend(build_hands())
    return objects
