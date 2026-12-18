"""The sanjak's face: crimson silk with a broad gold border, crescent, star, and ornament.

Drawn in cloth coordinates (metres along s from the hoist and v up the hoist) as 2D distance
fields, so edges are antialiased at any resolution. Gold areas carry couched-thread relief
and read as metal; the silk keeps a soft sheen. The fly and lower edges carry a gold-thread
fringe whose strands hang along the edge they belong to.
"""

import math

import numpy as np

import banner
import texkit

GOLD = texkit.hex_rgb("#b08a33")
GOLD_DARK = texkit.hex_rgb("#7d5c1c")
CRIMSON = texkit.hex_rgb("#8a1219")


def _coverage(d, px):
    return np.clip(0.5 - d / px, 0.0, 1.0)


def _circle(s, v, cs, cv, r):
    return np.sqrt((s - cs) ** 2 + (v - cv) ** 2) - r


def _segment(s, v, a, b, r):
    pa = np.stack([s - a[0], v - a[1]], -1)
    ba = np.array([b[0] - a[0], b[1] - a[1]])
    h = np.clip((pa @ ba) / (ba @ ba), 0, 1)
    d = pa - h[..., None] * ba
    return np.sqrt((d**2).sum(-1)) - r


def _polyline(s, v, pts, r):
    d = None
    for a, b in zip(pts[:-1], pts[1:]):
        seg = _segment(s, v, a, b, r)
        d = seg if d is None else np.minimum(d, seg)
    return d


def _star(s, v, cs, cv, r_out, r_in, rot=0.0):
    ang = np.arctan2(v - cv, s - cs) - rot
    rad = np.sqrt((s - cs) ** 2 + (v - cv) ** 2)
    sector = 2 * math.pi / 5
    a = np.mod(ang, sector) - sector / 2
    # Distance to the star edge along the local wedge, approximated by interpolating radii.
    edge = r_in + (r_out - r_in) * (1 - np.abs(a) / (sector / 2)) ** 1.4
    return rad - edge


def _scroll(cs, cv, scale, flip):
    pts = []
    for t in np.linspace(0, 1, 40):
        ang = 3.4 * t * math.pi
        r = scale * (1 - 0.75 * t)
        pts.append((cs + flip * r * math.cos(ang) * 0.9, cv + r * math.sin(ang)))
    return pts


def design(n=1024):
    p = banner.PARAMS
    W, H, F = p["width"], p["height"], p["fringe"]
    u = (np.arange(n) + 0.5) / n
    s = u[None, :] * (W + F) + np.zeros((n, 1))
    v = u[:, None] * (H + F) - F + np.zeros((1, n))
    px = (W + F) / n
    cloth = (s <= W) & (v >= 0)
    border_w = 0.056
    inset = 0.01
    dist_edge = np.minimum(np.minimum(H - v, v), W - s)
    gold = _coverage(np.abs(dist_edge - (inset + border_w / 2)) - border_w / 2, px)
    gold = np.maximum(gold, _coverage(np.abs(dist_edge - (inset + border_w + 0.014)) - 0.0035, px))
    # A crimson running vine inside the border band.
    wave_pos = np.where(dist_edge == W - s, v, s)
    vine = np.abs(dist_edge - (inset + border_w / 2) - 0.012 * np.sin(wave_pos * 2 * math.pi / 0.07)) - 0.0035
    gold = np.clip(gold - _coverage(vine, px) * (dist_edge < inset + border_w), 0, 1)
    cs, cv = 0.53, 0.47
    crescent = np.maximum(_circle(s, v, cs, cv, 0.135), -_circle(s, v, cs - 0.052, cv + 0.008, 0.113))
    gold = np.maximum(gold, _coverage(crescent, px))
    gold = np.maximum(gold, _coverage(_star(s, v, 0.385, 0.475, 0.05, 0.02, rot=math.pi), px))
    oc, ov = 0.46, 0.215
    stem = _polyline(s, v, [(oc - 0.11, ov), (oc + 0.1, ov)], 0.0065)
    for flip in (-1, 1):
        stem = np.minimum(stem, _polyline(s, v, _scroll(oc + flip * 0.055, ov + 0.03, 0.04, flip), 0.006))
        stem = np.minimum(stem, _polyline(s, v, _scroll(oc + flip * 0.055, ov - 0.03, 0.04, -flip)[::-1], 0.006))
    tulip = np.maximum(_circle(s, v, oc + 0.13, ov, 0.026), -_circle(s, v, oc + 0.152, ov, 0.016))
    stem = np.minimum(stem, tulip)
    stem = np.minimum(stem, _circle(s, v, oc - 0.125, ov, 0.012))
    gold = np.maximum(gold, _coverage(stem, px))
    gold = gold * cloth
    silk = texkit.silk(n=n, seed=23, anchor="#8a1219", repeats=260)
    threads = 0.5 + 0.5 * np.sin((s + v) * 2 * math.pi / 0.0022)
    colour = silk.colour * (1 - gold[..., None]) + (GOLD * (0.82 + 0.3 * threads[..., None])) * gold[..., None]
    colour = colour * (1 - 0.2 * (gold * (1 - threads))[..., None])
    height = gold * (0.6 + 0.4 * threads)
    rough = np.where(gold > 0.5, 0.34 + 0.12 * (1 - threads), 0.44)
    metal = gold
    alpha = np.where(cloth, 1.0, 0.0)
    fringe_colour, fringe_alpha = _fringe(s, v, W, H, px)
    colour = np.where(cloth[..., None], colour, fringe_colour)
    alpha = np.where(cloth, alpha, fringe_alpha)
    metal = np.where(cloth, metal, 0.85 * fringe_alpha)
    rough = np.where(cloth, rough, 0.42)
    height = np.where(cloth, height, fringe_alpha * 0.6)
    normal = texkit.normal_from_height(height * 3.0, 1.0)
    silk_n = silk.normal
    normal = np.where(gold[..., None] > 0.02, normal, silk_n * 0.6 + normal * 0.4)
    mr = np.stack([np.zeros_like(rough), rough, metal], axis=-1)
    return np.clip(colour, 0, 1), alpha, normal, mr


def _fringe(s, v, W, H, px):
    pitch = 0.0055
    along_fly = s > W
    along_bottom = v < 0
    phase_b = np.mod(s, pitch) / pitch - 0.5
    phase_f = np.mod(v, pitch) / pitch - 0.5
    rng = np.random.default_rng(9)
    jitter = rng.random(4096)
    idx_b = np.clip((s / pitch).astype(int), 0, 4095)
    idx_f = np.clip(((v + 1) / pitch).astype(int), 0, 4095)
    len_b = banner.PARAMS["fringe"] * (0.82 + 0.18 * jitter[idx_b])
    len_f = banner.PARAMS["fringe"] * (0.82 + 0.18 * jitter[idx_f])
    strand_b = (np.abs(phase_b) < 0.32) & (-v < len_b) & (s > 0.05) & (s < W)
    strand_f = (np.abs(phase_f) < 0.32) & ((s - W) < len_f) & (v > 0)
    head_b = along_bottom & (-v < 0.006) & (s > 0.05) & (s < W)
    head_f = along_fly & ((s - W) < 0.006) & (v >= 0)
    a = np.where(along_bottom & ~along_fly, strand_b | head_b, 0) + np.where(along_fly & ~along_bottom, strand_f | head_f, 0)
    a = np.clip(a.astype(np.float64), 0, 1)
    twist = 0.5 + 0.5 * np.sin((s + v) * 2 * math.pi / 0.004)
    colour = GOLD_DARK + (GOLD - GOLD_DARK) * twist[..., None]
    return colour, a
