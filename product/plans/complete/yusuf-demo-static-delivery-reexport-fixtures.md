# Add the Yusuf demo static-delivery re-export fixtures

**Complexity: 1/10** — 0 added production lines across 0 production files, 4 requirements, 4 test scenarios (p=3.31)

## Goal

Close the static-delivery coverage gap promised by the source plan's Tests section: add scratch-copy failure fixtures in `scripts/demo-yusuf.test.mjs` that prove `validateDelivery` rejects remote and missing module re-exports, recognizes a re-export after another statement on the same line, and rejects an `export` declaration in a classic script resource. Keep the shipped demo files, validator, specs, and existing tests unchanged; the functional spec already states these rules.

## Requirements

1. A scratch copy whose `main.js` adds `export * from 'https://example.com/x.js';` fails delivery validation with the existing external-target error. (Backlog Proposal)
2. A scratch copy whose `main.js` adds `export { x } from './missing.js';` fails delivery validation with the existing missing-target error. (Backlog Proposal)
3. A scratch copy whose `main.js` adds a re-export after another statement on the same line fails delivery validation with the existing remote or missing target error. (Backlog Proposal)
4. A scratch copy with a classic script resource containing an `export` declaration fails delivery validation with the existing classic-export error. (Backlog Proposal)

## Design decisions

- Add the module re-export fixtures as one `it` case inside the existing `Yusuf demo static delivery` describe block, using `copyStaticDemoToScratch()` and `rewriteScratchFile()` to prepend each fixture to `main.js` and keep every shipped file untouched. (Assumptions 1 and 2)
- Use the three exact fixture forms from the backlog Proposal: `export * from 'https://example.com/x.js';` for the remote star re-export, `export { x } from './missing.js';` for the missing named re-export, and `globalThis.ready = true; export * from 'https://example.com/after.js';` for the same-line re-export. (Requirement 3 and Assumption 1)
- Add the classic export fixture as a sibling `it` case beside the existing classic-script module-syntax test: write `demo/yusuf/classic.js` with `export const value = 1;` and insert `<script src="./classic.js"></script>` before `</body>` in the scratch `index.html`. (Assumption 2)
- Change only test code in `scripts/demo-yusuf.test.mjs`; leave the validator implementation and `product/specs/yusuf-demo-static-delivery.md` unchanged because the spec already states transitive re-exports, same-line re-export recognition, and classic-script export rejection. (Assumption 3)

## Preserved behavior

1. The shipped Yusuf demo resource graph continues to load its same-origin page, module, vendor, and model resources. The existing test `loads only same-origin resources inside demo/yusuf and follows vendor helpers` in `scripts/demo-yusuf.test.mjs` pins this; the regression to guard against is altering shipped demo files or the validator so normal delivery fails.
2. Existing static import, dynamic import, and re-export validator behavior continues to reject bad module syntax and resolve valid specifiers. The existing tests `rejects a static import after another statement on the same line in a scratch copy`, `rejects dynamic imports with options or non-literal specifiers in scratch copies`, and `rejects external, missing, and unsupported imports inside template-literal expressions in scratch copies` in `scripts/demo-yusuf.test.mjs` pin this; the regression to guard against is changing the tokenizer or import checks so existing fixtures stop producing their expected errors.
3. Classic script resources stay checked as local resources and outside the module graph while rejecting module-only syntax. The existing tests `rejects module syntax in a classic script resource in a scratch copy` and `keeps a local classic script resource out of the module graph in a scratch copy` in `scripts/demo-yusuf.test.mjs` pin this; the regression to guard against is queuing classic scripts as modules or dropping classic-script rejection.
4. The vendored Three.js pin and required-extension configuration checks stay unchanged and passing. The existing tests under `Yusuf demo vendored Three.js` and the extension fixtures in `Yusuf demo static delivery` in `scripts/demo-yusuf.test.mjs` pin this; the regression to guard against is changing vendor validation or extension fixtures while adding scratch tests.

## Assumptions

1. `scripts/demo-yusuf.test.mjs:1424-1498` defines `connectScriptSource(fromFile, source, isModule)`; its `export` branch rejects classic `export` declarations with `export is not supported in classic script ${relative}` at line 1479, resolves `export * ... from` at lines 1481-1487, and resolves `export { ... } from` at lines 1488-1496. (Backlog Issue and Proposal)
2. `scripts/demo-yusuf.test.mjs:2582-3331` is the `describe('Yusuf demo static delivery', () => { ... })` block; existing scratch fixtures cover an external runtime target at lines 2613-2621, a static import after another statement on the same line at lines 2665-2669, and classic script module syntax and resource handling at lines 2983-2996. `copyStaticDemoToScratch` at lines 428-445, `rewriteScratchFile` at lines 482-489, and `afterEach` cleanup at lines 82-85 already provide the scratch fixture helpers. (Backlog Issue and Proposal)
3. `product/specs/yusuf-demo-static-delivery.md:5` states that the delivery check follows "transitive module imports and re-exports", and line 13 states that "Static imports and re-exports are recognized anywhere in module source, including after another statement on the same line" and that module-only static import or export declarations in classic script source are rejected. No spec edit is needed. (Task Step 5)
4. `product/plans/complete/three-js-janissary-soldier-demo.md:208` promises static-delivery tests for "static imports and re-exports anywhere" and "classic-script rules"; `product/backlog/pull-request.md:5-13` is the selected only recorded entry whose Proposal names these fixtures. (Task Step 1 and Backlog Proposal)
5. `scripts/diff-checks.mjs:43-59` `selectChecks` selects lint for lintable changed files and `test:server` for changed `scripts/` paths; `package.json:38` defines `"test:server": "vitest run --project server"`; `eslint.config.mjs:121-122` keeps `max-lines` off for `scripts/**/*.mjs`; so verification runs `$janissary/scripts/run.mjs check-diff` and `npm run test:server -- scripts/demo-yusuf.test.mjs`. (Task Steps 3, 4, and 8)
6. Feature-map evidence from record `feature-map rule demo static-delivery validator` (Producer `build-a-feature`, Plan `product/plans/ready/three-js-janissary-soldier-demo.md`, no `SHA:` line, legacy verification route) verifies at the current checkout that `scripts/demo-yusuf.test.mjs` holds the static-delivery validator and scratch fixtures and that `product/specs/yusuf-demo-static-delivery.md` records the delivery contract. (Handoff memory export)

## Existing functionality

1. `scripts/demo-yusuf.test.mjs:1424` `connectScriptSource(fromFile, source, isModule)` already implements the `export *` and `export { ... } from` targets and classic `export` rejection; the new tests reuse and pin those branches without production code changes.
2. `scripts/demo-yusuf.test.mjs:428` `copyStaticDemoToScratch()` and `scripts/demo-yusuf.test.mjs:482` `rewriteScratchFile(scratch, relative, transform)` already create isolated copies and rewrite scratch files, with `afterEach` cleanup at line 82; reuse them for every new fixture.
3. `scripts/demo-yusuf.test.mjs:2582` `Yusuf demo static delivery` already groups scratch-copy failure tests for external targets, missing imports, same-line imports, and classic script module syntax; add the new cases beside the matching existing tests.
4. `scripts/diff-checks.mjs:43` `selectChecks` and `package.json:38` `test:server` already select and run the server Vitest suite for `scripts/` changes.

## Implementation steps

1. In `scripts/demo-yusuf.test.mjs`, add a test in the `Yusuf demo static delivery` describe block (beside the existing static import same-line fixture) that creates three scratch copies: one prepends `export * from 'https://example.com/x.js';` to `main.js` and expects `/external runtime target https:\/\/example\.com\/x\.js/`; one prepends `export { x } from './missing.js';` and expects `/import \.\/missing\.js is missing: demo\/yusuf\/missing\.js/`; one prepends `globalThis.ready = true; export * from 'https://example.com/after.js';` and expects `/external runtime target https:\/\/example\.com\/after\.js/`. Run `$janissary/scripts/run.mjs check-diff` (quiet form `npm --silent run check:diff -- --quiet`) and confirm it passes.
2. In the same `scripts/demo-yusuf.test.mjs` block, add a test beside the existing classic-script module-syntax fixture that writes `export const value = 1;\n` to scratch `demo/yusuf/classic.js`, adds `<script src="./classic.js"></script>` before `</body>` in scratch `index.html`, and expects `/export is not supported in classic script demo\/yusuf\/classic\.js/`. Run `$janissary/scripts/run.mjs check-diff` (quiet form `npm --silent run check:diff -- --quiet`) and confirm it passes.
3. Read `product/specs/yusuf-demo-static-delivery.md` to confirm its existing prose already covers all four requirements without editing it; run `$janissary/scripts/run.mjs check-diff` (quiet form `npm --silent run check:diff -- --quiet`) and `npm run test:server -- scripts/demo-yusuf.test.mjs`; then promote the plan from `product/plans/ready/` to `product/plans/complete/` with `mv`, remove the resolved entry from `product/backlog/pull-request.md` and restore the exact master comment-and-heading skeleton, inspect `git diff`, commit with `$janissary/scripts/run.mjs pr-commit`, and push to `demo/yusuf-bayraktar-threejs` with the bounded pull-rebase-and-push retry while keeping PR #2655 open.

## Tests

- `scripts/demo-yusuf.test.mjs`, `Yusuf demo static delivery` block:
  - Remote star re-export: a scratch `main.js` prefixed with `export * from 'https://example.com/x.js';` throws `/external runtime target https:\/\/example\.com\/x\.js/` (requirement 1). Without the `export * ... from` branch in `connectScriptSource`, the remote target is not resolved and the fixture does not throw.
  - Missing named re-export: a scratch `main.js` prefixed with `export { x } from './missing.js';` throws `/import \.\/missing\.js is missing: demo\/yusuf\/missing\.js/` (requirement 2). Without the `export { ... } from` branch, the missing target is not resolved and the fixture does not throw.
  - Same-line re-export: a scratch `main.js` prefixed with `globalThis.ready = true; export * from 'https://example.com/after.js';` throws `/external runtime target https:\/\/example\.com\/after\.js/` (requirement 3). If the tokenizer or validator stops recognizing a re-export after another statement on the same line, the fixture does not throw.
  - Classic export declaration: a scratch `demo/yusuf/classic.js` containing `export const value = 1;` loaded by a classic script tag throws `/export is not supported in classic script demo\/yusuf\/classic\.js/` (requirement 4). Without the classic-export branch, module syntax in the classic script is accepted and the fixture does not throw.
- Existing tests remain unchanged and passing, including `loads only same-origin resources inside demo/yusuf and follows vendor helpers`, `rejects a static import after another statement on the same line in a scratch copy`, `rejects module syntax in a classic script resource in a scratch copy`, and `keeps a local classic script resource out of the module graph in a scratch copy` (preserved behaviors 1 to 4).
- Read `product/specs/yusuf-demo-static-delivery.md` and confirm lines 5 and 13 already state transitive re-exports, same-line re-export recognition, and classic-export rejection, so no spec change is required.

## Out of scope

- Editing the validator implementation, demo page files, vendored Three.js files, `product/specs/yusuf-demo-static-delivery.md`, `help/`, `documentation/user-documentation/`, `documentation/developer-documentation/`, package files, or existing static-delivery and extension tests.
- Adding browser, WebGL, Blender, or model tests, changing model budgets, or altering the pull request title or description.
- Resolving any other backlog entry, merging or closing PR #2655, rewriting published history, or force-pushing.

## Verification

- Run `$janissary/scripts/run.mjs check-diff` (quiet form `npm --silent run check:diff -- --quiet`) after each change and confirm lint and selected checks pass.
- Run `npm run test:server -- scripts/demo-yusuf.test.mjs` and confirm all existing tests and the two new test cases with four scratch fixtures pass.
- Temporarily bypass the `export` handling in `connectScriptSource` in a scratch edit and confirm the new re-export and classic-export fixtures fail with missing expected errors, then restore the file exactly and rerun `$janissary/scripts/run.mjs check-diff` and `npm run test:server -- scripts/demo-yusuf.test.mjs`; this shows the fixtures pin the validator branches.
- Read `product/specs/yusuf-demo-static-delivery.md` lines 5 and 13 and confirm the functional spec already describes transitive re-exports, same-line re-exports, and classic-export rejection without edits.
- Inspect `git diff` and `git status` to confirm only `scripts/demo-yusuf.test.mjs`, the promoted plan under `product/plans/complete/`, and the restored `product/backlog/pull-request.md` skeleton changed.
