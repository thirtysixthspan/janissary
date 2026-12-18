"""The uniform: kaftan (torso, sleeves, collar, skirt), sash, şalvar, and boots.

Garments are signed-distance solids turned into cloth shells with an onion operation, then
cut open at the collar, cuffs, front, hem, and back vent. Faces on the inner side of a shell
take the darker lining material, so any opening shows lining rather than a hole. Folds,
gathers, and seams are displacements of the solid before it becomes a shell.
"""

import math

import numpy as np

import meshkit as mk
import pose
import sdf

SHELL = 0.008

TORSO = np.array([
    # z, half-width, front depth, back depth, centre y
    (0.93, 0.172, 0.133, 0.13, 0.004),
    (1.00, 0.170, 0.134, 0.128, 0.004),
    (1.08, 0.173, 0.137, 0.125, 0.002),
    (1.16, 0.181, 0.139, 0.122, 0.0),
    (1.24, 0.19, 0.139, 0.122, 0.0),
    (1.32, 0.196, 0.131, 0.12, 0.0),
    (1.38, 0.197, 0.12, 0.116, 0.002),
    (1.42, 0.188, 0.108, 0.109, 0.004),
    (1.45, 0.168, 0.096, 0.101, 0.008),
    (1.475, 0.133, 0.086, 0.093, 0.012),
    (1.495, 0.094, 0.08, 0.086, 0.014),
    (1.52, 0.085, 0.077, 0.083, 0.016),
])

SKIRT = np.array([
    (1.07, 0.176, 0.139, 0.131, 0.004),
    (0.98, 0.181, 0.142, 0.135, 0.005),
    (0.90, 0.196, 0.152, 0.143, 0.008),
    (0.80, 0.216, 0.168, 0.156, 0.012),
    (0.70, 0.241, 0.188, 0.171, 0.015),
    (0.60, 0.266, 0.209, 0.19, 0.018),
    (0.50, 0.29, 0.232, 0.209, 0.02),
    (0.44, 0.298, 0.24, 0.215, 0.02),
])

HEM = 0.462
SKIRT_TOP = 1.07
SASH_Z = (0.995, 1.035, 1.075)


def profile_at(table, z):
    z = np.asarray(z, dtype=np.float32)
    order = np.argsort(table[:, 0])
    t = table[order]
    return [np.interp(z, t[:, 0], t[:, i]).astype(np.float32) for i in range(1, 5)]


def section_radius(table, z, theta, n=2.4):
    a, bf, bb, _ = profile_at(table, z)
    b = np.where(np.sin(theta) < 0, bf, bb)
    c = np.abs(np.cos(theta)) / a
    s = np.abs(np.sin(theta)) / b
    return 1.0 / np.maximum((c**n + s**n) ** (1.0 / n), 1e-6)


def radial(table, x, y, z):
    _, _, _, yc = profile_at(table, z)
    dy = y - yc
    r = np.sqrt(x * x + dy * dy)
    theta = np.arctan2(dy, x)
    return r - section_radius(table, z, theta), theta


def surface_point(table, theta, z, offset=0.0):
    """World point on a profile surface at angle `theta` (radians, -pi/2 is the front)."""
    r = float(section_radius(table, np.float32(z), np.float32(theta))) + offset
    yc = float(profile_at(table, z)[3])
    return np.array([r * math.cos(theta), yc + r * math.sin(theta), z])


def classify_lining(obj, field, inner_material_index=1):
    """Faces whose centre lies inside the garment's solid are its lining."""
    mesh = obj.data
    centres = np.empty(len(mesh.polygons) * 3)
    mesh.polygons.foreach_get("center", centres)
    inside = field(centres.reshape(-1, 3)) < 0.0
    mesh.polygons.foreach_set("material_index", np.where(inside, inner_material_index, 0).astype(np.int32))


def sleeve_path(side):
    s, e, w = (pose.as_np(v) for v in pose.arm_chain(side))
    inward = np.array([0.045 if side == "R" else -0.045, 0.0, -0.01])
    cuff = e + (w - e) * 0.47
    return [s + inward, s, e + (s - e) * 0.5, e, cuff], cuff, (w - e) / np.linalg.norm(w - e)


def _segment_frame(x, y, z, a, b):
    """Parameter along a→b, distance to the segment, and angle round it, over the grid."""
    ab = b - a
    length = float(np.linalg.norm(ab))
    axis = ab / length
    px, py, pz = x - a[0], y - a[1], z - a[2]
    along = px * axis[0] + py * axis[1] + pz * axis[2]
    t = np.clip(along / length, 0, 1)
    qx, qy, qz = px - axis[0] * t * length, py - axis[1] * t * length, pz - axis[2] * t * length
    ref = np.cross(axis, (0.0, 0.0, 1.0))
    ref = ref / np.linalg.norm(ref)
    ref2 = np.cross(axis, ref)
    phi = np.arctan2(qx * ref2[0] + qy * ref2[1] + qz * ref2[2], qx * ref[0] + qy * ref[1] + qz * ref[2])
    return along, np.sqrt(qx * qx + qy * qy + qz * qz), phi


def sleeve_folds(x, y, z, side):
    """Crescent folds inside the elbow, bunching above the cuff, and slack on the upper arm."""
    s, e, w = (pose.as_np(v) for v in pose.arm_chain(side))
    cuff = e + (w - e) * 0.47
    au, du, pu = _segment_frame(x, y, z, s, e)
    af, df, pf = _segment_frame(x, y, z, e, cuff)
    upper_len = float(np.linalg.norm(e - s))
    fore_len = float(np.linalg.norm(cuff - e))
    on_upper = mk.smoothstep(0.09, 0.065, du) * mk.smoothstep(-0.02, 0.06, au)
    on_fore = mk.smoothstep(0.085, 0.062, df) * mk.smoothstep(-0.03, 0.02, af)
    weight = np.maximum(on_upper * (du <= df), on_fore * (df < du)).astype(np.float32)
    inner = (s + cuff) / 2 - e
    inner = inner / np.linalg.norm(inner)
    near_elbow = np.exp(-((au - upper_len) / 0.05) ** 2) * on_upper + np.exp(-(af / 0.05) ** 2) * on_fore
    crescent = 0.0042 * np.sin(np.where(du <= df, au, upper_len + af) * 170 + 1.3) * near_elbow
    crescent = crescent * (0.35 + 0.65 * mk.smoothstep(-0.2, 0.6, np.cos(pf - math.atan2(inner[2], 0.1))))
    bunch = 0.0026 * np.sin(af * 190) * mk.smoothstep(fore_len - 0.09, fore_len - 0.02, af) * on_fore
    slack = 0.0018 * np.sin(pu * 4 + au * 22) * on_upper * mk.smoothstep(0.05, 0.12, au)
    return (crescent + bunch + slack).astype(np.float32) * weight, weight


def kaftan_upper():
    vol = sdf.Volume((-0.53, -0.34, 0.92), (0.37, 0.25, 1.6), 0.0024)
    x, y, z = vol.coords()
    d, theta = radial(TORSO, x, y, z)
    d = np.maximum(d, np.maximum(0.93 - z, z - 1.52))
    vol.d = d.astype(np.float32)
    collar = sdf.Func(lambda x, y, z: np.maximum(
        np.sqrt((x - pose.COLLAR_CENTRE[0]) ** 2 + (y - pose.COLLAR_CENTRE[1]) ** 2) - 0.0805,
        np.maximum(1.44 - z, z - pose.collar_top(np.arctan2(y - pose.COLLAR_CENTRE[1], x)))),
        (-0.1, -0.1, 1.43), (0.1, 0.12, 1.57))
    vol.union(collar, 0.012)
    cuffs = []
    arm_fold = np.zeros(vol.d.shape, dtype=np.float32)
    arm_weight = np.zeros(vol.d.shape, dtype=np.float32)
    for side in ("R", "L"):
        path, cuff, fa = sleeve_path(side)
        vol.union(sdf.Tube(path, [0.057, 0.058, 0.055, 0.051, 0.05], k=0.02), 0.05)
        cuffs.append((cuff, fa))
        fold, weight = sleeve_folds(x, y, z, side)
        arm_fold += fold
        arm_weight = np.maximum(arm_weight, weight)
    body = 1.0 - arm_weight
    front_side = mk.smoothstep(0.02, -0.04, y + 0.0 * x * z)
    drape = 0.0028 * np.sin(theta * 11 + z * 8) * mk.smoothstep(1.24, 1.1, z) * front_side
    waist = 0.0021 * np.sin(z * 260 + theta * 3) * mk.smoothstep(1.085, 1.105, z) * mk.smoothstep(1.17, 1.14, z)
    back = 0.0019 * np.sin(theta * 5 + z * 42) * mk.smoothstep(0.0, 0.05, y) * mk.smoothstep(1.18, 1.24, z) \
        * mk.smoothstep(1.43, 1.38, z)
    seam = -0.0022 * np.exp(-(x / 0.0025) ** 2) * (y > 0)
    front = -0.0026 * np.exp(-(x / 0.0022) ** 2) * (y < 0) * mk.smoothstep(1.49, 1.46, z)
    vol.d = (vol.d - (drape + waist + back + seam + front) * body - arm_fold).astype(np.float32)
    solid = vol.d.copy()
    vol.d = (np.abs(vol.d) - SHELL / 2).astype(np.float32)
    neck = sdf.Func(lambda x, y, z: np.maximum(
        np.sqrt((x - pose.COLLAR_CENTRE[0]) ** 2 + (y - pose.COLLAR_CENTRE[1]) ** 2) - (pose.COLLAR_INNER - 0.0005),
        1.455 - z), (-0.1, -0.1, 1.44), (0.1, 0.12, 1.6))
    vol.subtract(neck, 0.0)
    vol.subtract(sdf.Box((0.0, -0.09, 1.53), (0.0105, 0.03, 0.06)), 0.002)
    for cuff, fa in cuffs:
        plane = sdf.Func(lambda x, y, z, c=cuff, f=fa: -((x - c[0]) * f[0] + (y - c[1]) * f[1] + (z - c[2]) * f[2]),
                         cuff - 0.08, cuff + 0.08)
        vol.subtract(plane, 0.0)
    vol.subtract(sdf.Func(lambda x, y, z: z - 0.975 + 0 * x * y, (-0.6, -0.4, 0.9), (0.4, 0.3, 0.975)), 0.0)
    obj = vol.mesh("Kaftan")
    return obj, lambda points: vol.sample(points, solid)


def skirt_gap(z):
    return 0.075 * mk.smoothstep(0.965, 0.47, z).astype(np.float32)


def skirt_folds(theta, z):
    """Outward displacement of the skirt: soft vertical folds deepening toward the hem."""
    grow = mk.smoothstep(0.98, 0.46, z)
    folds = np.sin(theta * 9 + 0.6) * 0.6 + np.sin(theta * 14 + 2.1 + z * 6) * 0.3 + np.sin(theta * 5 - 1.3) * 0.4
    return (folds * (0.0025 + 0.0115 * grow)).astype(np.float32)


def _on_skirt(theta, z, lift=0.0):
    """A point riding on the folded skirt's outer surface, lifted the given distance off it."""
    out = SHELL / 2 + float(skirt_folds(np.float32(theta), np.float32(z))) + lift
    return surface_point(SKIRT, theta, z, offset=out)


def kaftan_skirt():
    vol = sdf.Volume((-0.37, -0.32, 0.43), (0.37, 0.33, 1.08), 0.0024)
    x, y, z = vol.coords()
    d, theta = radial(SKIRT, x, y, z)
    disp = skirt_folds(theta, z)
    seam = -0.0022 * np.exp(-(x / 0.0025) ** 2) * (y > 0)
    vol.d = (d - disp - seam).astype(np.float32)
    hem = HEM + 0.006 * np.sin(theta * 3 + 1.0) + 0.004 * np.sin(theta * 7)
    vol.d = np.maximum(vol.d, np.maximum(hem - z, z - SKIRT_TOP)).astype(np.float32)
    solid = vol.d.copy()
    vol.d = (np.abs(vol.d) - SHELL / 2).astype(np.float32)
    gap = skirt_gap(z)
    front_cut = np.maximum(np.abs(x) - gap / 2, y - (-0.05))
    vent = 0.007 * mk.smoothstep(0.79, 0.74, z).astype(np.float32)
    back_cut = np.maximum(np.abs(x) - vent, 0.05 - y)
    back_cut = np.maximum(back_cut, z - 0.79)
    vol.d = np.maximum(vol.d, -front_cut).astype(np.float32)
    vol.d = np.maximum(vol.d, -back_cut).astype(np.float32)
    obj = vol.mesh("Skirt")
    return obj, lambda points: vol.sample(points, solid)


def hem_trim():
    """Contrasting trim along the hem and up both front edges of the skirt."""
    pts = []
    gap0 = float(skirt_gap(np.float32(HEM)))
    r_front = float(section_radius(SKIRT, np.float32(HEM), np.float32(-math.pi / 2)))
    half = math.asin(min(gap0 / 2 / r_front, 0.99))
    start = -math.pi / 2 + half
    end = 3 * math.pi / 2 - half
    for th in np.linspace(start, end, 160):
        z = HEM + 0.006 * math.sin(th * 3 + 1.0) + 0.004 * math.sin(th * 7) + 0.004
        pts.append(_on_skirt(th, z, -0.002))
    trims = []
    for side in (-1, 1):
        edge = []
        for z in np.linspace(HEM + 0.004, 0.95, 40):
            g = float(skirt_gap(np.float32(z)))
            r = float(section_radius(SKIRT, np.float32(z), np.float32(-math.pi / 2)))
            th = -math.pi / 2 + side * math.asin(min(g / 2 / r + 0.004 / r, 0.99))
            edge.append(_on_skirt(th, z, -0.002))
        trims.append(edge)
    return pts, trims


def build_kaftan():
    upper, upper_field = kaftan_upper()
    skirt, skirt_field = kaftan_skirt()
    pts, edges = hem_trim()
    vol = sdf.Volume((-0.37, -0.32, 0.43), (0.37, 0.33, 0.98), 0.0016)
    vol.union(sdf.Tube(pts, 0.0072))
    for e in edges:
        vol.union(sdf.Tube(e, 0.006))
    trim = vol.mesh("Trim")
    return (upper, upper_field), (skirt, skirt_field), trim


def build_sash():
    vol = sdf.Volume((-0.235, -0.24, 0.94), (0.235, 0.2, 1.125), 0.0016)
    x, y, z = vol.coords()
    d_all = None
    for i, zc in enumerate(SASH_Z):
        dtorso, theta = radial(SKIRT if zc < 1.0 else TORSO, x, y, np.full_like(z, zc))
        tilt = 0.012 * np.cos(theta + 0.9 * i) * (1 if i % 2 else -1)
        dz = z - (zc + tilt)
        thick = 0.006
        dr = dtorso - (0.011 + 0.0065 * i)
        pleat = 0.0016 * np.sin(dz * 160 + theta * 2 + i) + 0.0013 * np.sin(theta * 7 + i * 2) * np.cos(dz * 90)
        dr = dr - pleat
        qx = np.abs(dr) - thick
        qz = np.abs(dz) - 0.024
        band = np.sqrt(np.maximum(qx, 0) ** 2 + np.maximum(qz, 0) ** 2) + np.minimum(np.maximum(qx, qz), 0) - 0.004
        d_all = band if d_all is None else sdf.smin(d_all, band, 0.003)
    vol.d = d_all.astype(np.float32)
    E = sdf.Ellipsoid
    knot_hi = np.array([0.022, -0.168, 1.03])
    knot_lo = np.array([0.016, -0.172, 0.984])
    vol.union(E(knot_hi, (0.034, 0.022, 0.026), sdf.rot_from(x=(1, 0.1, 0.25), z=(0, 0.2, 1))), 0.01)
    vol.union(E(knot_hi + (0.012, -0.006, 0.006), (0.02, 0.016, 0.017), sdf.rot_from(x=(1, 0, -0.6), z=(0, 0, 1))), 0.006)
    vol.union(E(knot_hi + (-0.016, -0.004, -0.004), (0.018, 0.015, 0.018), sdf.rot_from(x=(1, 0, 0.7), z=(0, 0, 1))), 0.006)
    vol.union(E(knot_lo, (0.03, 0.021, 0.024), sdf.rot_from(x=(1, -0.1, -0.2), z=(0, 0.2, 1))), 0.01)
    vol.union(E(knot_lo + (-0.012, -0.007, -0.004), (0.017, 0.015, 0.016)), 0.006)
    # Twisted loops either side of each knot, so they read as tied cloth.
    for centre, lean in ((knot_hi, 0.35), (knot_lo, -0.3)):
        for side in (-1, 1):
            ring = []
            for t in np.linspace(0.0, 2 * math.pi, 28):
                ring.append(centre + np.array([side * (0.022 + 0.015 * math.cos(t)), -0.006 - 0.004 * math.sin(t),
                                                0.013 * math.sin(t) + lean * side * 0.012 * math.cos(t)]))
            vol.union(sdf.Tube(ring, 0.0068, squash=((0, 1, 0), 0.55)), 0.005)
    wraps = vol.mesh("Sash")
    return wraps, knot_lo


def sash_tails(knot_lo):
    vol = sdf.Volume((-0.12, -0.29, 0.5), (0.14, -0.12, 1.0), 0.0016)
    x, y, z = vol.coords()
    d_all = None
    for i, (dx, width0, width1, bottom, swing) in enumerate(((-0.012, 0.062, 0.078, 0.555, -0.012),
                                                              (0.03, 0.056, 0.07, 0.6, 0.028))):
        t = np.clip((knot_lo[2] - z) / (knot_lo[2] - bottom), 0, 1)
        xc = knot_lo[0] + dx + swing * t * t
        _, bf, _, yc = profile_at(SKIRT, np.clip(z, 0.44, 1.07))
        yc_t = yc - bf - 0.022 - 0.006 * i - 0.004 * np.sin(t * 3.0)
        width = width0 + (width1 - width0) * t
        wave = 0.0055 * np.sin((x - xc) * 95 + i * 1.3) * (0.4 + t) + 0.002 * np.sin((x - xc) * 210 + z * 20)
        dy = np.abs(y - yc_t - wave) - 0.0032
        dxw = np.abs(x - xc) - width / 2
        ragged = bottom + 0.004 * np.sin(x * 260 + i) + 0.003 * np.sin(x * 610)
        dzb = np.maximum(ragged - z, z - knot_lo[2] + 0.004)
        tail = np.maximum(np.maximum(dy, dxw), dzb)
        d_all = tail if d_all is None else np.minimum(d_all, tail)
    vol.d = d_all.astype(np.float32)
    vol.union(sdf.Ellipsoid(knot_lo + (0.008, -0.012, -0.02), (0.028, 0.014, 0.02)), 0.012)
    return vol.mesh("SashTails")


def leg_path(side):
    s = -1 if side == "R" else 1
    return [(0.094 * s, 0.0, 0.97), (0.112 * s, -0.008, 0.74), (0.132 * s, -0.012, 0.53),
            (0.138 * s, -0.004, 0.455), (0.141 * s, 0.008, 0.418), (0.143 * s, 0.018, 0.4),
            (0.145 * s, 0.026, 0.37)]


def build_salvar():
    vol = sdf.Volume((-0.29, -0.175, 0.32), (0.29, 0.165, 0.99), 0.002)
    radii = [0.075, 0.098, 0.122, 0.118, 0.1, 0.09, 0.058]
    legs = [sdf.Tube(leg_path(side), radii, k=0.03) for side in ("R", "L")]
    vol.union(legs[0])
    vol.union(legs[1], 0.05)
    x, y, z = vol.coords()
    cx = np.where(x < 0, -1.0, 1.0) * (0.094 + (0.97 - np.clip(z, 0.33, 0.97)) * 0.08)
    theta = np.arctan2(y, x - cx)
    gathers = 0.0045 * np.sin(z * 155 + theta * 2) * mk.smoothstep(0.62, 0.45, z) * mk.smoothstep(0.4, 0.44, z)
    folds = (0.004 * np.sin(theta * 5 + z * 9) + 0.0025 * np.sin(theta * 11 - z * 14)) * mk.smoothstep(0.95, 0.6, z)
    vol.d = (vol.d - gathers - folds).astype(np.float32)
    return vol.mesh("Salvar")


def _foot_frame(side):
    ankle = pose.as_np(pose.ANKLE[side])
    yaw = pose.FOOT_YAW[side]
    rot = np.array([[math.cos(yaw), -math.sin(yaw), 0], [math.sin(yaw), math.cos(yaw), 0], [0, 0, 1]])
    return ankle, rot


def _local_fn(side, fn):
    ankle, rot = _foot_frame(side)

    def wrapped(x, y, z):
        dx, dy = x - ankle[0], y - ankle[1]
        lx = dx * rot[0, 0] + dy * rot[1, 0]
        ly = dx * rot[0, 1] + dy * rot[1, 1]
        return fn(lx, ly, z)

    return wrapped


def _sole_outline(lx, ly):
    heel = np.sqrt((lx / 0.047) ** 2 + ((ly - 0.042) / 0.05) ** 2) - 1
    fore = np.sqrt((lx / 0.054) ** 2 + ((ly + 0.075) / 0.118) ** 2) - 1
    toe = np.sqrt((lx / 0.046) ** 2 + ((ly + 0.168) / 0.052) ** 2) - 1
    return sdf.smin(sdf.smin(heel * 0.047, fore * 0.054, 0.03), toe * 0.046, 0.02)


def boot_field(lx, ly, z):
    def tube_d(lx, ly, z):
        r = np.interp(z, [0.07, 0.11, 0.2, 0.3, 0.38, 0.425], [0.057, 0.056, 0.061, 0.064, 0.067, 0.071])
        cy = np.interp(z, [0.07, 0.2, 0.42], [0.012, 0.0, -0.004])
        shaft = np.sqrt(lx * lx + (ly - cy) ** 2 * 1.05) - r
        return np.maximum(shaft, np.maximum(0.06 - z, z - 0.425))

    def ell(c, r):
        return (np.sqrt(((lx - c[0]) / r[0]) ** 2 + ((ly - c[1]) / r[1]) ** 2 + ((z - c[2]) / r[2]) ** 2) - 1) * min(r)

    d = tube_d(lx, ly, z)
    d = sdf.smin(d, ell((0, 0.04, 0.065), (0.045, 0.046, 0.056)), 0.02)
    d = sdf.smin(d, ell((0, -0.07, 0.052), (0.051, 0.105, 0.043)), 0.03)
    d = sdf.smin(d, ell((0, -0.16, 0.043), (0.045, 0.058, 0.031)), 0.025)
    floor = 0.02 + 0.014 * mk.smoothstep(-0.01, 0.02, ly)
    d = sdf.smax(d, floor - z, 0.004)
    crease = 0.0014 * np.maximum(np.sin(z * 380), 0) * mk.smoothstep(0.07, 0.1, z) * mk.smoothstep(0.17, 0.13, z) \
        * mk.smoothstep(0.0, -0.03, ly)
    return d + crease


def build_boot(side):
    ankle, _ = _foot_frame(side)
    lo = ankle + (-0.12, -0.27, -0.1)
    hi = ankle + (0.12, 0.15, 0.34)
    lo[2], hi[2] = 0.0, 0.435
    fn = _local_fn(side, boot_field)
    vol = sdf.Volume(lo, hi, 0.0015)
    vol.union(sdf.Func(fn, lo, hi))
    boot = vol.mesh("Boot." + side)
    cap = sdf.Volume(lo, hi, 0.0013)
    cap.union(sdf.Func(_local_fn(side, lambda lx, ly, z: np.maximum(boot_field(lx, ly, z) - 0.0014, ly + 0.128)), lo, hi))
    toe = cap.mesh("ToeCap." + side)
    sole = sdf.Volume(lo, hi, 0.0013)

    def sole_fn(lx, ly, z):
        outline = _sole_outline(lx, ly) - 0.003
        top = 0.022 + 0.014 * mk.smoothstep(-0.005, 0.015, ly)
        return np.maximum(outline, np.maximum(-z, z - top))

    sole.union(sdf.Func(_local_fn(side, sole_fn), lo, hi))
    sole_obj = sole.mesh("Sole." + side)
    iron = sdf.Volume(lo, hi, 0.0008)
    _, rot = _foot_frame(side)
    for t in np.linspace(0, 2 * math.pi, 34, endpoint=False):
        lx, ly = _outline_point(t)
        p = ankle + rot @ np.array([lx, ly, 0.0])
        p[2] = 0.0075
        iron.union(sdf.Ellipsoid(p, (0.0034, 0.0034, 0.0032)))
    for zc in (0.165, 0.215, 0.265):
        for ang in (-62, 62):
            a = math.radians(ang - 90)
            r = float(np.interp(zc, [0.11, 0.2, 0.3], [0.056, 0.061, 0.064]))
            local = np.array([r * math.cos(a), r * math.sin(a), zc])
            p = ankle + rot @ np.array([local[0], local[1], 0.0])
            p[2] = zc
            normal = rot @ np.array([math.cos(a), math.sin(a), 0.0])
            iron.union(sdf.Ellipsoid(p + normal * 0.0012, (0.0058, 0.0058, 0.0058)))
    studs = iron.mesh("Iron." + side)
    return boot, toe, sole_obj, studs


def _outline_point(t):
    best = None
    for r in np.linspace(0.02, 0.2, 400):
        lx, ly = r * math.cos(t) * 0.5, r * math.sin(t) - 0.06
        if _sole_outline(np.array(lx), np.array(ly)) - 0.003 > 0:
            best = (lx, ly)
            break
    return best if best else (0.0, -0.06)
