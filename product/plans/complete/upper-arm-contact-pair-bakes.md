# Bake the upper-arm contact pair

**Complexity: 3/10** — ~61 added lines (two pure helpers moved), 1 production file, 4 requirements, 3 test scenarios (p=4.41)

## Goal

The `['upperArms', 'torso']` contact pair never bakes: the `upperArms` matcher expects a hyphenated sleeve name while the sleeve loft is named without one, so the bake silently skips the pair. Give the sleeve a name the matcher resolves and make the contact table self-checking against the built figure, so any future unmatched pair fails a test instead of disappearing quietly.

## Requirements

1. The `['upperArms', 'torso']` contact pair resolves to at least one receiver mesh and at least one neighbour mesh, so its contact darkening is baked onto the upper sleeves.
2. Every `CONTACT_ZONES` receiver and neighbour name resolves to at least one mesh in the figure built by `createRenderHarness`, and a test fails when any does not.
3. The existing contact-table invariants keep holding: the exact pair list and order, no `staff` receiver, and `staff` as a neighbour.
4. Every existing figure, material-finishing, and render-harness test keeps passing.

## Design decisions

- Rename the upper-sleeve loft to `'upperSleeve-' + side` rather than relaxing the `upperArms` pattern to `/^upperSleeve/`. The hyphen before the side is the convention every other multi-side part already follows (`bootShaft-`, `salvarLeg-`, `wrist-band-`, `finger-`, `sashKnot-`), and a strict pattern keeps a future `upperSleeve...`-named helper from matching by accident.
- Move the pure matcher pair `partMeshPattern` and `meshesForPart` out of the IIFE into the top-level pure-helper section, beside `CONTACT_ZONES`. The file already defines its pure testable helpers there (a bare `node:vm` evaluation defines them), and the test then exercises the exact production matcher instead of a copy.
- Return the vm `context` from `createRenderHarness` so the test reads `CONTACT_ZONES` and `meshesForPart` from the same context that built the figure.

## Preserved behavior

1. `CONTACT_ZONES` keeps its exact content and order, with `staff` only ever a neighbour; pinned by 'bakes every contact pair with the staff only as a neighbour'.
2. Fold occlusion and location tints are still applied to every vertex-coloured figure mesh; pinned by 'binds the occlusion attribute to every vertex-coloured mesh and leaves the banner out'.
3. The page still builds and renders through the harness; pinned by 'builds the figure and studio through the render harness'.

## Assumptions

1. `demo/janus/soldier.js:1977` - `upperSleeve.name = 'upperSleeve' + side;` yields `upperSleeveLeft`/`upperSleeveRight`.
2. `demo/janus/soldier.js:3162` - `return /^upperSleeve-/;` requires a hyphen the name never has.
3. `demo/janus/soldier.js:3197` - `function meshesForPart(root, part)` is the only consumer of `partMeshPattern` and is used only by `bakeFigureOcclusion`.
4. `scripts/demo-janus.test.mjs:141` - `function createRenderHarness(options = {})` builds the full figure in a `node:vm` context and returns the scene it rendered.
5. `scripts/demo-janus.test.mjs:1608` - `upperArms: 'upperSleeve',` only checks that the source text contains a marker, which is why the dead pair passes today.

## Existing functionality

1. `demo/janus/soldier.js:899` - `var CONTACT_ZONES = [` is the pair table, already top-level and read by tests.
2. `demo/janus/soldier.js:890` - `function combinedDarkening(...)` shows the pure-helper section's style; the moved matcher joins it.
3. `scripts/demo-janus.test.mjs:875` - 'builds the figure and studio through the render harness' already proves a harness-built figure exposes named meshes for traversal.

## Implementation steps

1. In `demo/janus/soldier.js`, cut `partMeshPattern` and `meshesForPart` from the IIFE and paste them unchanged in the top-level pure-helper section after `CONTACT_ZONES`. Nothing changes behavior; `bakeFigureOcclusion` still calls them. Run `$janissary/scripts/run.mjs check-diff` and keep it green.
2. In `scripts/demo-janus.test.mjs`, add `context` to the object `createRenderHarness` returns, and rewrite the contact test's marker loop: take `CONTACT_ZONES` and `meshesForPart` from `harness.context`, build `createRenderHarness({ withObserver: true })`, get `figureRoot` from the scene, and assert for every pair and both names that `meshesForPart(figure, name).length` is greater than zero. Keep the table equality and staff invariants. Run the check: it must fail only on `upperArms`, proving the regression is caught.
3. In `demo/janus/soldier.js`, rename the sleeve loft to `'upperSleeve-' + side`. Run the check again and keep it green.

## Tests

`scripts/demo-janus.test.mjs`, the extended 'bakes every contact pair with the staff only as a neighbour':

- Table equality and staff-only-neighbour invariants stay (requirement 3).
- For each `CONTACT_ZONES` pair, both names resolve through the production `meshesForPart` against the harness-built `figureRoot` (requirements 1 and 2).
- Regression: at step 2, before the rename, the `upperArms` assertion fails because no mesh matches `/^upperSleeve-/`; after step 3 it passes.

## Out of scope

The other recorded pull-request entries: sash-knot self-occlusion, invisible cloth lining, the unused stubble zone, duplicate cuff mesh names, and the inline height-to-normal copy.

## Verification

`$janissary/scripts/run.mjs check-diff` passes after the rename, and the same test at the pre-rename step fails on `upperArms` only. Reading the final test shows the matcher and traversal are the production ones, so a name that matches nothing can no longer pass.
