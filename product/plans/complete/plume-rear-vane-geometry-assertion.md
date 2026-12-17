# Make the plume's rear-vane assertion inspect the vane geometry

**Complexity: 1/10** — 0 production lines, 0 production files, 5 requirements, 2 scenarios (p=3.25)

## Goal

The "trims the hem all the way around and finishes the back of every part" test asserts the plume's rear vanes with `expect(vanes.children.some((vane) => vane.position.z < 0.13)).toBe(true)`. Each vane is a lofted mesh whose geometry carries every coordinate, so the mesh itself sits at the group origin and every `vane.position.z` is 0: the assertion is always true and proves nothing about the rear vanes. Replace it with an assertion over the vane geometry vertices so a plume that lost its rear vanes, or collapsed to front-only geometry, fails the test.

## Requirements

1. The rear-vane assertion reads the `position` attribute of every `plumeVanes` child's geometry instead of each child mesh's `position`.
2. The smallest z across all vane vertices is below `0.128 - 0.04` (0.088), proving a vane tip reaches well behind the quill mounted at z 0.128.
3. The largest z across all vane vertices is above `0.128 + 0.04` (0.168), proving a vane tip reaches well in front of it, so both front and rear vanes must exist.
4. The existing plume card-depth assertions are kept unchanged; those cards really are positioned meshes.
5. The test passes on the current soldier and would fail if the rear vanes were removed.

## Design decisions

- Collect the z coordinates in one pass over `vanes.children`, reading each child's `geometry.getAttribute('position')` with `position.getZ(index)`, then assert on `Math.min(...depths)` and `Math.max(...depths)`. This mirrors the `trimVertices` scan already in the same test, which reads hem-band geometry attributes rather than mesh positions.
- Bound the rear and front reach with `0.128 ± 0.04`: the widest vane level reaches about 0.09 from the quill before half-depth, so real vanes clear both bounds with margin, while a front-only plume (`outZ >= 0`) never goes below mountZ minus half-depth and fails the rear bound.
- Keep the assertion inside the existing test rather than adding a new one: that test already owns the plume's front-and-back finish, and the backlog entry asks for a replacement of this check.

## Preserved behavior

1. The card-depth assertions continue to prove the plume cards sit both in front of and behind the quill: `expect(Math.max(...cardDepths)).toBeGreaterThan(0.13)` and `expect(Math.min(...cardDepths)).toBeLessThan(0.13)`. Regression: dropping or weakening them while touching the neighboring vane check. The test `trims the hem all the way around and finishes the back of every part` in `scripts/demo-janus.test.mjs` pins it.
2. The hem trim assertions in the same test continue to pass unchanged. Regression: an edit that reorders or removes the trim checks. The same test pins it.

## Assumptions

1. `demo/janus/soldier.js:1476` builds each vane with `loftMesh(...)`, and `demo/janus/soldier.js:463` returns `new THREE.Mesh(loftGeometry(options), materials[zone])` without setting a position, so the mesh position is the zero vector while the geometry holds the spine coordinates.
2. `demo/janus/soldier.js:1440` mounts the plume at `var mountZ = 0.128;`.
3. `product/specs/janus-demo.md:36` already describes the plume as "layered front and back", so the spec text needs no change.

## Existing functionality

1. The `trimVertices` scan at `scripts/demo-janus.test.mjs:1153` already walks geometry position attributes with `position.getX/getY/getZ`; the new vane check reuses that pattern.

## Implementation steps

1. In `scripts/demo-janus.test.mjs`, keep `const vanes = scene.getObjectByName('plumeVanes');` and replace the single `vane.position.z` assertion with a scan of every child's geometry position attribute, collecting z values, followed by the rear and front bound assertions from Requirements 2 and 3. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- `scripts/demo-janus.test.mjs` (Vitest `server` project):
  - The existing test passes with the repaired assertion on the current soldier, which has vanes at every azimuth.
  - The repaired assertion is not vacuous: every `vane.position.z` is 0 (the old check was always true), while the geometry minimum is below 0.088 and the maximum above 0.168.
  - A scratch run with the vanes limited to `outZ >= 0` (front-only) fails the rear bound; revert the scratch edit afterwards.

## Out of scope

- Changing `demo/janus/soldier.js` or the plume's runtime geometry.
- Spec changes: behavior is unchanged and `product/specs/janus-demo.md` already describes the plume as layered front and back.
- Any other assertion in the demo test suite.

## Verification

- Run `$janissary/scripts/run.mjs check-diff`.
- Run `npx vitest run scripts/demo-janus.test.mjs -t "trims the hem all the way around"`: it passes with the repaired assertion, and a scratch front-only vane variant makes the rear bound fail while the old position check still passes.
