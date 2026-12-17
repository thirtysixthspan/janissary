<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Make the plume's rear-vane assertion inspect the vane geometry instead of mesh positions that are always zero.

Existing Issue: In the new "trims the hem all the way around and finishes the back of every part" test, expect(vanes.children.some((vane) => vane.position.z < 0.13)).toBe(true) reads each vane mesh's local position, which is always (0,0,0) because the vane geometry carries its coordinates, so the assertion cannot fail and proves nothing about the rear vanes. Severity: 2/10

Existing Risk: 3/10 - A later change that removes the rear vanes or collapses the plume to front-only geometry still passes, and the plan's front-and-back plume requirement regresses silently.

Proposal Risk: 1/10 - Reading the geometry vertices directly is exact; the only cost is a few more test lines.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2647 "make the rear-vane assertion check the vane geometry". In scripts/demo-janus.test.mjs replace the position check with one over the geometry: iterate plumeVanes.children, read each geometry's position attribute, and assert that the smallest z across all vanes is below 0.128 - 0.04 (a vane tip well behind the quill at mountZ 0.128) and the largest z is above 0.128 + 0.04, so both the front and rear vanes must exist; keep the existing card-depth assertions, which do read positioned meshes.
