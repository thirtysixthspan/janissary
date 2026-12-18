"""Proportions and the planted rest pose, in Blender world space.

Z is up, the figure faces -Y, and his right is -X. Heights follow an adult 1.74 m figure
whose head is one-seventh of the sole-to-crown height. The staff stands vertical in front of
his right chest; both hands grip it, the right at chest height and the left, its forearm
crossing the body, at the bottom of the ribs.
"""

import math

import numpy as np
from mathutils import Matrix, Vector

CROWN = 1.745
CHIN = 1.495
HEAD_CENTRE = Vector((0.0, -0.005, 1.625))
NECK_BASE = Vector((0.0, 0.015, 1.47))

SHOULDER = {"R": Vector((-0.19, -0.005, 1.415)), "L": Vector((0.19, -0.03, 1.41))}
UPPER_ARM = 0.315
FOREARM = 0.268

STAFF_X = -0.152
STAFF_Y = -0.257
STAFF_RADIUS = 0.0185
STAFF_TOP = 2.42
FINIAL_BASE = 2.30

GRIP_Z = {"R": 1.29, "L": 1.123}
HAND_FORWARD = {
    "R": Vector((0.6, -0.8, 0.0)).normalized(),
    "L": Vector((-0.947, -0.322, 0.0)).normalized(),
}
FOREARM_RISE = {"R": math.radians(25.0), "L": math.radians(-2.0)}
ELBOW_POLE = {"R": Vector((-1.0, 0.35, -0.4)), "L": Vector((0.6, -0.5, -0.5))}

BANNER_HOIST_TOP = 2.285
BANNER_HOIST_BOTTOM = 1.545
BANNER_WIDTH = 0.78
BANNER_FRINGE = 0.045

NECK_AXIS = (0.0, 0.012)
COLLAR_CENTRE = (0.0, 0.016)
COLLAR_OUTER = 0.084
COLLAR_INNER = 0.077
BEARD_BOTTOM = 1.468


def collar_top(phi):
    """Height of the standing collar's top edge: low at the front, high at the back."""
    return 1.502 + 0.052 * (1.0 + np.sin(phi)) * 0.5


def collar_clearance(x, y, z, margin):
    """Positive inside the space the collar occupies (plus `margin`), at any head turn."""
    dx = x - COLLAR_CENTRE[0]
    dy = y - COLLAR_CENTRE[1]
    r = np.sqrt(dx * dx + dy * dy)
    phi = np.arctan2(dy, dx)
    return np.minimum(COLLAR_OUTER + margin - r, collar_top(phi) + margin - z)


ANKLE = {"R": Vector((-0.145, 0.03, 0.095)), "L": Vector((0.145, 0.03, 0.095))}
KNEE = {"R": Vector((-0.13, -0.005, 0.48)), "L": Vector((0.13, -0.005, 0.48))}
HIP = {"R": Vector((-0.095, 0.0, 0.88)), "L": Vector((0.095, 0.0, 0.88))}
FOOT_YAW = {"R": math.radians(-12.0), "L": math.radians(12.0)}


def staff_point(z):
    return Vector((STAFF_X, STAFF_Y, z))


def hand_frame(side):
    """Grip frame: F points from wrist to knuckles, N is the palm normal toward the staff,
    A runs up the staff (index finger above the little finger, thumb on top)."""
    f = HAND_FORWARD[side]
    a = Vector((0.0, 0.0, 1.0))
    if side == "R":
        n = a.cross(f).normalized()
    else:
        n = f.cross(a).normalized()
    return f, n, a


def grip_centre(side):
    return staff_point(GRIP_Z[side])


def palm_centre(side):
    f, n, _ = hand_frame(side)
    return grip_centre(side) - n * 0.036 - f * 0.018


def wrist(side):
    f, _, _ = hand_frame(side)
    return palm_centre(side) - f * 0.056


def forearm_direction(side):
    f, _, a = hand_frame(side)
    rise = FOREARM_RISE[side]
    return (f * math.cos(rise) + a * math.sin(rise)).normalized()


def elbow(side, shoulder=None, wrist_point=None):
    """Two-bone solve: the elbow between shoulder and wrist, bent toward the pole."""
    s = SHOULDER[side] if shoulder is None else shoulder
    w = wrist(side) if wrist_point is None else wrist_point
    d = w - s
    dist = min(d.length, UPPER_ARM + FOREARM - 1e-4)
    axis = d.normalized()
    a = (UPPER_ARM**2 - FOREARM**2 + dist**2) / (2 * dist)
    h = math.sqrt(max(UPPER_ARM**2 - a * a, 0.0))
    pole = ELBOW_POLE[side].normalized()
    perp = (pole - axis * pole.dot(axis)).normalized()
    return s + axis * a + perp * h


def arm_chain(side):
    s = SHOULDER[side]
    w = wrist(side)
    e = elbow(side)
    return s, e, w


def as_np(v):
    return np.array([v[0], v[1], v[2]], dtype=np.float64)


def basis_matrix(x, y, z, origin):
    m = Matrix((x, y, z)).transposed().to_4x4()
    m.translation = origin
    return m
