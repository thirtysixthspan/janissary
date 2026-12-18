"""Per-vertex feature masks written beside the baked occlusion.

The colour attribute's red channel is occlusion. On skin, green marks pale scar tissue and
blue marks darker skin: the powder burn climbing the left forearm, and stubble on the shaved
scalp and nape. A channel at 1 means no feature. The page's material patch reads them.
"""

import numpy as np

import meshkit as mk
import pose


def _noise(p, seed, scale):
    rng = np.random.default_rng(seed)
    out = np.zeros(len(p))
    for _ in range(6):
        k = rng.normal(size=3)
        k = k / np.linalg.norm(k) * scale * (0.6 + rng.random())
        out += np.sin(p @ k + rng.random() * 6.283)
    return out / 6


def _write(obj, green=None, blue=None):
    mesh = obj.data
    attr = mesh.color_attributes.get("Occlusion")
    if attr is None:
        return
    n = len(mesh.vertices)
    rgba = np.empty(n * 4, dtype=np.float32)
    attr.data.foreach_get("color", rgba)
    rgba = rgba.reshape(n, 4)
    if green is not None:
        rgba[:, 1] = np.clip(1 - green, 0, 1)
    if blue is not None:
        rgba[:, 2] = np.clip(1 - blue, 0, 1)
    attr.data.foreach_set("color", rgba.reshape(-1))


def scars(co, knuckles):
    out = np.zeros(len(co))
    for i, k in enumerate(knuckles):
        k = np.asarray(k)
        d = np.linalg.norm(co - k, axis=1)
        line = np.abs(_noise(co, 40 + i, 900.0)) < 0.12
        out = np.maximum(out, line * mk.smoothstep(0.016, 0.006, d) * 0.85)
        out = np.maximum(out, mk.smoothstep(0.009, 0.002, d) * 0.35)
    return out


def burn(co, side):
    s, e, w = (pose.as_np(v) for v in pose.arm_chain(side))
    fa = (w - e) / np.linalg.norm(w - e)
    t = ((co - e) @ fa) / np.linalg.norm(w - e)
    up = np.array([0.0, 0.0, 1.0])
    centre_line = e + np.clip(t, 0, 1)[:, None] * (w - e)
    radial = co - centre_line
    radial /= np.maximum(np.linalg.norm(radial, axis=1, keepdims=True), 1e-6)
    facing = radial @ (0.6 * up - 0.8 * np.array([0.0, 1.0, 0.0]))
    patch = mk.smoothstep(0.92, 0.75, t) * mk.smoothstep(0.38, 0.5, t) * mk.smoothstep(-0.35, 0.2, facing)
    edge = _noise(co, 7, 260.0) * 0.35 + _noise(co, 8, 700.0) * 0.2
    mottled = np.clip(patch + edge - 0.25, 0, 1)
    return np.clip(mottled * (0.75 + 0.25 * _noise(co, 9, 1500.0)), 0, 1)


def stubble(co):
    x, y, z = co[:, 0], co[:, 1], co[:, 2]
    scalp = mk.smoothstep(1.58, 1.62, z) * mk.smoothstep(-0.02, 0.02, y + 0.03 * (z > 1.64))
    sides = mk.smoothstep(1.6, 1.63, z) * mk.smoothstep(0.06, 0.07, np.abs(x)) * (y < 0.0)
    return np.clip(np.maximum(scalp, sides) * 0.8, 0, 1)


def apply(obj):
    if obj.name.startswith("Arm."):
        co = mk.vertices(obj)
        side = obj.name[-1]
        knuckles = obj.get("knuckles", [])
        green = scars(co, [list(k) for k in knuckles])
        blue = burn(co, side) if side == "L" else np.zeros(len(co))
        _write(obj, green, blue)
    elif obj.name == "Head":
        co = mk.vertices(obj)
        _write(obj, np.zeros(len(co)), stubble(co))
