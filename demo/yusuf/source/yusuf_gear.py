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

TOP_Z = 2.34
# The flag is two units wide for every three units tall (2:3).
FLAG_WIDTH = 0.62
FLAG_HEIGHT = 0.93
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
    edge = u ** 0.75
    ripple = 0.032 * math.sin(u * 8.2 + v * 1.4) + 0.02 * math.sin(u * 13.5 - v * 4.2 + 0.7)
    ripple += 0.014 * math.sin(v * 3.6 + u * 2.4) + 0.008 * math.sin(v * 9.0 - u * 3.0)
    drape = 0.024 * (1 - v)
    return (ripple * edge + drape) * -1.0


def _surface(u, v):
    x, z = _coons(u, v)
    return Vector((x, STAFF_Y + _fold(u, v), z))


def build_staff_banner(parts):
    # Staff
    add(parts, tube("staff", [(STAFF_X, STAFF_Y, 0.02), (STAFF_X, STAFF_Y, 1.3), (STAFF_X, STAFF_Y, 2.3),
                             (STAFF_X, STAFF_Y, 2.42)], [0.017, 0.018, 0.017, 0.015], M.WOOD(), sides=12), "staff")
    # Gold ferrule and finial
    add(parts, tube("ferrule", [(STAFF_X, STAFF_Y, 0.0), (STAFF_X, STAFF_Y, 0.1)], [0.021, 0.019], M.BRASS(), sides=12), "staff")
    add(parts, tube("finial-stem", [(STAFF_X, STAFF_Y, 2.42), (STAFF_X, STAFF_Y, 2.47)], [0.013, 0.01], M.BRASS(), sides=10), "staff")
    add(parts, tube("finial-bulb", [(STAFF_X, STAFF_Y, 2.46), (STAFF_X, STAFF_Y, 2.5), (STAFF_X, STAFF_Y, 2.54)], [0.016, 0.024, 0.006],
                    M.BRASS(), sides=12), "staff")
    add(parts, tube("finial-tip", [(STAFF_X, STAFF_Y, 2.53), (STAFF_X, STAFF_Y, 2.58)], [0.008, 0.0], M.BRASS(), sides=8), "staff")
    # Rings tying the banner to the staff
    for z in (2.3, 2.1, 1.9, 1.7, 1.5):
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

    _build_motif(parts)


def _motif_point(u, v, lift=0.006):
    p = _surface(u, v)
    p.y -= lift
    return p


def _build_motif(parts):
    # Crescent
    arc = []
    for k in range(21):
        a = math.radians(205 + k * 11)
        arc.append(_motif_point(0.33 + 0.13 * math.cos(a), 0.26 + 0.13 * math.sin(a)))
    add(parts, tube("motif-crescent", arc, 0.012, M.TRIM_GOLD(), sides=6), _banner_weights())
    # Star
    star_pts = []
    for k in range(11):
        a = math.radians(-90 + k * 36)
        r = 0.05 if k % 2 == 0 else 0.022
        star_pts.append(_motif_point(0.55 + r * math.cos(a) * 0.85, 0.28 + r * math.sin(a)))
    add(parts, tube("motif-star", star_pts, 0.01, M.TRIM_GOLD(), sides=6), _banner_weights())
    # Flourish below
    flourish = []
    for k in range(21):
        t = k / 20
        flourish.append(_motif_point(0.32 + 0.15 * math.sin(t * 5.2), 0.45 + t * 0.18))
    add(parts, tube("motif-flourish", flourish, 0.009, M.TRIM_GOLD(), sides=6), _banner_weights())
    # Small dots
    for k in range(4):
        from yusuf_mesh import sphere
        add(parts, sphere("motif-dot", M.TRIM_GOLD(), loc=_motif_point(0.44 + 0.05 * k, 0.4 - 0.045 * k, 0.004),
                          scale=(0.014, 0.007, 0.014)), _banner_weights())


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
    add(parts, tube("axe-handle", [(0.19, -0.2, 1.01), (0.23, -0.21, 0.84), (0.255, -0.22, 0.68)], [0.012, 0.015, 0.012],
                    M.WOOD(), sides=10), "pelvis")
    add(parts, tube("axe-collar", [(0.248, -0.22, 0.72), (0.252, -0.22, 0.67)], [0.018, 0.016], M.BRASS(), sides=8), "pelvis")
    # Head: steel blade in the view plane with a curved edge
    blade = [(0.255, -0.22, 0.78), (0.325, -0.22, 0.76), (0.345, -0.22, 0.67), (0.315, -0.22, 0.59), (0.255, -0.22, 0.62)]
    add(parts, tube("axe-blade", blade, [0.02, 0.024, 0.012, 0.02, 0.016], M.STEEL(), sides=8), "pelvis")
    add(parts, tube("axe-edge", [(0.345, -0.22, 0.67), (0.328, -0.22, 0.725), (0.328, -0.22, 0.615)], [0.009, 0.007, 0.007],
                    M.STEEL(), sides=6), "pelvis")
    add(parts, tube("axe-butt", [(0.255, -0.22, 0.62), (0.23, -0.22, 0.59)], [0.015, 0.008], M.STEEL(), sides=8), "pelvis")
