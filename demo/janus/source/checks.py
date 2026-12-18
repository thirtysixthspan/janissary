"""Build diagnostics: which visible parts intersect, and the figure's overall extent.

Some overlaps are intended and hidden: garments tucked under the sash, the şalvar tucked
into the boots, the cap pressed onto the skull, fittings seated on their surfaces. Every
other overlapping pair is printed so a refinement pass can fix it.
"""

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ALLOWED = {
    frozenset(p)
    for p in [
        ("Kaftan", "Skirt"), ("Kaftan", "Sash"), ("Skirt", "Sash"), ("Skirt", "SashTails"), ("Sash", "SashTails"),
        ("Kaftan", "Head"), ("Bork", "Head"), ("Braid", "Bork"), ("Braid", "Head"), ("Kasiklik", "Bork"),
        ("Kasiklik", "Braid"), ("Plume", "Kasiklik"), ("Hair", "Head"), ("Salvar", "Skirt"), ("Salvar", "Kaftan"),
        ("Staff", "StaffBrass"), ("Banner", "StaffBrass"), ("Banner", "Staff"), ("Buttons", "Frogging"),
        ("Buttons", "Kaftan"), ("Frogging", "Kaftan"), ("AxeHaft", "AxeBrass"), ("AxeHaft", "AxeHead"),
        ("AxeHaft", "AxeLoop"), ("AxeLoop", "Sash"), ("AxeBrass", "AxeLoop"), ("Trim", "Skirt"),
        ("Eye.R", "Head"), ("Eye.L", "Head"), ("Hair", "Eye.R"), ("Hair", "Eye.L"),
        ("HairCards", "Hair"), ("HairCards", "Head"),
    ]
}
for side in ("R", "L"):
    ALLOWED |= {
        frozenset(("Arm." + side, "Kaftan")), frozenset(("Wristband." + side, "Arm." + side)),
        frozenset(("Boot." + side, "Salvar")), frozenset(("Boot." + side, "ToeCap." + side)),
        frozenset(("Boot." + side, "Sole." + side)), frozenset(("Boot." + side, "Iron." + side)),
        frozenset(("Sole." + side, "Iron." + side)), frozenset(("ToeCap." + side, "Sole." + side)),
    }


def _tree(obj):
    depsgraph = bpy.context.evaluated_depsgraph_get()
    ev = obj.evaluated_get(depsgraph)
    mesh = ev.to_mesh()
    mw = obj.matrix_world
    verts = [mw @ v.co for v in mesh.vertices]
    polys = [tuple(p.vertices) for p in mesh.polygons]
    tree = BVHTree.FromPolygons(verts, polys, all_triangles=False)
    lo = Vector((min(v.x for v in verts), min(v.y for v in verts), min(v.z for v in verts)))
    hi = Vector((max(v.x for v in verts), max(v.y for v in verts), max(v.z for v in verts)))
    ev.to_mesh_clear()
    return tree, lo, hi


def report(figure):
    objs = [o for o, _, _ in figure.objects.values() if o.type == "MESH"]
    trees = {o.name: _tree(o) for o in objs}
    names = sorted(trees)
    issues = 0
    for i, a in enumerate(names):
        ta, la, ha = trees[a]
        for b in names[i + 1:]:
            tb, lb, hb = trees[b]
            if any(ha[k] < lb[k] or hb[k] < la[k] for k in range(3)):
                continue
            hits = ta.overlap(tb)
            if hits and frozenset((a, b)) not in ALLOWED:
                issues += 1
                print("  overlap %-14s %-14s %d" % (a, b, len(hits)))
    lo = Vector((min(t[1].x for t in trees.values()), min(t[1].y for t in trees.values()), min(t[1].z for t in trees.values())))
    hi = Vector((max(t[2].x for t in trees.values()), max(t[2].y for t in trees.values()), max(t[2].z for t in trees.values())))
    print("  extent", tuple(round(v, 3) for v in lo), tuple(round(v, 3) for v in hi), "issues", issues)
    return issues
