# Have the harness launch report the tab it will open
**Complexity: 5/10** — ~125 added lines across 3 files, 7 requirements and the throwing-start path (p=5.61)

## Goal

Give the harness launch path a result that names the tab it opened, so an interactive role attempt no longer has to recover that tab by diffing the tab list around a synchronous call. The change is internal: every launch the user can type, delegate, schedule, or relaunch remotely keeps its current label, refusal, error, prompt, and failure behavior, and the role walk keeps receiving exactly the result it receives today.

## Requirements

1. A role attempt that opens a tab returns that tab's known label directly, without comparing tab labels before and after the launch.
2. A role attempt refused for its launch name returns the refusal text directly, and the same refusal is still posted to the notifications feed and still reported to a background run when there is one.
3. A role attempt whose launch fails with an error string returns that error unchanged.
4. A role attempt whose caller tab is gone returns the existing "The caller tab is no longer open." refusal.
5. If starting the tab throws after the tab was inserted, the role attempt closes that known label's tab and returns the thrown error's text.
6. An ordinary typed launch, a delegated launch, and a remote-name relaunch keep their current return values and keep seeing a thrown start failure propagate to their existing catchers.
7. The background launch registration, the tab insertion, and the one-shot prompt schedule keep their current relative order for every launch kind.

## Design decisions

- `prepareOpen` is a new private method on `HarnessManager` that performs the creator lookup, the label resolution, the launch-directory resolution, and the tab-group resolution, and returns a discriminated result: an error, a refusal, or the chosen label together with a `start` closure.
- `start` is the effectful half captured by `prepareOpen`: it registers the background launch, calls `spawnTab` with the options decided during preparation, and sets the one-shot prompt schedule when the launch carries a prompt.
- `open` keeps its signature minus the role-refusal callback, calls `prepareOpen` and then `start`, and maps a refusal back to its current `undefined` return so `run`, `openDelegated`, and the remote-name `relaunch` are unchanged.
- `openRoleAttempt` calls `prepareOpen` directly, returns an error or refusal result unchanged, and otherwise runs `start` in a `try` block, closing the prepared label and returning the error text if `start` throws.
- `resolveOpenLabel` returns the refusal text it captured from the local name check instead of invoking a caller-supplied callback, and still reports that refusal to the background run.
- The replacement-tab search used when a remote role attempt tab vanishes before ready is left alone; it handles a later refusal by a remote host, not the synchronous launch result.

## Preserved behavior

1. A refused explicit launch name is posted to the notifications feed as `launch-refused`, attributed to the creator tab, and opens no tab; the regression that must never occur is a refusal swallowed or double-posted by the new result plumbing. The `launch-name clashes` group in `src/harness/manager.test.ts`, including "refuses `harness claude as foo` while a tab named foo is open, opening nothing", pins this.
2. A delegated launch that throws while starting reaches its caller as a thrown error, because `LocalLaunch.start` settles the run from that catch; the regression that must never occur is the failure being converted to a return string the run reports as a provisioning failure with the wrong shape. The `delegated launch` group in `src/harness/manager.test.ts` pins this.
3. An interactive role walk advances, commits, closes, and exhausts exactly as before, including refusing an attempt by name and moving to the next entry; the regression that must never occur is an attempt stuck or double-opened because its label came from the wrong tab. The `interactive role walk` group in `src/harness/manager.test.ts` and the `openRoleAttempt` case in `src/harness/tab-spawn.test.ts` pin this.
4. A remote launch whose host reports the default name running relaunches under the next free name through the same `nameRetry` path; the regression that must never occur is the relaunch losing its creator, tried labels, or schedule exception in the split. The remote cases in the `launch-name clashes` and `interactive role walk` groups pin this.

## Assumptions

1. `src/harness/manager.ts:246` — `openRoleAttempt(launch: HarnessLaunch, invocation?: CommandInvocationContext): RoleAttemptOpenResult` is the only caller passing the fifth `roleRefused` callback to `open`.
2. `src/harness/manager.ts:210` — the refusal is reported at the `onRefused` site with `report?.({ type: 'refused', message })`, and that background report must survive the split.
3. `src/harness/delegation/local/launch.ts:86` — the delegated launch catches thrown errors from `openDelegated` with `catch (error)`, so `open` must not catch a throwing `start`.
4. `src/harness/role/tab-walk.ts:194` — `releaseGoneTab` and its `roleReplacementTab` search handle a remote attempt tab that vanished pre-ready and stay out of this change.

## Existing functionality

1. `src/harness/manager.ts:134` — `private open(...)` already sequences creator lookup, `resolveOpenLabel`, `resolveLaunchDir`, group resolution, background registration, `spawnTab`, and the prompt schedule; `prepareOpen` and `start` split this existing sequence rather than adding a new one.
2. `src/harness/manager.ts:184` — `resolveOpenLabel` already owns the local name check and the remote `nameRetry` construction; it gains a refusal return value and loses the callback parameter.
3. `src/launch-name/local.ts:26` — `onRefused?: (message: string) => void` on `LocalLaunchName` already hands the refusal line and the reason to interested callers, so capturing it inside `resolveOpenLabel` reuses the settled seam.
4. `src/harness/manager.ts:246` — `openRoleAttempt` already translates a thrown start into an error result and closes the orphan tab it finds; the new version closes the known prepared label instead of searching for an orphan.

## Implementation steps

Each step ends with `npm --silent run check:diff -- --quiet` as its build command, and failures are fixed before moving on.

1. In `src/harness/manager.ts`, change `resolveOpenLabel` to return the captured refusal text alongside its existing success value, drop the `roleRefused` parameter, and keep reporting the refusal to the background run at the capture site.
2. In the same file, split `open` into `prepareOpen` and its captured `start` closure as the design decisions describe, keeping the creator lookup, label resolution, directory and group resolution in preparation and the background registration, `spawnTab` call, and prompt schedule in `start`. Rebuild `open` on top of the pair with its current return value for typed, delegated, and relaunched launches, and remove the now-unused callback parameter from every internal call site.
3. Rewrite `openRoleAttempt` in the same file to call `prepareOpen`, return error and refusal results directly, and run `start` in a `try` block that closes the prepared label on a throw and returns `errorText` of the failure. Update its stale explanatory comment, and the matching `RoleTabOpener` comment in `src/harness/role/tab-walk.ts` that describes the old label-diff mechanism, without touching the replacement-tab search.
4. If the split takes `src/harness/manager.ts` over the 200-line code limit, as the first implementation pass showed (216 lines), extract the cohesive label-resolution body into a new `src/harness/open-label.ts`: its `resolveLaunchLabel` function takes the managers, launch, creator, fallback cwd, invocation, retry, and background launch, plus a relaunch callback from the manager, and returns the same success-or-refusal result. The manager keeps a private `resolveOpenLabel` wrapper delegating to it, and the `OpenRetry` type moves with the function. This extraction is mechanical — the body, the local name check, and the remote `nameRetry` construction move unchanged apart from the relaunch callback.
5. Add the throwing-start case described under Tests, then run the build command again and confirm the preserved-behavior groups pass unedited.

## Tests

- `src/harness/manager.test.ts`, `interactive role walk` group: add one case where a subclassed `spawnTab` inserts the tab and then throws; assert `openRoleAttempt` returns that error text and the inserted tab is closed, leaving only the creator tab. This covers Requirement 5, which no existing case pins.
- `src/harness/manager.test.ts`, `interactive role walk`, `delegated launch`, and `launch-name clashes` groups: pass unedited, covering Requirements 1–4, 6, and 7 and every preserved behavior above.
- `src/harness/tab-spawn.test.ts`: the existing `openRoleAttempt` case ("carries the setting at waiting for a role attempt under its returned label") passes unedited, pinning that a successful attempt still returns its label and carries its keep-alive setting.

## Out of scope

- The replacement-tab search for a remote role attempt that vanishes before ready, in `src/harness/role/tab-walk.ts` and its helpers.
- Any change to launch-name rules, refusal wording, notification posting, delegated-run reporting, remote relaunch limits, or prompt scheduling.
- Any new spec behavior: the harness spec already describes the observable refusals, relaunches, and role-walk endings this refactor preserves, so no spec text changes.

## Verification

- Run `npm --silent run check:diff -- --quiet` after each implementation step and after writing the new test; all must pass.
- Run `$janissary/scripts/run.mjs check-diff` as the final diff check named by the testing practices.
- Manual check: start the application through the workspace start workflow, type `harness claude as claude` twice in a scratch project, and confirm the second launch is refused in the notifications feed with no second tab; then run a role walk whose first entry cannot sign in and confirm the next entry opens and commits exactly as the spec describes. A failure shows as a missing or duplicated refusal, a tab opened by a refused launch, or an attempt tab left behind after a failed start.
