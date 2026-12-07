# Count far-side pending-question marks per process

**Complexity: 3/10** — ~12 added lines across 2 production files, 4 requirements and 3 test scenarios, 1 new method (p=4.27).

## Goal

The far-side `PendingQuestions` registry marks a harness process while one of its `question` calls is in flight, and the delegation's delivery gate reads that mark as `needsInput` so a queued follow-up is never typed into an open question UI. Today the registry is a `Set`: a second overlapping question call from the same process marks an id that is already present, and the first call to settle clears it while the second still waits. Delivery can then write a follow-up into the still-open question, the corruption the mark exists to prevent. Counting the marks per process keeps the process marked until the last call settles, and a process that finishes still clears everything at once.

## Requirements

1. A process with one or more `question` calls in flight is reported as pending; `has(id)` is true exactly while its count is positive.
2. Each question call adds one mark when it starts and removes one when it settles, so two overlapping calls from one process leave it marked after the first settles.
3. A process that finishes is cleared unconditionally, regardless of how many calls were in flight.
4. While a second relayed question from the same child identity is pending, a queued follow-up is not written; after the second result arrives, the follow-up drains.

## Design decisions

- **Count in a `Map<string, number>` rather than a `Set`.** `mark` increments the entry, a new `release` decrements it and deletes the entry at zero, and `has` reports a positive count. A `Set` cannot represent two marks for one id, so the first `clear` loses the second.
- **Keep `clear` as the unconditional delete.** `RemoteProcesses.finish` calls it when a process exits, and a finishing process must not stay marked because a call was still counted. Only the question executor's `finally` switches to `release`.
- **Release, don't clear, in the executor's `finally`.** Both question paths (relay and caller-targeted) share one mark around the branch, so the `finally` must undo exactly the mark it added.

## Preserved behavior

1. A single relayed question still blocks a queued follow-up and drains it once answered. Pinned by `blocks a queued follow-up while a relayed question is pending, then drains it` in `src/remote/serve-mcp.test.ts`.
2. A finishing process is still cleared from the registry. Pinned by `RemoteProcesses.finish` calling `this.questions.clear(id)` in `src/remote/serve-processes.ts` (no direct test; the delegation terminal reads the registry).
3. A caller-targeted question still marks its process for the duration of the call, and a process with no question in flight is not pending.

## Assumptions

1. `src/remote/serve-processes.ts:245` already calls `this.questions.clear(id)` from `finish`, so no change is needed there.
2. `src/remote/serve-delegation-terminal.ts:19` reads `processes.questions.has(id)` as `needsInput`, so `has` is the only read path that must keep its meaning.
3. The remote relay admits two concurrent calls from one identity, each keyed by its own call id, so a second question from the same child can be in flight while the first waits.

## Existing functionality

1. `PendingQuestions` in `src/remote/serve-pending-questions.ts:4` already owns the mark/clear/has contract, so the change is internal to that class plus its one mark caller.
2. `createFarSideExecutor` in `src/remote/serve-mcp-executor.ts:12` already wraps both question paths in `try`/`finally`, so the counting release fits the existing structure.
3. `remoteTerminal` in `src/remote/serve-delegation-terminal.ts:11` already projects the registry into the delivery gate's `needsInput`.

## Implementation steps

1. Rewrite `PendingQuestions` in `src/remote/serve-pending-questions.ts` to hold a `Map<string, number>`: `mark` increments, `release` decrements and deletes at zero, `clear` deletes unconditionally, and `has` returns true only for a positive count. Update the class comment to say the registry counts calls in flight.
2. In `src/remote/serve-mcp-executor.ts`, call `questions?.release(asker)` in the `finally` instead of `questions?.clear(asker)`.
3. Add the overlapping-question regression case to `src/remote/serve-mcp.test.ts` beside the existing single-question delivery test.
4. Run `$janissary/scripts/run.mjs check-diff` after each step.

## Tests

`src/remote/serve-mcp.test.ts` (server project, colocated):
- two relayed questions from the same child identity: answer the first with `mcpResult`, assert a queued follow-up is still not written while the second is pending, then answer the second and assert the follow-up drains (Requirement 4).
- the existing single-question case stays green, pinning Preserved behavior 1.

## Out of scope

- The delivery gate, the run record's caller-targeted pending question, and the near-side question panel.
- Any change to how `RemoteProcesses.finish` disposes a process.

## Verification

- Run `$janissary/scripts/run.mjs check-diff` and confirm lint, typecheck, and the `server` tests for the changed files pass.
- Confirm the new case fails against the `Set` implementation (first settle clears the mark and the follow-up is written) and passes with the counted map.
- Update `product/specs/remote-server.md` § Delegated runs on the far side so its needing-input sentence says overlapping question calls keep the process blocked until the last settles.
