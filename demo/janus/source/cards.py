"""Hair cards: thin alpha-textured strips that give hair and fringes soft, fine ends.

A card hangs from a root edge along a direction. Its texture holds strands along V, solid
at the root (v = 0) and tapering to fine tips, and the page renders it with alpha to
coverage, so the ends stay soft without sorting or flicker.
"""

import numpy as np

import meshkit as mk


def strip(name, roots, direction, length, segments=4, curl=0.0, u_scale=12.0):
    """A strip hanging from a polyline of root points. `direction` is a unit vector or one per root."""
    roots = np.asarray(roots, dtype=np.float64)
    dirs = np.broadcast_to(np.asarray(direction, dtype=np.float64), roots.shape)
    rows = []
    for j in range(segments + 1):
        t = j / segments
        bend = np.array([0.0, -curl, 0.0]) * t * t
        rows.append(roots + dirs * length * t + bend * length)
    grid = np.stack(rows, axis=0)
    along = np.concatenate([[0.0], np.cumsum(np.linalg.norm(np.diff(roots, axis=0), axis=1))])
    u = along / max(along[-1], 1e-6) * u_scale
    uv = np.stack(np.meshgrid(u, np.linspace(0, 1, segments + 1)), -1)
    return mk.object_from_grid(name, grid, closed_u=False, uv=uv)
