"""Yusuf's head: skull, weathered face, ears, eyes, neck, and grey-flecked facial hair.

The skin is one signed-distance field: cranium, brow, cheekbones, square jaw, nose, lips,
and ears blend with smooth-min, and the sockets, eyelid apertures, nostrils, and ear bowls
are carved with smooth subtraction. The beard is the same field dilated by a varying
thickness and clipped to the beard zone, so it hugs the jaw it grows from.
"""

import math

import numpy as np

import meshkit as mk
import pose
import sdf

EYE = {"R": (-0.0335, -0.0812, 1.6255), "L": (0.0335, -0.0812, 1.6255)}
EYE_RADIUS = 0.0122
LO = (-0.115, -0.165, 1.385)
HI = (0.115, 0.135, 1.79)
VOXEL = 0.0011


def ear_prims(side):
    s = 1.0 if side == "L" else -1.0
    centre = np.array([0.0785 * s, 0.009, 1.611])
    w = np.array([s, 0.22, 0.0])
    v = np.array([0.0, 0.21, 0.98])
    w = w / np.linalg.norm(w)
    v = v - w * (v @ w)
    v = v / np.linalg.norm(v)
    u = np.cross(v, w)
    rot = np.stack([u, v, w], axis=1)

    def at(a, b, c):
        return centre + u * a + v * b + w * c

    prims = []
    prims.append(("union", sdf.Ellipsoid(at(0.0, 0.0, 0.007), (0.0165, 0.029, 0.0062), rot), 0.004))
    prims.append(("union", sdf.Ellipsoid(at(0.006, 0.002, 0.0), (0.011, 0.022, 0.007), rot), 0.008))
    rim = []
    for t in np.linspace(math.radians(-100), math.radians(205), 22):
        rim.append(at(0.0165 * math.cos(t) - 0.002, 0.0295 * math.sin(t), 0.011 + 0.002 * math.cos(t)))
    prims.append(("union", sdf.Tube(rim, np.linspace(0.0032, 0.0042, 22)), 0.003))
    anti = [at(-0.004, 0.017, 0.012), at(0.001, 0.006, 0.013), at(0.0, -0.008, 0.013), at(0.004, -0.014, 0.012)]
    prims.append(("union", sdf.Tube(anti, [0.0022, 0.0026, 0.0026, 0.002]), 0.003))
    prims.append(("subtract", sdf.Ellipsoid(at(0.002, -0.005, 0.017), (0.0085, 0.011, 0.0075), rot), 0.0025))
    prims.append(("subtract", sdf.Ellipsoid(at(-0.002, 0.012, 0.016), (0.006, 0.006, 0.006), rot), 0.002))
    prims.append(("union", sdf.Ellipsoid(at(0.004, -0.027, 0.006), (0.0085, 0.0095, 0.0042), rot), 0.004))
    prims.append(("union", sdf.Ellipsoid(at(0.012, -0.004, 0.009), (0.0045, 0.006, 0.004), rot), 0.003))
    return prims


def build_skin_field():
    vol = sdf.Volume(LO, HI, VOXEL)
    E = sdf.Ellipsoid
    u = vol.union
    u(E((0, 0.012, 1.655), (0.0775, 0.099, 0.091)))
    u(E((0, 0.045, 1.625), (0.068, 0.062, 0.072)), 0.03)
    u(E((0, -0.038, 1.665), (0.068, 0.056, 0.06)), 0.03)
    u(E((0, -0.034, 1.598), (0.0665, 0.064, 0.068)), 0.03)
    u(E((0, -0.03, 1.541), (0.0645, 0.066, 0.042), power=2.6), 0.026)
    for s in (-1, 1):
        u(E((0.058 * s, -0.004, 1.535), (0.016, 0.03, 0.026)), 0.022)
        u(E((0.047 * s, -0.066, 1.603), (0.022, 0.017, 0.0135)), 0.02)
        vol.subtract(E((0.073 * s, -0.04, 1.642), (0.012, 0.022, 0.02)), 0.02)
    u(E((0, -0.079, 1.512), (0.03, 0.024, 0.024)), 0.018)
    brow = mk.catmull([(-0.06, -0.068, 1.645), (-0.033, -0.0905, 1.6465), (0.0, -0.0925, 1.652),
                       (0.033, -0.0905, 1.6465), (0.06, -0.068, 1.645)], 20)
    u(sdf.Tube(brow, np.concatenate([np.linspace(0.008, 0.0118, 10), np.linspace(0.0118, 0.008, 10)]),
               squash=((0, 0, 1), 0.8)), 0.014)
    u(E((0, -0.093, 1.645), (0.012, 0.01, 0.012)), 0.01)
    bridge = [(0, -0.0935, 1.636), (0, -0.103, 1.613), (0, -0.1145, 1.589)]
    u(sdf.Tube(bridge, [0.0078, 0.0092, 0.0108], squash=((1, 0, 0), 0.78)), 0.008)
    u(E((0, -0.1165, 1.5785), (0.0132, 0.012, 0.0118)), 0.006)
    for s in (-1, 1):
        u(E((0.0155 * s, -0.1045, 1.5725), (0.0102, 0.0112, 0.0092)), 0.005)
        vol.subtract(E((0.0078 * s, -0.112, 1.5665), (0.0042, 0.0058, 0.003)), 0.002)
    u(E((0, -0.0955, 1.5525), (0.0285, 0.0135, 0.0115)), 0.012)
    u(E((0, -0.0935, 1.5355), (0.024, 0.0118, 0.0088)), 0.008)
    vol.subtract(E((0, -0.104, 1.5445), (0.0245, 0.012, 0.0014)), 0.0018)
    for side, c in EYE.items():
        c = np.array(c)
        vol.subtract(E(c + (0, -0.002, 0.0005), (0.0195, 0.016, 0.0148)), 0.008)
        u(E(c, (EYE_RADIUS + 0.0019,) * 3), 0.0035)
        aperture = E(c + (0.0004, -0.0125, -0.0016), (0.0128, 0.013, 0.0045))
        vol.subtract(aperture, 0.0016)
    neck = [(0, 0.03, 1.395), (0, 0.022, 1.46), (0, 0.006, 1.535)]
    u(sdf.Tube(neck, [0.071, 0.068, 0.062], squash=((0, 1, 0), 0.92)), 0.03)
    for side in ("R", "L"):
        for op, prim, k in ear_prims(side):
            getattr(vol, op)(prim, k)
    return vol


def build_head():
    vol = build_skin_field()
    head = vol.mesh("Head")
    mk.box_uv(head)
    return head, vol


def kaftan_clearance(x, y, z, margin):
    """Positive where a point would come within `margin` of the kaftan at any head turn."""
    import clothes

    nx, ny = pose.NECK_AXIS
    worst = None
    for deg in (-25.0, -12.5, 0.0, 12.5, 25.0):
        a = math.radians(deg)
        rx = nx + (x - nx) * math.cos(a) - (y - ny) * math.sin(a)
        ry = ny + (x - nx) * math.sin(a) + (y - ny) * math.cos(a)
        d, _ = clothes.radial(clothes.TORSO, rx, ry, z)
        d = np.maximum(d - clothes.SHELL / 2, z - 1.52)
        c = margin - d
        worst = c if worst is None else np.maximum(worst, c)
    return worst


def clear_kaftan(hair, kaftan_solid, margin):
    """Trim hair near its surface so no head turn of up to 27 degrees reaches the kaftan."""
    x, y, z = hair.coords()
    near = np.nonzero((np.abs(hair.d) < 0.025) & (z < 1.57))
    pts = np.stack([x[near[0], 0, 0], y[0, near[1], 0], z[0, 0, near[2]]], axis=1).astype(np.float64)
    nx, ny = pose.NECK_AXIS
    worst = np.full(len(pts), -1.0)
    for deg in np.linspace(-27.0, 27.0, 13):
        a = math.radians(deg)
        rx = nx + (pts[:, 0] - nx) * math.cos(a) - (pts[:, 1] - ny) * math.sin(a)
        ry = ny + (pts[:, 0] - nx) * math.sin(a) + (pts[:, 1] - ny) * math.cos(a)
        d = kaftan_solid(np.stack([rx, ry, pts[:, 2] - 0.0], axis=1))
        worst = np.maximum(worst, SHELL_HALF + margin - d)
    hair.d[near] = np.maximum(hair.d[near], worst).astype(np.float32)


SHELL_HALF = 0.004


def build_hair(skin, kaftan_solid=None):
    """Beard, sideburns, mustache, and brows from the skin field.

    `kaftan_solid` samples the built kaftan's solid field; hair is trimmed wherever any head
    turn of the idle would bring it within a few millimetres of the kaftan's outer surface.
    """
    hair = sdf.Volume(LO, HI, VOXEL)
    x, y, z = hair.coords()
    # Beard thickness grows from the sideburns to the squared chin.
    thick = 0.005 + 0.009 * mk.smoothstep(1.6, 1.52, z) + 0.005 * mk.smoothstep(-0.04, -0.09, y)
    beard = skin.d - thick
    # Zone: below the cheek line, in front of the ears, around the jaw rather than the throat.
    cheek_line = 1.613 - 0.72 * np.maximum(-y, 0)
    zone = np.maximum(z - cheek_line, y - 0.004)
    jaw = np.sqrt((x / 0.1) ** 2 + ((y + 0.05) / 0.088) ** 2 + ((z - 1.55) / 0.095) ** 2) - 1.0
    zone = np.maximum(zone, jaw * 0.05)
    beard = np.maximum(beard, zone)
    bottom = pose.BEARD_BOTTOM + 0.036 * mk.smoothstep(-0.075, -0.01, y)
    beard = sdf.smax(beard, (bottom - z) + 0.0 * x, 0.004)
    beard = np.maximum(beard, pose.collar_clearance(x, y, z, 0.006))
    beard = np.maximum(beard, kaftan_clearance(x, y, z, 0.01))
    mouth = np.sqrt((x / 0.025) ** 2 + ((y + 0.104) / 0.03) ** 2 + ((z - 1.5445) / 0.0072) ** 2) - 1.0
    beard = np.maximum(beard, -mouth * 0.008)
    clumps = (np.sin(x * 520.0 + np.sin(z * 140.0 + x * 90.0) * 1.2) * 0.6
              + np.sin(x * 310.0 - y * 240.0 + 1.7) * 0.4)
    beard = beard - clumps * 0.00045
    hair.d = np.minimum(hair.d, beard.astype(np.float32))
    for s in (-1, 1):
        path = mk.catmull([(p[0] * s, p[1], p[2]) for p in MUSTACHE], 28)
        rad = np.interp(np.linspace(0, 1, 28), np.linspace(0, 1, len(MUSTACHE_RADII)), MUSTACHE_RADII)
        hair.union(sdf.Tube(path, rad, squash=((0, 1, 0), 0.56)), 0.004)
        brow = mk.catmull([(0.0105 * s, -0.0985, 1.641), (0.026 * s, -0.1005, 1.6485), (0.044 * s, -0.0945, 1.6555),
                           (0.062 * s, -0.077, 1.6545)], 18)
        hair.union(sdf.Tube(brow, np.linspace(0.0088, 0.005, 18), squash=((0, 0, 1), 0.56)), 0.003)
    # The mustache and brows clear the collar and kaftan at every head turn, like the beard.
    hair.d = np.maximum(hair.d, pose.collar_clearance(x, y, z, 0.004)).astype(np.float32)
    hair.d = np.maximum(hair.d, kaftan_clearance(x, y, z, 0.008)).astype(np.float32)
    if kaftan_solid is not None:
        clear_kaftan(hair, kaftan_solid, margin=0.005)
    # Fine vertical strands over beard, mustache, and brows.
    strands = 0.00032 * np.sin(x * 1900.0 + np.sin(z * 300.0) * 0.8 + np.sin(x * 260.0) * 2.0)
    hair.d = (hair.d - strands).astype(np.float32)
    obj = hair.mesh("Hair")
    mk.box_uv(obj)
    return obj, hair


MUSTACHE = [(0.003, -0.1218, 1.5592), (0.019, -0.1212, 1.5535), (0.034, -0.1145, 1.5425), (0.045, -0.1045, 1.5255),
            (0.0515, -0.0985, 1.5035), (0.0545, -0.0955, 1.4885), (0.0555, -0.094, 1.4755)]
MUSTACHE_RADII = [0.0108, 0.0135, 0.0126, 0.0106, 0.0088, 0.0074, 0.006]


def beard_edge(hair):
    """Points along the outer bottom edge of the squared beard, front arc only."""
    points = []
    radii = np.linspace(0.13, 0.03, 120)
    for angle in np.linspace(math.radians(-125), math.radians(-55), 20):
        outward = np.array([math.cos(angle), math.sin(angle), 0.0])
        for height in np.linspace(1.462, 1.53, 70):
            ray = np.stack([radii * outward[0], -0.03 + radii * outward[1], np.full_like(radii, height)], axis=1)
            inside = np.nonzero(hair.sample(ray) < 0)[0]
            if len(inside):
                points.append(ray[inside[0]] + outward * 0.0015 + np.array([0.0, 0.0, 0.002]))
                break
    return points


def build_eye(side):
    c = np.array(EYE[side])
    g = mk.lathe([(0.0, -1.0)] + [(math.sin(a), -math.cos(a)) for a in np.linspace(0.12, math.pi - 0.12, 22)]
                 + [(0.0, 1.0)], segments=32)
    g = g * EYE_RADIUS
    # Rotate the lathe's axis onto -Y (a rotation, not a mirror, so faces stay outward).
    g = np.stack([g[..., 0], -g[..., 2], g[..., 1]], axis=-1) + c
    obj = mk.object_from_grid("Eye." + side, g, closed_u=True)
    mesh = obj.data
    layer = mesh.uv_layers[0]
    co = mk.vertices(obj) - c
    vidx = np.empty(len(mesh.loops), dtype=np.int64)
    mesh.loops.foreach_get("vertex_index", vidx)
    p = co[vidx] / EYE_RADIUS
    lon = np.arctan2(p[:, 0], -p[:, 1])
    lat = np.arcsin(np.clip(p[:, 2], -1, 1))
    uv = np.stack([0.5 + lon / (2 * math.pi), 0.5 + lat / math.pi], axis=1)
    layer.data.foreach_set("uv", uv.astype(np.float32).reshape(-1))
    return obj
