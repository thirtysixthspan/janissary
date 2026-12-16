# Pin and reproduce the vendored Three.js bundle

**Complexity: 3/10** — ~110 added lines for the generation script, 6 requirements, 5 scenarios (p=4.64)

## Goal

Secure the vendored Three.js bundle under `demo/janus/vendor/three-0.187.0/` so silent alteration is detectable: pin the final bundle's SHA-256 in the existing structural test and commit a reproducible generation path that rebuilds the bundle and its upstream `LICENSE` from the pinned upstream release outside the committed tree. The demo page's behavior does not change; only the bundle's provenance and tamper evidence do.

## Requirements

1. Before any regeneration, `three@0.187.0` passes the malicious-package gate cleanly; a blocked, quarantined, or failed gate result stops regeneration and leaves the committed bundle untouched. (Backlog proposal: "Before any regeneration, run the malicious-package gate for three@0.187.0 through $janissary/scripts/run.mjs and stop on a blocked or quarantined result.")
2. A committed generation script obtains the `three@0.187.0` module sources and `RoomEnvironment` outside the committed tree, bundles them with the repository esbuild as a minified classic-script IIFE exposing the global `THREE`, copies the upstream `LICENSE` beside the bundle, and prints the bundle's SHA-256. (Backlog proposal: "Add a committed generation script and entry … that obtains the three@0.187.0 module sources and RoomEnvironment outside the committed tree, bundles them with the repository esbuild as a minified classic-script IIFE exposing the global THREE, copies the upstream LICENSE beside the bundle, and prints the bundle SHA-256.")
3. Regenerating through that script reproduces the committed bundle byte-for-byte, and the test pins the SHA-256 of that final bundle. (Backlog proposal: "Regenerate demo/janus/vendor/three-0.187.0/three.global.js through that script, then assert the final bundle's SHA-256 in scripts/demo-janus.test.mjs.")
4. The SHA-256 assertion runs before any `vm` evaluation of the bundle, so altered bytes fail the test before the bundle executes. (Backlog proposal: "assert the final bundle's SHA-256 in scripts/demo-janus.test.mjs before any vm evaluation.")
5. The evaluated bundle receives a minimal stub console, never the host console object. (Backlog proposal: "replace the host console in the sandbox with a minimal stub console so the evaluated code receives no host object.")
6. The existing `THREE.REVISION` and `THREE.RoomEnvironment` assertions, the vendored-bundle ESLint ignore, and the absence of a `three` entry in `package.json` all remain. (Backlog proposal: "Keep the existing REVISION and RoomEnvironment assertions and the vendor ESLint ignore"; Existing Issue: "absent from package.json and therefore from the lockfile audit" is answered by the pin and generation path, not by adding a dependency.)

## Design decisions

- The version is pinned by an exact constant in the generation script; no version range is used anywhere, and `package.json` and `package-lock.json` do not gain a `three` dependency. (Requirement 2; backlog Existing Issue.)
- The generation script first runs the malicious-package gate for the pinned release through the script runner beside it and proceeds only when that command exits successfully, so every regeneration — not only this fix — is gated before anything is downloaded. (Requirement 1; `ai/guidelines/package.md`.)
- Sources are obtained into a fresh scratch directory under the project's gitignored `temp/` by packing the pinned release with npm and extracting the tarball there; the scratch directory is removed when the script exits, and no extracted upstream file is committed. Keeping the scratch under the project root — rather than the operating system's temp directory — matters for reproducibility: esbuild's output for the same entry differs outside the project (the committed bundle carries the `"use strict"` prologue the in-project build emits), so an out-of-project scratch would regenerate different bytes from the same pinned sources. (Requirements 2 and 3.)
- The bundle entry re-exports the upstream module build, the upstream core build, and `RoomEnvironment` from the extracted examples, in that order, so the global carries the union of core-only exports such as `Timer` and `MOUSE`, the module's own exports, and `RoomEnvironment`; the entry is written into the scratch directory by the generation script because its import paths are only meaningful against the extracted layout. (Requirement 2; the committed bundle's export surface.)
- Bundling uses the repository's installed esbuild binary resolved from the working directory's `node_modules/.bin/esbuild`, with minification, the IIFE format, and the global name `THREE`; if that binary is missing the script stops and says to install dependencies first. (Requirement 2; the pattern in `scripts/lint-files.mjs`.)
- The upstream license banner heading the committed bundle is the leading license comment of the extracted upstream core build, prepended to the esbuild output, and the extracted upstream `LICENSE` file is copied beside the bundle; this reproduces the committed bundle's current shape exactly. (Requirements 2 and 3.)
- The script prints the SHA-256 of the final written bundle as its last output line, computed over the exact bytes written. (Requirement 2.)
- The test computes the SHA-256 over the bundle's raw bytes and asserts the pinned value before creating the `vm` script, and the sandbox passed to the evaluation carries a stub console with no-op `log`, `warn`, `error`, `info`, and `debug` methods instead of the host `console`. (Requirements 4 and 5.)
- The pinned value is `fb21626de00e3407b77f40a7b6663c02b30a44aceddfe67e5fdcaa84f8d85a6b`, the SHA-256 of the bundle as committed on this branch, which the regeneration is expected to reproduce unchanged; a different regenerated hash is investigated rather than silently re-pinned. (Requirement 3.)

## Preserved behavior

1. The vendored bundle keeps evaluating to `THREE.REVISION` `'187'` with `THREE.RoomEnvironment` exposed as a function; the regression that must never occur is the bundle's export surface changing while the page shell still loads. The existing test `evaluates the vendored bundle as THREE revision 187 with RoomEnvironment` in `scripts/demo-janus.test.mjs` pins this and must keep passing.
2. The upstream `LICENSE` file remains beside the bundle; the regression that must never occur is the bundle being committed without its license. The existing file-based page shell test in `scripts/demo-janus.test.mjs` asserting the `LICENSE` file exists pins this and must keep passing.
3. The demo page shell keeps loading only relative classic scripts and a relative stylesheet, with the vendor bundle still excluded from ESLint; the regression that must never occur is a loader or lint change smuggled in with the bundle work. The remaining existing tests in `scripts/demo-janus.test.mjs` pin this and must keep passing.

## Assumptions

1. `package.json` declares no `three` dependency: `"dependencies"` at `package.json:113` lists the application dependencies without one, so the pin and generation path must keep it that way rather than adding a dependency. (Design decision 1.)
2. The repository esbuild is version `"0.28.1"` at `package-lock.json:5396` under `"node_modules/esbuild"`, already installed at `node_modules/.bin/esbuild`, so bundling reuses it with no new dependency. (Design decision 5.)
3. The structural test's sandbox currently passes the host console: `const sandbox = { console };` at `scripts/demo-janus.test.mjs:83`, inside the test at `scripts/demo-janus.test.mjs:81` that asserts only `REVISION` and `RoomEnvironment`, so it must be replaced before evaluation is trusted. (Design decisions 7 and 8.)
4. The Vitest server project already includes `scripts/**/*.test.mjs` at `vitest.config.ts:14`, so the pinned-hash assertion needs no test configuration change. (Design decision 8.)
5. The vendor directory is ESLint-ignored through the `demo/janus/vendor/` entry in the `ignores` list at `eslint.config.mjs:227`, so the regenerated minified bundle stays unlinted. (Requirement 6.)
6. The malicious-package gate reports BLOCKED, QUARANTINED, and failed checks with non-zero exits as documented in `scripts/check-malicious-package.mjs:12`, so treating any non-zero gate exit as a stop is sufficient. (Design decision 2.)

## Existing functionality

1. The malicious-package gate in `scripts/check-malicious-package.mjs` is reused as the pre-regeneration check; its exit-code contract is stated at `scripts/check-malicious-package.mjs:12`.
2. The repository esbuild binary is reused through the working directory's `node_modules/.bin/esbuild`, following the resolution pattern at `scripts/lint-files.mjs:63` where the bin shim is resolved from `process.cwd()` and a missing binary stops the script.
3. The structural test in `scripts/demo-janus.test.mjs` is extended in place: it already reads the bundle file at `scripts/demo-janus.test.mjs:82` and asserts `LICENSE` presence at `scripts/demo-janus.test.mjs:41`, so the hash pin and stub console land beside the assertions they guard.
4. The script runner in `scripts/run.mjs` resolves a script name to `scripts/vendor-three-global.mjs` automatically once the file exists, so the new script needs no runner change.

## Implementation steps

1. Add `scripts/vendor-three-global.mjs` implementing the gate-first generation path from the design decisions: the exact version constant, the gate invocation through the runner beside the script that stops on any non-zero exit, a scratch directory under `temp/` holding the packed and extracted upstream tarball, the generated scratch entry re-exporting the module build, the core build, and `RoomEnvironment` in that order, the repository esbuild invoked on that entry as a minified IIFE with global name `THREE`, the upstream license banner prepended to the output, the upstream `LICENSE` copied beside the bundle, scratch cleanup on exit, and the final bundle's SHA-256 printed last. Run `$janissary/scripts/run.mjs check-diff`.
2. Regenerate `demo/janus/vendor/three-0.187.0/three.global.js` and its `LICENSE` by running the new script through the workspace runner (`./scripts/run.mjs vendor-three-global`, since the installed runner does not yet carry the new script), and confirm the printed hash matches the design-decision pin and the bundle shows no diff against the committed bytes. Run `$janissary/scripts/run.mjs check-diff`.
3. Extend the bundle test in `scripts/demo-janus.test.mjs` to read the bundle as raw bytes, assert its SHA-256 against the pin before any `vm` evaluation, and evaluate it in a sandbox whose console is a minimal no-op stub rather than the host console, keeping the `REVISION` and `RoomEnvironment` assertions unchanged. Run `$janissary/scripts/run.mjs check-diff`.
4. Create `product/specs/three-js-soldier-demo.md` with concise prose describing the vendor bundle's pinned integrity and reproducible regeneration as maintainer-visible behavior, with no code or file paths. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- `scripts/demo-janus.test.mjs`, bundle scenario (requirements 3, 4, and 6): the bundle's raw-byte SHA-256 equals the pinned value, asserted before `vm` evaluation; with the old test this scenario could not fail, because altered bytes preserving `REVISION` and `RoomEnvironment` passed every assertion, and the same test now fails at the hash line before the tampered bundle executes.
- `scripts/demo-janus.test.mjs`, stub-console evaluation scenario (requirement 5): the bundle evaluates in a sandbox carrying the stub console and still exposes `THREE.REVISION` `'187'` and `THREE.RoomEnvironment` as a function (requirement 6); the old host-console sandbox passed the same exports, so this scenario pins that removing the host object does not break evaluation.
- `scripts/demo-janus.test.mjs`, preserved shell scenarios (requirement 6): the existing file-based loading, load-failure helper, exact text, and classic-script validity tests keep passing unchanged.
- Manual regeneration scenario (requirements 1, 2, and 3): running the generation script a second time prints the same SHA-256 and leaves the bundle and `LICENSE` unchanged, proving the committed path reproduces the pin; a tampered bundle byte makes the test fail at the hash assertion, and regenerating through the script restores the pinned bytes.

## Out of scope

- The second backlog entry on this branch, which adds behavioral startup-path tests for the demo script, is untouched and remains in `product/backlog/pull-request.md`.
- Any change to `demo/janus/index.html`, `demo/janus/soldier.js`, or `demo/janus/styles.css`; the page's visible and failure behavior is unchanged.
- Adding `three` to `package.json` or `package-lock.json`, bumping the pinned Three.js version, or changing the vendor ESLint ignore.
- Any edit under `documentation/user-documentation/` or `documentation/developer-documentation/`; no help page describes a changed command, flag, or key binding, so `help/` is unchanged, and no PR description correction is needed.
- Real-browser WebGL rendering beyond the first-frame load check in Verification; the demo's later subplans own the figure, lighting, and animation verification.

## Verification

- Run `$janissary/scripts/run.mjs check-diff` and confirm lint and `scripts/demo-janus.test.mjs` pass, and run `npm --silent run check:diff -- --quiet` after each change during implementation.
- Run the generation script twice through the workspace runner and confirm both runs print the pinned SHA-256 `fb21626de00e3407b77f40a7b6663c02b30a44aceddfe67e5fdcaa84f8d85a6b` and `git diff` shows no change to the bundle or its `LICENSE`.
- Confirm a one-byte alteration of the bundle makes the demo test fail at the hash assertion, then regenerate through the script and confirm the test passes again with the bundle byte-identical to the committed version.
- Load the demo page in a real browser and confirm it reaches the first frame: the loading line is replaced by the rendered canvas with `window.janusFirstFrameRendered` set true and the status slot hidden, with no script-load failure text. The attached browser guard refuses `file:` URLs, so serve `demo/janus/` over a loopback `http://127.0.0.1` address and load that URL instead — the page loads the same relative classic scripts either way — and record the substitution in the report.
