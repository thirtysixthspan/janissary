# Share the delegated-run workspace await between hosts and project servedBy from the walker

**Complexity: 5/10** — ~35 added lines across 7 files, 7 requirements, 8 scenarios (p=5.56)

## Goal

The far-host role driver re-implements the local host's workspace-request sequence — install the request on the record, identity-check-clear it on failure or settlement, release a workspace that settled during the wait, clear it before spawn — and the walker's serving entry is hand-copied onto the run record at three report sites. Two copies of the identity checks can drift and clear a later attempt's request or leak a clone, and a fourth commit site without the copy would leave a run's snapshot naming no serving entry while its attempts show one. This change gives both hosts one workspace-await helper that returns an outcome and leaves reporting to each caller, and derives `servedBy` where the status snapshot is built.

## Requirements

1. Both hosts await a run's workspace through one helper that installs the request on the record, awaits readiness, and clears the record's request only while it is still that request ("extract the install, await, identity-clear, release-on-settle, and clear-before-spawn sequence into one helper").
2. When readiness rejects, the helper returns a `failed` outcome carrying the error and spawns nothing; the local host settles the run failed with the error text, and the far host reports a startup refusal (or unregisters a run already settled).
3. When the run was aborted or settled during the wait, the helper releases the workspace and returns a `settled` outcome; the local host returns the record's status and the far host unregisters the run.
4. When the workspace is ready on a live run, the helper returns `ready` with the record's request already cleared, and each host spawns its child as before.
5. A clear never removes a different, later request installed on the record ("identity-check-clear it on failure or settlement").
6. `servedBy` is present on every status, result, list, and resource snapshot of a role run once its walker has committed, regardless of which site reported the commit ("derived where the status snapshot is built"), including a commit reported straight to the walker.
7. `servedBy` stays absent before a commit and on runs that named no role.

## Design decisions

- The helper lives in `src/harness/delegation/run-lifecycle.ts` beside `RunLifecycle.provision`, as the backlog proposal names, and the far host imports it from there; the file stays under the 200-line limit because `provision` shrinks by the lines the helper absorbs (Assumption 1).
- The helper takes an already-requested `WorkspaceRequest` and the `RunRecord`; requesting stays with each caller because the local host converts a throwing request into a failed settlement while the far host lets it propagate (Assumption 2, 3).
- The helper returns `{ kind: 'ready' } | { kind: 'failed', error } | { kind: 'settled' }` and performs no settlement or reporting, per the backlog's proposal-risk note that "the helper must return the outcome and leave reporting to each caller".
- The ready path clears the record's request with the same identity check the failure and settled paths use, instead of the unconditional clear both hosts have today; on a live, unsettled run the record's request is still this request, so the outcome is unchanged, and the identity check removes the one path that could clear another request.
- The quiet release helper (`releaseWorkspace`) is exported from `run-lifecycle.ts`, and the far host's duplicate `releaseQuietly` is deleted; the far host still releases its workspace after a spawn that settled before the child came up.
- `RunRecord.servedBy` is removed and `projectRunStatus` emits `record.roleWalk?.servedBy` when present; the walker is the only owner of the serving entry (Assumption 4).

## Preserved behavior

1. Local provisioning settles failed with the error text and clears the request when readiness rejects; regression: the request stays on the record or a child spawns. Pinned by `settles failed and clears the workspace request when readiness rejects` in `src/harness/delegation/run.test.ts`.
2. A workspace that becomes ready after cancellation is released and no tab is created; regression: a leaked clone or a spawned child on a settled run. Pinned by `releases a workspace that becomes ready after cancellation and creates no tab` in `src/harness/delegation/run.test.ts`.
3. The far-host role walk advances when clone creation fails, leaving no lease tracked; regression: the attempt stalls or a lease leaks. Pinned by `advances a remote role attempt when clone creation fails, leaving no lease tracked for it` in `src/remote/serve-mcp.test.ts`.
4. A far-host attempt that settles during child startup is unregistered and leaves no clone; regression: a clone outlives the run. Pinned by `unregisters a remote role attempt that settles during OpenCode session creation, leaving no clone behind` in `src/remote/serve-mcp.test.ts`.
5. A remote role run keeps `servedBy` after a failure that follows progress; regression: the serving entry disappears from the settled snapshot. Pinned by `settles a remote role run with no fallback on an unexplained exit after progress, keeping servedBy` in `src/remote/serve-mcp.test.ts`.
6. A local progress event carries `servedBy` after the progress commit; regression: the event view omits it. Pinned by the progress-event case asserting `servedBy: { harness: 'claude', model: 'claude-model' }` in `src/harness/delegation/run.test.ts`.

## Assumptions

1. `src/harness/delegation/run-lifecycle.ts:102` — `async provision(record: RunRecord, hooks: ProvisioningHooks)` holds the local install/await/clear/release sequence over `record.workspaceRequest`.
2. `src/harness/delegation/run-lifecycle.ts:182` — `private requestWorkspace(record, hooks)` turns a throwing request into `this.fail(record, error)`.
3. `src/remote/serve-delegation-role-walk.ts:111` — `private async startAttempt(token, launch)` calls `this.host.requestWorkspace(this.record)` without a catch and repeats the sequence with `clearWorkspaceRequest` and `releaseQuietly`.
4. `src/harness/delegation/role-walk.ts:77` — `walk.servedBy ??= copyEntry(snapshot[position])` is the only writer of the serving entry, and `record.roleWalk` is assigned once at publish (`src/harness/delegation/run-service.ts:121`).
5. The three hand-copies are `src/harness/delegation/run-advance.ts:34`, `src/harness/delegation/run-service.ts:166`, and `src/harness/delegation/caller-question.ts:65`, each `record.servedBy = ...roleWalk.servedBy`.

## Existing functionality

1. `releaseWorkspace` at `src/harness/delegation/run-lifecycle.ts:28` — the quiet release reused by both hosts.
2. `projectRunStatus` at `src/harness/delegation/run-status.ts:33` — the one status projection every surface uses; `projectRunResult` and `projectRunList` build on it, so one change there reaches every snapshot.

## Implementation steps

1. In `run-lifecycle.ts`, add an exported `WorkspaceOutcome` type and an exported `awaitRunWorkspace(record, workspace)` helper implementing Requirements 1–5, export `releaseWorkspace`, and rewrite `RunLifecycle.provision` to act on the outcome with its existing `fail` and post-spawn `stopChild` reporting. Build: `$janissary/scripts/run.mjs check-diff`.
2. In `serve-delegation-role-walk.ts`, rewrite `RemoteRoleWalkDriver.startAttempt` to call the helper, acting on `failed` with `refuseOrUnregister` and on `settled` with `host.unregister`; delete `clearWorkspaceRequest` and `releaseQuietly`, using `releaseWorkspace` for the post-spawn release, and update the class comment that mentions copying `servedBy`. Build: `$janissary/scripts/run.mjs check-diff`.
3. Delete the three `servedBy` hand-copies, remove `servedBy` from `RunRecord`, make `projectRunStatus` emit `record.roleWalk?.servedBy`, and update the `RoleAttemptReporter` comment. Move the tests' direct `record.servedBy` assertions to the projection. Build: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/harness/delegation/run.test.ts`: the role projection case drops its `record.servedBy = record.roleWalk!.servedBy` hand-copy, so a commit reported straight to the walker must reach every snapshot (Requirement 6; fails before the fix). Direct `record.servedBy` assertions become `projectRunStatus(record).servedBy` assertions (Requirements 6, 7).
- `src/harness/delegation/run.test.ts`: new direct cases for `awaitRunWorkspace` — a rejection after a later request was installed returns `failed` and leaves the later request in place (Requirement 5, 2); a settle during the wait releases the workspace and returns `settled` (Requirement 3); a ready workspace on a live run returns `ready` with the request cleared (Requirement 4).
- `src/remote/serve-mcp.test.ts`: existing far-host role-walk cases pin Requirements 2–4 end to end through Preserved behavior 3–5.

## Out of scope

- Moving the far host's failure reporting (walker report plus unregister) into the shared helper; each host keeps its own policy.
- Any change to how a workspace is requested or how a throwing request is reported.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm it is clean. Manually, read `projectRunStatus` and confirm `servedBy` is the walker's entry and that `grep -rn "record.servedBy\|\.servedBy =" src` finds no production assignment.
