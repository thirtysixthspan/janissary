"""Small brass fittings: the kaftan's three rows of button frogging and the wrist bands."""

import math

import numpy as np

import clothes
import pose
import sdf

FROG_Z = (1.355, 1.29, 1.225)


def chest_point(x, z, out=0.0):
    a, bf, _, yc = (float(v) for v in clothes.profile_at(clothes.TORSO, np.float32(z)))
    n = 2.4
    frac = min(abs(x) / a, 0.999)
    y = yc - bf * (1 - frac**n) ** (1 / n)
    return np.array([x, y - clothes.SHELL / 2 - out, z])


def build_frogging():
    """Returns (buttons, cords): brass buttons and gold-thread frogs across the chest."""
    buttons = sdf.Volume((-0.1, -0.2, 1.19), (0.1, -0.1, 1.39), 0.0006)
    cords = sdf.Volume((-0.1, -0.2, 1.19), (0.1, -0.1, 1.39), 0.0006)
    for z in FROG_Z:
        for x in (-0.056, 0.056):
            c = chest_point(x, z, out=0.006)
            buttons.union(sdf.Ellipsoid(c, (0.0082, 0.0062, 0.0082)))
            buttons.union(sdf.Ellipsoid(c + (0, -0.0055, 0), (0.0032, 0.002, 0.0032)), 0.002)
            ring = []
            for t in np.linspace(0, 2 * math.pi, 24):
                ring.append(chest_point(x + 0.0125 * math.cos(t), z + 0.0105 * math.sin(t), out=0.0028))
            cords.union(sdf.Tube(ring, 0.0026))
        line = [chest_point(x, z + 0.004 * math.sin(x * 60), out=0.0028) for x in np.linspace(-0.045, 0.045, 18)]
        cords.union(sdf.Tube(line, 0.0029), 0.002)
        line2 = [chest_point(x, z - 0.0062, out=0.0026) for x in np.linspace(-0.04, 0.04, 14)]
        cords.union(sdf.Tube(line2, 0.0021), 0.002)
        cords.union(sdf.Ellipsoid(chest_point(0.0, z - 0.002, out=0.0045), (0.0062, 0.0045, 0.0068)), 0.003)
    x, y, z = cords.coords()
    twist = 0.00045 * np.sin(x * 2200 + z * 1400)
    cords.d = (cords.d - twist).astype(np.float32)
    return buttons.mesh("Buttons"), cords.mesh("Frogging")


def build_wristband(side):
    _, _, a = (pose.as_np(v) for v in pose.hand_frame(side))
    s, e, w = (pose.as_np(v) for v in pose.arm_chain(side))
    fa = (w - e) / np.linalg.norm(w - e)
    bend = a - fa * (a @ fa)
    bend /= np.linalg.norm(bend)
    flat = np.cross(fa, bend)
    centre = e + (w - e) * 0.925
    r1, r2 = 0.0372, 0.0304
    vol = sdf.Volume(centre - 0.06, centre + 0.06, 0.0005)

    def ring(x, y, z):
        px, py, pz = x - centre[0], y - centre[1], z - centre[2]
        u = px * bend[0] + py * bend[1] + pz * bend[2]
        v = px * flat[0] + py * flat[1] + pz * flat[2]
        along = px * fa[0] + py * fa[1] + pz * fa[2]
        ell = np.sqrt((u / r1) ** 2 + (v / r2) ** 2) - 1.0
        radial = np.abs(ell * min(r1, r2)) - 0.0018
        bead = 0.0006 * np.cos(along * 2 * math.pi / 0.0065)
        return np.maximum(radial - bead, np.abs(along) - 0.0062) - 0.0008

    vol.union(sdf.Func(ring, centre - 0.06, centre + 0.06))
    return vol.mesh("Wristband." + side)
