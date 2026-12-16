# Assert lofted-body runtime geometry and hierarchy in demo tests

**Complexity: 2/10** — 8 requirements and 4 runtime test scenarios with no production lines added (p=3.72).

## Goal

Replace the demo tests' name-presence substring checks for the lofted clothed body with runtime assertions over the figure the test harness actually builds, so a corrupted loft or a missing clothing part fails the automated checks instead of passing silently until a manual rendering check. The demo script's behavior does not change; only the test harness and its assertions learn to inspect the built scene.

## Requirements

1. The demo test harness returns the scene passed to the fake renderer's render call and the list of buffer-geometry instances created during the run, so tests can traverse the built figure instead of discarding it.
2. A runtime hierarchy assertion traverses the returned scene recursively and finds the `figure`, `linen-undershirt`, `kaftan`, `şalvar`, `boots`, `right-wrist`, and `left-wrist` groups the built figure carries.
3. The same traversal finds the named loft meshes `torso`, `kaftan-bodice`, `kaftan-skirt`, `right-sleeve`, `left-sleeve`, `right-salvar-leg`, `left-salvar-leg`, `right-boot-shaft`, and `left-boot-shaft`, and finds no group named for a later part (`head`, `hands`, `headwear`, `sash`, `yatağan`, or `matchlock`).
4. For every mesh in the runtime tree whose geometry is one of the harness buffer geometries, the position attribute exists, every position value is finite, the index array is non-empty, and every index is an integer from zero to one less than the vertex count derived from the position values and item size.
5. Requirement 4 covers closed lofts, the open-arc bodice and placket, and capped lofts because the successful startup path builds the whole figure; assertions check only finiteness and index invariants, never exact coordinates, because the fake curve interpolates linearly where the real curve does not.
6. The layered detail names the substring test currently looks for (linen placket and collar, lapels, collar flaps, braid trim, frog closures and buttons, back seam, hem trim, back vent, cuffs, boot soles, heels, toe caps, heel counters, buckles, ankle creases, and boot back seams) are asserted against runtime mesh names instead of source substrings.
7. The palette-anchor and no-network substring tests stay unchanged, and no behavior in `demo/janus/soldier.js` changes.
8. The demo behavior spec gains a concise section stating that the automated checks verify the built figure's hierarchy and loft geometry invariants and that real rendering and placement still need manual browser inspection.

## Design decisions

- Extend `runSoldierScript` in `scripts/demo-janus.test.mjs` only: record each fake buffer geometry as it is constructed and return the render-call scene plus that geometry list, because the harness already captures the render calls and discards everything else.
- Identify loft geometry by membership in the returned buffer-geometry list rather than by duck-typing, so tube, extrude, sphere, box, and torus fakes are never mistaken for lofts.
- Traverse groups and meshes recursively through their `children` arrays, tolerating scene children such as lights and meshes that carry no children, and collect every named node for the hierarchy, named-mesh, detail, and later-part-absence assertions.
- Derive the vertex count from the position attribute's values length divided by its item size, and assert each index against that count, which is the exact invariant an out-of-bounds open-arc or cap index violates.
- Keep the construction-mechanism substrings that runtime state cannot show (geometry and curve API names, fold options, and the capped-loft option) in the first lofted-body test, removing only its part-name substring loop.
- Add no production code, no new test file, and no configuration change, because the Vitest server project already includes the script tests.

## Preserved behavior

1. The successful startup path must still render once, set the first-frame flag, and hide the status slot, because the runtime traversal depends on that path building the whole figure. Representative existing test: `renders once, sets the first-frame flag, and hides the status on success` in `scripts/demo-janus.test.mjs`.
2. The palette-anchor substring test must keep passing unchanged, so the plain material zones stay pinned at the settled color anchors with no tuned values. Representative existing test: `uses plain MeshStandardMaterial zones at the palette anchors with no tuned values` in `scripts/demo-janus.test.mjs`.
3. The no-network substring test must keep passing unchanged, so the demo script still loads nothing from the network. Representative existing test: `loads nothing from the network` in `scripts/demo-janus.test.mjs`.
4. The vendored bundle integrity check must keep passing, including its fingerprint-before-evaluation order, so a tampered bundle still fails first. Representative existing test: `evaluates the vendored bundle as THREE revision 187 with RoomEnvironment` in `scripts/demo-janus.test.mjs`.

## Assumptions

1. The fake renderer already records every render call: `const renderCalls = []` at `scripts/demo-janus.test.mjs:56`, pushed in the fake `render` at `scripts/demo-janus.test.mjs:67`, so the scene is `renderCalls[0][0]` on the success path.
2. The harness returns only recordings today: `return { status, canvas, window: windowFake, rendererCalls, setSizeCalls, renderCalls }` at `scripts/demo-janus.test.mjs:214`, and no scene or geometry list leaves the helper.
3. Fake groups carry recursive children and a name: `class FakeGroup` at `scripts/demo-janus.test.mjs:81` with `children = []` at `scripts/demo-janus.test.mjs:83` and `add(...children)` at `scripts/demo-janus.test.mjs:87`; fake meshes carry a name and geometry at `scripts/demo-janus.test.mjs:92`.
4. Fake buffer geometry stores attributes and index verbatim and computes no normals: `class FakeBufferGeometry` at `scripts/demo-janus.test.mjs:102`, with `setAttribute` at `scripts/demo-janus.test.mjs:105` and `setIndex` at `scripts/demo-janus.test.mjs:108`, so position and index invariants are exactly what the fake preserves.
5. The loft helper emits indexed geometry through those fakes: `geometry.setIndex(indices)` at `demo/janus/soldier.js:164` after `geometry.setAttribute('position', ...)` in `loftGeometry`, and `computeVertexNormals()` at `demo/janus/soldier.js:165` is a no-op in the fake.
6. The built hierarchy names are settled in the demo script: `figure.name = 'figure'` at `demo/janus/soldier.js:245`, `linenGroup.name = 'linen-undershirt'` at `demo/janus/soldier.js:248`, `kaftanGroup.name = 'kaftan'` at `demo/janus/soldier.js:290`, `salvarGroup.name = 'şalvar'` at `demo/janus/soldier.js:467`, `bootsGroup.name = 'boots'` at `demo/janus/soldier.js:469`, `rightWrist.name = 'right-wrist'` at `demo/janus/soldier.js:594`, and `leftWrist.name = 'left-wrist'` at `demo/janus/soldier.js:598`.
7. The named loft meshes are built through `loftMesh` starting at `demo/janus/soldier.js:169`, including `'kaftan-bodice'` at `demo/janus/soldier.js:302`, so every required mesh carries a fake buffer geometry.
8. The substring tests being replaced live in the lofted-body describe block: part names at `scripts/demo-janus.test.mjs:347`, group names at `scripts/demo-janus.test.mjs:366`, later-part absence at `scripts/demo-janus.test.mjs:369`, and detail names at `scripts/demo-janus.test.mjs:375`.

## Existing functionality

1. `runSoldierScript` already builds a fresh fake document, window, and viewer per run and executes the current demo script in a new context at `scripts/demo-janus.test.mjs:212`, so the runtime assertions reuse the same success path as the startup tests with no new harness.
2. The fake viewer already captures the rendered scene in its render calls at `scripts/demo-janus.test.mjs:67`, so returning that scene needs no new recording mechanism.
3. The Vitest server project already includes script tests at `vitest.config.ts:14` (`scripts/**/*.test.mjs`), so no test configuration change is needed.

## Implementation steps

1. In `scripts/demo-janus.test.mjs`, extend `runSoldierScript` to record every fake buffer geometry instance it creates and to return the scene from the first render call (or `null` when nothing rendered) alongside the existing recordings, without changing any fake's behavior. Run `$janissary/scripts/run.mjs check-diff` — the task's `npm --silent run check:diff -- --quiet` equivalent for this change — and confirm the existing tests still pass.
2. In the same test file, add small traversal helpers that walk the returned scene recursively and collect named nodes and meshes, then rewrite the lofted-body name-presence tests: keep the mechanism substrings (API names, fold options, cap option) in the first test without its part-name loop, keep the palette and no-network tests unchanged, and add runtime tests for the group hierarchy and later-part absence, the named loft meshes, the layered detail names, and the per-geometry finiteness and index-bounds invariants from requirements 2 through 6. Run `$janissary/scripts/run.mjs check-diff` again and confirm the demo tests pass.
3. Update `product/specs/three-js-soldier-demo.md` with the verification section from requirement 8, in prose describing user-visible behavior only and naming no code, file, or helper. Run `$janissary/scripts/run.mjs check-diff` again.

## Tests

- `scripts/demo-janus.test.mjs` lofted-body block: hierarchy traversal finds every group in requirement 2 and no later-part group from requirement 3; named-mesh traversal finds every loft mesh in requirement 3; detail traversal finds the runtime detail names in requirement 6; geometry assertions cover every buffer geometry in the returned tree per requirements 4 and 5, including the open-arc bodice and placket and capped lofts built on the success path.
- Preserved behavior entries above name the existing startup, palette, no-network, and vendored-bundle tests that must keep passing (requirement 7).

## Out of scope

- Any change to `demo/janus/soldier.js`, `demo/janus/index.html`, the vendored bundle, or the demo's rendered appearance.
- Exact loft coordinates, vertex normals, seams, or placement assertions, which the linear fake curve cannot support and real rendering still owns.
- Proving real WebGL rendering or placement in an automated test; the manual browser check remains necessary.
- Head, hands, headwear, sash, or weapon groups, which later subplans add and which this change deliberately asserts absent only as exact runtime names in the current slice.
- Changes under `documentation/user-documentation/` or `documentation/developer-documentation/`, and any help page change, since no command, flag, or key binding changes.

## Verification

- Run `$janissary/scripts/run.mjs check-diff` and confirm lint passes for the changed test and spec files and the demo tests pass; run `npm --silent run check:diff -- --quiet` as the development check after each implementation step.
- Manual check: read the new runtime assertions and confirm the vertex count is derived from the position attribute (values length over item size), every index is checked as an integer in bounds, and no exact coordinate is asserted. A corrupted open-arc or cap index in the loft helper would make the geometry test fail with an out-of-bounds index while the old substring tests stayed green, which is the visible failure this change guards against.
- Confirm `demo/janus/soldier.js` is untouched in the diff, so the startup-path tests and this change pin the same built figure.
