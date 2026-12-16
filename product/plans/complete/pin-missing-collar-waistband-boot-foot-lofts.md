# Pin the missing collar, waistband, and boot-foot lofts in the runtime loft assertions

**Complexity: 1/10** — 4 requirements and 4 added part-name scenarios with no production lines added (p=3.31).

## Goal

Complete the runtime named-loft assertions so every lofted part the demo builds is pinned by name and by harness buffer geometry, because the current named-loft test lists ten of the fourteen loft mesh instances and leaves the linen collar and waistband asserted only by name in the detail test and each boot foot asserted nowhere, so a boot foot can disappear or the collar or waistband can stop being a loft while every loft test still passes.

## Requirements

1. The runtime named-loft test finds a mesh named `linen-collar` whose geometry is one of the harness buffer geometries, so the linen collar cannot stop being a loft or disappear without failing the checks.
2. The runtime named-loft test finds a mesh named `waistband` whose geometry is one of the harness buffer geometries, so the waistband cannot stop being a loft or disappear without failing the checks.
3. The runtime named-loft test finds a mesh named `right-boot-foot` whose geometry is one of the harness buffer geometries, so the right boot foot built inside the per-side boot loop cannot disappear or stop being a loft without failing the checks.
4. The runtime named-loft test finds a mesh named `left-boot-foot` whose geometry is one of the harness buffer geometries, so the left boot foot built inside the per-side boot loop cannot disappear or stop being a loft without failing the checks.

## Design decisions

- Extend only the existing part-name list in the named-loft runtime test in `scripts/demo-janus.test.mjs` with `linen-collar`, `waistband`, `right-boot-foot`, and `left-boot-foot`, reusing the existing per-name lookup and buffer-geometry membership assertions rather than adding a new test or harness mechanism.
- Change no behavior in `demo/janus/soldier.js`, because every added name is a deterministic runtime fact about geometry the harness already builds through `loftMesh`.
- Keep the hierarchy, detail, geometry-invariant, palette, no-network, startup, and vendored-bundle tests unchanged, because they already pass and cover their separate behaviors.
- Update the lofted-body verification section of `product/specs/three-js-soldier-demo.md` in prose only, naming no code, file, or helper, so the spec states that the named checks now cover the collar, waistband, and each boot foot.

## Preserved behavior

1. The successful startup path must still render once, set the first-frame flag, and hide the status slot, because the runtime traversal depends on that path building the whole figure. Representative existing test: `renders once, sets the first-frame flag, and hides the status on success` in `scripts/demo-janus.test.mjs`.
2. The palette-anchor substring test must keep passing unchanged, so the plain material zones stay pinned at the settled color anchors with no tuned values. Representative existing test: `uses plain MeshStandardMaterial zones at the palette anchors with no tuned values` in `scripts/demo-janus.test.mjs`.
3. The no-network substring test must keep passing unchanged, so the demo script still loads nothing from the network. Representative existing test: `loads nothing from the network` in `scripts/demo-janus.test.mjs`.
4. The vendored bundle integrity check must keep passing, including its fingerprint-before-evaluation order, so a tampered bundle still fails first. Representative existing test: `evaluates the vendored bundle as THREE revision 187 with RoomEnvironment` in `scripts/demo-janus.test.mjs`.
5. The geometry-invariant test must keep passing over every lofted buffer geometry, so finite positions and in-bounds integer indices stay pinned for all lofts including the newly named ones. Representative existing test: `keeps every lofted buffer geometry finite with in-bounds integer indices` in `scripts/demo-janus.test.mjs`.

## Assumptions

1. The named-loft test currently lists ten names and asserts each is defined and carries a harness buffer geometry: `for (const partName of ['torso', 'kaftan-bodice', 'kaftan-skirt', 'right-sleeve', 'left-sleeve', 'right-salvar-leg', 'left-salvar-leg', 'right-boot-shaft', 'left-boot-shaft', 'linen-placket'])` at `scripts/demo-janus.test.mjs:413`, with `expect(bufferGeometries.has(mesh.geometry)).toBe(true)` at `scripts/demo-janus.test.mjs:416`.
2. The linen collar is built as a loft with the exact name `linen-collar` at `demo/janus/soldier.js:284` through the `loftMesh` call starting at `demo/janus/soldier.js:276`.
3. The waistband is built as a loft with the exact name `waistband` at `demo/janus/soldier.js:323` through the `loftMesh` call starting at `demo/janus/soldier.js:315`.
4. Each boot foot is built inside the per-side boot loop as `sideName + '-boot-foot'` at `demo/janus/soldier.js:520`, producing `right-boot-foot` and `left-boot-foot` for the two sides.
5. The collar and waistband names currently appear only in the detail name list at `scripts/demo-janus.test.mjs:455` and `scripts/demo-janus.test.mjs:464`, which asserts names only and never buffer geometry.
6. The fake viewer records every buffer geometry through `FakeBufferGeometry` at `scripts/demo-janus.test.mjs:103`, so membership in `result.bufferGeometries` distinguishes lofts from tube, extrude, and primitive-detail meshes without any new fake API.

## Existing functionality

1. `runSoldierScript` already builds the whole figure on the success path and returns the scene and buffer geometries, and the named-loft test already traverses that scene by name at `scripts/demo-janus.test.mjs:407`, so extending its name list reuses the same mechanism with no new harness.
2. The geometry-invariant test already iterates every mesh whose geometry is a harness buffer geometry at `scripts/demo-janus.test.mjs:425`, so the newly named collar, waistband, and boot-foot lofts are already covered there for finiteness and index bounds.
3. The Vitest server project already includes script tests, so no test configuration change is needed for this test file.

## Implementation steps

1. In `scripts/demo-janus.test.mjs`, extend the part-name list in the test that builds the named loft meshes with runtime buffer geometry with `linen-collar`, `waistband`, `right-boot-foot`, and `left-boot-foot`, leaving every other assertion and test in the file unchanged and changing no behavior in `demo/janus/soldier.js`. Run `$janissary/scripts/run.mjs check-diff` — the task's `npm --silent run check:diff -- --quiet` equivalent for this change — and confirm the demo tests still pass.
2. Update `product/specs/three-js-soldier-demo.md` so its lofted-body verification section states in prose that the automated checks pin every lofted surface by name, including the linen collar, the waistband, and each boot foot, while keeping the existing statement that real WebGL rendering and placement still need manual browser inspection. Run `$janissary/scripts/run.mjs check-diff` again and confirm the changed files pass.

## Tests

- `scripts/demo-janus.test.mjs` named-loft test `builds the named loft meshes with runtime buffer geometry`: extend the name list per requirements 1 through 4 so the existing defined-mesh and buffer-geometry assertions cover all fourteen loft mesh instances the demo builds, including the boot feet built inside the per-side boot loop. Without the fix, deleting a boot foot or converting the collar or waistband to a non-loft mesh would leave every loft test green, because the boot feet are asserted nowhere and the collar and waistband are asserted by name only in the detail test; with the fix the same edits fail the named-loft assertions.
- Preserved behavior entries above name the existing startup success, palette-anchor, no-network, vendored-bundle, and geometry-invariant tests that must keep passing untouched.

## Out of scope

- Any change to `demo/janus/soldier.js`, `demo/janus/index.html`, the vendored bundle, or the demo's rendered appearance.
- Changes to the hierarchy, detail, geometry-invariant, palette, no-network, startup, or vendored-bundle tests beyond the named-loft list extension.
- Proving real WebGL rendering or final placement in an automated test; the manual browser check remains necessary, as the spec already states.
- Changes under `documentation/user-documentation/` or `documentation/developer-documentation/`, and any help page change, since no command, flag, or key binding changes.

## Verification

- Run `$janissary/scripts/run.mjs check-diff` and confirm lint passes for the changed test and spec files and the demo tests pass; run `npm --silent run check:diff -- --quiet` as the development check after each implementation step, never `npm run check`.
- Manual check: read the extended named-loft list and confirm it names all fourteen loft mesh instances built through `loftMesh` in `demo/janus/soldier.js`, including `linen-collar`, `waistband`, `right-boot-foot`, and `left-boot-foot`, and confirm `demo/janus/soldier.js` is untouched in the diff. Deleting a boot-foot loft call would make the named-loft test fail on the missing `right-boot-foot` or `left-boot-foot` mesh while the old list stayed green, which is the visible failure this change guards against.
