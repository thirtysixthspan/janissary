# Share the workspace output-path validation between the Yusuf build and comparison scripts

**Complexity: 4/10** — ~28 added lines across 2 files, 7 requirements, and 10 verification scenarios (p=5.15)

## Goal

Remove the duplicated workspace output-path validation from `demo/yusuf/source/build.py` and `demo/yusuf/source/compare.py` so one helper owns resolving a destination against the workspace root, rejecting escapes outside the workspace, and refusing destinations inside `demo/yusuf/`. Both scripts keep their existing command-line options, defaults, accepted in-workspace paths, refusal cases, and error wording, and the committed GLB and its Vitest test stay untouched.

## Requirements

1. Both the Yusuf build script and the comparison script resolve `--output` and `--output-dir` through one shared validation helper instead of keeping separate containment and `demo/yusuf/` refusal copies. (Feature text: "Remove the duplicated workspace output-path validation shared by the build and comparison scripts."; Proposal: "Extract the shared workspace-root resolution and containment/refusal logic used by `demo/yusuf/source/build.py` and `demo/yusuf/source/compare.py` into one helper".)
2. Relative destinations resolve from the workspace root, and relative, absolute, and `..`-containing destinations that resolve inside the workspace are accepted by both scripts. (Proposal: "Keep `--output` and `--output-dir` accepting relative, absolute, and `..`-containing paths that resolve inside the workspace".)
3. Any destination that resolves outside the workspace is refused with an error before output is written by both scripts. (Proposal: "both continue to reject escapes outside the workspace".)
4. A plain-material build (`--plain`) refuses any destination at or inside `demo/yusuf/`, while a normal build keeps satisfying its default destination there; the comparison script always refuses any destination at or inside `demo/yusuf/`. (Proposal: "for `--plain` and the comparison script, destinations inside `demo/yusuf/`".)
5. Each script keeps its existing CLI options, defaults (`demo/yusuf/yusuf.glb`, `temp/yusuf-plain.glb`, and `temp/yusuf-study`), and exact refusal message wording. (Proposal: "leaving each script's CLI options and defaults (`demo/yusuf/yusuf.glb`, `temp/yusuf-plain.glb`, and `temp/yusuf-study`) unchanged".)
6. `demo/yusuf/yusuf.glb` and `scripts/demo-yusuf.test.mjs` are not modified. (Proposal: "keep the committed GLB and `scripts/demo-yusuf.test.mjs` untouched".)
7. A functional spec records the shared workspace-containment and protected-directory behavior for the Yusuf build and comparison scripts.

## Design decisions

- Add `resolve_workspace_path` in `demo/yusuf/source/build.py` as the single owner of workspace-root resolution, the workspace containment check, and the optional `demo/yusuf/` refusal. It resolves a relative path against `build.ROOT`, resolves the path and root, rejects any destination whose parents do not contain the resolved root, and when refusal is enabled rejects a destination equal to or inside `root / 'demo' / 'yusuf'`.
- Parameterize the helper by the destination label (`output path` or `study destination`), whether the `demo/yusuf/` refusal applies, and the refusal message, so the existing error wording for each script stays byte-for-byte the same (`error: output path must stay inside the workspace: <raw>`, `error: --plain refuses a destination inside demo/yusuf/: <raw>`, `error: study destination must stay inside the workspace: <raw>`, and `error: study destination must be outside demo/yusuf/: <raw>`).
- Keep `build.resolve_output(plain, output)` as the builder's entry that chooses the default raw destination and passes `refuse_demo_yusuf=plain`; keep `compare.resolve_output(raw)` as a thin delegating wrapper that passes `refuse_demo_yusuf=True`. `compare.py` already imports `build`, so no new module or import is needed.
- Leave both `parse_args` functions and every CLI option and default unchanged.
- Do not add automated tests for the Blender scripts: the repository has no Python test harness, the existing test file covers the shipped page/model as files only, and the review entry asks for direct verification of the refusal and acceptance cases while keeping `scripts/demo-yusuf.test.mjs` untouched. Verify the refactor by running both scripts under Blender on scratch paths and keeping the existing model test green.

## Preserved behavior

1. The committed model stays the only top-level `.glb` in `demo/yusuf/`, remains at most 12 MB, and its valid glTF 2.0 embedded-resource structure and the at-most-10 MB source tree remain intact; the existing tests `ships one GLB within the model budget and a source tree within its budget` and `ships a valid glTF 2.0 binary with embedded resources` pin it, and any change to `demo/yusuf/yusuf.glb` or `demo/yusuf/source/` that breaks a budget or validation check must fail.
2. A scratch copy whose BIN chunk length runs past the declared file length stays rejected; the existing test `rejects a scratch copy whose BIN chunk length runs past the declared length` pins it, and the unchanged model test must keep passing.

## Assumptions

1. Blender 5.3.1 is available at `/Applications/Blender.app/Contents/MacOS/Blender` and runs the committed scripts headless from the repository root with user directories under `temp/` and `PYTHONDONTWRITEBYTECODE=1`; the smoke test prints `5.3.1`. `demo/yusuf/source/build.py:10` imports `bpy`; `demo/yusuf/source/compare.py:10-12` imports `bpy`, `numpy`, and `mathutils`.
2. Both scripts derive the repository root the same way: `demo/yusuf/source/build.py:13` defines `ROOT = SOURCE_DIR.parents[2]` and `demo/yusuf/source/compare.py:15` defines `ROOT = SOURCE_DIR.parents[2]`. `demo/yusuf/source/compare.py:19` already imports `build`, and `:237` calls `build.build_scene()`.
3. The current duplicated rules are `demo/yusuf/source/build.py:49-61` (`def resolve_output(plain, output):`, defaulting at `:23` `DEFAULT_OUTPUT = 'demo/yusuf/yusuf.glb'` and `:24` `PLAIN_DEFAULT_OUTPUT = 'temp/yusuf-plain.glb'`) and `demo/yusuf/source/compare.py:61-72` (`def resolve_output(raw):`, defaulting at `:44` `output_dir = 'temp/yusuf-study'`), with the plain build refusing `demo/yusuf/` only when `plain` is true and the comparison script always refusing it.
4. `scripts/demo-yusuf.test.mjs` runs in the Vitest `server` project (`vitest.config.ts:14` includes `scripts/**/*.test.mjs`) and is run directly with `npm run test:server -- scripts/demo-yusuf.test.mjs`. `check-diff` lints only matching code extensions and selects server tests only for `src/` or `scripts/` changes (`scripts/diff-checks.mjs:11` `const LINTABLE = /\.(?:ts|tsx|js|jsx|mjs|cjs)$/;`, `:48` `touchesSrc`, `:52` `touchesScripts`, `:58`), so a change confined to `.py` and `.md` paths selects no diff checks; still run `check:diff` and run the model test directly.
5. No existing spec covers the Yusuf build or comparison script output paths; `product/specs/` holds only `yusuf-demo-model-validation.md` and `yusuf-limb-skinning.md` for this demo, so this fix creates a new spec.

## Existing functionality

1. `demo/yusuf/source/build.py:49` already defines `resolve_output(plain, output)`, and its body already performs the default selection, root containment check, and `--plain` `demo/yusuf/` refusal; extract the shared rule from it.
2. `demo/yusuf/source/compare.py:61` already defines `resolve_output(raw)`, and its body duplicates the root containment check and always-applied `demo/yusuf/` refusal; replace its body with a call to the shared helper.
3. `demo/yusuf/source/compare.py:19` already imports `build`, so the shared helper can live in `demo/yusuf/source/build.py` without adding a module.
4. `scripts/demo-yusuf.test.mjs` already checks the shipped model and source tree, and Blender's headless invocation with temporary user directories under `temp/` is already established for rebuilding scratch models.
5. `product/specs/` is the functional spec location, and `product/plans/complete/three-js-janissary-soldier-demo-1-blender-yusuf-blockout.md` records the existing build-entry and scratch-comparison contracts.

## Implementation steps

1. In `demo/yusuf/source/build.py`, add `resolve_workspace_path(raw, *, destination, refuse_demo_yusuf, refusal)` that resolves relative paths against `ROOT`, resolves the path and root, raises `SystemExit` with `error: {destination} must stay inside the workspace: {raw}` when `root not in resolved.parents`, computes `forbidden = (root / 'demo' / 'yusuf').resolve()`, and when `refuse_demo_yusuf` is true raises `SystemExit` with `error: {refusal}: {raw}` for a destination equal to or inside `forbidden`. Rewrite `resolve_output(plain, output)` to choose `raw` exactly as before and delegate to the helper with destination `output path`, `refuse_demo_yusuf=plain`, and refusal `--plain refuses a destination inside demo/yusuf/`. Run `npm --silent run check:diff -- --quiet`.
2. In `demo/yusuf/source/compare.py`, replace the body of `resolve_output(raw)` with a call to `build.resolve_workspace_path` using destination `study destination`, `refuse_demo_yusuf=True`, and refusal `study destination must be outside demo/yusuf/`; leave `parse_args`, its `--output-dir` option, and its `temp/yusuf-study` default unchanged. Run `npm --silent run check:diff -- --quiet`.
3. Verify the refactor with Blender: exercise both scripts' accepted relative, absolute, and `..`-containing in-workspace destinations plus their outside-workspace and `demo/yusuf/` refusal cases, confirming exact messages, nonzero exits on refusals, no writes to demo/yusuf, no source `__pycache__`, and an unchanged committed GLB hash. Run `npm --silent run check:diff -- --quiet` and `npm run test:server -- scripts/demo-yusuf.test.mjs`.
4. Create `product/specs/yusuf-demo-output-paths.md` describing the shared workspace output-path behavior in behavior-only prose without code, file paths, or implementation details; run `npm --silent run check:diff -- --quiet`.
5. Promote this plan from `product/plans/ready/` to `product/plans/complete/` with plain `mv`, remove the resolved entry from `product/backlog/pull-request.md`, restore the exact master comment-and-heading skeleton because no entries remain, and publish the change to the PR branch.

## Tests

- No new automated test files are added. The existing `scripts/demo-yusuf.test.mjs` stays byte-for-byte unchanged, and `npm run test:server -- scripts/demo-yusuf.test.mjs` must still pass all 12 tests, pinning the committed model budget, embedded glTF resources, malformed-BIN rejection, skin weights, and minimal-GLB validator cases.
- Manual Blender verification in `temp/` with fresh Blender user directories and `PYTHONDONTWRITEBYTECODE=1`:
  - Build script accepted in-workspace cases: run with relative and `..`-containing scratch destinations under `temp/` and with an absolute scratch destination under `temp/`, and confirm each run succeeds and writes only the resolved scratch path while `demo/yusuf/yusuf.glb` keeps its SHA-256.
  - Build script refusals: run with an outside-workspace `--output` (relative `..` escape and an absolute escape), and run `--plain` with destinations at `demo/yusuf/` and inside it; confirm nonzero exit, the unchanged `error: output path must stay inside the workspace: <raw>` or `error: --plain refuses a destination inside demo/yusuf/: <raw>` message, and no file written.
  - Comparison script accepted in-workspace cases: run with relative, absolute, and `..`-containing `--output-dir` scratch paths under `temp/`, and confirm the stills are written only there.
  - Comparison script refusals: run with an outside-workspace `--output-dir` and with destinations at `demo/yusuf/` and inside it; confirm nonzero exit, the unchanged `error: study destination must stay inside the workspace: <raw>` or `error: study destination must be outside demo/yusuf/: <raw>` message, and no output written.
- Confirm no `__pycache__` or other generated file appears under `demo/yusuf/source/`.

## Out of scope

- Changing any CLI option, default destination, or refusal message wording.
- Editing `demo/yusuf/yusuf.glb`, `scripts/demo-yusuf.test.mjs`, or the modelling, rigging, rendering, or page scripts.
- Adding a Python or Blender test harness or automated script tests.
- Editing `documentation/user-documentation/`, `documentation/developer-documentation/`, or `help/` pages; no command, flag, or key binding changes.
- Updating the PR description or any other backlog entry.

## Verification

- Run `npm --silent run check:diff -- --quiet` (`$janissary/scripts/run.mjs check-diff`) after each change and confirm it completes successfully.
- Run `npm run test:server -- scripts/demo-yusuf.test.mjs` and confirm all 12 existing tests pass with `scripts/demo-yusuf.test.mjs` and `demo/yusuf/yusuf.glb` still unchanged in `git diff`.
- Exercise both scripts under Blender with scratch destinations under `temp/`: confirm relative, absolute, and `..`-containing paths inside the workspace are accepted; confirm outside-workspace paths exit nonzero with the exact existing workspace error; confirm `--plain` and the comparison script refuse `demo/yusuf/` and its children with the exact existing messages; confirm no output is written on refusal and the committed model's SHA-256 is unchanged.
- Read `product/specs/yusuf-demo-output-paths.md` and confirm it describes workspace confinement and the protected model directory in behavior-only prose without code, file paths, or implementation details.
