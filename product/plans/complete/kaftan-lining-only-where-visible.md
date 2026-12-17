# Show the kaftan lining only where the camera can see it

**Complexity: 3/10** — ~6 added production lines in one file, 5 requirements, and 3 test scenarios (p=4.07).

## Goal

The kaftan carries BackSide lining meshes that share their outer mesh's geometry on the skirt panels, the back vent, the standing collar, and the folded cuffs. The skirt is a loft closed at both ends, the collar an extruded solid, and the vent a flat strip lying on the skirt, so their outer front faces always occlude the lining: the promised darker interior at the front opening never appears and each lining is an invisible second mesh that still casts shadows and passes a structural test. Only the cuff ring, which is open around the forearm, lets the camera reach its inner wall. Prove per surface whether the lining can be seen, keep the one that shows, and remove the ones that cannot, so no lining is left pretending to line a closed surface.

## Requirements

1. From an outside camera, the cuff lining is reachable: a ray cast toward a cuff-lining vertex has that lining as its first hit on the figure. (Feature text: "Make the cloth lining visible or remove it".)
2. No lining mesh is built for the skirt panels, the back vent, or the collar, since no outside ray can ever reach their back faces. (Feature text: "every lined outer surface is closed, so its back faces can never be seen".)
3. The kaftan's back centre seam and vent keep the dark inset material and their placement on the skirt's outer surface as the visible interior treatment.
4. `MATERIAL_ZONES.lining` remains, used only by the cuff lining, and the lining material keeps sharing the wool-green maps.
5. The eye finish constants (`EYE_CLEARCOAT`, `EYE_CLEARCOAT_ROUGHNESS`) are unchanged.

## Design decisions

- Decide each surface separately instead of deleting or keeping the lining as a whole: a raycast from outside shows the cuff lining is the only one the camera can reach, so the cuffs keep it while the skirt, vent, and collar lose it. This satisfies "visible or removed" without discarding a working detail. (Evidence gathered before the fix: over about 50,000 rays from five heights and sixteen azimuths aimed at lining vertices, the first figure hit was the cuff lining 2,354 times, the skirt lining 90 times only where rays grazed the cap or waist, the vent lining twice, and the collar lining never.)
- Remove `LINING_PARTS` entirely rather than shrink it: with one lined surface it no longer names a set, and its `frontOpening` claim - the false premise that the closed skirt shows the panel lining at the front - disappears with it.
- Keep the lining material, the lining zone, and `addLining`, because the cuff lining still needs the darker BackSide material and the shared-geometry transform.
- Leave the skirt closed and the vent a surface strip: opening the front or cutting a vent slit would change the sculpted, closed cloth the spec describes, and the entry accepts removal as a resolution.

## Preserved behavior

1. The figure still builds and the viewer still starts, sizes, and hides the loading line. Representative test: `constructs the renderer, sizes it to the viewer, and hides the loading line`.
2. Every figure mesh still casts and receives shadows, the remaining cuff linings included. Representative test: `casts and receives shadows on every figure mesh, banner included`.
3. The back seam and vent still lie on the skirt's outer surface. Representative test: `lays the back seam and vent outside the skirt surface`.
4. The kaftan still shows a front parting with its cords, a hem trim gap, and the sash tails over the front. Representative test: `keeps every sash tail vertex in front of the skirt surface`.

## Assumptions

1. `demo/janus/soldier.js:3329` - `function addLining(THREE, materials, outer, parent, name)` copies the outer position, quaternion, and scale and adds the lining to the outer's parent, so a lining is only ever as visible as the outer geometry allows.
2. `demo/janus/soldier.js:3725` - `for (let cuff of kaftanDetails.cuffs) addLining(THREE, materials, cuff, cuff.parent, 'kaftanCuffLining');` is the only remaining lining construction after the fix.
3. `scripts/demo-janus.test.mjs:141` - `function createRenderHarness(options = {})` runs the real soldier script against the real Three.js bundle and returns `scene`, `THREE`, and `context`, so a raycast test needs no new browser infrastructure.
4. `scripts/demo-janus.test.mjs:1503` - the zone-table test already lists `lining` among the material zones, which stays true because the cuff lining still uses it.

## Existing functionality

1. `scripts/demo-janus.test.mjs`'s `demo/janus kaftan back detail` test already builds a harness and raycasts against the figure with `THREE.Raycaster`, so the visibility test reuses that pattern.
2. `demo/janus/soldier.js:1204` - `function createLiningMaterial(THREE, maps)` already produces the darker BackSide material from the shared wool-green maps, so nothing new is needed for the cuff lining.

## Implementation steps

1. In `scripts/demo-janus.test.mjs`, replace the four-surface lining assertions: keep the eye-finish test with only its eye constants, and make the finished-figure lining test collect every mesh whose material is named `lining`, require exactly the two cuff linings (one per folded cuff, BackSide, sharing geometry with a `kaftanCuff*` sibling), and require `kaftanSkirtLining`, `kaftanVentLining`, and `kaftanCollarLining` to be absent. Add the cuff visibility test that casts rays from an outside camera toward cuff-lining vertices and requires the lining to be the first figure hit at least once. Run `$janissary/scripts/run.mjs check-diff`.
2. In `demo/janus/soldier.js`, delete the `LINING_PARTS` table and replace the lining-targets block in `buildFigure` with a loop that adds a lining only to each entry of `kaftanDetails.cuffs`, naming it `kaftanCuffLining`, with a comment saying why the other surfaces are not lined. Run `$janissary/scripts/run.mjs check-diff`.
3. In `product/specs/janus-demo.md`, name the cuff lining as the visible interior in the uniform sentence. Run `$janissary/scripts/run.mjs check-diff`.
4. Remove the resolved entry from `product/backlog/pull-request.md`, promote this plan to `product/plans/complete/`, and run `$janissary/scripts/run.mjs check-diff` once more before publishing.

## UI design

1. The kaftan's front, vent, and standing collar lose an invisible second mesh; no visible surface changes, and the dark inset vent and seam still read as the interior treatment.
2. Looking into the folded cuffs from outside still shows the darker green lining inside the ring instead of a hole through the cloth.

## Tests

`scripts/demo-janus.test.mjs`:

- `shows the cuff lining from outside instead of a hole`: from camera `(0, 0.5, 2)`, rays toward every twentieth cuff-lining vertex must have the lining as their first hit on the figure at least once (requirement 1). Regression: if the cuff ring were closed or the lining removed, no ray could first-hit it.
- `lines only the cuffs, whose inner wall the camera can see`: exactly two lining meshes exist, both named `kaftanCuffLining`, BackSide, sharing geometry with a `kaftanCuff*` sibling; the skirt, vent, and collar linings are absent (requirements 2 and 4).
- `keeps the glossy eye finish`: the eye constants are unchanged (requirement 5).
- The existing zone-table test keeps `lining` in the material zone list (requirement 4).

## Out of scope

- The other recorded pull-request entries: the unused stubble zone, duplicate cuff mesh names, and the inline height-to-normal copy.
- Opening the skirt at the front parting or cutting the vent into a real slit; the spec describes the kaftan as closed on every side.
- Editing `documentation/user-documentation/` or `documentation/developer-documentation/`.

## Verification

`$janissary/scripts/run.mjs check-diff` passes. The new visibility test fails if the cuff lining is removed or the cuff ring is made closed, and the lining-absence assertions fail if a lining returns to the skirt, vent, or collar. Manual check: open `demo/janus/index.html` in a browser with WebGL and turn the figure; the front parting, vent, and collar show plain outer cloth with the dark inset vent, and looking into a folded cuff shows the darker green inner wall instead of a see-through hole.
