# Center Yusuf's limb skin weights on the knee, ankle, and elbow joints

**Complexity: 4/10** — ~22 added production lines across 2 files, 5 requirements and 5 scenarios (p=4.65)

## Goal

Correct the skin weights in Yusuf's Blender-built model so each limb segment follows its own bone and the smooth weight transition between adjacent bones centers on the anatomical joint instead of the middle of a bone. Regenerate the committed binary model from the committed Blender scripts and add regression coverage that decodes the shipped model's joint and weight attributes for the trousers, sleeves, and boots.

## Requirements

1. `chain_blend` in `demo/yusuf/source/figure.py` maps each joint's cumulative arc length to its true fraction of the chain path, takes one more point than bones, and centers each smoothstep blend band on the interior joint boundary where one bone ends and the next begins instead of scaling the arc position through uniform `len(bones) - 1` slices. `z_blend` stays unchanged.
2. Every limb caller passes one more point than bones: `_arm_weights` in `demo/yusuf/source/figure.py` appends `JOINTS[f'hand.{side}']` for its three arm bones; the trouser binding in `demo/yusuf/source/costume.py` uses the full hip-knee-ankle-foot chain through `_leg_weights` in `figure.py`; and the sleeve bindings keep using the corrected helper with shoulder, elbow, and cuff for upper arm and forearm so the sleeve transition centers on the elbow.
3. `demo/yusuf/yusuf.glb` is regenerated through `demo/yusuf/source/build.py` with Blender 5.3.1 so its `JOINTS_0` and `WEIGHTS_0` data carries the corrected weights while retaining the glTF 2.0 header, single skin, materials, and texture-free embedded shape.
4. `scripts/demo-yusuf.test.mjs` decodes the shipped model's trouser, sleeve, and boot primitives and asserts that trouser vertices between hip and knee are dominated by `thigh.*` rather than `shin.*`, vertices between knee and ankle are dominated by `shin.*`, vertices below the ankle are dominated by `foot.*`, and each sleeve's upper-arm-to-forearm blend band stays centered around its elbow. The existing model-size, source-size, top-level-GLB, embedded-resource, and malformed-BIN assertions keep passing unchanged.
5. A functional spec records the joint-centered limb skinning behavior for the Yusuf model.

## Design decisions

- `chain_blend` treats its points as a chain of `len(bones) + 1` joints: consecutive point pairs define the bones' spans, interior points define the joint boundaries, and each boundary sits at its cumulative arc length divided by the total chain length. The existing `blend` argument remains a normalized fraction of the whole chain, clamped to `0.02`–`0.9`, with its band centered on the boundary (`boundary - width / 2` to `boundary + width / 2`) and smoothstepped between the two adjacent bones. The owning bone gets full weight outside the bands.
- Reuse the existing `_leg_weights` helper for the trousers and import it beside the other `figure` helpers in `costume.py`; the helper already supplies the four-point hip-knee-ankle-foot chain and the `0.18` leg blend width.
- Keep the sleeve point chain at shoulder, elbow, and cuff with two bones and its `0.28` blend width, so the corrected helper centers the upper-arm-to-forearm band on the elbow.
- Use the glTF Y-up vertical coordinate (exported Blender Z) for vertical weight checks in the test: hip `0.92`, knee `0.50`, ankle `0.18`, foot `0.045`. The trousers stop at `0.225`, above the ankle, so the below-ankle `foot.*` dominance check decodes the boot primitives, which occupy that region and are bound to the foot bones.
- For the sleeve check, measure each vertex's closest-point arc fraction along the shoulder-elbow-cuff polyline and require mixed-weight vertices to stay within `0.16` of the elbow's arc fraction, with vertices farther than `0.16` outside the elbow band fully weighted to the adjacent single bone. The pre-fix left sleeve's mixed vertices reach `0.276` away from the elbow fraction.
- Preserve the existing test file's validator and its malformed-BIN fixture pattern; add the accessor decoder and weight assertions alongside them rather than changing existing assertions.

## Preserved behavior

1. The model stays a single valid glTF 2.0 binary at most 12 MB and the source tree stays at most 10 MB; the test `ships one GLB within the model budget and a source tree within its budget` pins the single top-level `.glb` and both byte budgets.
2. The glTF 2.0 header, embedded resources, skin, materials, and texture-free images remain valid; the test `ships a valid glTF 2.0 binary with embedded resources` pins the asset version, skin presence, material presence, and embedded image views.
3. A scratch copy whose BIN chunk length runs past the declared file length is still rejected; the test `rejects a scratch copy whose BIN chunk length runs past the declared length` pins the malformed-BIN failure path and fixture cleanup.
4. `z_blend` behavior for torso, neck, and other non-chain bindings stays byte-for-byte unchanged in `figure.py` because it is not edited.

## Assumptions

1. Blender 5.3.1 is installed at `/Applications/Blender.app/Contents/MacOS/Blender` and runs headless from the repository root with `BLENDER_USER_CONFIG`, `BLENDER_USER_SCRIPTS`, `BLENDER_USER_DATAFILES`, and `BLENDER_USER_EXTENSIONS` under `temp/blender/` and `PYTHONDONTWRITEBYTECODE=1`, as the existing `build.py` pipeline expects (`demo/yusuf/source/build.py:64` `def clear_scene():`, `:72` `def build_scene():`, `:91` `export.export_glb(target)`; `demo/yusuf/source/export.py:8` `def export_glb(output_path):`).
2. The shipped model carries one skin whose joint nodes include `thigh.L`, `thigh.R`, `shin.L`, `shin.R`, `foot.L`, `foot.R`, `upper_arm.L`, `upper_arm.R`, `forearm.L`, and `forearm.R`; the existing exported model's skin has 23 joints matching `rig.py`'s bone definitions (`demo/yusuf/source/rig.py:12` `def bone_definitions():`).
3. The existing model test runs in the Vitest `server` project through `vitest.config.ts:14` and can be run directly with `npm run test:server -- scripts/demo-yusuf.test.mjs`.
4. `check-diff` selects lint for changed lintable files and server tests when `scripts/` changes (`scripts/diff-checks.mjs:11` `const LINTABLE = /\.(?:ts|tsx|js|jsx|mjs|cjs)$/;`, `:52` `const touchesScripts = files.some((f) => f.startsWith('scripts/'));`, `:58` `if (touchesSrc || touchesScripts) checks.push(testCheck('test:server', ...));`), so both the test change and direct test run are verified.
5. `temp/` is gitignored (`temp/` in `.gitignore`) and available for Blender user directories and scratch files, so rebuilding does not add untracked files to the commit.

## Existing functionality

1. `demo/yusuf/source/figure.py` already defines the joint coordinates in `JOINTS` (`figure.py:16`) and `chain_blend` (`figure.py:430`), `_arm_weights` (`figure.py:471`), and `_leg_weights` (`figure.py:477`). The fix rewrites `chain_blend` in place and reuses the existing joint helpers.
2. `demo/yusuf/source/costume.py` already calls `chain_blend` for sleeve bindings (`costume.py:119`) and trouser bindings (`costume.py:248`), and imports `figure` helpers directly (`costume.py:8`), so only the trouser call and import change.
3. `demo/yusuf/source/build.py` already orchestrates `figure.py`, `costume.py`, `banner.py`, `rig.py`, and `export.py` and exports the single committed GLB; no pipeline change is needed.
4. `scripts/demo-yusuf.test.mjs` already has GLB header/chunk validation, a `binChunkOffset` helper (`scripts/demo-yusuf.test.mjs:95`), and a `temp/` fixture pattern, so the new test reuses that validation and fixture handling.
5. `product/specs/` holds the functional specs; no existing spec covers the Yusuf demo model, so the fix creates one.

## Implementation steps

1. Rewrite `chain_blend` in `demo/yusuf/source/figure.py` to compute interior joint boundary fractions from cumulative arc lengths and center each smoothstep band on its boundary, accepting one more point than bones. Update `_arm_weights` to append `JOINTS[f'hand.{side}']` and leave `z_blend` unchanged. Import `_leg_weights` in `demo/yusuf/source/costume.py` and bind each trouser leg to `_leg_weights(side)` instead of the three-point `chain_blend` call; keep sleeve bindings on `chain_blend` with their three-point chain. Run `$janissary/scripts/run.mjs check-diff` (or `npm --silent run check:diff -- --quiet`) after the change.
2. Regenerate `demo/yusuf/yusuf.glb` from the repository root with Blender 5.3.1 using freshly created `temp/blender/config`, `temp/blender/scripts`, `temp/blender/datafiles`, and `temp/blender/extensions` directories, `PYTHONDONTWRITEBYTECODE=1`, and the headless `--background --factory-startup --python-exit-code 1 --python demo/yusuf/source/build.py` invocation with no `--output` so it writes the committed default path. Confirm the build prints `5.3.1` and leaves no `__pycache__` under `demo/yusuf/source/`. Run `npm --silent run check:diff -- --quiet`.
3. Extend `scripts/demo-yusuf.test.mjs` with a GLB accessor decoder for the model's `POSITION`, `JOINTS_0`, and `WEIGHTS_0` data, then add tests covering trouser thigh/shin dominance by vertical span, boot foot dominance below the ankle, and sleeve elbow-centered blend bands. Run `npm --silent run check:diff -- --quiet` and `npm run test:server -- scripts/demo-yusuf.test.mjs`.
4. Create the functional spec under `product/specs/` describing joint-centered limb skinning for the Yusuf model, with no code, file paths, or implementation detail. Run `npm --silent run check:diff -- --quiet`.
5. Promote the plan from `product/plans/ready/` to `product/plans/complete/` with plain `mv`, and remove the resolved first entry from `product/backlog/pull-request.md` while preserving the remaining entries byte-for-byte.

## Tests

- `scripts/demo-yusuf.test.mjs`: add a `decodeGlb`/`readAccessor` helper pair and weight-extraction helper, plus two tests.
  - Trouser and boot test: decode `Costume_Trouser_L`, `Costume_Trouser_R`, `Costume_Boot_L`, and `Costume_Boot_R`; assert trouser vertices with Y strictly between knee (`0.50`) and hip (`0.92`) have `thigh.*` weight greater than `shin.*` and above `0.5`; vertices with Y strictly between ankle (`0.18`) and knee (`0.50`) have `shin.*` weight greater than `thigh.*` and `foot.*` and above `0.5`; boot vertices with Y below `0.18` have `foot.*` weight above `0.5`.
  - Sleeve test: decode `Costume_Sleeve_L` and `Costume_Sleeve_R`; convert glTF positions back to Blender axes `(x, -z, y)`, compute each vertex's closest-point arc fraction along shoulder-elbow-cuff, assert every vertex's upper-arm plus forearm weight sums to `1`, assert mixed upper/forearm vertices exist and all lie within `0.16` of the elbow's arc fraction, and assert vertices more than `0.16` outside that fraction have full weight on the single adjacent bone.
- Preserved tests in `scripts/demo-yusuf.test.mjs` remain unchanged and continue to pin model/source size budgets, glTF 2.0 embedded resources, and malformed-BIN rejection.
- Manual check: compare the regenerated GLB's vertex weights by running the direct model test and confirm the pre-fix model would fail the trouser thigh/ankle and sleeve elbow assertions.

## Out of scope

- Changing any Blender geometry, proportions, materials, pose, or rig bone layout.
- Adding animation clips or the Three.js page and viewer from later subplans.
- Editing `z_blend` bindings for the torso, neck, collar, frogging, or other non-chain meshes.
- Editing `documentation/user-documentation/` or `documentation/developer-documentation/`.
- Changing `package.json`, `package-lock.json`, `src/`, or `web/`.

## Verification

- Run `$janissary/scripts/run.mjs check-diff` and confirm the quiet run reports lint and the selected server test passing; also run `npm run test:server -- scripts/demo-yusuf.test.mjs` directly and confirm all tests pass, including the existing size, embedded-resource, and malformed-BIN assertions unchanged.
- Run the Blender rebuild command from the repository root with fresh `temp/blender/` user directories and `PYTHONDONTWRITEBYTECODE=1`; confirm it prints `5.3.1`, writes `demo/yusuf/yusuf.glb`, and leaves no `__pycache__` under `demo/yusuf/source/`. Inspect the GLB JSON header and skin count to confirm the glTF 2.0 header, single skin, materials, and texture-free shape remain intact.
- Decode the committed GLB's `JOINTS_0` and `WEIGHTS_0` for the trousers and sleeves and confirm the weight transitions sit at the knee, ankle, and elbow. A regression in the old behavior would show `shin.*` dominating vertices between hip and knee, `foot.*` dominating mid-shin, or the left sleeve blend crossing `0.5` near path fraction `0.5` instead of `0.688` at `elbow.L`.
- Read the new spec under `product/specs/` and confirm it states the joint-centered behavior for legs and sleeves in prose without code, file paths, or implementation details.
