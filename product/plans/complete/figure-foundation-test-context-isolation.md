# Isolate each figure-foundation test's soldier context

**Complexity: 2/10** — ~10 added lines, 3 requirements, 4 verification scenarios (p=3.68)

## Goal

The `demo/janus figure foundation` block in `scripts/demo-janus.test.mjs` creates one `node:vm` context at describe level, and only its first test evaluates `SOLDIER_SOURCE` into it. The profile and arm-rig tests read `context.REFERENCE_PROFILES` and `context.ARM_RIG` from that hidden setup, so they throw whenever they run without the first test: a `-t` filter, a shuffled order, or a skipped first test. Evaluated in a bare context, `defines the arm rig with both shoulders, grips, and elbow poles` fails alone with `TypeError: Cannot read properties of undefined (reading 'upperArm')`. Each test that needs the soldier globals should evaluate its own context instead of inheriting one.

## Requirements

1. Each test in the figure-foundation block that reads `REFERENCE_PROFILES` or `ARM_RIG` gets its own freshly created and evaluated soldier context; no test depends on another test having run first.
2. The evaluation-without-a-document-or-`THREE` assertion stays its own test: evaluating `soldier.js` in a bare context still defines `REFERENCE_PROFILES` and `ARM_RIG` without starting the page.
3. Every test in the block passes alone under a `-t` name filter, and the whole file still passes.

## Design decisions

- Use a small top-level helper, `soldierGlobals()`, that creates `vm.createContext({})`, runs `SOLDIER_SOURCE` in it with `SOLDIER_FILE` as the filename, and returns the context. This matches the existing `loadGlobalBundle()` helper, which already builds a fresh context per call, and gives full per-test isolation rather than a `beforeAll` that still hides setup from a filtered single test's body.
- Place the helper immediately before the `demo/janus figure foundation` block, the same way `createRenderHarness` sits immediately before the page-shell block that uses it.
- Keep the bare-context evaluation in the first test by reading its constants from `soldierGlobals()`: a throw inside the helper fails that test, so the no-throw intent is preserved without duplicating the evaluation.
- Leave the three source-text tests (markers, removed API, no network or image resource) untouched; they read `SOLDIER_SOURCE` and never used the context.

## Preserved behavior

1. Every existing assertion in the figure-foundation block continues to run and pass: the six profile parts with numeric row fields, the eight arm-rig fields with the right grip above the left, the marker list, the shadow-map API, and the no-network token loop. Regression: dropping an assertion while refactoring. The whole-file run pins it.
2. The bare-context evaluation still proves the script starts no page code without `document` or `THREE`. Regression: a helper that injects a fake `document` or `THREE` and hides a real startup dependency. The helper passes `{}` and nothing else.

## Assumptions

1. `scripts/demo-janus.test.mjs:790` declares `const context = vm.createContext({});` inside the describe block, and `scripts/demo-janus.test.mjs:793` is the only place in the block that runs `SOLDIER_SOURCE` into it.
2. `scripts/demo-janus.test.mjs:12-17` (`loadGlobalBundle`) is the file's existing precedent for a per-call fresh vm context.

## Existing functionality

1. `loadGlobalBundle()` at `scripts/demo-janus.test.mjs:12` creates a fresh `node:vm` context per call and returns it. The new helper reuses that shape for `soldier.js`.
2. `createRenderHarness()` at `scripts/demo-janus.test.mjs:106` is a top-level helper placed directly before the describe blocks that use it. The new helper follows the same placement.

## Implementation steps

1. Add `soldierGlobals()` above the `demo/janus figure foundation` describe block: create `vm.createContext({})`, run `new vm.Script(SOLDIER_SOURCE, { filename: SOLDIER_FILE }).runInContext(context)`, and return the context. Run `$janissary/scripts/run.mjs check-diff`.
2. Remove the describe-level `const context = vm.createContext({});`.
3. In `evaluates without a document or THREE and defines the pure constants`, call `soldierGlobals()` and assert its `REFERENCE_PROFILES` and `ARM_RIG` are objects.
4. In `bakes reference profile rows for all six parts` and `defines the arm rig with both shoulders, grips, and elbow poles`, read `REFERENCE_PROFILES` and `ARM_RIG` from a fresh `soldierGlobals()` call. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- `scripts/demo-janus.test.mjs` (Vitest `server` project), by running the file with `-t` filters:
  - `-t "bakes reference profile rows"` alone passes (it failed alone before the fix only if it ran without the first test; verify the isolation by running each of the three context-reading tests alone).
  - `-t "defines the arm rig with both shoulders"` alone passes; before the fix it throws `TypeError: Cannot read properties of undefined (reading 'upperArm')`.
  - `-t "evaluates without a document or THREE"` alone passes.
  - The whole file passes with no filter.

## Out of scope

- Replacing the marker test with render-harness assertions; that is a separate pull-request backlog entry.
- Any change to `demo/janus/soldier.js` or to the demo's runtime behavior.
- Spec changes: this only reorganizes test setup, and runtime and user-visible behavior are unchanged.

## Verification

- Run `$janissary/scripts/run.mjs check-diff`.
- Run `npx vitest run scripts/demo-janus.test.mjs -t "defines the arm rig with both shoulders"`: it passes after the fix and fails with the `upperArm` TypeError before it.
- Run `npx vitest run scripts/demo-janus.test.mjs` with no filter: every test passes.
