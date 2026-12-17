# Vendor Three.js 0.187.0 as a prebuilt classic global script and add the demo lint exemption

**Complexity: 3/10** — ~12 hand-written production lines, 1 existing file, 7 requirements, 5 test scenarios (p=4.56); the committed generated bundle is not counted.

## Goal

Part of the feature planned in `./product/plans/complete/three-js-janissary-soldier-demo.md`. Deliver the pinned, offline Three.js runtime that the `demo/janus/` page loads as a classic `<script src>` global, plus the ESLint configuration that keeps the generated vendor bundle out of linting and lets the hand-written demo script lint as a browser classic script. Nothing renders yet: this subplan commits the exact library the page uses, with its license, and proves it evaluates to the expected revision in a bare Node context without a network or a runtime build.

## Requirements

1. `demo/janus/vendor/three-0.187.0/three.global.js` exists as one prebuilt, minified classic IIFE script. Evaluating it defines a global `THREE` object with `THREE.REVISION === '187'` and `THREE.RoomEnvironment` available as a function, and a plain `<script src>` tag loads it with no module loader, import map, or server. (Source plan requirement 2: "Vendor pinned three@0.187.0 inside demo/janus/"; requirement 12: "the prebuilt vendored Three.js global script with classic `<script src>` tags".)
2. The bundle is generated at authoring time with the repository's installed esbuild from the published `three@0.187.0` package: a temporary entry re-exports `build/three.module.js` (which imports and re-exports `build/three.core.js`) and named-exports `examples/jsm/environments/RoomEnvironment.js`; the bare `three` specifier is aliased to that same `build/three.module.js`; the output is a minified IIFE with global name `THREE`; and the five-line upstream license banner heads the file.
3. `demo/janus/vendor/three-0.187.0/LICENSE` is the upstream Three.js MIT license text, copied unchanged from the `three@0.187.0` package.
4. No `three` npm dependency is added: `package.json` and `package-lock.json` stay unchanged, and the upstream package is unpacked only in a scratch directory.
5. `eslint.config.mjs` ignores `demo/janus/vendor/`, so the generated bundle is never linted.
6. `eslint.config.mjs` gives `demo/janus/soldier.js` a config block with `sourceType: 'script'`, `globals.browser` plus a read-only `THREE` global, and `max-lines` turned off, while the config file itself stays under its 200 counted-line `max-lines` limit.
7. `scripts/demo-janus.test.mjs` exists in the Vitest `server` project and proves the vendored bundle is a classic script that evaluates in a bare `node:vm` context to `THREE.REVISION === '187'` with `RoomEnvironment` included, and that `LICENSE` is present.

## Design decisions

- Vendor the library under a version-named directory, `demo/janus/vendor/three-0.187.0/`, with the upstream `LICENSE` beside the bundle, so the pin and the license travel with the file and a future upgrade is a directory rename plus a regenerated bundle.
- Generate the bundle once at authoring time with the repository's installed esbuild rather than committing upstream module files or adding a runtime bundler. The page loads it as a classic `<script src>` global, so it works from `file://` with no import map, module loader, or server.
- Obtain the upstream sources by downloading the published `three@0.187.0` npm tarball into a scratch directory under `temp/` (`.gitignore:3` `temp/`) and extracting it there. Nothing upstream is installed into `node_modules`, and `package.json` and `package-lock.json` are never written.
- Entry re-exports: the temporary entry re-exports everything from the extracted `build/three.module.js`, which itself imports and re-exports `build/three.core.js` (`export { ... } from './three.core.js'` in three@0.187.0's `build/three.module.js`), and adds a named export of `RoomEnvironment` from `examples/jsm/environments/RoomEnvironment.js`. No separate `three.core.js` re-export is needed.
- Alias: `RoomEnvironment.js` imports from the bare specifier `'three'` (`} from 'three';` in three@0.187.0's `examples/jsm/environments/RoomEnvironment.js`), so esbuild is invoked with the `three` specifier aliased to the extracted `build/three.module.js`. Without the alias esbuild fails with `Could not resolve "three"`, and the alias also guarantees one Three.js instance in the bundle.
- esbuild invocation shape: bundle the entry as an IIFE with global name `THREE`, minified, with `--legal-comments=none` and a `--banner:js` carrying the five-line `@license` header copied from the top of `three.module.js`. No source map is emitted. `--legal-comments=none` matters: by default esbuild moves upstream legal comments to the end of a bundle, duplicating the banner, while the banner plus `none` leaves exactly one license header at the top.
- The committed bundle is generated output: it is committed verbatim and never linted, formatted, or hand-edited. `npm run format` is not part of `check-diff` or `check`, but it must not be run over `demo/janus/vendor/`, because Prettier would rewrite the minified file.
- No generation script is committed: generation is a one-off authoring step recorded here, and the bundle is replaced wholesale on a version change. The scratch entry and extracted package stay under `temp/`.
- Add `demo/janus/vendor/` to the root `ignores` array at `eslint.config.mjs:210` instead of disabling individual rules for generated minified code. That object holds only `ignores`, so the pattern is a global ignore, and a bare `dir/` pattern anchors to the project root, where `demo/` lives.
- Add the `demo/janus/soldier.js` config block directly after the `scripts/**/*.mjs` block at `eslint.config.mjs:119-123`: `files: ['demo/janus/soldier.js']`; `languageOptions.sourceType: 'script'`, because the page loads it as a classic script and module syntax must be a lint error; `languageOptions.globals` spreading `globals.browser` plus `THREE: 'readonly'`; and `rules: { 'max-lines': 'off' }`, because the figure is one large procedural script. No other rule is relaxed: in particular the base config's `no-restricted-globals` (`eslint.config.mjs:63-68`) still rejects bare `event`, `name`, and `length`, so `soldier.js` uses locals or explicit `window` access for those.
- Add the block now, before the file exists, so every later subplan that writes `demo/janus/soldier.js` lints as a browser classic script with a read-only `THREE` global and no line-count pressure. A `files` pattern that matches nothing is a no-op.
- The vendor bundle is a classic script, so the test proves it with `new vm.Script(source)` (which rejects `import`/`export`) before evaluating it. The evaluation context is `vm.createContext({})` with no DOM stubs: nothing at module scope touches `document`, `window`, `self`, or `performance`; only constructing a renderer would. `var THREE` in the IIFE becomes a property of the context object.

## Preserved behavior

None found. The vendored bundle and the demo config block are new, and the root ESLint config change only adds an ignore and a new files block. No existing test asserts the root config's behavior (`scripts/agent-lint-eslint-config.test.mjs` tests `agent-lint/eslint.config.mjs`, not the root file), so the repository-wide lint gate is the only guard that other paths keep their coverage.

## Assumptions

1. There is no `demo/` directory in the repository yet; the feature creates `demo/janus/`. (`ls demo` prints `No such file or directory`.)
2. The repository has no Three.js dependency: `grep '"three"' package.json` finds nothing, so the vendor bundle is the only source of Three.js.
3. A local esbuild binary is already installed at `node_modules/.bin/esbuild` (version `0.28.1`), so generating the bundle needs no new dependency. (`package-lock.json:5396` `"node_modules/esbuild"`, `package-lock.json:5397` `"version": "0.28.1"`, reached through `tsx` at `package-lock.json:8991` `"esbuild": "~0.28.0"`.)
4. `eslint.config.mjs` enforces `max-lines` at 200 counted lines for linted JavaScript and owns the global `ignores` list; the file is under the limit, leaving room for the demo block. (`eslint.config.mjs:62` `'max-lines': ['error', { max: 200, skipBlankLines: true, skipComments: true }]`; `eslint.config.mjs:210` `ignores: [...]`.)
5. The Vitest `server` project includes `scripts/**/*.test.mjs`, so the new structural test runs under `npm test` and `check-diff` with no test-config change. (`vitest.config.ts:14` `include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.mjs']`.)
6. `scripts/` files are exempt from `max-lines`, so the structural test can grow across later subplans. (`eslint.config.mjs:121-122` `files: ['scripts/**/*.mjs']`, `rules: { 'max-lines': 'off' }`.)
7. `check-diff` lints changed `.js` files, so the vendor ignore is required rather than cosmetic. (`scripts/diff-checks.mjs:11` `const LINTABLE = /\.(?:ts|tsx|js|jsx|mjs|cjs)$/;`.)
8. `temp/` is gitignored, so the extracted upstream package and temporary entry never reach the commit. (`.gitignore:3` `temp/`.)

## Existing functionality

1. The installed esbuild binary at `node_modules/.bin/esbuild` is reused once at authoring time to generate the vendored global bundle; it is not needed at run time.
2. The Vitest `server` project's `scripts/**/*.test.mjs` include (`vitest.config.ts:14`) hosts the new `scripts/demo-janus.test.mjs` structural check, and `check-diff` selects the server test run when `scripts/` changes (`scripts/diff-checks.mjs:51` `const touchesScripts = files.some((f) => f.startsWith('scripts/'));`).
3. The root ESLint flat config (`eslint.config.mjs`) is extended with the demo ignore and the browser-globals/`max-lines` override rather than adding a new lint setup.
4. The script runner `./scripts/run.mjs` runs `check-diff` and any helper script during development ([Running scripts](../../../ai/guidelines/running-scripts.md)).

## Implementation steps

1. **Add the demo lint exemption.** In `eslint.config.mjs`, add `'demo/janus/vendor/'` to the global `ignores` array (`eslint.config.mjs:210`) and add the `demo/janus/soldier.js` block after the `scripts/**/*.mjs` block (`eslint.config.mjs:119-123`) with `sourceType: 'script'`, `globals.browser` plus `THREE: 'readonly'`, and `max-lines` off. The ignore lands first so the generated bundle is never linted once it is written. Run `$janissary/scripts/run.mjs check-diff`.
2. **Generate and commit the vendored bundle and license.** In a scratch directory under `temp/`, download and extract the published `three@0.187.0` npm tarball. Write the temporary entry that re-exports `build/three.module.js` and named-exports `RoomEnvironment`. Run the installed esbuild with bundle, IIFE format, global name `THREE`, minification, no legal comments, the license banner, and the `three` alias to `build/three.module.js`, writing `demo/janus/vendor/three-0.187.0/three.global.js`, then copy the package `LICENSE` beside it. Only those two files are committed; the scratch files stay under `temp/`. Run `$janissary/scripts/run.mjs check-diff`.
3. **Add the vendor test slice.** Create `scripts/demo-janus.test.mjs` following the neighboring `scripts/*.test.mjs` style (`describe`/`it`/`expect` from `vitest`, paths resolved from the repository root as in `scripts/vite-config.test.mjs:5`). Compile the bundle with `new vm.Script`, evaluate it in `vm.createContext({})`, and assert the global `THREE` has revision `'187'` and a `RoomEnvironment` function. Assert the license file exists and the bundle's opening lines carry the upstream banner. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- `scripts/demo-janus.test.mjs` (new, Vitest `server` project via `vitest.config.ts:14`), vendor group covering requirements 1–3 and 7 (the vendored-global half of the source plan's requirements 2 and 12):
  - Reads `demo/janus/vendor/three-0.187.0/three.global.js` and compiles it with `new vm.Script(source, { filename })`; a thrown syntax error means it is not a classic script.
  - Runs it in `vm.createContext({})` with no DOM stubs and asserts `context.THREE` is an object, `context.THREE.REVISION === '187'`, and `typeof context.THREE.RoomEnvironment === 'function'`.
  - Asserts the opening lines contain the upstream `@license` banner, and that `demo/janus/vendor/three-0.187.0/LICENSE` exists and contains the MIT license text naming the three.js authors.
  - Later subplans extend this file with their own groups.

## Out of scope

- Creating the page shell, the status slot, or loading the vendor script from HTML (`three-js-janissary-soldier-demo-2-page-shell-loading-and-vignette.md`).
- Adding an npm dependency on `three`, an import map, or ES modules.
- Committing the upstream package, the temporary entry, or a bundle-generation script; they live under `temp/` only.
- Linting, formatting, or reformatting the generated vendor bundle.
- Upgrading Three.js beyond the pinned `0.187.0`.

## Verification

- Run `$janissary/scripts/run.mjs check-diff` and confirm lint passes for the changed files with no lint output for the vendor bundle, and that `scripts/demo-janus.test.mjs` passes.
- Read the opening lines of `demo/janus/vendor/three-0.187.0/three.global.js` and confirm the upstream Three.js `@license` banner is the first thing in the file, and confirm `demo/janus/vendor/three-0.187.0/LICENSE` is the upstream MIT license.
- Confirm `git status` shows no change to `package.json` or `package-lock.json`, and nothing added outside `demo/janus/vendor/three-0.187.0/`, `eslint.config.mjs`, and `scripts/demo-janus.test.mjs`.
