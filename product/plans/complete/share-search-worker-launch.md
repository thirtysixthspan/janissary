# Share worker entry resolution and loader setup between search matching and file grep
**Complexity: 5/10** — 11 requirements across two worker adapters and 15 verification scenarios (p=5.49)

## Goal

Give search matching and file grep one place to select the worker entry and configure its loader. Both commands need to keep working from a source checkout or an installed build, even when the project has its own TypeScript tools.

## Requirements

1. “Take the caller's module URL and entry stem” so a TypeScript caller resolves the named sibling with a `.ts` extension.
2. “The common source-versus-compiled URL rule” must select the named sibling with a `.js` extension for a compiled caller.
3. “Extract `workerExecArgv`” with the existing explicit registration of Janissary's own TypeScript loader for source workers.
4. “Check compiled and source workers for both search and grep” by asserting that compiled workers receive an empty argument list and running both commands against the built server.

## Design decisions

- Put `workerEntry` and `workerExecArgv` in `src/search/worker-launch.ts`. Share the source check so the extension and loader agree.
- Resolve the entry against the caller's URL. The grep adapter lives in a different directory from the helper, as shown in assumption 1.
- Keep the entry stems at their call sites. The search matcher takes messages and the grep filter receives its request at startup, as shown in assumption 2.
- Use the module's resolved `tsx/esm/api` URL and register it inside each source worker. This keeps the project's loader out of worker startup.

## Preserved behavior

1. Search starts the matcher even when automatic registration skips workers. “loads its TypeScript entry on a Node version where tsx registers only on the main thread” in `src/search/matching-worker.test.ts` catches a missing registration.
2. Search uses the installation's loader. “loads its TypeScript entry when the working directory resolves a different tsx” in `src/search/matching-worker.test.ts` catches a lookup in the project.
3. Grep starts its filter even when automatic registration skips workers. “loads its TypeScript entry on a Node version where tsx registers only on the main thread” in `src/file-grep/filter-worker.test.ts` catches a missing registration.
4. Grep uses the installation's loader. “loads its TypeScript entry when the working directory resolves a different tsx” in `src/file-grep/filter-worker.test.ts` catches a lookup in the project.
5. Grep sends the paths and both filters to the filter worker. “forwards the request and returns the unchanged filter result” in `src/file-grep/filter-worker.test.ts` catches a wrong entry or lost payload.
6. Grep identifies and releases its filter worker. “serves a safe call after a hostile filter is refused and exits” in `src/file-grep/grep.test.ts` catches a renamed entry or leaked worker.
7. Search preserves the deadline and cleanup. “terminates on a job deadline, settles all pending jobs, and ignores late replies” in `src/search/matching-worker.test.ts` catches a pending job left behind.

## Assumptions

1. The matcher and filter entries live beside their respective adapters. See `src/search/matching-worker.ts:33` for “./matcher-worker-entry.ts” and `src/file-grep/filter-worker.ts:8` for “./filter-worker-entry.ts”.
2. The matcher listens for messages at `src/search/matcher-worker-entry.ts:25` with “parentPort?.on” and the filter reads “workerData” at `src/file-grep/filter-worker-entry.ts:17`.

## Existing functionality

1. Reuse the “register()” loader in `src/search/matching-worker.ts:38` for both adapters.
2. Exercise the default “createMatcherWorker” path at `src/plugins/search/scan.ts:200` through the search tab's scan.
3. Exercise filtering and matching together through “grepWorkspaceCommand” at `src/file-grep/grep.ts:52`.

## Implementation steps

1. Extract `workerExecArgv` and generalize `workerEntry` in `src/search/worker-launch.ts`. Update `defaultWorker` in `src/search/matching-worker.ts` and `startFilterWorker` in `src/file-grep/filter-worker.ts` to pass their module URLs and entry stems. Remove the old URL builders and switch the existing test imports and call sites in the same step. Run `$janissary/scripts/run.mjs check-diff` with `--quiet --seq`.
2. Extend the compiled URL cases to check loader arguments. Run `$janissary/scripts/run.mjs check-diff` with `--quiet --seq`.
3. Clarify the existing working directory guarantee for both commands in `product/specs/search-tab.md`. Run `$janissary/scripts/run.mjs check-diff` with `--quiet --seq`.

## Tests

1. In `src/search/matching-worker.test.ts`, check the source and compiled matcher paths and empty compiled arguments for requirements 1, 2 and 4. Keep the real worker checks for requirement 3.
2. In `src/file-grep/filter-worker.test.ts`, check the source and compiled filter paths and empty compiled arguments for requirements 1, 2 and 4. Keep the real worker checks for requirement 3.
3. Run `src/file-grep/grep.test.ts` with its existing filter identification to cover requirements 1 and 3 through the command.

## Out of scope

Worker protocols, matching and filtering rules, plugin APIs and the later grep namespace move.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and repeat the focused worker, grep, Search and remote text search tests. Build with `npm run build:server`.

In a scratch project with a no-op `tsx` package, put `needle` on line 2 of `keep.ts` and line 1 of `skip.md`. Run `startScan` for `needle` with `*.ts` as the include filter and `grepWorkspaceCommand` with `file grep --include *.ts needle`. Run both from source under `node --import tsx` and from the built server under plain `node`. Expect one search row at `keep.ts:2` followed by completion and exactly `keep.ts:2: needle` from grep. Check the actual worker URLs and arguments. A wrong directory, an extra row, a startup error or a loader on either compiled entry fails the check.
