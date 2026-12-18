# Keep the Yusuf comparison study on the plain-material scene build

**Complexity: 2/10** — 1 added line across 1 production file, 5 requirements, and 5 verification scenarios (p=3.95)

## Goal

Stop the Yusuf comparison study from invoking the full-material surface pass now that the shared scene builder defaults to baking. Pass the plain-material option from the study so it skips procedural material authoring, Cycles texture baking, and the bake's color-management changes, while the model build keeps its full-material default and every existing study option, destination rule, render setup, and pose render stays unchanged. The committed model and its automated test stay untouched.

## Requirements

1. The comparison study builds its scene through the plain-material path, so it skips the full-material surface finish and its Cycles texture bake and color-management settings. (Feature text: "Keep the plain-material comparison study from running the newly added full material bake."; Proposal: "In demo/yusuf/source/compare.py, call build.build_scene(plain=True) in main so the study skips materials.finish_scene along with the Cycles bakes and color-management changes it applies".)
2. The comparison study keeps its Workbench shading setup, silhouette comparison, view angles, pose helpers, and rendered outputs for the front, right profile, rear, and pose stills. (Proposal: "Leave the comparison study's CLI options, default temp/yusuf-study destination, output-path refusal, Workbench shading setup, and pose renders untouched.")
3. The comparison study keeps its existing command-line option, default study destination, workspace confinement, and refusal to write into the committed model directory. (Proposal: "Leave the comparison study's CLI options, default temp/yusuf-study destination, output-path refusal ... untouched.")
4. The model build keeps its full-material default path and its existing plain-material flag behavior unchanged. (Proposal: "while demo/yusuf/source/build.py keeps build_scene(plain=False) as the default full-material path and its --plain flag unchanged".)
5. The committed model and its automated model test remain unchanged, and a functional spec records the plain-material study behavior. (Proposal: "the committed demo/yusuf/yusuf.glb and scripts/demo-yusuf.test.mjs stay unchanged".)

## Design decisions

- Change only the comparison study's scene-builder call in `main` to request the plain-material build path. The shared builder already supports that path, so no new optional argument, module, or CLI option is added.
- Rely on the model build's existing default and plain-material branch as the single implementation of both scene modes; leave `build.py` untouched so the full-material default and `--plain` flag continue to behave exactly as before.
- Keep the study's existing render, pose, and output-path code untouched because the defect is confined to which scene-build mode the study requests.
- Do not add an automated test for the Blender script. The repository has no Python test harness, the model test covers the shipped artifacts only, and the review entry asks for direct Blender verification against a scratch study destination. Add a new functional spec because no existing spec covers the study's scene-build mode.

## Preserved behavior

1. The committed model stays the only top-level `.glb` in the model directory, remains within the model budget, carries valid glTF 2.0 embedded resources, and its source tree remains within budget; the tests `ships one GLB within the model budget and a source tree within its budget` and `ships a valid glTF 2.0 binary with embedded resources` pin it, and any change that adds a top-level model, breaks validation, or exceeds either budget must fail.
2. A scratch model copy whose binary chunk length runs past the declared length remains rejected; the test `rejects a scratch copy whose BIN chunk length runs past the declared length` pins it, and the unchanged model validation must keep rejecting it.

## Assumptions

1. Blender 5.3.1 is installed at `/Applications/Blender.app/Contents/MacOS/Blender` and runs the committed scripts headless from the repository root with user directories under `temp/` and `PYTHONDONTWRITEBYTECODE=1`; the version smoke test prints `5.3.1`. `demo/yusuf/source/compare.py:10-12` imports `bpy`, `numpy`, and `mathutils`.
2. `demo/yusuf/source/build.py:82` defines `build_scene(plain=False)`, calls `materials.finish_scene(objects)` only when `plain` is false at `:90-91`, and is called from the build `main` at `:103` with the parsed flag. `demo/yusuf/source/compare.py:232` calls `build.build_scene()` with no argument, so the study currently takes the full-material branch.
3. `demo/yusuf/source/materials.py:574` `finish_scene` switches the scene to Cycles, sets the view transform to `Standard` at `:581`, and prints `Material bakes:` at `:611`; `demo/yusuf/source/figure.py:71-87` `init_materials` already creates the plain materials with viewport diffuse color, metallic, and roughness values.
4. `demo/yusuf/source/compare.py:42-58` owns the study CLI and `temp/yusuf-study` default, `:70-95` sets up the Workbench render, and `:225-264` renders the front, right-profile, rear, and pose stills. The study already imports `build` at `:19`, so the fix needs no new import.
5. No automated test covers `demo/yusuf/source/compare.py`; `scripts/demo-yusuf.test.mjs` verifies the committed model and source tree as files only and runs in the Vitest server project. Prior Blender-script repairs verified behavior manually with scratch destinations under `temp/` and the existing model test.
6. No existing spec covers the comparison study's scene-build mode; `product/specs/` holds `yusuf-demo-model-validation.md`, `yusuf-demo-output-paths.md`, and `yusuf-limb-skinning.md` for this demo, so this fix creates a new spec for the plain-material comparison study.

## Existing functionality

1. `demo/yusuf/source/build.py:82` already provides the plain-material branch through `build_scene(plain=True)`, which initializes plain materials and returns the rig without running `materials.finish_scene`; reuse it at the study call site.
2. `demo/yusuf/source/compare.py:19` already imports `build`, and `main` at `:232` already calls the shared builder; change only the argument passed there.
3. `demo/yusuf/source/compare.py:225-264` already renders the required study stills and pose views into the resolved study destination; keep it intact.
4. `scripts/demo-yusuf.test.mjs` already pins the committed model budget and validation behavior; run it directly to confirm the untouched deliverable.
5. Blender headless execution with fresh user directories under `temp/` and `PYTHONDONTWRITEBYTECODE=1` is the established manual verification pattern for the Yusuf scripts.

## Implementation steps

1. In `demo/yusuf/source/compare.py`, change the `build.build_scene()` call in `main` to `build.build_scene(plain=True)`, leaving every other line of the script unchanged. Run `npm --silent run check:diff -- --quiet` (`$janissary/scripts/run.mjs check-diff`).
2. Verify the fix in Blender from the repository root with fresh user directories under `temp/`, `PYTHONDONTWRITEBYTECODE=1`, and a scratch study destination under `temp/`: confirm the run exits successfully, its log has no `Material bakes:` line, it prints the front, right-profile, rear, and pose captures, and the expected still files are written only under the scratch destination with no generated files in the source or model directories. Run `npm --silent run check:diff -- --quiet` (`$janissary/scripts/run.mjs check-diff`).
3. Create `product/specs/yusuf-demo-plain-comparison.md` describing in behavior-only prose that the study uses plain materials without the full-material bake or its color-management settings, keeps its still and pose renders, options, destination rules, and refusal behavior, and that the model build keeps its full-material default and plain-material export option. Run `npm --silent run check:diff -- --quiet` (`$janissary/scripts/run.mjs check-diff`).
4. Promote this plan from `product/plans/ready/` to `product/plans/complete/` with plain `mv`, remove the resolved first entry from `product/backlog/pull-request.md` while preserving the remaining entries and the file's existing structure, and publish the change to the pull request branch. Run `npm --silent run check:diff -- --quiet` (`$janissary/scripts/run.mjs check-diff`) before committing.

## Tests

- Add no automated test files. `scripts/demo-yusuf.test.mjs` stays byte-for-byte unchanged and `npm run test:server -- scripts/demo-yusuf.test.mjs` must keep passing, pinning the committed model budget and validation behavior.
- Manual Blender verification from the repository root with fresh Blender user directories under `temp/` and `PYTHONDONTWRITEBYTECODE=1`:
  - Run the comparison study with a scratch `--output-dir` destination under `temp/`; confirm exit status zero, no `Material bakes:` line in the log, and capture lines for front, right-profile, rear, pose-breath, both pose-look directions, and both pose-staff-rock directions.
  - Confirm the corresponding PNG stills exist under the scratch destination, no files were written inside the committed model directory, and no `__pycache__` or other generated files appeared in the source directory.
  - Confirm the study still refuses an outside-workspace destination and a destination inside the committed model directory with its existing error wording and nonzero exit, while the untouched model test continues to pass.

## Out of scope

- Changing the model build's default, `--plain` flag, material definitions, bake pipeline, or exported model.
- Changing the comparison study's CLI options, default destination, output-path validation, shading setup, view angles, silhouette comparisons, or pose helpers.
- Adding a Python or Blender automated test harness, or editing `scripts/demo-yusuf.test.mjs`.
- Editing `documentation/user-documentation/`, `documentation/developer-documentation/`, or `help/`; no command, flag, or key binding changes.
- Clearing or updating any other pull-request backlog entry, or changing the pull request description.

## Verification

- Run `npm --silent run check:diff -- --quiet` (`$janissary/scripts/run.mjs check-diff`) after each change and confirm it completes successfully.
- Run `npm run test:server -- scripts/demo-yusuf.test.mjs` and confirm every existing model test passes with `scripts/demo-yusuf.test.mjs` and `demo/yusuf/yusuf.glb` unchanged in `git diff`.
- Run the comparison study headless from the repository root with fresh Blender user directories under `temp/`, `PYTHONDONTWRITEBYTECODE=1`, and `-- --output-dir temp/yusuf-study-plain-check`; confirm the log contains the front, right-profile, rear, and pose capture lines and no `Material bakes:` line, the stills are written under `temp/yusuf-study-plain-check`, and `git status` shows no generated files under `demo/yusuf/`.
- Read `product/specs/yusuf-demo-plain-comparison.md` and confirm it describes the plain-material study build, unchanged study contract, and unchanged model build default in behavior-only prose without code, file paths, or implementation details.
