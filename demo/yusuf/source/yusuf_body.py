"""Yusuf's body, face, headdress and costume.

Facing -Y, Z up, metres. Proportions are read from the three Yusuf views:
stocky build, tall white felt boerk, drooping grey mustache, green kaftan with
gold frogging, crimson sash, baggy salvar and studded boots.
"""

import math

from mathutils import Vector

import yusuf_materials as M
from yusuf_mesh import box, ellipsoid_cap, lathe, ribbon, sphere, tube

STAFF_X = -0.34
STAFF_Y = -0.24


def blend_z(low, high, z0, z1):
    def weights(co):
        t = max(0.0, min(1.0, (co.z - z0) / (z1 - z0)))
        return {low: 1.0 - t, high: t}
    return weights


def add(parts, ob, weights):
    parts.append((ob, weights))
    return ob


def build_head(parts):
    skin = M.SKIN()
    # Skull, jaw, chin
    add(parts, sphere("skull", skin, loc=(0, 0.008, 1.672), scale=(0.096, 0.104, 0.112)), "head")
    add(parts, sphere("jaw", skin, loc=(0, -0.014, 1.585), scale=(0.08, 0.088, 0.07)), "head")
    add(parts, sphere("chin", skin, loc=(0, -0.058, 1.565), scale=(0.042, 0.042, 0.033)), "head")
    for sx in (-1, 1):
        add(parts, sphere("cheek", skin, loc=(sx * 0.062, -0.064, 1.632), scale=(0.027, 0.024, 0.021)), "head")
        add(parts, sphere("ear", skin, loc=(sx * 0.093, 0.008, 1.648), scale=(0.015, 0.026, 0.036)), "head")
    # Nose bridge, tip and wings
    add(parts, tube("nose-bridge", [(0, -0.09, 1.688), (0, -0.1, 1.655), (0, -0.108, 1.632)], [0.01, 0.014, 0.016], skin, sides=10), "head")
    add(parts, sphere("nose-tip", skin, loc=(0, -0.11, 1.626), scale=(0.016, 0.017, 0.015)), "head")
    for sx in (-1, 1):
        add(parts, sphere("nostril", M.SKIN_SHADOW(), loc=(sx * 0.016, -0.099, 1.618), scale=(0.011, 0.012, 0.009)), "head")
    # Heavy brow ridge
    for sx in (-1, 1):
        add(parts, sphere("brow-ridge", skin, loc=(sx * 0.043, -0.09, 1.678), scale=(0.05, 0.024, 0.015),
                          rot=(0, 0, sx * 0.2)), "head")
    # Eyes: white, iris, glint, set deep under the brow
    for sx in (-1, 1):
        add(parts, sphere("eye-white", M.EYE_WHITE(), loc=(sx * 0.04, -0.086, 1.658), scale=(0.018, 0.011, 0.011)), "head")
        add(parts, sphere("eye-iris", M.EYE_IRIS(), loc=(sx * 0.04, -0.0945, 1.657), scale=(0.0085, 0.005, 0.0085)), "head")
        add(parts, sphere("eye-glint", M.EYE_GLINT(), loc=(sx * 0.0435, -0.098, 1.661), scale=(0.0026, 0.002, 0.0026)), "head")
    # Eyebrows
    for sx in (-1, 1):
        pts = [(sx * 0.013, -0.098, 1.686), (sx * 0.042, -0.105, 1.69), (sx * 0.07, -0.094, 1.678)]
        add(parts, tube("eyebrow", pts, [0.008, 0.011, 0.005], M.HAIR_DARK(), sides=8), "head")
    # Mustache, drooping past the jawline
    for sx in (-1, 1):
        pts = [(sx * 0.006, -0.104, 1.606), (sx * 0.035, -0.111, 1.59), (sx * 0.06, -0.103, 1.558),
               (sx * 0.074, -0.088, 1.522), (sx * 0.067, -0.082, 1.487)]
        radii = [0.012, 0.016, 0.013, 0.009, 0.003]
        add(parts, tube("mustache", pts, radii, M.HAIR(), sides=8), "head")
    # Squared beard along the jaw plus a chin patch
    jaw = [(-0.082, -0.024, 1.572), (-0.066, -0.058, 1.535), (-0.036, -0.078, 1.508), (0, -0.084, 1.5),
           (0.036, -0.078, 1.508), (0.066, -0.058, 1.535), (0.082, -0.024, 1.572)]
    add(parts, tube("beard", jaw, [0.018, 0.022, 0.024, 0.025, 0.024, 0.022, 0.018], M.HAIR(), sides=8), "head")
    add(parts, sphere("beard-chin", M.HAIR(), loc=(0, -0.064, 1.487), scale=(0.04, 0.032, 0.035)), "head")
    for sx in (-1, 1):
        add(parts, tube("sideburn", [(sx * 0.086, -0.015, 1.625), (sx * 0.084, -0.028, 1.588), (sx * 0.078, -0.04, 1.56)],
                        [0.012, 0.011, 0.008], M.HAIR(), sides=8), "head")
    # Neck
    add(parts, tube("neck", [(0, 0.012, 1.6), (0, 0.012, 1.5), (0, 0.01, 1.43)], [0.055, 0.06, 0.066], skin, sides=16),
        blend_z("chest", "head", 1.46, 1.6))
    _build_boerk(parts)


def _build_boerk(parts):
    felt = M.FELT()
    profile = [(0.099, 1.715), (0.104, 1.75), (0.112, 1.83), (0.124, 1.93), (0.134, 2.02),
               (0.139, 2.09), (0.136, 2.13), (0.122, 2.16), (0.09, 2.18), (0.045, 2.188), (0.0, 2.19)]
    add(parts, lathe("boerk", profile, felt, segments=36, ey=0.92), "head")
    # Lining so the underside is never a hole
    add(parts, lathe("boerk-lining", [(0.092, 1.72), (0.09, 1.77)], M.KAFTAN_LINING(), segments=24, ey=0.92,
                     cap_top=False), "head")
    # Gold band around the base
    add(parts, lathe("boerk-band", [(0.1, 1.715), (0.114, 1.732), (0.114, 1.768), (0.102, 1.785)], M.BRASS(), segments=36,
                     ey=0.92, cap_bottom=False, cap_top=False), "head")
    # Kasiklik, the brass spoon-holder ornament down the front
    add(parts, sphere("kasiklik-plate", M.BRASS(), loc=(0, -0.104, 1.86), scale=(0.026, 0.007, 0.082)), "head")
    pts = [(0, -0.098, 1.73), (0, -0.108, 1.79), (0, -0.115, 1.86), (0, -0.118, 1.93), (0, -0.112, 1.99),
           (0, -0.095, 2.045), (0, -0.075, 2.08)]
    add(parts, tube("kasiklik", pts, [0.013, 0.015, 0.013, 0.011, 0.008, 0.005, 0.002], M.BRASS(), sides=10), "head")
    for z, s in ((1.79, 0.024), (1.865, 0.03), (1.94, 0.022)):
        add(parts, sphere("kasiklik-bulb", M.BRASS(), loc=(0, -0.11, z), scale=(s, s * 0.6, s * 1.3)), "head")
    # Faded red plume
    for i in range(9):
        angle = i * 2 * math.pi / 9
        dx, dy = math.cos(angle) * 0.026, math.sin(angle) * 0.018
        pts = [(0, -0.015, 2.12), (dx * 0.5, dy * 0.5 - 0.012, 2.2), (dx, dy - 0.02, 2.26), (dx * 1.2, dy - 0.01, 2.3)]
        add(parts, tube("plume", pts, [0.018, 0.015, 0.009, 0.001], M.PLUME(), sides=6), "head")
    add(parts, sphere("plume-base", M.PLUME(), loc=(0, -0.012, 2.125), scale=(0.032, 0.026, 0.022)), "head")


def build_torso(parts):
    green = M.KAFTAN()
    profile = [(0.24, 0.5), (0.25, 0.6), (0.246, 0.74), (0.228, 0.9), (0.212, 1.0),
               (0.216, 1.08), (0.232, 1.2), (0.25, 1.32), (0.256, 1.4), (0.21, 1.45), (0.115, 1.472)]
    kaftan = lathe("kaftan", profile, green, segments=36, ey=0.82, cap_top=False)
    # Gentle cloth folds on the skirt
    for v in kaftan.data.vertices:
        co = v.co
        if co.z < 1.0:
            fade = (1.0 - co.z) ** 1.3
            angle = math.atan2(co.y / 0.82, co.x)
            ripple = 0.008 * math.sin(angle * 7 + co.z * 7) + 0.004 * math.sin(angle * 13 + 1.0)
            norm = math.hypot(co.x, co.y) or 1.0
            v.co.x += co.x / norm * ripple * fade
            v.co.y += co.y / norm * ripple * fade
    add(parts, kaftan, blend_z("pelvis", "chest", 0.9, 1.42))
    # Chest and belly volume so the profile is not a flat plank
    add(parts, sphere("belly", green, loc=(0, -0.055, 1.06), scale=(0.17, 0.13, 0.13)), blend_z("pelvis", "spine", 1.0, 1.12))
    add(parts, sphere("chest-volume", green, loc=(0, -0.02, 1.3), scale=(0.2, 0.15, 0.14)), "chest")
    # Bound front edges from the sash to the hem
    for sx in (-1, 1):
        pts = [(sx * 0.055, -0.168, 1.0), (sx * 0.06, -0.178, 0.86), (sx * 0.065, -0.182, 0.72),
               (sx * 0.07, -0.178, 0.6), (sx * 0.075, -0.168, 0.5)]
        add(parts, tube("kaftan-edge", pts, [0.008, 0.009, 0.009, 0.008, 0.006], M.KAFTAN_LINING(), sides=8),
            blend_z("pelvis", "spine", 0.55, 1.0))
    # Collar roll
    collar = [(math.sin(a) * 0.105, math.cos(a) * 0.085 + 0.005, 1.466) for a in [i * math.pi / 10 for i in range(-4, 5)]]
    add(parts, tube("collar", collar, 0.018, M.KAFTAN_LINING(), sides=10), "chest")
    # Shoulder fills
    for sx in (-1, 1):
        add(parts, sphere("shoulder", green, loc=(sx * 0.215, 0, 1.395), scale=(0.075, 0.078, 0.065)), "chest")
    # Lapels running from the collar to the sash
    for sx in (-1, 1):
        pts = [(sx * 0.02, -0.192, 1.44), (sx * 0.05, -0.198, 1.34), (sx * 0.07, -0.192, 1.22), (sx * 0.08, -0.186, 1.1)]
        add(parts, tube("lapel", pts, [0.012, 0.014, 0.013, 0.01], M.KAFTAN_LINING(), sides=8), "chest")
    # Frogging: three rows of gold bars and buttons
    for row, z in enumerate((1.19, 1.265, 1.34)):
        y = -0.185 - row * 0.004
        for sx in (-1, 1):
            pts = [(sx * 0.012, y, z), (sx * 0.042, y - 0.005, z + 0.002), (sx * 0.072, y, z)]
            add(parts, tube("frogging", pts, 0.0045, M.TRIM_GOLD(), sides=6), "chest")
            add(parts, sphere("frog-button", M.BRASS(), loc=(sx * 0.074, y, z), scale=(0.0095, 0.008, 0.0095)), "chest")
            add(parts, sphere("frog-button", M.BRASS(), loc=(sx * 0.012, y - 0.002, z), scale=(0.0075, 0.006, 0.0075)), "chest")
    # Sash, double knotted, with long hanging tails
    add(parts, lathe("sash", [(0.212, 0.955), (0.228, 1.0), (0.232, 1.05), (0.224, 1.09), (0.212, 1.115)], M.SASH(),
                     segments=36, ey=0.8, cap_bottom=False, cap_top=False), blend_z("pelvis", "spine", 0.96, 1.11))
    add(parts, sphere("sash-knot", M.SASH(), loc=(0.012, -0.172, 1.03), scale=(0.062, 0.046, 0.052)), "pelvis")
    add(parts, sphere("sash-knot2", M.SASH(), loc=(-0.046, -0.168, 1.005), scale=(0.042, 0.038, 0.038)), "pelvis")
    for sx, length in ((1, 0.46), (2, 0.58)):
        pts = [(0.012 * (sx - 1.5), -0.176, 0.99), (0.035 * (sx - 1.5), -0.19, 0.86),
               (0.05 * (sx - 1.5), -0.195, 0.72), (0.045 * (sx - 1.5), -0.182, length)]
        add(parts, ribbon("sash-tail", pts, [0.082, 0.075, 0.065, 0.04], M.SASH()), "pelvis")


def build_arms(parts):
    green = M.KAFTAN()
    # Right arm (his right, -X) bends up to the upper grip
    right = [(-0.22, -0.005, 1.4), (-0.25, -0.03, 1.3), (-0.28, -0.06, 1.19), (-0.30, -0.13, 1.22), (-0.325, -0.2, 1.27)]
    add(parts, tube("sleeve-r", right, [0.1, 0.094, 0.086, 0.075, 0.065], green, sides=16),
        _arm_weights("upper_arm.R", "forearm.R", right, joint=2))
    add(parts, tube("cuff-r", right[-2:], [0.068, 0.06], M.KAFTAN_LINING(), sides=16), "hand.R")
    # Left arm (+X) crosses the body to the lower grip
    left = [(0.22, -0.005, 1.4), (0.24, -0.02, 1.3), (0.26, -0.045, 1.2), (0.1, -0.15, 1.12), (-0.1, -0.185, 1.08),
            (-0.28, -0.205, 1.06)]
    add(parts, tube("sleeve-l", left, [0.1, 0.094, 0.084, 0.073, 0.067, 0.06], green, sides=16),
        _arm_weights("upper_arm.L", "forearm.L", left, joint=2))
    add(parts, tube("cuff-l", left[-2:], [0.065, 0.058], M.KAFTAN_LINING(), sides=16), "hand.L")
    # Burn on the exposed left forearm
    add(parts, sphere("burn", M.BURN(), loc=(-0.13, -0.2, 1.075), scale=(0.045, 0.014, 0.026), rot=(0, 0, 0.15)),
        "forearm.L")
    _build_fist(parts, grip_z=1.31, side=-1, hand="hand.R")
    _build_fist(parts, grip_z=1.055, side=1, hand="hand.L")


def _arm_weights(upper, lower, points, joint):
    start = Vector(points[joint])
    axis = (Vector(points[-1]) - start).normalized()

    def weights(co):
        t = max(0.0, min(1.0, (co - start).dot(axis) / 0.24))
        return {upper: 1 - t, lower: t}
    return weights


def _build_fist(parts, grip_z, side, hand):
    y = STAFF_Y
    x = STAFF_X
    palm_x = x + side * 0.04
    add(parts, sphere("palm", M.SKIN(), loc=(palm_x, y + 0.005, grip_z), scale=(0.038, 0.044, 0.052)), hand)
    for i in range(4):
        z = grip_z + 0.034 - i * 0.019
        pts = [(palm_x, y - 0.022, z), (x + side * 0.026, y - 0.03, z), (x - side * 0.004, y - 0.028, z),
               (x - side * 0.022, y - 0.012, z)]
        add(parts, tube("finger", pts, [0.0098, 0.0098, 0.0088, 0.006], M.SKIN(), sides=8), hand)
    add(parts, tube("thumb", [(palm_x - side * 0.01, y - 0.032, grip_z - 0.022), (x + side * 0.01, y - 0.04, grip_z + 0.003),
                             (x - side * 0.014, y - 0.032, grip_z + 0.02)], [0.011, 0.01, 0.007], M.SKIN(), sides=8), hand)
    for i in range(3):
        z = grip_z + 0.027 - i * 0.019
        add(parts, sphere("knuckle-scar", M.SKIN_SHADOW(), loc=(x - side * 0.008, y - 0.032, z), scale=(0.006, 0.003, 0.0044)),
            hand)


def build_legs(parts):
    for side, sx in (("R", -1), ("L", 1)):
        x = sx * 0.1
        trouser = [(x, 0.0, 0.97), (x + sx * 0.02, 0.01, 0.82), (x + sx * 0.026, 0.01, 0.62),
                   (x + sx * 0.012, 0.005, 0.45), (x, 0, 0.34)]
        add(parts, tube("salvar", trouser, [0.09, 0.112, 0.108, 0.082, 0.062], M.TROUSER(), sides=16),
            blend_z("shin." + side, "thigh." + side, 0.35, 0.6))
        boot = [(x, -0.005, 0.36), (x, -0.005, 0.22), (x, -0.01, 0.12)]
        add(parts, tube("boot-shaft", boot, [0.08, 0.072, 0.066], M.LEATHER(), sides=16), "foot." + side)
        add(parts, ellipsoid_cap("boot-foot", M.LEATHER(), (x, -0.055, 0.062), (0.075, 0.135, 0.068), cut=-0.5),
            "foot." + side)
        add(parts, sphere("boot-toe", M.LEATHER(), loc=(x, -0.17, 0.062), scale=(0.065, 0.07, 0.058)), "foot." + side)
        add(parts, box("boot-sole", M.SOLE(), loc=(x, -0.055, 0.026), size=(0.15, 0.27, 0.045), bevel=0.014),
            "foot." + side)
        add(parts, box("boot-heel", M.SOLE(), loc=(x, 0.05, 0.022), size=(0.13, 0.1, 0.055), bevel=0.012), "foot." + side)
        # Hobnails along the sole edge
        for i in range(6):
            for sy in (-1, 1):
                add(parts, sphere("hobnail", M.STEEL(), loc=(x + sy * 0.062, -0.15 + i * 0.045, 0.018),
                                  scale=(0.007, 0.007, 0.006)), "foot." + side)
        # Straps with brass buckles
        for z in (0.15, 0.25):
            ring = [(x + math.sin(a) * 0.074, math.cos(a) * 0.074 - 0.005, z) for a in [i * math.pi / 8 for i in range(17)]]
            add(parts, tube("boot-strap", ring, 0.01, M.LEATHER_DARK(), sides=6), "foot." + side)
            add(parts, box("boot-buckle", M.BRASS(), loc=(x + sx * 0.074, -0.005, z), size=(0.022, 0.034, 0.022), bevel=0.003),
                "foot." + side)
