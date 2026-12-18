# Derive Yusuf's baked material roughness from the figure palette

**Complexity: 3/10** — 25 added lines across 1 production file, 6 requirements, and 5 verification scenarios (p=4.61)

## Goal

Remove the duplicated roughness values from the Yusuf material bake specifications so the baked roughness maps and the plain-material study read one roughness value per material from the figure palette. Every current material keeps its roughness and bake-only settings, and the shipped model and plain-material path remain unchanged.

## Requirements

1. The baked Yusuf material surface reads each material's base roughness from its figure palette tuple instead of a separate bake-specification roughness value. (Proposal: "remove the duplicated rough entries from SPECS and initialize rough from the palette roughness unpacked as base_rough in _surface_graph, or otherwise read figure.PALETTE[name]'s roughness as the single source".)
2. The material bake specifications carry no roughness value; metallic continues to come from the palette tuple, and each material keeps its kind, resolution, bump, and sheen settings unchanged. (Proposal: "remove the duplicated rough entries from SPECS ... while leaving metallic, kind, resolution, bump, and sheen settings in place".)
3. Every one of the 24 material keys in the figure palette still maps to a bake specification, and every bake specification key maps to a palette entry, so all 24 materials are baked and every palette material is finished. (Proposal: "Confirm every material key in figure.PALETTE still maps to a SPECS entry".)
4. The 24 materials keep their current roughness values, and a scratch Blender rebuild with the repaired scripts prints the same `Material bakes: 24 materials, 72 packed textures` summary and produces a model with the same SHA-256 hash as the committed `demo/yusuf/yusuf.glb`. (Review: "the existing 24 materials keep their current values because every palette and SPECS roughness pair already matches"; Proposal: "a scratch Blender rebuild should continue to print the same material bake summary and produce the same model".)
5. The committed `demo/yusuf/yusuf.glb` and `scripts/demo-yusuf.test.mjs` remain unchanged and the model test keeps passing, while a scratch `--plain` build still produces its unchanged plain-material export and leaves the committed model untouched. (Proposal: "Confirm ... that the committed demo/yusuf/yusuf.glb, scripts/demo-yusuf.test.mjs, and the --plain path keep their behavior".)
6. A functional spec records that Yusuf's baked and plain materials share one roughness value per material while keeping their bake-only settings separate. (Follows the task's spec requirement for the repaired behavior.)

## Design decisions

- In `demo/yusuf/source/materials.py`, remove the `'rough'` entry from each of the 24 `SPECS` rows and change the roughness initialization in `_surface_graph` from `rough = spec['rough']` to `rough = base_rough`, reusing the palette roughness already unpacked as `base_rough`. Keep the palette unpacking, the `kind` selection, every material graph branch, and `res`, `bump`, `sheen`, and metallic handling untouched. With every palette and bake-specification pair already matching, generated node graphs and baked maps keep their current values.
- Do not add a runtime key-alignment check to `finish_scene`; all 24 palette keys already have matching `SPECS` entries and the reverse, and the review entry asks to confirm the mapping rather than add new failure behavior. Confirm the mapping during verification.
- Do not regenerate or commit `demo/yusuf/yusuf.glb` and do not change `scripts/demo-yusuf.test.mjs`: the roughness values are unchanged, so a scratch rebuild must match the committed hash. If it does not, stop and diagnose rather than replacing the model.
- Add no automated test for the Blender script. The repository has no Python test harness, the committed model test covers shipped artifacts only, and the source plan limits automated tests to the web deliverable; verify the repair through a scratch Blender rebuild, a scratch `--plain` build, and the unchanged model test.
- Create a new functional spec because no existing spec covers Yusuf's material roughness source; leave the existing model-validation, plain-comparison, output-path, and limb-skinning specs untouched.

## Preserved behavior

1. The committed model stays the single top-level `.glb` within the 12 MB model budget with its source tree within its 10 MB budget; the existing test `ships one GLB within the model budget and a source tree within its budget` pins it, and this repair must not alter the model files or budgets.
2. The committed model remains a valid glTF 2.0 binary with embedded resources; the existing test `ships a valid glTF 2.0 binary with embedded resources` pins it, and the repair must keep the regenerated scratch model matching it.
3. A scratch copy whose BIN chunk length runs past the declared length stays rejected; the existing test `rejects a scratch copy whose BIN chunk length runs past the declared length` pins it, and changing the material source must not disturb GLB validation.
4. A scratch copy with damaged embedded image data stays rejected; the existing test `rejects a scratch copy with damaged embedded image data` pins it, and the repair must leave the validator and committed model untouched.

## Assumptions

1. `demo/yusuf/source/figure.py:35` documents `PALETTE` as `# name: (sRGB 0-255 base colour, metallic, roughness)`, `:36-61` defines 24 material tuples, and `init_materials` at `:71-89` writes the tuple's third value to `bsdf.inputs['Roughness'].default_value` and `mat.roughness`.
2. `demo/yusuf/source/materials.py:13-38` defines `SPECS` with the same 24 material keys, each carrying `kind`, `res`, `rough`, `bump`, and optional `sheen`; `_surface_graph` at `:181-182` unpacks `rgb, base_metal, base_rough = palette` and at `:197` sets `rough = spec['rough']` instead of using `base_rough`.
3. Every one of the 24 palette keys maps to a `SPECS` entry and every `SPECS` key maps to a palette entry, and all 24 current roughness pairs match between the two tables (verified by reading the tables).
4. `demo/yusuf/source/materials.py:391-396` reads `spec.get('sheen')` and `spec['bump']`, `:451` reads `spec['res']`, and `finish_scene` at `:574-612` iterates `SPECS.items()` and resolves `figure.PALETTE[name]` at `:600`, so removing `rough` from `SPECS` leaves all other bake settings in use.
5. Blender 5.3.1 is installed at `/Applications/Blender.app/Contents/MacOS/Blender`, and a headless full scratch rebuild from this branch printed `Material bakes: 24 materials, 72 packed textures` and SHA-256 `64d367504eed51a82d0498cfebdddcf074e7b0bc11e9dcd119f59e5dc6c1e743`, matching the committed `demo/yusuf/yusuf.glb`; a baseline `--plain` scratch build printed SHA-256 `0690994db9048be3f79ba20ac666e278653cf69664edba5ca0dbfe329bb59dc8`.
6. `scripts/demo-yusuf.test.mjs` runs in the Vitest server project through `vitest.config.ts:14` and currently passes 54 tests with `npm run test:server -- scripts/demo-yusuf.test.mjs`; changes confined to `demo/yusuf/` are lint-checked by `npm --silent run check:diff -- --quiet` without selecting server tests, so the model test must also be run directly.
7. No existing spec under `product/specs/` covers the roughness source shared by Yusuf's baked and plain materials; the existing Yusuf specs cover model validation, plain comparison build, output paths, and limb skinning only.

## Existing functionality

1. `demo/yusuf/source/figure.py:36-61` already defines the single `PALETTE` tuple table with roughness as its third value, and `:71-89` uses that value for the plain materials.
2. `demo/yusuf/source/materials.py:181-182` already unpacks the palette tuple to `base_rough` in `_surface_graph` and `:197` currently overrides it with `spec['rough']`; reuse the existing unpacked value instead of adding another lookup or parameter.
3. `demo/yusuf/source/materials.py:599-601` already looks up `figure.PALETTE[name]` for each `SPECS` entry in `finish_scene`, so the palette is already the shared source available to the bake path.
4. `demo/yusuf/source/build.py:82-92` already provides the full-material default and the `--plain` path that skips `materials.finish_scene`; leave it unchanged.
5. The headless Blender rebuild command and the direct model test `npm run test:server -- scripts/demo-yusuf.test.mjs` are the existing verification paths for Blender-script repairs in this branch.

## Implementation steps

1. In `demo/yusuf/source/materials.py`, remove `'rough': <value>, ` from each of the 24 `SPECS` entries and change `rough = spec['rough']` in `_surface_graph` to `rough = base_rough`, leaving `rgb, base_metal, base_rough = palette`, metallic handling, `kind`, `res`, `bump`, `sheen`, and every node-graph branch unchanged. Run `$janissary/scripts/run.mjs check:diff` (`npm --silent run check:diff -- --quiet`).
2. Verify the key mapping and removed duplicate: inspect both tables to confirm 24 palette keys and 24 matching `SPECS` keys with no missing or extra keys and no remaining `rough` key in `SPECS`, and confirm no other `spec['rough']` reference remains. Run `$janissary/scripts/run.mjs check:diff`.
3. Run a headless full scratch build from the repository root with fresh Blender user directories under `temp/`, `PYTHONDONTWRITEBYTECODE=1`, and `demo/yusuf/source/build.py -- --output temp/yusuf-rebuild-after.glb`; confirm the log prints `5.3.1`, `Material bakes: 24 materials, 72 packed textures`, and the same SHA-256 as the committed `demo/yusuf/yusuf.glb`. Run a scratch `--plain` build to `temp/yusuf-plain-after.glb` and confirm its SHA-256 matches the baseline `0690994db9048be3f79ba20ac666e278653cf69664edba5ca0dbfe329bb59dc8`. Confirm `git status` shows no changes under `demo/yusuf/`. Run `$janissary/scripts/run.mjs check:diff` and `npm run test:server -- scripts/demo-yusuf.test.mjs`.
4. Create `product/specs/yusuf-material-roughness.md` with behavior-only prose stating that baked and plain Yusuf materials share one roughness value per material, that changing it updates both paths together, that bake-only settings stay separate, and that all 24 materials keep their current roughness values. Run `$janissary/scripts/run.mjs check:diff`.
5. Promote this plan from `product/plans/draft/` through `product/plans/ready/` to `product/plans/complete/` with plain `mv`, remove the resolved entry from `product/backlog/pull-request.md`, restoring the exact master comment-and-heading skeleton when no entries remain, and publish the fix to the pull request branch. Run `$janissary/scripts/run.mjs check:diff` before committing.

## Tests

- Add no automated test files. `scripts/demo-yusuf.test.mjs` stays byte-for-byte unchanged and `npm run test:server -- scripts/demo-yusuf.test.mjs` must keep passing all 54 tests, pinning the committed model budgets, embedded resources, malformed-BIN rejection, damaged-image rejection, accessor validation, and skinning behavior; this change touches no JavaScript or TypeScript test harness and the source plan excludes automated tests of Blender scripts.
- Manual Blender verification from the repository root with fresh Blender user directories under `temp/` and `PYTHONDONTWRITEBYTECODE=1`:
  - Run the default full-material rebuild to a scratch destination under `temp/`; confirm exit status zero, the log prints `Material bakes: 24 materials, 72 packed textures`, and the exported scratch file's SHA-256 equals the committed `demo/yusuf/yusuf.glb` hash `64d367504eed51a82d0498cfebdddcf074e7b0bc11e9dcd119f59e5dc6c1e743`.
  - Run a `--plain` build to a scratch destination under `temp/`; confirm exit status zero, its SHA-256 equals the baseline plain hash `0690994db9048be3f79ba20ac666e278653cf69664edba5ca0dbfe329bb59dc8`, and the committed model still has its hash.
  - Confirm the committed `demo/yusuf/yusuf.glb` and `scripts/demo-yusuf.test.mjs` have no git diff and no generated files appear under `demo/yusuf/`.
- Manual table check: confirm `figure.PALETTE` and `materials.SPECS` both contain the same 24 material keys, every palette material has a bake specification, no bake specification exists without a palette tuple, and no roughness key remains in `SPECS`.
- Run `npm --silent run check:diff -- --quiet` and confirm each change passes lint and selected checks, and run `npm run test:server -- scripts/demo-yusuf.test.mjs` directly because `demo/yusuf/` changes do not select server tests.

## Out of scope

- Changing material appearance, geometry, rig, animation, palette values, or any bake-only setting (kind, resolution, bump, sheen, metallic).
- Changing `demo/yusuf/source/build.py`, `export.py`, `compare.py`, other Blender scripts, the committed model, or `scripts/demo-yusuf.test.mjs`.
- Adding an automated Python or Blender test harness or runtime key validation.
- Editing `documentation/user-documentation/`, `documentation/developer-documentation/`, or `help/`; no command, flag, or key binding changes.
- Resolving any other backlog entry or changing the pull request description.

## Verification

- Run `$janissary/scripts/run.mjs check-diff` (quietly with `npm --silent run check:diff -- --quiet`) after each change and confirm it completes successfully.
- Run `npm run test:server -- scripts/demo-yusuf.test.mjs` and confirm all 54 existing tests pass with `scripts/demo-yusuf.test.mjs` unchanged in `git diff`.
- Run the headless full scratch rebuild from the repository root with fresh Blender user directories under `temp/`, `PYTHONDONTWRITEBYTECODE=1`, and `--output temp/yusuf-rebuild-after.glb`; confirm `5.3.1`, `Material bakes: 24 materials, 72 packed textures`, and SHA-256 `64d367504eed51a82d0498cfebdddcf074e7b0bc11e9dcd119f59e5dc6c1e743`. Run the scratch `--plain` build to `temp/yusuf-plain-after.glb` and confirm SHA-256 `0690994db9048be3f79ba20ac666e278653cf69664edba5ca0dbfe329bb59dc8`; confirm `git status --porcelain` shows no changes under `demo/yusuf/`.
- Check the two material tables and confirm the palette and bake specifications share all 24 material keys, every palette key has a specification, every specification key has a palette tuple, and the bake specifications contain no roughness values.
- Read `product/specs/yusuf-material-roughness.md` and confirm it describes the shared roughness source, separate bake-only settings, and preserved 24 material values in behavior-only prose without code, file paths, or implementation details.
