# Record and retire the delegated child identity with its tab

**Complexity: 4/10** — ~27 added lines across 3 production files, 5 requirements, 6 test scenarios (p=4.89).

## Goal

A delegated run's record must track the child tab it belongs to. Today the tab label is recorded only when the PTY starts, and neither identity is removed when the child tab closes, so a retained record keeps naming a tab that no longer exists and a later launch can reuse. The fix records the tab label as soon as the tab exists, keeps the process id attached at PTY start, and retires both through the registry's existing `closeChildTab` when the tab closes, while a completed settlement that reads the recorded identity still sees it.

## Requirements

1. While the child tab exists and its PTY has not started, the run record carries the tab label and no process id.
2. When the PTY starts, the record carries the exact tab label and process id it already records today.
3. When the child tab closes, both identities are removed from the retained record, whether the close was a person's or the consequence of a PTY exit.
4. A completed settlement that requires the recorded child identity is still accepted at the moment it settles.
5. The terminal status, reason, answer, and run link of a settled record stay readable after the child identity is retired.

## Design decisions

- **Retire through the registry, not by writing the record from the launch.** `RunRegistry.closeChildTab` already owns identity retirement (`src/harness/delegation/run-registry.ts:57`), but the registry is private to `RunService` (`src/harness/delegation/run-service.ts:51`). `RunServiceOptions.startRun` gains a second argument, a `retireChild` callback bound to `this.runs.closeChildTab(record.runId)`, so the store stays private and the launch gets a narrow capability instead of the whole registry. See Assumption 4.
- **The tab event is the first identity edge.** `RunLaunchOutcome.tab` records `childLabel` on the record; `started` keeps using `attachRunChild` for both fields. The label is recorded only while the record is non-terminal, exactly as the tab handle is installed today.
- **Retire after settlement, not before.** `settleRun` reads the recorded identity to accept a completion (`src/harness/delegation/run-settlement.ts:38`), so every close path settles first and retires second. Retirement is idempotent: an explicit close, the tab close an exit causes, and cancellation can each report the same end.
- **Forget the outcome's own label when retiring.** The label is used for teardown, and a later launch may reuse it; clearing it with the record identity keeps a settled outcome from closing an unrelated tab.
- **Do not clear identity at settlement while the tab stays open.** A completed run keeps its child identity until its tab closes, which is what the spec says.

## Preserved behavior

1. The exact tab and PTY identities are recorded at PTY start: keep `records the exact tab and PTY identities on the run` in `src/harness/manager.test.ts` passing.
2. A person closing the child during provisioning settles the run cancelled with `Child tab closed.`: keep `settles cancelled with Child tab closed. when the child tab closes during provisioning` passing.
3. A person closing the child after startup settles the run cancelled with `Child tab closed.`: keep `settles cancelled with Child tab closed. when the child tab closes after startup` passing.
4. A PTY exit owns the outcome even when the controller's exit listener closes the tab in the same emit: keep `settles failed, not cancelled, when the exit closes the tab through the controller path` passing.
5. A completion is accepted only from the recorded child identity and a later terminal report changes nothing: keep `settles a completion from the child and refuses one from another identity` in `src/harness/delegation/run.test.ts` passing.
6. The terminal snapshot and run link stay readable after `closeChildTab`: keep `keeps the terminal snapshot and run link readable after the child tab closes` in `src/harness/delegation/run.test.ts` passing.

## Assumptions

1. The tab event precedes the PTY start: `src/harness/tab-spawn.ts:92` calls `this.activate(label, options.background);`, and `src/harness/tab-spawn.ts:186` reports `background.report({ type: 'tab', label });`.
2. `closeChildTab` deletes both fields and keeps the record: `src/harness/delegation/run-registry.ts:57` `closeChildTab(runId: string): RunRecord | undefined` with `delete record.childLabel;` and `delete record.childProcessId;`.
3. Only a completed settlement reads the child identity: `src/harness/delegation/run-settlement.ts:38` `if (settlement.status === 'completed' && !isRecordedChild(record, settlement.from)) return false;`.
4. `RunService` owns the only `RunRegistry` instance: `src/harness/delegation/run-service.ts:51` `private readonly runs = new RunRegistry();`.
5. `RunLaunchOutcome` already learns the real tab label in its `tab` case: `src/harness/delegation/local-launch.ts:97` `private tab(label: string): void {`.

## Existing functionality

1. `attachRunChild` already writes both identities and the timestamp at PTY start (`src/harness/delegation/run-settlement.ts:87`); reuse it unchanged.
2. `RunRegistry.closeChildTab` already retires both identities (`src/harness/delegation/run-registry.ts:57`); the fix gives it its first production caller.
3. `RunLaunchOutcome.settle` already latches the first terminal outcome and clears the stop handle (`src/harness/delegation/local-launch.ts:138`); the retirement hook belongs on the same teardown paths rather than in a second latch.
4. `RunService.launch` already queues the child start after the receipt (`src/harness/delegation/run-service.ts:93`); the retire callback is created there beside the record.

## Implementation steps

1. In `src/harness/delegation/run-settlement.ts`, add an `attachRunChildLabel(record, label, now)` helper beside `attachRunChild`: it refuses a terminal record, sets `childLabel`, updates `updatedAt`, and returns whether it recorded. Run `$janissary/scripts/run.mjs check-diff`.
2. In `src/harness/delegation/run-service.ts`, widen `RunServiceOptions.startRun` to receive a `retireChild: () => void` second argument, and pass `() => { this.runs.closeChildTab(record.runId); }` to it from the queued start in `launch`. Update the one non-test caller shape in `src/harness/delegation/run.test.ts` if its inline callback needs the parameter. Run `$janissary/scripts/run.mjs check-diff`.
3. In `src/harness/delegation/local-launch.ts`, give `LocalLaunch` and `RunLaunchOutcome` the retire callback. Record the label with `attachRunChildLabel` in the non-terminal `tab` case. Add a `retire()` method that calls the callback and clears the outcome's label, and call it after settlement on the `closed` case, after the close in `exited()`, and after the teardown in `stopTab`. Run `$janissary/scripts/run.mjs check-diff`.
4. Extend `src/harness/manager.test.ts` with the cases below. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

`src/harness/manager.test.ts`, in the `HarnessManager delegated launch` suite, each tied to a requirement:

- New: after the child tab opens but before the clone resolves, `service.get('run-1')` carries `childLabel: 'claude'` and no `childProcessId` (requirement 1).
- Extend `settles cancelled with Child tab closed. when the child tab closes during provisioning`: after the close is reported, both identity fields are absent (requirement 3).
- Extend `settles cancelled with Child tab closed. when the child tab closes after startup`: after the close is reported, both identity fields are absent (requirement 3).
- Extend `settles failed on an unexpected child exit, and a later close changes nothing`: after the exit, both identity fields are absent and the failed reason is unchanged (requirements 3 and 5).
- Keep `records the exact tab and PTY identities on the run` unchanged (requirement 2 and preserved behavior 1).

A completion read is already pinned by `settles a completion from the child and refuses one from another identity`; it must keep passing with the identity still present at settlement (requirement 4).

## Out of scope

- Changing settlement rules, the status projection, or the run link.
- Retiring identity at settlement while the child tab stays open.
- Help pages: this changes an internal run record, not a command, flag, or key binding.

## Verification

- `$janissary/scripts/run.mjs check-diff` passes.
- On the unfixed code, the new provisioning assertion fails because `childLabel` is absent, and the close and exit assertions fail because both fields remain; after the fix they pass.
- Read `product/specs/harness.md` § Delegated runs and § Delegated child launch: it already says the identities are recorded as soon as they exist and that closing the child tab retires them, so the fix conforms to the spec and no spec edit is needed. A spec edit would be required only if the final behavior diverged from those sentences.
