# Give the forearm sleeve and kaftan cuff meshes distinct names

**Complexity: 2/10** — ~3 production lines in 1 file, 6 requirements, 4 test scenarios (p=4.14)

## Goal

`buildArm` names its forearm sleeve loft `kaftanCuff<Side>`, but `buildKaftanDetails` already gives the folded lathe cuff on the same elbow pivot that exact name, and both cuff linings are named `kaftanCuffLining`. Different meshes answer to the same names, so `getObjectByName` returns an arbitrary first match and a later lookup or test can silently address the wrong part. Rename the sleeve and each lining so every mesh has its own name, keep the forearm contact zone matching both outer meshes, and pin the invariant with a test.

## Requirements

1. The forearm sleeve loft built in `buildArm` is named `forearmSleeve<Side>` (`forearmSleeveLeft`, `forearmSleeveRight`) instead of `kaftanCuff<Side>`.
2. The folded kaftan cuff built in `buildKaftanDetails` keeps its `kaftanCuff<Side>` name.
3. Each cuff lining is named after its outer cuff (`kaftanCuff<Side>Lining`), so the left and right linings no longer share one name.
4. `partMeshPattern('forearms')` still matches both the sleeve and the folded cuff, so the forearm-to-wrist-band contact bake keeps the same receivers.
5. A regression test walks the built figure and asserts every named mesh under `figureRoot` has a unique name.
6. Geometry, materials, and rendered appearance are unchanged.

## Design decisions

- Rename the sleeve, not the folded cuff: the cuff trim carried `kaftanCuff<Side>` first and reads as the kaftan cuff; the sleeve loft is the newer mesh that took the same name.
- Name each lining `cuff.name + 'Lining'`: the lining shares its outer cuff's geometry, parent, and transform, so deriving the name from the outer keeps the pair associated and side-specific without relying on array order.
- Keep `kaftanCuff` as a prefix match in `partMeshPattern('forearms')` and add `forearmSleeve`: both outer meshes are forearm surfaces that meet the wrist band, and the lining shares the cuff's geometry so its inclusion is inert.
- Assert uniqueness over meshes only, not groups or materials: the collision was between mesh names, which is what `getObjectByName` lookups address.

## Preserved behavior

1. The folded cuff and its lining still render at mid-forearm: "lines only the cuffs, whose inner wall the camera can see" pins two lining meshes, `BackSide` material, and matching outer geometry; regression: a rename that detaches a lining from its cuff.
2. Every contact zone still has both sides populated: "bakes every contact pair with the staff only as a neighbour" walks `CONTACT_ZONES` and requires `meshesForPart` to find meshes for each name; regression: a rename that empties the forearms or wristBands set.
3. Both cuff meshes still hang from the elbow pivots: "hangs every part from its pivot" asserts ancestry; regression: moving the sleeve to another pivot during the rename.
4. The figure still builds and renders through the harness: "builds the figure and studio through the render harness" pins construction; regression: a throw from the renamed lookups.

## Assumptions

1. `demo/janus/soldier.js:2143` - the sleeve loft takes the shared name: `cuff.name = 'kaftanCuff' + side;`
2. `demo/janus/soldier.js:2442` - the folded lathe cuff already owns it: `latheMesh(THREE, materials, 'wool-green', cuffProfile, 24, 'kaftanCuff' + side);`
3. `demo/janus/soldier.js:3807` - both linings share one name: `addLining(THREE, materials, cuff, cuff.parent, 'kaftanCuffLining');`
4. `demo/janus/soldier.js:1009` - the contact zone matches by prefix: `return /^kaftanCuff/;`
5. `scripts/demo-janus.test.mjs:1150-1151` - ancestry is checked through the ambiguous name: `expect(ancestry('kaftanCuffLeft')).toContain('elbowPivotLeft');`

## Existing functionality

1. `addLining` (`demo/janus/soldier.js:3411`) already takes the name as a parameter and copies the outer's geometry, parent, and transform; only the call site's argument changes.
2. `meshesForPart` (`demo/janus/soldier.js:1026`) resolves a contact zone through `partMeshPattern`; the pattern is the single place that maps a zone name to meshes.
3. `createRenderHarness` (`scripts/demo-janus.test.mjs:141`) already builds the complete figure and exposes its scene, so the uniqueness test needs no new harness.

## Implementation steps

1. In `demo/janus/soldier.js` inside `buildArm`, rename the sleeve mesh and give it its own name: `forearmSleeve.name = 'forearmSleeve' + side;`. Build with `$janissary/scripts/run.mjs check-diff`.
2. In the same file, widen the forearms pattern: `return /^(forearmSleeve|kaftanCuff)/;`. Build with `$janissary/scripts/run.mjs check-diff`.
3. In `buildFigure`, name each lining from its cuff: `addLining(THREE, materials, cuff, cuff.parent, cuff.name + 'Lining');`. Build with `$janissary/scripts/run.mjs check-diff`.
4. In `scripts/demo-janus.test.mjs`, update "hangs every part from its pivot" to assert both distinct names map to their elbow pivot, update "lines only the cuffs, whose inner wall the camera can see" to expect the side-specific lining names tied to `kaftanCuff(Left|Right)`, and add "gives every figure mesh a unique name" walking `figureRoot`. Build with `$janissary/scripts/run.mjs check-diff`.
5. Temporarily revert the sleeve name and confirm the new uniqueness test fails listing `kaftanCuffLeft` and `kaftanCuffRight`, then restore and confirm it passes.

## Tests

- `scripts/demo-janus.test.mjs` (Vitest `server` project):
  - New "gives every figure mesh a unique name": collects every named mesh under `figureRoot` and asserts the list has no duplicates; it fails before the fix with `kaftanCuffLeft`, `kaftanCuffRight`, and `kaftanCuffLining` each repeated.
  - Reworked "lines only the cuffs, whose inner wall the camera can see": each lining is named `<outer cuff name>Lining` and the two outer cuffs are `kaftanCuffLeft`/`kaftanCuffRight`.
  - Reworked "hangs every part from its pivot": `forearmSleeveLeft` and `kaftanCuffLeft` both resolve under `elbowPivotLeft`, and their right-side counterparts under `elbowPivotRight`.
  - Existing "bakes every contact pair with the staff only as a neighbour" pins that the forearms/wristBands zone still resolves meshes.

## Out of scope

- Changing cuff or sleeve geometry, materials, or placement.
- Renaming any other figure part; the new uniqueness test reports them if they ever collide.
- Spec changes: the demo spec describes what the visitor sees, and this changes only internal mesh names, so user-visible behavior is unchanged.
- Editing `documentation/user-documentation/` or `documentation/developer-documentation/`.

## Verification

`$janissary/scripts/run.mjs check-diff` for lint and the server Vitest project running `scripts/demo-janus.test.mjs`. Manual check: in the harness scene, `getObjectByName('kaftanCuffLeft')`, `getObjectByName('forearmSleeveLeft')`, and `getObjectByName('kaftanCuffLeftLining')` each return a distinct mesh; a lookup returning the same object for two names, or `undefined`, fails. Serving `demo/janus/` over local HTTP and viewing it in the attached browser must still show the folded cuff with its darker lining at mid-forearm.
