# Pin the far-side launch lease release when the child spawn fails

**Complexity: 1/10** — test-only addition with no production lines or files changed; 3 requirements and 1 scenario (p=2.81).

## Goal

`RemoteRunLaunch.spawnChild` releases the run clone when the delegated child's spawn rejects, but no test exercises that path: the run-host lease suite covers only the normal exit, teardown, and cancelled-before-start cases. A regression that drops the release would leak a run clone silently until server shutdown with nothing failing. This plan adds one test that pins the release, the removal of the tracked clone, and the failed settlement of the run.

## Requirements

1. When the delegated child's spawn rejects, the run clone lease is released exactly once for the run's label.
2. After that failure no run clone remains tracked for the run.
3. The run settles as failed after the failed spawn.

## Design decisions

- Drive the failure through the real `RemoteProcesses` table and the real `RemoteRunClones` the suite already builds, by making the mocked `spawnPty` throw for the delegated child only; the caller's own spawn stays normal so the run reaches child launch.
- Spy on the fixture's `RemoteRunClones.release` with a call-through `vi.spyOn` to assert exact call count and label without stubbing the real release behavior.
- Read the settled run through the delegation's own `harness` status action so the assertion observes the same projection callers see, rather than reaching into private service state.

## Preserved behavior

1. A ready lease is released exactly once after its child stops, never twice on a repeated exit. Representative existing test: `releases a ready lease exactly once after its child stops` in `src/remote/serve-processes.test.ts`.
2. An unfinished reservation is cancelled on teardown and leaves no clone tracked. Representative existing test: `cancels an unfinished reservation on teardown and leaves no clone tracked`.
3. A cancelled run whose clone never started releases nothing. Representative existing test: `releases nothing for a cancelled run whose clone never started`.

## Assumptions

1. `src/remote/serve-delegation-launch.ts:101` wraps the spawn in `try`/`catch`, and the catch at line 108 awaits `this.releaseLease(processId)` before rethrowing.
2. `src/harness/delegation/run-lifecycle.ts:120` catches the rethrown error around `hooks.spawnChild(record)` and calls `this.fail(record, error)`, which settles the run failed.
3. `RemoteRunClones.release` (`src/remote/serve-run-clones.ts:68`) removes a ready clone's directory and forgets its entry, so a call-count spy plus `lookup('run-1')` covers both the release and the tracking assertions.
4. The `beforeEach` mock at `src/remote/serve-processes.test.ts:906` is a plain `mockImplementation`, so a `mockImplementationOnce` set after the caller spawn applies to the next call, the delegated child's.

## Existing functionality

1. The `RemoteProcesses run-host leases` suite at `src/remote/serve-processes.test.ts:852` already builds `RemoteProcesses`, `RemoteDelegation`, and a real `RemoteRunClones` over a stub workspace; the new case reuses that fixture unchanged.
2. `spawnCaller` at `src/remote/serve-processes.test.ts:895` registers the caller PTY, and `launch` at line 889 issues the launch action with the same `CALLER` identity the status read needs.
3. `createHarnessExecutor` (`src/harness/delegation/tool.ts:156`) routes a `status` action through `runActionResult` to `statusResult`, whose `projectRunStatus` output is `{ runId, status, reason, updatedAt }` in `structuredContent`.

## Implementation steps

1. Add one case named `releases the lease and fails the run when the delegated child cannot spawn` to the `RemoteProcesses run-host leases` describe block in `src/remote/serve-processes.test.ts`. Spy on `f.clones.release`, spawn the caller, override `spawnPty` once to throw, launch, wait for `workspaces.create`, settle the workspace, then wait for the release spy to have been called once with `run-1`. Assert `f.clones.lookup('run-1')` is undefined and wait for a `harness` status read to project `status: 'failed'`. Finish with `f.processes.killAll()` as the neighboring cases do. Run `$janissary/scripts/run.mjs check-diff`.
2. Update `product/specs/remote-server.md` section `Delegated runs on the far side` with one sentence stating that a child that fails to start settles its run failed and gives its lease back. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/remote/serve-processes.test.ts` — one new scenario, `releases the lease and fails the run when the delegated child cannot spawn`, covering requirements 1–3: the child spawn rejects, release is called once with the run's label, no clone stays tracked, and the run projects `failed`.
- The three existing cases in the same suite stay byte-for-byte unchanged and keep passing (Preserved behavior 1–3).
- Verify with `$janissary/scripts/run.mjs check-diff`; no other test file changes.

## Out of scope

- Any production code change: the release path already exists and the test only pins it.
- The other lease paths (normal exit, teardown cancellation, never-started cancellation), which their existing tests already cover.
- Documentation under `documentation/user-documentation/` or `documentation/developer-documentation/`, owned by `update-documentation.md`.

## Verification

- `$janissary/scripts/run.mjs check-diff` passes with the new test included.
- Manual: run `npx vitest run src/remote/serve-processes.test.ts -t "releases the lease and fails the run"` and confirm it passes. Then temporarily comment out `await this.releaseLease(processId);` in `spawnChild`'s catch, rerun it, and confirm it fails on the release assertion; restore the line and confirm `git diff --exit-code src/remote/serve-delegation-launch.ts` is clean.
