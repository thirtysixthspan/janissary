"""The börk, its gold braid band, the brass kaşıklık, and the faded red plume.

The börk is a tall white felt cap whose crown folds over and hangs down the back. Its standing
part is a radial profile with panel seams pressed in; the fold is a chain of flattened
capsules. The kaşıklık is a turned brass sheath with bands, a finial cup, and a dent, set on
the front of the cap. The plume is a fan of tapered feather vanes rising from the cup.
"""

import math

import numpy as np

import meshkit as mk
import sdf

CAP_CENTRE_Y = 0.012
FRONT_TILT = 0.10


def brim_z(theta):
    """Brim height round the head: above the brows at the front, over the nape at the back."""
    return 1.66 - 0.019 * np.sin(theta) + 0.004 * np.cos(2 * theta)


def cap_radius(z, theta):
    a = 0.0875 + 0.0115 * mk.smoothstep(1.66, 1.93, z)
    b = 0.1095 + 0.0075 * mk.smoothstep(1.66, 1.93, z)
    c = np.abs(np.cos(theta)) / a
    s = np.abs(np.sin(theta)) / b
    return 1.0 / (c ** 2.3 + s ** 2.3) ** (1 / 2.3)


def cap_centre_y(z):
    return CAP_CENTRE_Y + 0.07 * np.maximum(z - 1.66, 0) ** 1.4


def build_bork():
    vol = sdf.Volume((-0.12, -0.13, 1.6), (0.12, 0.25, 2.05), 0.0016)
    x, y, z = vol.coords()
    dy = y - cap_centre_y(z)
    r = np.sqrt(x * x + dy * dy)
    theta = np.arctan2(dy, x)
    d = r - cap_radius(z, theta)
    top = 1.93 - 0.02 * np.clip(dy / 0.1, -1, 1)
    d = np.maximum(d, brim_z(theta) - z)
    d = sdf.smax(d, z - top, 0.025)
    seams = np.zeros_like(d)
    for k in range(8):
        ang = -math.pi / 2 + k * math.pi / 4 + math.pi / 8
        diff = np.angle(np.exp(1j * (theta - ang)))
        seams = seams + np.exp(-(diff / 0.022) ** 2)
    sag = 0.002 * np.sin(theta * 8 + math.pi / 2) * mk.smoothstep(1.7, 1.95, z)
    crown = mk.smoothstep(1.9, 1.84, z)
    d = d + (0.0016 * seams * mk.smoothstep(1.665, 1.69, z) - sag) * crown
    vol.d = d.astype(np.float32)
    # Folded crown: flattened capsules arching over the top and hanging down the back.
    spine = [(0.0, 0.0, 1.9), (0.0, 0.035, 1.948), (0.0, 0.088, 1.962), (0.0, 0.132, 1.935),
             (0.0, 0.152, 1.875), (0.0, 0.158, 1.8), (0.0, 0.158, 1.725), (0.0, 0.154, 1.665)]
    widths = [0.097, 0.1, 0.1, 0.098, 0.094, 0.09, 0.086, 0.082]
    count = 48
    spine = mk.catmull(spine, count)
    widths = np.interp(np.linspace(0, 1, count), np.linspace(0, 1, 8), widths)
    for i in range(len(spine) - 1):
        t = spine[i + 1] - spine[i]
        t = t / np.linalg.norm(t)
        normal = np.cross(t, (1.0, 0.0, 0.0))
        flat = 0.3 if i > 7 else 0.3 + 0.5 * (7 - i) / 7
        cone = sdf.RoundCone(spine[i], spine[i + 1], widths[i], widths[i + 1], squash=(normal, flat))
        vol.union(cone, 0.03 if i < 12 else 0.012)
    folds = 0.0022 * np.sin(x * 140 + z * 30) * mk.smoothstep(1.9, 1.96, z + 0.0 * y)
    vol.d = (vol.d - folds).astype(np.float32)
    bork = vol.mesh("Bork")
    band = sdf.Volume((-0.115, -0.125, 1.63), (0.115, 0.14, 1.7), 0.0011)
    bx, by, bz = band.coords()
    bdy = by - cap_centre_y(bz)
    br = np.sqrt(bx * bx + bdy * bdy)
    bt = np.arctan2(bdy, bx)
    radial = np.abs(br - cap_radius(bz, bt) - 0.0026) - 0.0028
    vertical = np.abs(bz - brim_z(bt) - 0.0115) - 0.0112
    braid = 0.0008 * np.sin((bt * 0.1 * 1000) * 0.6 + bz * 900) * np.sin(bt * 60)
    band.d = (np.maximum(radial, vertical) - braid).astype(np.float32)
    return bork, band.mesh("Braid")


KASIK = [
    (0.0, 0.004), (0.004, 0.0105), (0.011, 0.0165), (0.02, 0.0185), (0.024, 0.0198), (0.028, 0.0185),
    (0.032, 0.0165), (0.062, 0.0172), (0.088, 0.0182), (0.092, 0.0205), (0.098, 0.0205), (0.102, 0.018),
    (0.14, 0.0188), (0.148, 0.0212), (0.155, 0.0212), (0.16, 0.019), (0.188, 0.0198), (0.196, 0.0232),
    (0.204, 0.0232), (0.209, 0.0192), (0.215, 0.0155), (0.221, 0.0162), (0.228, 0.0205), (0.234, 0.0215),
    (0.238, 0.0185), (0.239, 0.0),
]


def kasiklik_axis():
    base = np.array([0.0, -0.1125, 1.664])
    top = np.array([0.0, -0.1095, 1.902])
    return base, top


def build_kasiklik():
    base, top = kasiklik_axis()
    axis = (top - base) / np.linalg.norm(top - base)
    length = np.linalg.norm(top - base)
    prof = np.array(KASIK)
    prof[:, 0] *= length / prof[-1, 0]
    grid = mk.lathe([(r, h) for h, r in prof], segments=40, start=-math.pi / 2)
    rot = sdf.rot_from(x=(1, 0, 0), z=axis)
    pts = grid @ rot.T + base
    # The dent: pressed in on the front-left, a third of the way up.
    dent_c = base + axis * (length * 0.42) + rot @ np.array([0.012, -0.015, 0.0])
    dist = np.linalg.norm(pts - dent_c, axis=-1)
    inward = (base + axis * ((pts - base) @ axis)[..., None]) - pts
    inward /= np.maximum(np.linalg.norm(inward, axis=-1, keepdims=True), 1e-6)
    pts = pts + inward * (0.0032 * np.exp(-(dist / 0.0075) ** 2))[..., None]
    obj = mk.object_from_grid("Kasiklik", pts, closed_u=True)
    mk.add_subdivision(obj, 1)
    return obj, top


def build_plume(top):
    """Feather vanes fanning up from the kaşıklık cup and arching back over the crown."""
    rng = np.random.default_rng(5)
    verts, faces, uvs = [], [], []
    count = 20
    for i in range(count):
        fan = (i / (count - 1) - 0.5)
        yaw = fan * 1.3 + rng.normal(0, 0.08)
        length = 0.19 + 0.06 * (1 - abs(fan) * 1.5) + rng.normal(0, 0.01)
        width = 0.066 - 0.018 * abs(fan)
        lean = 0.75 + 0.45 * rng.random()
        root = top + np.array([0.0, -0.002, -0.006]) + np.array([fan * 0.01, 0.0, 0.0])
        rows = 20
        centre = root.copy()
        step = length / (rows - 1)
        for j in range(rows):
            t = j / (rows - 1)
            if j:
                ang = lean * mk.smoothstep(0.25, 1.0, t) + 0.04
                direction = np.array([math.sin(yaw) * 0.32, math.sin(ang), math.cos(ang)])
                centre = centre + direction / np.linalg.norm(direction) * step
            side = np.array([math.cos(yaw), -math.sin(yaw) * 0.3, 0.0])
            side /= np.linalg.norm(side)
            w = width * (0.3 + 0.7 * math.sin(min(t * 1.4, 1.0) * math.pi * 0.5)) * (1 - 0.4 * t)
            twist = 0.3 * t * (1 if i % 2 else -1)
            sidev = side * math.cos(twist) + np.array([0.0, 1.0, 0.0]) * math.sin(twist)
            base_index = len(verts)
            verts.append(centre - sidev * w / 2)
            verts.append(centre + sidev * w / 2)
            uvs.append((0.0, t))
            uvs.append((1.0, t))
            if j > 0:
                a = base_index - 2
                faces.append((a, a + 1, base_index + 1, base_index))
    loop_uvs = []
    for f in faces:
        for vi in f:
            loop_uvs.append(uvs[vi])
    obj = mk.object_from_faces("Plume", np.array(verts), faces, np.array(loop_uvs))
    return obj
