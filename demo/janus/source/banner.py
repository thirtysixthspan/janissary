"""The sanjak's breeze, shared by the build (rest shape) and the page (every frame).

The cloth is a grid in cloth coordinates: s runs from the hoist out to the fly and v up the
hoist. Each row keeps its surface length exactly: the out-of-plane ripple profile is turned
into segment angles and integrated along s, so ripples shorten the row's reach rather than
stretching it. Rows droop in the cloth plane by a chord angle that swells over 10 seconds.
Every period divides 20 seconds, so the whole motion loops with the turntable.

The page's banner module implements the same formulas from the parameters exported in the
banner node's extras; keep the two in step.
"""

import math

import numpy as np

import pose

PARAMS = {
    "width": pose.BANNER_WIDTH,
    "height": round(pose.BANNER_HOIST_TOP - pose.BANNER_HOIST_BOTTOM, 4),
    "fringe": pose.BANNER_FRINGE,
    "hoistOffset": 0.024,
    "columns": 56,
    "rows": 44,
    "period": 20.0,
    "droopRest": 60.0,
    "droopMid": 57.5,
    "droopSwing": 7.5,
    "swellPeriod": 10.0,
    "droopCurve": 0.25,
    "rippleAmp": 0.05,
    "rippleLength": 0.42,
    "ripplePeriod": 2.5,
    "rippleSlant": 1.4,
    "smallAmp": 0.014,
    "smallLength": 0.19,
    "smallPeriod": 1.25,
    "smallSlant": -0.9,
    "drapeAmp": 0.016,
    "envelopePower": 1.6,
}


def swell_phase():
    p = PARAMS
    return math.asin((p["droopMid"] - p["droopRest"]) / p["droopSwing"])


def droop(t):
    p = PARAMS
    return math.radians(p["droopMid"] - p["droopSwing"] * math.sin(2 * math.pi * t / p["swellPeriod"] + swell_phase()))


def target_offset(s, v, t):
    """Out-of-plane displacement the row is bent toward, before length preservation."""
    p = PARAMS
    env = np.clip(s / p["width"], 0, 1) ** p["envelopePower"]
    gust = 1.0 + 0.2 * math.sin(2 * math.pi * t / p["swellPeriod"] + swell_phase())
    k1 = 2 * math.pi / p["rippleLength"]
    w1 = 2 * math.pi / p["ripplePeriod"]
    q1 = 2 * math.pi / p["rippleSlant"]
    k2 = 2 * math.pi / p["smallLength"]
    w2 = 2 * math.pi / p["smallPeriod"]
    q2 = 2 * math.pi / p["smallSlant"]
    ripple = p["rippleAmp"] * np.sin(k1 * s - w1 * t + q1 * v)
    small = p["smallAmp"] * np.sin(k2 * s - w2 * t + q2 * v + 1.3)
    drape = p["drapeAmp"] * np.sin(2 * math.pi * (0.9 * s + 1.2 * v) / 0.9 + 0.5)
    return env * (gust * (ripple + small) + drape)


def cloth_coords():
    p = PARAMS
    s = np.linspace(0.0, p["width"] + p["fringe"], p["columns"] + 1)
    v = np.linspace(-p["fringe"], p["height"], p["rows"] + 1)
    return s, v


def shape(t):
    """Rest-frame positions (rows, columns, 3) as (outward, up, normal) in metres."""
    p = PARAMS
    s, v = cloth_coords()
    ds = s[1] - s[0]
    theta = droop(t)
    out = np.zeros((len(v), len(s), 3))
    for i, vv in enumerate(v):
        z = target_offset(s, vv, t)
        x, y, n = p["hoistOffset"], vv, 0.0
        out[i, 0] = (x, y, n)
        for j in range(len(s) - 1):
            dz = z[j + 1] - z[j]
            alpha = math.atan2(dz, ds)
            smid = (s[j] + s[j + 1]) * 0.5
            phi = theta + p["droopCurve"] * (smid / p["width"] - 0.5)
            step = ds * math.cos(alpha)
            x += step * math.cos(phi)
            y -= step * math.sin(phi)
            n += ds * math.sin(alpha)
            out[i, j + 1] = (x, y, n)
    return out


def sweep_bounds(samples=80):
    """Largest outward reach and lowest point over one period, for framing and checks."""
    reach, low, depth = 0.0, 1e9, 0.0
    for t in np.linspace(0, PARAMS["period"], samples, endpoint=False):
        pts = shape(t)
        reach = max(reach, float(pts[..., 0].max()))
        low = min(low, float(pts[..., 1].min()))
        depth = max(depth, float(np.abs(pts[..., 2]).max()))
    return reach, low, depth
