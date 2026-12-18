"""Bare forearms and the hands that grip the staff.

Each hand is built in its grip frame (pose.hand_frame): fingers are capsule chains whose
joints land on a circle around the staff, so they wrap it without touching the wood, and the
thumb wraps the other way above the index finger. Palm, thenar pad, knuckles, and the forearm
from inside the cuff blend into one skin with smooth-min.
"""

import math

import numpy as np

import meshkit as mk
import pose
import sdf

FINGERS = [
    ("index", 0.0262, (0.044, 0.026, 0.022), 0.0098),
    ("middle", 0.0072, (0.047, 0.028, 0.023), 0.0103),
    ("ring", -0.0118, (0.044, 0.027, 0.022), 0.0097),
    ("little", -0.0295, (0.035, 0.021, 0.019), 0.0086),
]


def finger_chain(m0, lengths, radius_wrap, f, n, centre, direction=1):
    """Joint positions for a finger whose joints land on the wrap circle round the staff."""
    pts = [m0]
    p = m0
    for length in lengths:
        rel = p - centre
        fa = rel @ f
        na = rel @ n
        r0 = math.hypot(fa, na)
        th0 = math.atan2(na, fa)
        cosang = (r0 * r0 + radius_wrap * radius_wrap - length * length) / (2 * r0 * radius_wrap)
        th = th0 + direction * math.acos(max(-1.0, min(1.0, cosang)))
        axial = rel - f * fa - n * na
        p = centre + axial + f * (radius_wrap * math.cos(th)) + n * (radius_wrap * math.sin(th))
        pts.append(p)
    return pts


def build_arm(side):
    f, n, a = (pose.as_np(v) for v in pose.hand_frame(side))
    g = pose.as_np(pose.grip_centre(side))
    palm = pose.as_np(pose.palm_centre(side))
    s, e, w = (pose.as_np(v) for v in pose.arm_chain(side))
    pts = [g, palm, w, e + (w - e) * 0.35]
    lo = np.min(pts, axis=0) - 0.075
    hi = np.max(pts, axis=0) + 0.075
    vol = sdf.Volume(lo, hi, 0.0009)
    rot = np.stack([f, n, a], axis=1)
    E = sdf.Ellipsoid
    vol.union(E(palm + f * 0.004, (0.05, 0.0172, 0.0435), rot, power=2.6))
    vol.union(E(palm - f * 0.03 - n * 0.002, (0.03, 0.0165, 0.036), rot, power=2.2), 0.012)
    vol.union(E(palm - f * 0.012 + a * 0.024 + n * 0.006, (0.03, 0.0165, 0.02), rot), 0.01)
    knuckles = []
    for _, off, lengths, rad in FINGERS:
        m0 = palm + f * 0.046 - n * 0.003 + a * off
        joints = finger_chain(m0, lengths, pose.STAFF_RADIUS + rad + 0.0042, f, n, g)
        radii = [rad * 1.08, rad * 1.0, rad * 0.93, rad * 0.86]
        vol.union(sdf.Tube(joints, radii, squash=(a, 0.93), k=0.003), 0.006)
        vol.union(E(joints[0] - n * 0.004, (rad * 1.05, rad * 1.05, rad * 1.1), rot), 0.005)
        for j in joints[1:3]:
            vol.union(E(j - (j - g) / np.linalg.norm(j - g) * -0.001, (rad * 1.02,) * 3), 0.003)
        knuckles.append(joints[0])
    cmc = palm - f * 0.036 + a * 0.03 - n * 0.004
    tm0 = cmc + (f * 0.25 + a * 0.55 + n * 0.25) / np.linalg.norm(f * 0.25 + a * 0.55 + n * 0.25) * 0.04
    tj = finger_chain(tm0, (0.034, 0.03), pose.STAFF_RADIUS + 0.0108 + 0.004, f, n, g, direction=-1)
    vol.union(sdf.Tube([cmc, tm0] + tj, [0.0175, 0.0145, 0.0122, 0.011, 0.0096], k=0.004), 0.008)
    fa = (w - e) / np.linalg.norm(w - e)
    bend = a - fa * (a @ fa)
    bend /= np.linalg.norm(bend)
    flat_axis = np.cross(fa, bend)
    path = [e + (w - e) * 0.33, e + (w - e) * 0.6, w - fa * 0.012, w + f * 0.012]
    vol.union(sdf.Tube(path, [0.0435, 0.039, 0.0315, 0.029], squash=(flat_axis, 0.78), k=0.02), 0.014)
    # Forearm muscle belly toward the elbow side.
    vol.union(E(e + (w - e) * 0.42 + bend * 0.004, (0.045, 0.06, 0.038),
                sdf.rot_from(x=flat_axis, y=fa, z=bend)), 0.02)
    obj = vol.mesh("Arm." + side)
    mk.box_uv(obj)
    obj["knuckles"] = [list(map(float, k)) for k in knuckles]
    return obj
