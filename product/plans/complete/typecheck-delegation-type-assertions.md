# Typecheck the delegation readonly-identity and terminal-transition assertions

**Complexity: 4/10** — ~15 added config lines across 4 files, 8 requirements, 5 scenarios (p=5.10)

## Goal

The delegation tests pin three compile-time rules with `@ts-expect-error`: a run record's `runId` and `caller` are readonly, `transitionRun` refuses a terminal status, and `RunServiceOptions` requires `capabilities`. Those directives live in `src/harness/delegation/run.test.ts`, which `tsconfig.json` excludes and the server Vitest project never typechecks, so they are never checked and dropping `readonly` from `RunRecord` would pass every test. The same file also carries an unchecked type error in `launchService`'s default argument. This fix moves the compile-time assertions into a type test that `npm run typecheck` and `npm run typecheck:diff` actually compile, and fixes the test helper's signature, so the plan's "readonly identity" decision is enforced in CI.

## Requirements

1. A type test file holds the readonly `runId` and `caller` assignments from `run.test.ts`, each under `@ts-expect-error` ("Move the `@ts-expect-error` assertions from `src/harness/delegation/run.test.ts` into a type test").
2. The same type test holds the refused terminal `transitionRun` call under `@ts-expect-error`.
3. The same type test holds the "launch boundary requires capabilities" assertion: a `RunServiceOptions` without `capabilities` is a type error.
4. `npm run typecheck` compiles the type test, so removing `readonly` from `runId` in `src/harness/delegation/run-record.ts` makes it fail with an unused-directive error ("Confirm the new check fails when `readonly` is removed from `runId`").
5. `npm run typecheck:diff`, and so `check:diff`, compiles the type test as well ("wire it into the `typecheck` and `typecheck:diff` scripts in `package.json`").
6. `npm run build` still emits no type test file into `dist/`.
7. `launchService` in `run.test.ts` accepts a partial options override that satisfies `RunServiceOptions` once merged with its defaults ("Fix the `launchService` default in `run.test.ts` so it satisfies `RunServiceOptions`").
8. The type test is linted without the type-aware rule block that relies on `tsconfig.json`'s project service, and coverage does not count it as an uncovered source file.

## Design decisions

- Use a dedicated `tsconfig.type-tests.json` that extends `tsconfig.json`, sets `noEmit`, and includes only `src/**/*.test-d.ts`, rather than enabling Vitest's `typecheck` mode. The proposal offers both; a plain `tsc` project fits the existing `typecheck`/`typecheck:diff` scripts and the `tsc` check in `scripts/diff-checks.mjs` (Assumption 3) without slowing every server test run with a tsc pass.
- Keep `@ts-expect-error` assignments rather than `expectTypeOf`. `expectTypeOf` has no readonly matcher, and an unused `@ts-expect-error` is itself a compile error (TS2578), which is exactly the failure Requirement 4 needs.
- Name the file `src/harness/delegation/run.test-d.ts`, Vitest's type-test suffix, colocated with `run.test.ts`. The suffix is outside the server project's `src/**/*.test.{ts,tsx}` include (Assumption 4), so Vitest never runs it as a runtime test.
- Exclude `src/**/*.test-d.ts` from `tsconfig.json` so `npm run build` (`tsc`) never emits it (Assumption 2).
- Change `launchService`'s parameter to `Partial<RunServiceOptions>`; the helper always supplies `capabilities` itself, and the "no capabilities" runtime refusal test then passes `capabilities: undefined` without a directive, while the compile-time half of that rule moves to the type test.

## Preserved behavior

1. A launch on a service with no capabilities still refuses a model or OpenCode effort with `invalid_request` and creates no workspace; a regression would let an unvalidated model through. Pinned by `refuses a model or OpenCode effort when the service has no capabilities` in `src/harness/delegation/run.test.ts`.
2. The rest of `run.test.ts` keeps passing unchanged after the readonly helpers are removed; the clarification-answer block that uses `launchService({ now })` is representative, pinned by its existing cases under `describe('clarification answers')`.

## Assumptions

1. `tsconfig.json` excludes test files: `"exclude": ["src/**/*.test.*"]`, and `.test-d.ts` does not match that pattern because it lacks `.test.`.
2. `package.json:9` builds with `"build": "tsc && npm run build:web"`, which compiles `tsconfig.json`.
3. `scripts/diff-checks.mjs` runs `makeCheck('tsc', 'npm', ['run', 'typecheck:diff'])` whenever `src/` or `web/` changes, so a new tsc invocation in `typecheck:diff` is picked up with no runner change.
4. `vitest.config.ts` server project includes `'src/**/*.test.{ts,tsx}'` only.
5. `src/harness/delegation/run-service.ts:42` declares `capabilities: LaunchCapabilities;` as required in `RunServiceOptions`.
6. `src/harness/delegation/run-record.ts:95` declares `readonly runId: string;` and `:96` `readonly caller: RunCaller;`.
7. `eslint.config.mjs` applies the type-aware block with `projectService: true` to `src/**/*.ts` except `'**/*.test.ts'`, so a file outside `tsconfig.json` must be added to its ignores.
8. Vitest 4's `coverageConfigDefaults.exclude` is empty and the repo's coverage exclude lists `'**/*.test.{ts,tsx}'`, so a `.test-d.ts` under `src/` would otherwise count as uncovered source.

## Existing functionality

1. `src/harness/delegation/run.test.ts` `reassignIdentity` and `transitionToTerminal` hold the directives to move.
2. The `typecheck:diff` incremental pattern `--incremental --tsBuildInfoFile node_modules/.cache/tsc/server.tsbuildinfo` in `package.json:49` is reused for the new project.
3. The eslint test-file override `files: ['**/*.test.ts', '**/*.test.tsx'], rules: { 'max-lines': 'off' }` is extended to the new suffix.

## Implementation steps

1. Add `tsconfig.type-tests.json` and wire it: extend `typecheck` and `typecheck:diff` in `package.json` with a third `tsc --noEmit -p tsconfig.type-tests.json` (incremental, with its own `node_modules/.cache/tsc/type-tests.tsbuildinfo`, in the diff script), add `src/**/*.test-d.ts` to `tsconfig.json`'s exclude, add `**/*.test-d.ts` to the type-aware and sonarjs ignores and the `max-lines` off override in `eslint.config.mjs`, and add it to the coverage exclude in `vitest.config.ts`. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Create `src/harness/delegation/run.test-d.ts` with the three moved assertions (readonly `runId` and `caller`, terminal `transitionRun`, `RunServiceOptions` without `capabilities`), and delete `reassignIdentity` and `transitionToTerminal` from `run.test.ts`. Change `launchService` to take `Partial<RunServiceOptions>` and drop the `@ts-expect-error` from the no-capabilities case. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Temporarily remove `readonly` from `runId` in `run-record.ts`, confirm `npm run typecheck:diff` fails with `TS2578: Unused '@ts-expect-error' directive` in `run.test-d.ts`, then restore it.

## Tests

1. `src/harness/delegation/run.test-d.ts` covers Requirements 1, 2, and 3 through the typecheck scripts (Requirements 4 and 5).
2. The existing `src/harness/delegation/run.test.ts` cases cover Requirement 7 and preserved behavior 1 at runtime.
3. Requirement 6 is checked manually: no new test is added for build output.

## Out of scope

- Typechecking the rest of the test suite; `run.test.ts` and other `*.test.ts` files stay outside any tsconfig.
- Enabling Vitest's `typecheck` mode.
- Runtime immutability of run records.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and expect lint, tsc, and test:server to pass. Then remove `readonly` from `runId` in `src/harness/delegation/run-record.ts`, run `npm run typecheck:diff`, and expect `src/harness/delegation/run.test-d.ts` to fail with `TS2578: Unused '@ts-expect-error' directive`; restore `readonly` and expect it to pass. Run `npx tsc -p tsconfig.json --listFilesOnly` and expect no `.test-d.ts` file in its list.
