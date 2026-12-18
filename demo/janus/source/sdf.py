"""Signed-distance modelling: sample a field on a voxel grid and mesh its zero level set.

Organic forms are built from primitives combined with polynomial smooth-min, so features
blend like sculpted clay instead of meeting at hard seams. Each primitive is evaluated only
inside its own bounding box (grown by the blend radius), which keeps dense grids cheap.
OpenVDB, bundled with Blender, turns the sampled field into a quad mesh.
"""

import math

import numpy as np
import openvdb as vdb

import meshkit as mk

BIG = 1.0


def smin(a, b, k):
    if k <= 0:
        return np.minimum(a, b)
    h = np.maximum(k - np.abs(a - b), 0.0) / k
    return np.minimum(a, b) - h * h * k * 0.25


def smax(a, b, k):
    return -smin(-a, -b, k)


def rot_from(x=None, y=None, z=None):
    """Rotation matrix with the given local axes (columns), completing a missing one."""
    given = [(i, np.asarray(v, dtype=np.float64)) for i, v in enumerate((x, y, z)) if v is not None]
    (ia, a), (ib, b) = given[0], given[1]
    a = a / np.linalg.norm(a)
    b = b - a * (a @ b)
    b = b / np.linalg.norm(b)
    cols = [None, None, None]
    cols[ia], cols[ib] = a, b
    ic = 3 - ia - ib
    # Right-handed completion: x = y × z, y = z × x, z = x × y.
    cols[ic] = np.cross(cols[(ic + 1) % 3], cols[(ic + 2) % 3])
    return np.stack(cols, axis=1)


class Prim:
    def __init__(self, lo, hi):
        self.lo = np.asarray(lo, dtype=np.float64)
        self.hi = np.asarray(hi, dtype=np.float64)

    def dist(self, x, y, z):
        raise NotImplementedError


def _local(x, y, z, centre, rot):
    dx, dy, dz = x - centre[0], y - centre[1], z - centre[2]
    if rot is None:
        return dx, dy, dz
    return (
        dx * rot[0, 0] + dy * rot[1, 0] + dz * rot[2, 0],
        dx * rot[0, 1] + dy * rot[1, 1] + dz * rot[2, 1],
        dx * rot[0, 2] + dy * rot[1, 2] + dz * rot[2, 2],
    )


class Ellipsoid(Prim):
    def __init__(self, centre, radii, rot=None, power=2.0):
        self.c = np.asarray(centre, dtype=np.float64)
        self.r = np.asarray(radii, dtype=np.float64)
        self.rot = None if rot is None else np.asarray(rot)
        self.p = power
        ext = np.full(3, self.r.max()) if rot is not None else self.r
        super().__init__(self.c - ext, self.c + ext)

    def dist(self, x, y, z):
        lx, ly, lz = _local(x, y, z, self.c, self.rot)
        if self.p != 2.0:
            p = self.p
            k0 = (np.abs(lx / self.r[0]) ** p + np.abs(ly / self.r[1]) ** p + np.abs(lz / self.r[2]) ** p) ** (1 / p)
            return (k0 - 1.0) * self.r.min()
        k0 = np.sqrt((lx / self.r[0]) ** 2 + (ly / self.r[1]) ** 2 + (lz / self.r[2]) ** 2)
        k1 = np.sqrt((lx / self.r[0] ** 2) ** 2 + (ly / self.r[1] ** 2) ** 2 + (lz / self.r[2] ** 2) ** 2)
        return k0 * (k0 - 1.0) / np.maximum(k1, 1e-9)


class RoundCone(Prim):
    """Capsule from a (radius ra) to b (radius rb), with an optional cross-section squash."""

    def __init__(self, a, b, ra, rb, squash=None):
        self.a = np.asarray(a, dtype=np.float64)
        self.b = np.asarray(b, dtype=np.float64)
        self.ra, self.rb = ra, rb
        self.squash = squash
        r = max(ra, rb)
        super().__init__(np.minimum(self.a, self.b) - r, np.maximum(self.a, self.b) + r)

    def dist(self, x, y, z):
        ab = self.b - self.a
        l2 = float(ab @ ab)
        px, py, pz = x - self.a[0], y - self.a[1], z - self.a[2]
        t = np.clip((px * ab[0] + py * ab[1] + pz * ab[2]) / max(l2, 1e-12), 0.0, 1.0)
        qx, qy, qz = px - ab[0] * t, py - ab[1] * t, pz - ab[2] * t
        if self.squash is not None:
            axis, factor = self.squash
            axis = np.asarray(axis, dtype=np.float64)
            along = qx * axis[0] + qy * axis[1] + qz * axis[2]
            qx = qx + axis[0] * along * (1 / factor - 1)
            qy = qy + axis[1] * along * (1 / factor - 1)
            qz = qz + axis[2] * along * (1 / factor - 1)
            scale = factor
        else:
            scale = 1.0
        r = self.ra + (self.rb - self.ra) * t
        return (np.sqrt(qx * qx + qy * qy + qz * qz) - r) * scale


class Tube(Prim):
    """Union of round cones along a polyline with per-point radii."""

    def __init__(self, points, radii, squash=None, k=0.0):
        pts = np.asarray(points, dtype=np.float64)
        rad = np.broadcast_to(np.asarray(radii, dtype=np.float64), (len(pts),))
        self.parts = [RoundCone(pts[i], pts[i + 1], rad[i], rad[i + 1], squash) for i in range(len(pts) - 1)]
        self.k = k
        lo = np.min([p.lo for p in self.parts], axis=0)
        hi = np.max([p.hi for p in self.parts], axis=0)
        super().__init__(lo, hi)

    def dist(self, x, y, z):
        d = None
        for p in self.parts:
            pd = p.dist(x, y, z)
            d = pd if d is None else smin(d, pd, self.k)
        return d


class Box(Prim):
    def __init__(self, centre, half, rot=None, rounding=0.0):
        self.c = np.asarray(centre, dtype=np.float64)
        self.h = np.asarray(half, dtype=np.float64)
        self.rot = None if rot is None else np.asarray(rot)
        self.round = rounding
        ext = np.full(3, np.linalg.norm(self.h)) if rot is not None else self.h
        super().__init__(self.c - ext, self.c + ext)

    def dist(self, x, y, z):
        lx, ly, lz = _local(x, y, z, self.c, self.rot)
        qx = np.abs(lx) - (self.h[0] - self.round)
        qy = np.abs(ly) - (self.h[1] - self.round)
        qz = np.abs(lz) - (self.h[2] - self.round)
        outside = np.sqrt(np.maximum(qx, 0) ** 2 + np.maximum(qy, 0) ** 2 + np.maximum(qz, 0) ** 2)
        inside = np.minimum(np.maximum(qx, np.maximum(qy, qz)), 0.0)
        return outside + inside - self.round


class Func(Prim):
    """Arbitrary distance function over a bounding box."""

    def __init__(self, fn, lo, hi):
        self.fn = fn
        super().__init__(lo, hi)

    def dist(self, x, y, z):
        return self.fn(x, y, z)


class Volume:
    def __init__(self, lo, hi, voxel):
        self.lo = np.asarray(lo, dtype=np.float64)
        self.voxel = voxel
        self.shape = tuple(int(math.ceil((h - l) / voxel)) + 1 for l, h in zip(lo, hi))
        self.d = np.full(self.shape, BIG, dtype=np.float32)

    def _block(self, lo, hi, pad):
        i0 = np.maximum(np.floor((np.asarray(lo) - pad - self.lo) / self.voxel).astype(int), 0)
        i1 = np.minimum(np.ceil((np.asarray(hi) + pad - self.lo) / self.voxel).astype(int) + 1, self.shape)
        if np.any(i1 <= i0):
            return None
        sl = tuple(slice(a, b) for a, b in zip(i0, i1))
        x = (self.lo[0] + np.arange(i0[0], i1[0]) * self.voxel).astype(np.float32)[:, None, None]
        y = (self.lo[1] + np.arange(i0[1], i1[1]) * self.voxel).astype(np.float32)[None, :, None]
        z = (self.lo[2] + np.arange(i0[2], i1[2]) * self.voxel).astype(np.float32)[None, None, :]
        return sl, x, y, z

    def _apply(self, prim, k, op, pad=None):
        pad = (k + 2 * self.voxel) if pad is None else pad
        blk = self._block(prim.lo, prim.hi, pad)
        if blk is None:
            return
        sl, x, y, z = blk
        pd = np.broadcast_to(prim.dist(x, y, z), self.d[sl].shape).astype(np.float32)
        self.d[sl] = op(self.d[sl], pd, k)

    def union(self, prim, k=0.0):
        self._apply(prim, k, smin)

    def subtract(self, prim, k=0.0):
        self._apply(prim, k, lambda a, b, kk: smax(a, -b, kk))

    def intersect(self, prim, k=0.0):
        blk = self._block(self.lo, self.lo + np.array(self.shape) * self.voxel, 0)
        sl, x, y, z = blk
        pd = np.broadcast_to(prim.dist(x, y, z), self.d.shape).astype(np.float32)
        self.d = smax(self.d, pd, k).astype(np.float32)

    def displace(self, fn):
        """Add a displacement (metres outward) computed from world coordinates."""
        sl, x, y, z = self._block(self.lo, self.lo + np.array(self.shape) * self.voxel, 0)
        near = np.abs(self.d) < 0.03
        disp = np.broadcast_to(fn(x, y, z), self.d.shape)
        self.d = np.where(near, self.d - disp, self.d).astype(np.float32)

    def sample(self, points, field=None):
        """Trilinear sample of the field (default: the current one) at world points."""
        field = self.d if field is None else field
        idx = (np.asarray(points, dtype=np.float64) - self.lo) / self.voxel
        i0 = np.clip(np.floor(idx).astype(int), 0, np.array(field.shape) - 2)
        t = np.clip(idx - i0, 0, 1)
        out = np.zeros(len(idx))
        for dx in (0, 1):
            for dy in (0, 1):
                for dz in (0, 1):
                    w = (t[:, 0] if dx else 1 - t[:, 0]) * (t[:, 1] if dy else 1 - t[:, 1]) * (t[:, 2] if dz else 1 - t[:, 2])
                    out += w * field[i0[:, 0] + dx, i0[:, 1] + dy, i0[:, 2] + dz]
        return out

    def coords(self):
        sl, x, y, z = self._block(self.lo, self.lo + np.array(self.shape) * self.voxel, 0)
        return x, y, z

    def mesh(self, name, adaptivity=0.0):
        band = 3.0 * self.voxel
        d = np.clip(self.d, -band, band)
        grid = vdb.FloatGrid(band)
        grid.copyFromArray(d, ijk=(0, 0, 0), tolerance=0)
        if adaptivity > 0:
            pts, tris, quads = grid.convertToPolygons(isovalue=0.0, adaptivity=adaptivity)
            faces = [tuple(int(i) for i in q) for q in quads] + [tuple(int(i) for i in t) for t in tris]
        else:
            pts, quads = grid.convertToQuads(isovalue=0.0)
            faces = [tuple(q) for q in quads.tolist()]
        verts = self.lo + np.asarray(pts, dtype=np.float64) * self.voxel
        return mk.object_from_faces(name, verts, faces, None, smooth=True)
