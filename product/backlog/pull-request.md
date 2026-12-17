<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Place the kaftan hem trim's openings and the front-parting cords at the front and back vent instead of the figure's sides.

Existing Issue: In demo/janus/soldier.js buildKaftanDetails the hem trim leaves its two gaps centred on section angles 0 and pi and the front-parting cords sit at plus and minus 0.3, but the skirt loft's Frenet frame puts angle 0 on the figure's right side (-x), pi/2 at the back and 3pi/2 at the front, so the trim runs across the front centre and the vent while both sides are bare. Severity: 6/10

Existing Risk: 5/10 - The kaftan's front parting and its vent are covered by a brass band and the sides are untrimmed, and the new test only checks the trim's z extent, so nothing catches it before it ships.

Proposal Risk: 2/10 - Moving the two gap centres to 3pi/2 and pi/2 puts the trim on the intended boundary, with only the gap widths left to tune by eye.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2647 "place the hem trim gaps and front-parting cords at the front and back vent". In demo/janus/soldier.js buildKaftanDetails keep the loftSurface(0.975, angle) sampling but centre one band's gap on the front (3*Math.PI/2) and the other on the vent (Math.PI/2): run the first band from 3*Math.PI/2 + gapFront around the figure's left side to Math.PI/2 - gapVent, and the second from Math.PI/2 + gapVent around the right side to 3*Math.PI/2 - gapFront, and move the front-parting tubes to 3*Math.PI/2 plus and minus gapFront. In scripts/demo-janus.test.mjs extend the hem test so it fails on the current placement: walk the hemTrim vertices and assert none has |x| < 0.02 with z > 0.2 (front centre clear) and none has |x| < 0.02 with z < -0.2 (vent clear), while the trim still reaches both sides (some vertex with |x| > 0.3). The sentence in product/specs/janus-demo.md about the trim running unbroken front and back to the vent then matches the code and needs no edit.


* Drape the sash tails over the front of the kaftan skirt instead of clamping them to a fixed depth.

Existing Issue: In demo/janus/soldier.js buildSash each tail samples skirtPointAt(skirtT, plus or minus 0.16), which is the side of the skirt where the surface z is negative, and then clamps z to Math.max(0.15, ...), so the sampled surface is always discarded and the tails hang at z 0.15 while the skirt's front grows from 0.115 at the waist to about 0.24 at the hem. Severity: 5/10

Existing Risk: 4/10 - Below roughly 0.46 m the tails are inside the closed skirt and vanish for half their length, so the promised knee-length tails read as broken cloth from most angles.

Proposal Risk: 2/10 - Following the front surface keeps them visible; whether they still read as hanging cloth is a matter for the visual check.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2647 "drape the sash tails on the front of the kaftan skirt". In demo/janus/soldier.js buildSash sample the skirt at the front angle (3*Math.PI/2 with a small side offset per tail) and set each tail point's z from the sampled front surface plus a small outward offset (for example front.z + 0.012) instead of Math.max(0.15, ...), keeping the first point at the lower knot's depth so the tail emerges from the knot and keeping the x drift. Extend scripts/demo-janus.test.mjs with a containment check in the style of the existing back-seam test: for every vertex of sashTail-Left and sashTail-Right, raycast the kaftanSkirt from z + 1 toward -z and assert the vertex z is at or in front of the first hit, so a tail sunk inside the skirt fails.


* Seat the boot finish details on the boot shaft and sole surfaces so the hobnails, sole plate, ankle creases, and side studs actually show.

Existing Issue: In demo/janus/soldier.js buildBoots the new sole plate (y 0.003-0.013) and hobnails (y 0-0.006) sit entirely inside the existing 22 mm sole box (y 0-0.022), the crease tubes at x/z radius 0.055/0.045 lie inside the boot shaft whose half-width reaches 0.08 and half-depth 0.07 at those heights, and the studs use a fixed 0.067 offset while the shaft's half-width tapers from about 0.065 to 0.058, so the middle stud floats clear of the leather. Severity: 4/10

Existing Risk: 3/10 - product/specs/janus-demo.md promises hobnailed soles, ankle creases, and side studs that never render, and the hidden meshes still cost draw calls and shadow passes.

Proposal Risk: 1/10 - Deriving each detail's offset from the sampled boot surface makes it visible by construction; only the chosen offsets remain a matter of taste.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2647 "seat the boot details on the boot shaft and sole surfaces". In demo/janus/soldier.js buildBoots compute the shaft's half-width and half-depth at each detail's height with the same profileAt('boots', height) expression the shaft loft uses, place the side studs just proud of that surface instead of at a fixed 0.067, and seat the ankle crease points on the same surface (or drop the duplicate crease tubes in favour of the shaft's own fold ridges); raise the new sole plate to sit on the existing sole box's top (y 0.022) and hang the hobnails from its underside so their heads protrude below the box's bottom, or replace the box with the plate and nails. In scripts/demo-janus.test.mjs name the foundation sole box and the shaft if needed, then assert through world-space Box3 values that each hobnail's minimum y is below the sole box's minimum y and that each stud's inner end lies inside the shaft's bounding box, so the current buried placement fails.


* Make the plume's rear-vane assertion inspect the vane geometry instead of mesh positions that are always zero.

Existing Issue: In the new "trims the hem all the way around and finishes the back of every part" test, expect(vanes.children.some((vane) => vane.position.z < 0.13)).toBe(true) reads each vane mesh's local position, which is always (0,0,0) because the vane geometry carries its coordinates, so the assertion cannot fail and proves nothing about the rear vanes. Severity: 2/10

Existing Risk: 3/10 - A later change that removes the rear vanes or collapses the plume to front-only geometry still passes, and the plan's front-and-back plume requirement regresses silently.

Proposal Risk: 1/10 - Reading the geometry vertices directly is exact; the only cost is a few more test lines.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2647 "make the rear-vane assertion check the vane geometry". In scripts/demo-janus.test.mjs replace the position check with one over the geometry: iterate plumeVanes.children, read each geometry's position attribute, and assert that the smallest z across all vanes is below 0.128 - 0.04 (a vane tip well behind the quill at mountZ 0.128) and the largest z is above 0.128 + 0.04, so both the front and rear vanes must exist; keep the existing card-depth assertions, which do read positioned meshes.
