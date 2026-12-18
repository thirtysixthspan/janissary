"""Mesh construction helpers shared by the figure builders.

Every builder works in Blender world space (Z up, the figure faces -Y, his right is -X) and
creates objects whose vertices are already in world space, so skinning and export never have
to reconcile object transforms. Surfaces are built as quad grids (lofts, lathes, sweeps) so a
Subdivision Surface modifier can smooth them, or as metaball unions that are voxel-remeshed
into one blended skin.
"""

import math

import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector

COLLECTION = "Yusuf"


def collection():
    coll = bpy.data.collections.get(COLLECTION)
    if coll is None:
        coll = bpy.data.collections.new(COLLECTION)
        bpy.context.scene.collection.children.link(coll)
    return coll


def link(obj):
    collection().objects.link(obj)
    return obj


def object_from_grid(name, grid, closed_u=False, uv=None, cap_start=False, cap_end=False, smooth=True):
    """Make a quad mesh from an (R, C, 3) grid of points.

    Rows run along the second surface direction and columns around it. `closed_u` joins the
    last column to the first. `uv` is an (R, C + closed_u, 2) array of texture coordinates
    in metres, so tiled textures keep a real-world scale; it defaults to arc length.
    """
    grid = np.asarray(grid, dtype=np.float64)
    rows, cols = grid.shape[:2]
    verts = grid.reshape(-1, 3)
    span = cols if closed_u else cols - 1
    r = np.arange(rows - 1)[:, None]
    c = np.arange(span)[None, :]
    c2 = (c + 1) % cols
    quads = np.stack(
        [r * cols + c, r * cols + c2, (r + 1) * cols + c2, (r + 1) * cols + c], axis=-1
    ).reshape(-1, 4)
    if uv is None:
        uv = grid_arc_uv(grid, closed_u)
    uv = np.asarray(uv, dtype=np.float64)
    ucols = uv.shape[1]
    cu = np.arange(span)[None, :]
    quad_uv = np.stack(
        [
            uv[r, cu],
            uv[r, cu + 1],
            uv[r + 1, cu + 1],
            uv[r + 1, cu],
        ],
        axis=2,
    ).reshape(-1, 4, 2)
    assert ucols >= span + 1
    faces = [tuple(q) for q in quads.tolist()]
    loop_uvs = [quad_uv.reshape(-1, 2)]
    extra_verts = []
    if cap_start or cap_end:
        for flag, row in ((cap_start, 0), (cap_end, rows - 1)):
            if not flag:
                continue
            ring = grid[row]
            centre = ring.mean(axis=0)
            centre_index = len(verts) + len(extra_verts)
            extra_verts.append(centre)
            idx = [row * cols + j for j in range(cols)]
            for j in range(cols if closed_u else cols - 1):
                a, b = idx[j], idx[(j + 1) % cols]
                faces.append((b, a, centre_index) if row == 0 else (a, b, centre_index))
                loop_uvs.append(np.zeros((3, 2)))
    if extra_verts:
        verts = np.vstack([verts, np.array(extra_verts)])
    obj = object_from_faces(name, verts, faces, np.vstack(loop_uvs), smooth)
    return obj


def grid_arc_uv(grid, closed_u):
    """Texture coordinates in metres: u is arc length around each row, v along the columns."""
    rows, cols = grid.shape[:2]
    if closed_u:
        ring = np.concatenate([grid, grid[:, :1]], axis=1)
    else:
        ring = grid
    du = np.linalg.norm(np.diff(ring, axis=1), axis=2)
    u = np.concatenate([np.zeros((rows, 1)), np.cumsum(du, axis=1)], axis=1)
    u_mean = u.mean(axis=0, keepdims=True).repeat(rows, axis=0)
    dv = np.linalg.norm(np.diff(ring, axis=0), axis=2)
    v = np.concatenate([np.zeros((1, ring.shape[1])), np.cumsum(dv, axis=0)], axis=0)
    v_mean = v.mean(axis=1, keepdims=True).repeat(ring.shape[1], axis=1)
    return np.stack([u_mean, v_mean], axis=-1)


def object_from_faces(name, verts, faces, loop_uvs=None, smooth=True):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(np.asarray(verts).tolist(), [], faces)
    if loop_uvs is not None:
        layer = mesh.uv_layers.new(name="UVMap")
        flat = np.asarray(loop_uvs, dtype=np.float32).reshape(-1)
        if flat.size == len(mesh.loops) * 2:
            layer.data.foreach_set("uv", flat)
    mesh.validate()
    mesh.update()
    if smooth:
        mesh.shade_smooth()
    return link(bpy.data.objects.new(name, mesh))


def lathe(profile, segments=48, centre=(0.0, 0.0, 0.0), start=0.0):
    """Surface of revolution about a vertical axis. `profile` is a list of (radius, z)."""
    profile = np.asarray(profile, dtype=np.float64)
    angles = start + np.linspace(0.0, 2.0 * math.pi, segments, endpoint=False)
    x = profile[:, :1] * np.cos(angles)[None, :] + centre[0]
    y = profile[:, :1] * np.sin(angles)[None, :] + centre[1]
    z = np.repeat(profile[:, 1:2], segments, axis=1) + centre[2]
    return np.stack([x, y, z], axis=-1)


def ring_grid(centres, radii_fn, segments=48):
    """Loft horizontal rings: `centres` is (R, 3); radii_fn(row, angles) gives (segments,) radii."""
    centres = np.asarray(centres, dtype=np.float64)
    angles = np.linspace(0.0, 2.0 * math.pi, segments, endpoint=False)
    rows = []
    for i, c in enumerate(centres):
        r = radii_fn(i, angles)
        rows.append(np.stack([c[0] + r * np.cos(angles), c[1] + r * np.sin(angles), np.full_like(angles, c[2])], -1))
    return np.array(rows)


def parallel_frames(path):
    """Rotation-minimising frames along a polyline: returns tangents, normals, binormals."""
    path = np.asarray(path, dtype=np.float64)
    tangents = np.gradient(path, axis=0)
    tangents /= np.linalg.norm(tangents, axis=1, keepdims=True)
    up = np.array([0.0, 0.0, 1.0])
    if abs(np.dot(up, tangents[0])) > 0.9:
        up = np.array([1.0, 0.0, 0.0])
    n = np.cross(tangents[0], up)
    n /= np.linalg.norm(n)
    normals = [n]
    for i in range(1, len(path)):
        t0, t1 = tangents[i - 1], tangents[i]
        axis = np.cross(t0, t1)
        s = np.linalg.norm(axis)
        if s > 1e-9:
            angle = math.atan2(s, np.dot(t0, t1))
            q = Quaternion(Vector(axis / s), angle)
            n = np.array(q @ Vector(n))
        normals.append(n)
    normals = np.array(normals)
    binormals = np.cross(tangents, normals)
    return tangents, normals, binormals


def sweep(path, radius, segments=32, twist=0.0, profile=None, normal_hint=None):
    """Tube along a polyline.

    `radius` is a scalar, an (R,) array, or an (R, segments) array. `profile` optionally scales
    each angle as an (R, segments, 2) array of (normal, binormal) radii for flattened tubes.
    `normal_hint` fixes the frame's first normal so a flattened profile faces a known way.
    """
    path = np.asarray(path, dtype=np.float64)
    tangents, normals, binormals = parallel_frames(path)
    if normal_hint is not None:
        hint = np.asarray(normal_hint, dtype=np.float64)
        normals, binormals = [], []
        for t in tangents:
            n = hint - np.dot(hint, t) * t
            n /= np.linalg.norm(n)
            normals.append(n)
            binormals.append(np.cross(t, n))
        normals, binormals = np.array(normals), np.array(binormals)
    rows = len(path)
    angles = np.linspace(0.0, 2.0 * math.pi, segments, endpoint=False)[None, :] + twist
    rad = np.broadcast_to(np.asarray(radius, dtype=np.float64).reshape(rows, -1) if np.ndim(radius) else radius, (rows, segments))
    if profile is not None:
        a = profile[..., 0]
        b = profile[..., 1]
    else:
        a = b = rad
    grid = (
        path[:, None, :]
        + (a * np.cos(angles))[..., None] * normals[:, None, :]
        + (b * np.sin(angles))[..., None] * binormals[:, None, :]
    )
    return grid


def catmull(points, samples):
    """Sample a Catmull-Rom spline through `points` into `samples` points."""
    pts = np.asarray(points, dtype=np.float64)
    ext = np.vstack([2 * pts[0] - pts[1], pts, 2 * pts[-1] - pts[-2]])
    seg = len(pts) - 1
    out = []
    for k in range(samples):
        u = k / (samples - 1) * seg
        i = min(int(u), seg - 1)
        t = u - i
        p0, p1, p2, p3 = ext[i], ext[i + 1], ext[i + 2], ext[i + 3]
        out.append(
            0.5
            * (
                2 * p1
                + (-p0 + p2) * t
                + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t
                + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t
            )
        )
    return np.array(out)


def resample(points, samples):
    """Resample a polyline to evenly spaced points by arc length."""
    pts = np.asarray(points, dtype=np.float64)
    d = np.concatenate([[0.0], np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))])
    target = np.linspace(0.0, d[-1], samples)
    return np.stack([np.interp(target, d, pts[:, k]) for k in range(3)], axis=1)


def add_subdivision(obj, levels=1):
    mod = obj.modifiers.new("Subdivision", "SUBSURF")
    mod.levels = levels
    mod.render_levels = levels
    mod.quality = 3
    return mod


def apply_modifiers(obj):
    with bpy.context.temp_override(object=obj, active_object=obj, selected_objects=[obj]):
        for mod in list(obj.modifiers):
            if mod.type == "ARMATURE":
                continue
            bpy.ops.object.modifier_apply(modifier=mod.name)


def metaball_union(name, elements, resolution=0.004, threshold=0.6):
    """Blend metaball elements into one mesh object.

    Each element is a dict with `type` (BALL, CAPSULE, ELLIPSOID), `co`, `radius`, optional
    `size` (x, y, z half sizes), `rotation` (Quaternion or matrix), `stiffness`, `negative`.
    """
    mb = bpy.data.metaballs.new(name + "Meta")
    mb.resolution = resolution
    mb.render_resolution = resolution
    mb.threshold = threshold
    for e in elements:
        el = mb.elements.new(type=e.get("type", "BALL"))
        el.co = Vector(e["co"])
        el.radius = e["radius"]
        el.stiffness = e.get("stiffness", 2.0)
        el.use_negative = e.get("negative", False)
        size = e.get("size")
        if size is not None:
            el.size_x, el.size_y, el.size_z = size
        rot = e.get("rotation")
        if rot is not None:
            el.rotation = rot if isinstance(rot, Quaternion) else rot.to_quaternion()
    obj = bpy.data.objects.new(name + "Meta", mb)
    bpy.context.scene.collection.objects.link(obj)
    depsgraph = bpy.context.evaluated_depsgraph_get()
    mesh = bpy.data.meshes.new_from_object(obj.evaluated_get(depsgraph))
    bpy.data.objects.remove(obj)
    bpy.data.metaballs.remove(mb)
    mesh.name = name
    out = link(bpy.data.objects.new(name, mesh))
    return out


def remesh(obj, voxel=0.003, smooth_iterations=6, smooth_factor=0.5):
    mod = obj.modifiers.new("Remesh", "REMESH")
    mod.mode = "VOXEL"
    mod.voxel_size = voxel
    mod.adaptivity = 0.0
    mod.use_smooth_shade = True
    if smooth_iterations:
        sm = obj.modifiers.new("Smooth", "LAPLACIANSMOOTH")
        sm.iterations = smooth_iterations
        sm.lambda_factor = smooth_factor
        sm.use_volume_preserve = True
    apply_modifiers(obj)
    obj.data.shade_smooth()
    return obj


def look_rotation(forward, up=(0.0, 0.0, 1.0)):
    """Matrix whose Y axis is `forward` and Z axis is as close to `up` as possible."""
    f = Vector(forward).normalized()
    u = Vector(up)
    x = f.cross(u)
    if x.length < 1e-6:
        x = f.orthogonal()
    x.normalize()
    z = x.cross(f).normalized()
    return Matrix((x, f, z)).transposed()


def vertices(obj):
    n = len(obj.data.vertices)
    co = np.empty(n * 3)
    obj.data.vertices.foreach_get("co", co)
    return co.reshape(n, 3)


def set_vertices(obj, co):
    obj.data.vertices.foreach_set("co", np.asarray(co, dtype=np.float64).reshape(-1))
    obj.data.update()


def box_uv(obj, scale=1.0):
    """World-scale box projection UVs for remeshed parts that have no natural parametrisation."""
    mesh = obj.data
    if not mesh.uv_layers:
        mesh.uv_layers.new(name="UVMap")
    layer = mesh.uv_layers[0]
    co = vertices(obj)
    nloops = len(mesh.loops)
    vidx = np.empty(nloops, dtype=np.int64)
    mesh.loops.foreach_get("vertex_index", vidx)
    pnorm = np.empty(len(mesh.polygons) * 3)
    mesh.polygons.foreach_get("normal", pnorm)
    pnorm = np.abs(pnorm.reshape(-1, 3))
    starts = np.empty(len(mesh.polygons), dtype=np.int64)
    mesh.polygons.foreach_get("loop_start", starts)
    totals = np.empty(len(mesh.polygons), dtype=np.int64)
    mesh.polygons.foreach_get("loop_total", totals)
    poly_of_loop = np.repeat(np.arange(len(mesh.polygons)), totals)
    axis = np.argmax(pnorm, axis=1)[poly_of_loop]
    p = co[vidx]
    u = np.where(axis == 0, p[:, 1], p[:, 0])
    v = np.where(axis == 2, p[:, 1], p[:, 2])
    uv = np.stack([u, v], axis=1) / scale
    layer.data.foreach_set("uv", uv.astype(np.float32).reshape(-1))


def join(objects, name):
    objects = [o for o in objects if o is not None]
    base = objects[0]
    with bpy.context.temp_override(
        object=base, active_object=base, selected_objects=objects, selected_editable_objects=objects
    ):
        bpy.ops.object.join()
    base.name = name
    base.data.name = name
    return base


def assign_material(obj, material):
    obj.data.materials.clear()
    obj.data.materials.append(material)
    return obj


def smoothstep(e0, e1, x):
    t = np.clip((np.asarray(x, dtype=np.float64) - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3 - 2 * t)
