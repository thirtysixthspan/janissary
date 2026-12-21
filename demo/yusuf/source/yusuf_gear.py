"""Yusuf's banner, staff and battle-axe.

The banner is a single-layer silk cloth whose own dimensions are three units
wide for every unit tall. It is tied along its short edge to the upper staff
and left to hang: the fly length falls away from the pole in gathered folds
rather than extending rigidly, so the cloth drapes down like heavy silk. Gold
trim follows its free edges and the crescent motif sits on its face; because
the sheet is one layer, the design shows through mirrored from behind.
"""

import math

from mathutils import Vector

import yusuf_materials as M
from yusuf_body import STAFF_X, STAFF_Y, add
from yusuf_mesh import mesh_object, ribbon, sphere, tube

# The cloth's own dimensions, exactly 3:1.
CLOTH_WIDTH = 1.5
CLOTH_HEIGHT = 0.5
REACH = 0.42
DROP = 0.85
ATTACH_TOP = 2.28
ATTACH_Y = STAFF_Y - 0.07


def _reach(s):
    return REACH * (1 - math.exp(-2.6 * s)) / (1 - math.exp(-2.6))


def _drop(s):
    return DROP * (s ** 0.9)


def _drape(s, t):
    """Hang the 3:1 cloth from the staff: s runs along the fly, t along the hoist."""
    gather = s ** 0.6
    fold_x = 0.05 * math.sin(2 * math.pi * 3 * t + s * 2.4) * gather
    fold_y = 0.045 * math.sin(2 * math.pi * 3 * t + s * 1.7 + 0.7) * (0.25 + 0.75 * s)
    fold_y += 0.018 * math.sin(2 * math.pi * 5 * t - s * 3.0) * gather
    return Vector((STAFF_X - _reach(s) + fold_x, ATTACH_Y + fold_y,
                   ATTACH_TOP - t * CLOTH_HEIGHT - _drop(s)))


def _motif_uv(s0, t0, dx, dz):
    """Map a physical offset on the face back to cloth coordinates."""
    s = s0 + dx / REACH
    z0 = _drape(s0, t0).z
    t = t0 - dz / CLOTH_HEIGHT - (_drop(s) - _drop(s0)) / CLOTH_HEIGHT
    return s, t


def _banner_weights():
    def weights(co):
        t = max(0.0, min(1.0, (STAFF_X - co.x) / REACH))
        if t < 0.25:
            return {"banner_0": 1.0 - t / 0.25, "banner_1": t / 0.25}
        if t < 0.6:
            k = (t - 0.25) / 0.35
            return {"banner_1": 1.0 - k, "banner_2": k}
        k = (t - 0.6) / 0.4
        return {"banner_2": 1.0 - k, "banner_3": k}
    return weights


def build_staff_banner(parts):
    # Staff
    add(parts, tube("staff", [(STAFF_X, STAFF_Y, 0.02), (STAFF_X, STAFF_Y, 1.3), (STAFF_X, STAFF_Y, 2.2),
                             (STAFF_X, STAFF_Y, 2.3)], [0.017, 0.018, 0.017, 0.015], M.WOOD(), sides=12), "staff")
    # Gold ferrule and finial
    add(parts, tube("ferrule", [(STAFF_X, STAFF_Y, 0.0), (STAFF_X, STAFF_Y, 0.1)], [0.021, 0.019], M.BRASS(), sides=12), "staff")
    add(parts, tube("finial-stem", [(STAFF_X, STAFF_Y, 2.3), (STAFF_X, STAFF_Y, 2.33)], [0.013, 0.01], M.BRASS(), sides=10), "staff")
    add(parts, tube("finial-bulb", [(STAFF_X, STAFF_Y, 2.32), (STAFF_X, STAFF_Y, 2.35), (STAFF_X, STAFF_Y, 2.38)], [0.016, 0.024, 0.006],
                    M.BRASS(), sides=12), "staff")
    add(parts, tube("finial-tip", [(STAFF_X, STAFF_Y, 2.37), (STAFF_X, STAFF_Y, 2.41)], [0.008, 0.0], M.BRASS(), sides=8), "staff")
    # Rings tying the banner to the staff
    for z in (2.24, 2.05, 1.86):
        ring = [(STAFF_X + math.sin(a) * 0.024, STAFF_Y + math.cos(a) * 0.024, z) for a in [i * math.pi / 6 for i in range(13)]]
        add(parts, tube("banner-ring", ring, 0.005, M.TRIM_GOLD(), sides=6), "staff")

    # The draped cloth
    ns, nt = 30, 22
    verts = []
    for j in range(ns + 1):
        s = j / ns
        for i in range(nt + 1):
            verts.append(_drape(s, i / nt))
    faces = []
    for j in range(ns):
        for i in range(nt):
            a = j * (nt + 1) + i
            faces.append((a, a + nt + 1, a + nt + 2, a + 1))
    add(parts, mesh_object("banner", verts, faces, M.BANNER_SILK()), _banner_weights())

    # Gold trim on the free edge and the long lower hem
    free_edge = [_drape(1.0, i / 24) for i in range(25)]
    add(parts, ribbon("banner-trim-side", free_edge, 0.032, M.TRIM_GOLD()), _banner_weights())
    lower_hem = [_drape(j / 30, 1.0) for j in range(31)]
    add(parts, ribbon("banner-trim-hem", lower_hem, 0.032, M.TRIM_GOLD()), _banner_weights())
    # Fringe hanging from the long hem
    for j in range(10):
        base = _drape(0.1 + j / 11, 1.0)
        add(parts, tube("banner-fringe", [base, base + Vector((0, -0.002, -0.035)), base + Vector((0, 0, -0.06))],
                        [0.006, 0.005, 0.001], M.TRIM_GOLD(), sides=5), _banner_weights())

    _build_motif(parts)


def _motif_point(s, t, lift=0.006):
    p = _drape(s, t)
    p.y += lift
    return p


def _build_motif(parts):
    # Crescent
    arc = []
    for k in range(21):
        a = math.radians(205 + k * 11)
        arc.append(_motif_point(*_motif_uv(0.26, 0.42, 0.075 * math.cos(a), 0.075 * math.sin(a))))
    add(parts, tube("motif-crescent", arc, 0.012, M.TRIM_GOLD(), sides=6), _banner_weights())
    # Star
    star = []
    for k in range(11):
        a = math.radians(-90 + k * 36)
        r = 0.03 if k % 2 == 0 else 0.013
        star.append(_motif_point(*_motif_uv(0.42, 0.5, r * math.cos(a), r * math.sin(a))))
    add(parts, tube("motif-star", star, 0.009, M.TRIM_GOLD(), sides=6), _banner_weights())
    # Flourish
    flourish = []
    for k in range(21):
        t = k / 20
        flourish.append(_motif_point(*_motif_uv(0.24, 0.62, 0.09 * math.sin(t * 5.2), -0.1 * t)))
    add(parts, tube("motif-flourish", flourish, 0.008, M.TRIM_GOLD(), sides=6), _banner_weights())
    # Dots
    for k in range(4):
        add(parts, sphere("motif-dot", M.TRIM_GOLD(), loc=_motif_point(*_motif_uv(0.38 + 0.03 * k, 0.55 - 0.03 * k, 0, 0), 0.004),
                          scale=(0.011, 0.006, 0.011)), _banner_weights())


def build_axe(parts):
    # Loop on the belt
    add(parts, tube("axe-loop", [(0.16, -0.16, 1.0), (0.19, -0.2, 0.97), (0.21, -0.21, 0.94)], [0.013, 0.013, 0.011],
                    M.LEATHER_DARK(), sides=8), "pelvis")
    # Handle, angled outward and forward so it hangs clear of the kaftan
    add(parts, tube("axe-handle", [(0.19, -0.25, 1.01), (0.23, -0.26, 0.84), (0.255, -0.27, 0.68)], [0.012, 0.015, 0.012],
                    M.WOOD(), sides=10), "pelvis")
    add(parts, tube("axe-collar", [(0.248, -0.27, 0.72), (0.252, -0.27, 0.67)], [0.018, 0.016], M.BRASS(), sides=8), "pelvis")
    # Head: steel blade in the view plane with a curved edge
    blade = [(0.255, -0.27, 0.8), (0.34, -0.27, 0.775), (0.365, -0.27, 0.67), (0.33, -0.27, 0.575), (0.255, -0.27, 0.61)]
    add(parts, tube("axe-blade", blade, [0.022, 0.028, 0.014, 0.024, 0.018], M.STEEL(), sides=8), "pelvis")
    add(parts, tube("axe-edge", [(0.365, -0.27, 0.67), (0.344, -0.27, 0.735), (0.344, -0.27, 0.6)], [0.01, 0.008, 0.008],
                    M.STEEL(), sides=6), "pelvis")
    add(parts, tube("axe-butt", [(0.255, -0.27, 0.61), (0.225, -0.27, 0.575)], [0.016, 0.009], M.STEEL(), sides=8), "pelvis")
