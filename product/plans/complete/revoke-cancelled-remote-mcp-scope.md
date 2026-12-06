# Revoke a cancelled remote harness's scoped bearer before its PTY starts

**Complexity: 2/10** — ~2 production lines in one file, 3 requirements, 5 scenarios (p=3.75).

## Goal

The far side registers a per-harness scoped bearer when `endpoint.launch` settles its bind. A kill that arrives during that bind cancels the pending spawn, so `spawnWithMcp` throws before starting a PTY, but the credential `launch` just registered stays in the endpoint's guard for the rest of the session. The goal is to retire that orphaned bearer at the cancellation point, keeping the promise that a scoped bearer exists only while its harness runs, without changing the success path or the revocations that already happen on finish, `killAll`, dispose and adopt.

## Requirements

1. When `pending.end(frame.id)` returns `undefined` because a kill or `killAll` cancelled the spawn during the endpoint bind, `endpoint.revoke(frame.id)` runs before the cancellation error is thrown.
2. When `this.mcp` is no longer the launching endpoint by the time the bind settles, `endpoint.revoke(frame.id)` runs on that original endpoint before the cancellation error is thrown.
3. The cancellation outcome stays the same apart from the retired credential: the error text `Spawn <id> was cancelled before it started.`, no PTY started, and no process state recorded.

## Design decisions

- Revoke on the exact branch that already throws; add no second cleanup site, timer, or new production module.
- Revoke on the `endpoint` parameter the spawn used, not on `this.mcp`, so a replaced or cleared endpoint still retires the right credential.
- Add exactly one net production line: `src/remote/serve-processes.ts` counts 199 non-blank, non-comment lines against the 200-line `max-lines` ceiling at `eslint.config.mjs:62`, so express the revoke as one more guarded statement on the existing condition rather than a multi-line block.
- Do not revoke on the `launch` rejection path: `FarSideMcp.launch` throws before `this.scoped.set` when the bind fails, so no credential exists there.
- Leave the adopt resend path untouched; it registers a still-live harness's recorded value when a spawn id is resent.
- Leave the finish, `killAll` and dispose revocations unchanged; `revokeAll` on `killAll` already covers the old endpoint and the added id-scoped revoke is idempotent.

## Preserved behavior

1. A successful MCP spawn still starts its PTY, publishes `store-ready` when memory is requested, replays held input and the latest resize, and keeps its scoped bearer; `src/remote/serve-mcp.test.ts:959` must keep passing.
2. Finishing one harness revokes only that id while its sibling's credential keeps working; `src/remote/serve-mcp.test.ts:344` must keep passing.
3. `killAll` clears every remaining credential and disposes the endpoint; `src/remote/serve-processes.test.ts:759` must keep passing.
4. Re-sending an adopted spawn id restores the recorded credential and starts no second PTY; `src/remote/serve-processes.test.ts:748` must keep passing.
5. A spawn killed during the bind still rejects with the same message, starts no harness, frees its id, and lets the id spawn again; `src/remote/serve-mcp.test.ts:932` must keep passing.

## Assumptions

- `src/remote/serve-mcp.ts:90` is `this.scoped.set(id, { token: scope, sourceId: id });`, reached only after `await this.ready`, so a spawn cancelled while the bind was pending still leaves a registered value once the bind settles.
- `src/remote/serve-mcp.ts:99-101` is `revoke(id: string): void { this.scoped.delete(id); }`: id-scoped and idempotent, with no effect on sibling ids.
- `src/remote/serve-processes.ts:72-73` is the post-await branch `const held = this.pending.end(frame.id);` followed by the `held === undefined || this.mcp !== endpoint` throw.
- `src/remote/serve-pending-spawns.ts:40-44` makes `end` return `undefined` when a pending spawn was cancelled, and `src/remote/serve-processes.ts:108-112` routes `kill` of a pending id to `pending.cancel` before touching entries.
- `src/remote/serve-processes.ts:44` is the adopt early return to `restoreAdoptedScope`; it is not on the changed path.
- `eslint.config.mjs:62` caps production files at 200 lines ignoring blank and comment lines, and `src/remote/serve-processes.ts` currently counts 199.

## Existing functionality

1. `FarSideMcp.revoke` at `src/remote/serve-mcp.ts:99` already removes one launch id from the scoped map; reuse it directly rather than adding a guard or store API.
2. `PendingSpawns.cancel` and `end` at `src/remote/serve-pending-spawns.ts:28` and `:40` already signal the cancelled wait; reuse the existing `held === undefined` branch instead of adding state.
3. The `FarSideMcp` mock at `src/remote/serve-processes.test.ts:20-34` already records a `revoke` spy per instance, so the regression case needs no new fixture.
4. `product/specs/mcp-server.md:101` (`Remote relay`) states the scoped-bearer lifetime promise this fix restores.

## Implementation steps

1. In `src/remote/serve-processes.ts`, add one guarded `endpoint.revoke(frame.id)` statement immediately before the existing cancellation throw, using the same condition and leaving the success path and throw text unchanged. Check with `npm --silent run check:diff -- --quiet` (the diff-scoped `$janissary/scripts/run.mjs check-diff` loop).
2. In the `RemoteProcesses far-side scoped bearer lifecycle` describe in `src/remote/serve-processes.test.ts`, hold `farSide.launch` behind a per-id deferred so two spawns are still waiting on the bind, kill one, then release both binds. Check with `npm --silent run check:diff -- --quiet` (the diff-scoped `$janissary/scripts/run.mjs check-diff` loop).
3. Extend the `Remote relay` paragraph in `product/specs/mcp-server.md` so the scoped-bearer lifetime promise includes a harness whose spawn was cancelled before its PTY started. Check with `npm --silent run check:diff -- --quiet` (the diff-scoped `$janissary/scripts/run.mjs check-diff` loop).
4. Promote the plan to `product/plans/complete/` and remove only the resolved entry from `product/backlog/pull-request.md`, restoring the master skeleton when it is the last one. Check with `npm --silent run check:diff -- --quiet` (the diff-scoped `$janissary/scripts/run.mjs check-diff` loop).

Observable result: after `kill('r1')` during the bind, `spawn('r1')` rejects with the existing message, no PTY starts, the far-side `revoke` spy has `r1` but not `r2`, and `spawn('r2')` still starts its harness.

## Tests

- `src/remote/serve-processes.test.ts`, in the far-side scoped bearer lifecycle describe: one new case holds two MCP spawns pending, kills one, releases the binds, and asserts the cancelled id was revoked, the sibling id was not, the cancelled spawn rejected with the existing message, and the sibling spawn started its PTY (Requirements 1 and 3, plus sibling isolation).
- Existing cases at `src/remote/serve-processes.test.ts:735`, `:748`, `:759` and `src/remote/serve-mcp.test.ts:932`, `:344` remain green and pin the preserved behavior above.
- No automated coverage is added for files under `ai/`.

## Out of scope

No change to the successful spawn path, the finish/`killAll`/dispose revocations, the adopt resend path, `FarSideMcp` internals, the wire protocol, help pages, or user and developer documentation. No PR title or description change. No other backlog entry is touched, and the PR stays open and unmerged.

## Verification

Run `npm --silent run check:diff -- --quiet` (the `$janissary/scripts/run.mjs check-diff` loop) after each change. For a live check, start a remote-serve session, begin an MCP harness whose endpoint bind has not settled, kill that id before its PTY appears, then present the value that would have been its `JANISSARY_MCP_TOKEN` to the far endpoint: expect `401 Unauthorized` while a sibling harness's scoped token still succeeds. A cancelled token still answering `200` would mean the revoke did not land. Finally confirm the PR is still `OPEN` and its `headRefOid` equals local `HEAD`.
