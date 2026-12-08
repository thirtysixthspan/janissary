# Give each spawned PTY its own mock in the far-host delegation tests

**Complexity: 2/10** — test-only, no production lines or files, 6 requirements, 6 scenarios (p=3.67)

## Goal

The far-host delegation tests in `src/remote/serve-mcp.test.ts` share one `{ write, kill }` mock across every `spawnPty` call, so they cannot tell the caller's terminal from the child's, and the grandchild-cancel test passes on a call count of a kill shared by every process. A regression that types a resume or follow-up prompt into the caller's terminal, or kills the wrong process on a cascade, would still pass. This change gives every spawn in the "delegation on the far host" block its own mock and makes the affected tests assert which terminal a write or kill reached. No production code changes.

## Requirements

1. Every `spawnPty` call inside the "delegation on the far host" block returns a fresh `{ id, program, write, resize, kill }` with its own `vi.fn()` mocks ("switch to a `mockImplementation` that returns a fresh … per call").
2. "pauses a delegated child on a far-side limit and resumes it from this host" asserts the resume prompt on the child's `write` and its absence on the caller's, and keeps asserting the blocked and resumed events on the caller's `write`.
3. "mirrors a delegated Codex limit here instead of reporting it to the client" asserts the resume prompt on the child's `write` and its absence on the caller's.
4. "blocks a queued follow-up while a relayed question is pending, then drains it" asserts the follow-up on the child's `write` once drained, its absence there while blocked, and its absence on the caller's `write` throughout.
5. "cancels a caller's run and its grandchild when the caller process closes" asserts that the run-2 child's own `kill` was called, and that `status` for `run-2` read as `CHILD` is `cancelled`, instead of `expect(childKills[0]).toHaveBeenCalledTimes(2)`.
6. The `written()` helper takes the index of the spawn result whose `write` it reads ("rewrite the `written()` helper to take which spawn result to read").

## Design decisions

- Install the per-spawn `mockImplementation` in a `beforeEach` local to the "delegation on the far host" block, so the file-level `beforeEach` and every other block keep the single shared return value (entry scope: "Inside the 'delegation on the far host' describe block").
- Keep `separatePtys` and the three OpenCode cases unchanged; its `mockReturnValueOnce` values take precedence over the block's implementation, so they keep working (entry: "Keep the OpenCode cases that already use `separatePtys` unchanged").
- Name spawn results by order with block-local constants for the caller (0), the first child (1), and the grandchild (2), matching the launch order every test already relies on through `mock.results[0]` and `mock.results[1]`.
- Tests that read caller-only writes or a child's kill through `mock.results[0]` or `mock.results[1]` already read the right process and stay as written. Tests whose assertion only passed because writes were shared ("keeps a process blocked while a second relayed question from it is still pending" and "still reports an ordinary remote tab's limit to the client") move to the process that actually receives the write, since per-spawn mocks would otherwise make them read the wrong terminal.

## Preserved behavior

1. The caller still receives caller-routed prompts in its own terminal: "answers a caller-targeted question here and leaves an ordinary question on the relay" keeps reading the question prompt from the caller's `write`, and a regression that stops routing it there must fail.
2. A run cancelled by an expired outage still kills its child: "cancels the outstanding run and releases its workspace when the window expires" keeps asserting the run-1 child's `kill`.
3. The OpenCode child's first prompt still waits for the measured model: "applies and measures the OpenCode child model before its first prompt" keeps passing through `separatePtys`.
4. Every other test in `src/remote/serve-mcp.test.ts` keeps passing with the file-level shared mock, for example "applies input in order and the latest resize once the harness starts".

## Assumptions

1. The file-level setup returns one shared object for every spawn: `src/remote/serve-mcp.test.ts:172` "`vi.mocked(spawnPty).mockReset().mockReturnValue({`".
2. The caller spawns first and the first child second: `src/remote/serve-mcp.test.ts:1609` "`const child = vi.mocked(spawnPty).mock.results[1]?.value;`".
3. `mockReturnValueOnce` takes precedence over a `mockImplementation`, so `separatePtys` (`src/remote/serve-mcp.test.ts:1915` "`mockReturnValueOnce(caller).mockReturnValueOnce(child)`") still supplies its own pair.
4. The child, not the caller, receives follow-ups and resume prompts; the caller receives `event blocked`, `event resumed`, and delegated-question prompts: `src/remote/serve-mcp.test.ts:1831` "`expect(wrote('event blocked')).toBe(true);`".

## Existing functionality

1. `separatePtys` at `src/remote/serve-mcp.test.ts:1912` "`function separatePtys()`" shows the per-spawn mock shape to reuse.
2. `written()` at `src/remote/serve-mcp.test.ts:1810` "`function written(): (text: string) => boolean`" is the helper to extend with a spawn index.

## Implementation steps

1. In `src/remote/serve-mcp.test.ts`, add a block-local `beforeEach` to "delegation on the far host" that installs a `mockImplementation` returning a fresh mock per call with a distinct id, and add result-index constants for caller, child, and grandchild. Change `written()` to take a spawn index. Update the follow-up tests to read the child's `write` and assert absence on the caller's, the pause/resume and Codex mirror tests to read the resume prompt on the child and events on the caller, the native-wait and ordinary-tab tests to read the terminal that would receive the prompt, and the grandchild-cancel test to assert the run-2 child's own `kill` and `cancelled` status for `run-2` read as `CHILD`. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

All changes are in `src/remote/serve-mcp.test.ts`:

- Requirement 1: the block-local `beforeEach`.
- Requirement 2: "pauses a delegated child on a far-side limit and resumes it from this host".
- Requirement 3: "mirrors a delegated Codex limit here instead of reporting it to the client".
- Requirement 4: "blocks a queued follow-up while a relayed question is pending, then drains it", plus the same split in "keeps a process blocked while a second relayed question from it is still pending".
- Requirement 5: "cancels a caller's run and its grandchild when the caller process closes".
- Requirement 6: every `written` call site.

## Out of scope

- Production code changes.
- Per-spawn mocks outside the "delegation on the far host" block.
- The OpenCode cases that already use `separatePtys`.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm `src/remote/serve-mcp.test.ts` passes. Then temporarily point the pause/resume test's resume assertion at the caller's `write` and confirm it fails, showing the test now distinguishes the two terminals.
