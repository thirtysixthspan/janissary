"""Yusuf's banner, staff and battle-axe.

The banner is a single-layer silk sheet: a Coons patch between the staff edge,
the free edge and the top and bottom hems, with fold ripples that fade to zero
where it is tied to the staff. Gold trim and the crescent motif sit on the
front face; from behind the single layer mirrors them, as the views show.
"""

import math

from mathutils import Vector

import yusuf_materials as M
from yusuf_body import STAFF_X, STAFF_Y, add
from yusuf_mesh import ribbon, tube

TOP_Z = 2.3
# The flag is three units wide for every unit tall (3:1).
FLAG_WIDTH = 1.05
FLAG_HEIGHT = 0.35
BOTTOM_Z = TOP_Z - FLAG_HEIGHT


def _lerp(a, b, t):
    return a + (b - a) * t


def _coons(u, v):
    """Point on the banner surface in the X-Z plane, u across, v down.

    The outline's bounding box is FLAG_WIDTH by FLAG_HEIGHT, a 2:3 ratio.
    """
    tl = (0.0, TOP_Z)
    tr = (-FLAG_WIDTH, TOP_Z - 0.1)
    bl = (0.0, BOTTOM_Z + 0.1)
    br = (-FLAG_WIDTH * 0.6, BOTTOM_Z)
    # Top edge: staff top to free top
    top = (_lerp(tl[0], tr[0], u), _lerp(tl[1], tr[1], u))
    # Bottom edge: staff bottom to the low point
    bottom = (_lerp(bl[0], br[0], u), _lerp(bl[1], br[1], u))
    # Staff edge and free edge
    left = (_lerp(tl[0], bl[0], v), _lerp(tl[1], bl[1], v))
    right = (_lerp(tr[0], br[0], v), _lerp(tr[1], br[1], v))
    x = (1 - v) * top[0] + v * bottom[0] + (1 - u) * left[0] + u * right[0] - (
        (1 - u) * (1 - v) * tl[0] + u * (1 - v) * tr[0] + (1 - u) * v * bl[0] + u * v * br[0])
    z = (1 - v) * top[1] + v * bottom[1] + (1 - u) * left[1] + u * right[1] - (
        (1 - u) * (1 - v) * tl[1] + u * (1 - v) * tr[1] + (1 - u) * v * bl[1] + u * v * br[1])
    return x + STAFF_X, z


def _fold(u, v):
    x = u * FLAG_WIDTH
    edge = u ** 0.75
    ripple = 0.03 * math.sin(x * 11.4 + v * 1.4) + 0.018 * math.sin(x * 18.7 - v * 4.2 + 0.7)
    ripple += 0.012 * math.sin(v * 3.6 + x * 3.3) + 0.007 * math.sin(v * 9.0 - x * 4.2)
    drape = 0.02 * (1 - v)
    return (ripple * edge + drape) * -1.0


def _surface(u, v):
    x, z = _coons(u, v)
    return Vector((x, STAFF_Y + _fold(u, v), z))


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
    for z in (2.2, 2.0, 1.8, 1.6, 1.42):
        ring = [(STAFF_X + math.sin(a) * 0.024, STAFF_Y + math.cos(a) * 0.024, z) for a in [i * math.pi / 6 for i in range(13)]]
        add(parts, tube("banner-ring", ring, 0.005, M.TRIM_GOLD(), sides=6), "staff")

    # Banner sheet
    nu, nv = 24, 36
    verts = []
    for j in range(nv + 1):
        v = j / nv
        for i in range(nu + 1):
            u = i / nu
            verts.append(_surface(u, v))
    faces = []
    for j in range(nv):
        for i in range(nu):
            a = j * (nu + 1) + i
            faces.append((a, a + 1, a + nu + 2, a + nu + 1))
    from yusuf_mesh import mesh_object
    banner = mesh_object("banner", verts, faces, M.BANNER_SILK())
    add(parts, banner, _banner_weights())

    # Gold trim along the free edge and the bottom hem
    edge_pts = [_surface(1.0, j / 24) for j in range(25)]
    add(parts, ribbon("banner-trim-side", edge_pts, 0.03, M.TRIM_GOLD()), _banner_weights())
    hem_pts = [_surface(i / 24, 1.0) for i in range(25)]
    add(parts, ribbon("banner-trim-hem", hem_pts, 0.03, M.TRIM_GOLD()), _banner_weights())
    # Inner trim line
    inner = [_surface(0.92, 0.02 + j / 26 * 0.96) for j in range(27)]
    add(parts, ribbon("banner-trim-inner", inner, 0.012, M.TRIM_GOLD()), _banner_weights())
    # Gold fringe hanging from the bottom hem
    for i in range(9):
        base = _surface(i / 8, 1.0)
        add(parts, tube("banner-fringe", [base, base + Vector((0, -0.002, -0.035)), base + Vector((0, 0, -0.06))],
                        [0.006, 0.005, 0.001], M.TRIM_GOLD(), sides=5), _banner_weights())

    _build_motif(parts)


def _motif_point(u, v, lift=0.006):
    p = _surface(u, v)
    p.y -= lift
    return p


def _uv_offset(u0, v0, dx, dz):
    """Physical offsets in metres mapped onto the flag's parameter space."""
    return u0 + dx / FLAG_WIDTH, v0 + dz / FLAG_HEIGHT


def _build_motif(parts):
    # Crescent
    arc = []
    for k in range(21):
        a = math.radians(205 + k * 11)
        arc.append(_motif_point(*_uv_offset(0.28, 0.52, 0.075 * math.cos(a), 0.075 * math.sin(a))))
    add(parts, tube("motif-crescent", arc, 0.012, M.TRIM_GOLD(), sides=6), _banner_weights())
    # Star
    star_pts = []
    for k in range(11):
        a = math.radians(-90 + k * 36)
        r = 0.032 if k % 2 == 0 else 0.014
        star_pts.append(_motif_point(*_uv_offset(0.47, 0.55, r * math.cos(a), r * math.sin(a))))
    add(parts, tube("motif-star", star_pts, 0.009, M.TRIM_GOLD(), sides=6), _banner_weights())
    # Flourish
    flourish = []
    for k in range(21):
        t = k / 20
        flourish.append(_motif_point(*_uv_offset(0.26, 0.4, 0.09 * math.sin(t * 5.2), -t * 0.12)))
    add(parts, tube("motif-flourish", flourish, 0.008, M.TRIM_GOLD(), sides=6), _banner_weights())
    # Small dots
    from yusuf_mesh import sphere
    for k in range(4):
        add(parts, sphere("motif-dot", M.TRIM_GOLD(), loc=_motif_point(*_uv_offset(0.4 + 0.035 * k, 0.45 - 0.03 * k, 0, 0), 0.004),
                          scale=(0.011, 0.006, 0.011)), _banner_weights())


def _banner_weights():
    """Weights fade from the staff edge into the free edge of the banner."""
    def weights(co):
        t = max(0.0, min(1.0, (STAFF_X - co.x) / FLAG_WIDTH))
        if t < 0.25:
            return {"banner_0": 1.0 - t / 0.25, "banner_1": t / 0.25}
        if t < 0.6:
            k = (t - 0.25) / 0.35
            return {"banner_1": 1.0 - k, "banner_2": k}
        k = (t - 0.6) / 0.4
        return {"banner_2": 1.0 - k, "banner_3": k}
    return weights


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
