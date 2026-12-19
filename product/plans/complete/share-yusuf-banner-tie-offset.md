# Share the banner tie offset between Yusuf's banner geometry and bone chain

**Complexity: 2/10** — 1 added production line in 1 file, 5 requirements, and 4 verification scenarios with no new units (p=3.88)

## Goal

Remove the duplicate banner tie offset so the tied cloth edge in `demo/yusuf/source/banner.py` and the head of the `banner_1` bone in `demo/yusuf/source/rig.py` derive from the single `BANNER_TIE_X` definition in `rig.py`. The banner geometry currently recomputes `STAFF_X - 0.026` in `_banner_point`, so changing the tie point in `rig.py` would move the bone chain without moving the cloth edge and open a visible gap or shear at the staff. The refactor must leave every coordinate, weight, and committed model byte unchanged.

## Requirements

1. `_banner_point` in `demo/yusuf/source/banner.py` computes `inner_x` from `rig.BANNER_TIE_X` rather than its own `STAFF_X - 0.026` literal, so the banner's tied cloth edge and the banner bone chain share one definition. (Backlog entry: "Remove the duplicated banner tie offset so the banner geometry and the banner bone chain share one definition."; Proposal: "replace the inline `STAFF_X - 0.026` in `_banner_point` with `rig.BANNER_TIE_X`".)
2. `BANNER_TIE_X = STAFF_X - 0.026` remains defined once in `demo/yusuf/source/rig.py`, where `bone_definitions` places the head of `banner_1`, and `banner.py` reaches it through the `rig` module it already imports. The import graph stays acyclic. (Proposal: "keep `BANNER_TIE_X` in `demo/yusuf/source/rig.py` as the single definition used when `bone_definitions` places `banner_1`"; "no circular import is introduced".)
3. The tied edge keeps the same x coordinate, and the banner vertices, weights, and rebuilt `demo/yusuf/yusuf.glb` remain unchanged from the committed model after a scratch rebuild. (Proposal: "Verify with a scratch model build ... that the tied edge remains at the same x coordinate, the banner weights and committed model remain unchanged after a rebuild".)
4. `scripts/demo-yusuf.test.mjs` remains unchanged and every existing test in it passes. (Proposal: "npm run test:server -- scripts/demo-yusuf.test.mjs"; Task Step 4.)
5. A functional spec records that the banner's tied cloth edge and banner bone chain share one tie offset so changing it keeps both aligned. (Task Step 5.)

## Design decisions

- Keep `BANNER_TIE_X` in `demo/yusuf/source/rig.py` and reference `rig.BANNER_TIE_X` from `_banner_point`. The alternative of moving the constant to `figure.py` would widen the change without a benefit: `rig.py` already derives it from `figure.STAFF_X`, and `banner.py` already imports both `figure` and `rig`.
- Change only the `inner_x` assignment in `_banner_point`; leave `outer_x`, the vertex grid, faces, materials, `bind_banner`, and every other banner or rig expression untouched so the generated coordinates and weights are identical.
- Do not add a Python or Blender test harness to the repository. The repository has no Python test runner and the existing suite validates the shipped files, so verify the coordinate and model stability with a headless Blender scratch build plus the existing Vitest server test, and record the behavior in a new behavior-only spec.

## Preserved behavior

1. The committed model remains the single top-level GLB within the model budget and the source tree stays within its budget; the existing test `ships one GLB and keeps the model, page-loadable files, and source tree within budget` in `scripts/demo-yusuf.test.mjs` pins it, and the refactor must not rewrite `demo/yusuf/yusuf.glb` or add generated files under `demo/yusuf/source/`.
2. The shipped model stays a valid glTF 2.0 binary with embedded resources, and a scratch copy whose BIN chunk length runs past the declared file length stays rejected; the existing tests `ships a valid glTF 2.0 binary with embedded resources` and `rejects a scratch copy whose BIN chunk length runs past the declared length` pin it, and the rebuilt model must retain the same bytes and embedded image data.
3. The exported skin weights keep the existing trouser-leg dominance and elbow-centered sleeve blend bands; the existing tests `weights the trouser legs to the owning bone across the hip, knee, and ankle` and `centers each sleeve blend band on the elbow joint` pin it, and the rebuild must not alter any vertex order, group, or weight, including the banner's cloth weights.
4. The page loads only same-origin resources inside `demo/yusuf/` and follows the vendored helpers; the existing test `loads only same-origin resources inside demo/yusuf and follows vendor helpers` pins it, and the refactor must leave every page, vendor, and source-delivery file other than `banner.py` untouched.

## Assumptions

1. `demo/yusuf/source/rig.py:11` defines `BANNER_TIE_X = STAFF_X - 0.026`; `:10` defines `BANNER_BONES = ('banner_1', 'banner_2', 'banner_3')`; `:56-59` computes `head_x = BANNER_TIE_X - index * BANNER_BONE_STEP` for each banner bone with `parent = 'staff'` first, so `banner_1`'s head x is `BANNER_TIE_X`. (Verified in current code.)
2. `demo/yusuf/source/banner.py:80` currently sets `inner_x = STAFF_X - 0.026` inside `_banner_point`, `:8` already has `import rig`, and `:109` already uses `rig.BANNER_BONES`; `demo/yusuf/source/rig.py:6` imports `figure` only, so `banner.py` referencing `rig.BANNER_TIE_X` creates no circular import. (Verified in current code.)
3. `demo/yusuf/source/figure.py:9` defines `STAFF_X = -0.22`; evaluating the identical Python expression `STAFF_X - 0.026` through `BANNER_TIE_X` produces the same float as the inline literal, so every vertex coordinate and derived weight remains identical. (Verified in current code and Python float evaluation.)
4. `demo/yusuf/source/banner.py:76-89` computes every banner vertex through `_banner_point`, `:101-113` computes each vertex weight from its grid parameter `u` using `rig.BANNER_BONES`, and `:134-165` builds the 48-by-120 grid and calls `bind_banner`; only the x origin of the grid changes source, not its value. (Verified in current code.)
5. `demo/yusuf/source/build.py:83-94` builds the banner through `banner.build_banner_and_equipment()` and then the rig through `rig.build_rig(objects)`; `:38-41` parses `--output`, `:97-112` runs `build_scene`, exports to the resolved scratch path, and prints the SHA-256 digest. `temp/` is gitignored (`.gitignore:3`), so a scratch rebuild stays out of the commit. (Verified in current code.)
6. Blender 5.3.1 is installed at `/Applications/Blender.app/Contents/MacOS/Blender` and can run `demo/yusuf/source/build.py` headless with `BLENDER_USER_CONFIG`, `BLENDER_USER_SCRIPTS`, `BLENDER_USER_DATAFILES`, and `BLENDER_USER_EXTENSIONS` under `temp/blender/` and `PYTHONDONTWRITEBYTECODE=1`; the committed `demo/yusuf/yusuf.glb` has SHA-256 `1a19690fdb102b3a69a6a7d1d618cf920d97a2a6d857c40e6c2328acba41be16`. (Verified at planning time.)
7. `scripts/demo-yusuf.test.mjs` has no Python or Blender model-construction tests (the test file never references `source/`, `.py`, or Blender); its deliverable and model tests live at `:2052` (`ships one GLB and keeps the model, page-loadable files, and source tree within budget`), `:2068` (`ships a valid glTF 2.0 binary with embedded resources`), `:2081` (`rejects a scratch copy whose BIN chunk length runs past the declared length`), `:2107` (`weights the trouser legs to the owning bone across the hip, knee, and ankle`), `:2136` (`centers each sleeve blend band on the elbow joint`), and `:2480` (`loads only same-origin resources inside demo/yusuf and follows vendor helpers`). (Verified in current code.)
8. No existing spec in `product/specs/` covers the banner tie offset or banner bone chain; the Yusuf specs cover limb skinning, kaftan geometry, material roughness, reference provenance, and demo delivery, validation, output paths, comparison, status, and noscript behavior, so this fix creates a new spec following the title and `###` prose shape of `product/specs/yusuf-kaftan-geometry.md`. (Verified in current code.)
9. At feature-map evidence commit `d9c023e2cdc3d721c20efe13f423ff49e74678b0`, `demo/yusuf/source/build.py`, `export.py`, `rig.py`, `figure.py`, `costume.py`, `banner.py`, `animate.py`, `compare.py`, and `demo/yusuf/yusuf.glb` exist and the working tree matches that commit for those files; at `73e38910a71b30fc90bfeecb567399b65f355f44`, `scripts/diff-checks.mjs` selects lint for lintable changed files, `test:server` for `src/` or `scripts/` changes, and no test check for `.py` or `.md` paths, while `vitest.config.ts` includes `scripts/**/*.test.mjs` in the server project, so verification also runs `npm run test:server -- scripts/demo-yusuf.test.mjs` directly. (Verified at those commits.)

## Existing functionality

1. `demo/yusuf/source/rig.py:11` already owns `BANNER_TIE_X` and `:57` already uses it for the banner bone chain; reuse that definition instead of introducing a new one.
2. `demo/yusuf/source/banner.py:8` already imports `rig`, and `:109` already accesses `rig.BANNER_BONES`; reuse the existing module reference for `rig.BANNER_TIE_X`.
3. `demo/yusuf/source/build.py:38-41` already supports `--output` for a scratch destination, `:83-94` builds the scene, and `:97-112` exports and hashes it; reuse that entry point for the rebuild verification.
4. `scripts/demo-yusuf.test.mjs:2052-2145` and `:2480-2493` already validate the committed model budgets, embedded resources, GLB rejection, skin weights, and delivery graph; run them unchanged.
5. `product/specs/yusuf-kaftan-geometry.md:1-9` already demonstrates the repository's behavior-only spec shape with a title and `###` subsections; follow it for the new banner tie spec.

## Implementation steps

1. In `demo/yusuf/source/banner.py`, change the `_banner_point` line `inner_x = STAFF_X - 0.026` to `inner_x = rig.BANNER_TIE_X` and leave every other line of the file unchanged. Confirm the only remaining `BANNER_TIE_X` definition is in `rig.py` and no `STAFF_X - 0.026` remains in `banner.py`. Run `$janissary/scripts/run.mjs check-diff` (quiet equivalent `npm --silent run check:diff -- --quiet`) and confirm it passes.
2. Verify with headless Blender using fresh user directories under `temp/blender/` and `PYTHONDONTWRITEBYTECODE=1`: import `figure`, `rig`, and `banner`, confirm `banner._banner_point(0, 0)[0]` and `banner._banner_point(0, 1)[0]` equal `rig.BANNER_TIE_X` and `figure.STAFF_X - 0.026`, and confirm `banner_1` in `rig.bone_definitions()` has head x equal to the same value; temporarily setting `rig.BANNER_TIE_X` to a shifted scratch value in process should shift both `_banner_point(0, 0)[0]` and the `banner_1` head x. Rebuild `temp/yusuf-banner-tie-rebuild.glb` with `build.py -- --output temp/yusuf-banner-tie-rebuild.glb`, compare its SHA-256 with committed `demo/yusuf/yusuf.glb` (`1a19690fdb102b3a69a6a7d1d618cf920d97a2a6d857c40e6c2328acba41be16`), confirm the banner weights and vertex coordinates are unchanged, and confirm no `__pycache__` or other generated file appears under `demo/yusuf/source/`. Run `npm run test:server -- scripts/demo-yusuf.test.mjs` and `$janissary/scripts/run.mjs check-diff` (quiet equivalent `npm --silent run check:diff -- --quiet`) and confirm all existing tests pass.
3. Create `product/specs/yusuf-banner-tie-offset.md` with a title and behavior-only prose describing that the banner's tied cloth edge and the banner bone chain share one tie offset definition, so adjusting the tie offset keeps the cloth edge and bone origin aligned without shear or a gap at the staff. Run `$janissary/scripts/run.mjs check-diff` (quiet equivalent `npm --silent run check:diff -- --quiet`).
4. Promote this plan from `product/plans/ready/share-yusuf-banner-tie-offset.md` to `product/plans/complete/share-yusuf-banner-tie-offset.md` with plain `mv`, remove the resolved entry from `product/backlog/pull-request.md`, restore the exact master comment-and-heading skeleton because no entries remain, and run `$janissary/scripts/run.mjs check-diff` (quiet equivalent `npm --silent run check:diff -- --quiet`). Inspect `git diff` and `git status`, commit with `$janissary/scripts/run.mjs pr-commit`, and push to `demo/yusuf-bayraktar-threejs` per Step 8 with the bounded pull-rebase-and-push retry.

## Tests

No automated tests are added because the repository has no Python or Blender test harness and `scripts/demo-yusuf.test.mjs` tests the shipped files as data rather than the Blender source. Verification covers these scenarios:

- Manual headless Blender check: `banner._banner_point(0, 0)[0]`, `banner._banner_point(0, 1)[0]`, and the `banner_1` head x from `rig.bone_definitions()` all equal `rig.BANNER_TIE_X` and `figure.STAFF_X - 0.026`, and shifting `rig.BANNER_TIE_X` in process moves both the cloth edge and the bone origin together. (Requirements 1 and 2.)
- Scratch rebuild check: `demo/yusuf/source/build.py -- --output temp/yusuf-banner-tie-rebuild.glb` produces the committed `yusuf.glb` SHA-256 and unchanged banner weights and vertices, with no generated files under `demo/yusuf/source/`. (Requirement 3.)
- Existing server suite: `npm run test:server -- scripts/demo-yusuf.test.mjs` passes unchanged, including the model-budget, valid-GLB, damaged-BIN, skin-weight, and delivery tests named under `Preserved behavior`. (Requirement 4.)
- Spec review: read `product/specs/yusuf-banner-tie-offset.md` and confirm it states the shared tie-offset behavior in prose without code, file paths, or implementation details. (Requirement 5.)

## Out of scope

- Changing the `BANNER_TIE_X` value, the staff position, banner dimensions, vertex grid, fold or wave expressions, materials, weights, bone chain positions, animation, export settings, or `demo/yusuf/yusuf.glb`.
- Editing `scripts/demo-yusuf.test.mjs` or adding a Python/Blender test harness.
- Editing other `demo/yusuf/source/` modules, the page HTML/CSS/JS, or vendored Three.js files.
- Editing `documentation/user-documentation/`, `documentation/developer-documentation/`, or `help/`; no command, flag, or key binding changes.
- Updating the PR description or other backlog entries, running `npm run check`, merging or closing the PR, amending published commits, or force-pushing.

## Verification

- Run `npm --silent run check:diff -- --quiet` (`$janissary/scripts/run.mjs check-diff`) after each change and confirm it passes.
- Run `npm run test:server -- scripts/demo-yusuf.test.mjs` and confirm every existing deliverable, GLB validation, and skin-weight test passes with the test file unchanged.
- Run the headless Blender checks and scratch rebuild described in Implementation step 2 and confirm the tied edge and bone origin equal `rig.BANNER_TIE_X`, shifting the constant in process shifts both, the rebuilt GLB SHA-256 equals `1a19690fdb102b3a69a6a7d1d618cf920d97a2a6d857c40e6c2328acba41be16`, banner weights are unchanged, and no `__pycache__` appears under `demo/yusuf/source/`.
- Read `product/specs/yusuf-banner-tie-offset.md` and confirm it describes the shared banner tie offset in behavior-only prose without code, file paths, or implementation details.
- Inspect `git diff` and `git status` to confirm only `demo/yusuf/source/banner.py`, the new spec, the completed plan under `product/plans/complete/`, and the drained backlog skeleton changed, with `demo/yusuf/yusuf.glb` and `scripts/demo-yusuf.test.mjs` unchanged.
