# Release undelivered caller questions
**Complexity: 4/10** — 9 production files, 3 requirements, and 9 verification scenarios (p=5.19)

## Goal

Release the child when a caller-routed question fails terminal submission. Keep the live run outstanding so the caller's previous idle prompt cannot raise a badge for an undelivered question.

## Requirements

1. “Release only the matching pending question” when its paste or delayed Enter fails, on the local or far host.
2. “Restore the live run to running, and return a delivery error.” Return the existing caller-unreachable error to the child.
3. “Make the resulting state readable when the write slot clears and the recheck runs.” A failed write leaves the caller outstanding and reports no successful delivery, including with `events: false`.

## Design decisions

- Carry a failure callback on the individual question write. Run it after clearing that write's slot and before the queue sends its completion signal.
- Report failure through the existing clarification release path and use the question ID to scope late callbacks.
- Surface synchronous native PTY rejection through the terminal adapters as an explicit false result. Question submissions interpret that result as failure. Existing event writes retain their completion behavior.

## Preserved behavior

1. A successful question remains pending for the caller's answer. “holds an events-off question through delivery” checks the successful delivery signal and answer.
2. Aborting a question releases the child with cancellation. “delivers a caller question despite pre-existing input text” checks this result.
3. An ordinary event write failure still releases its slot and rechecks the caller. “rechecks an idle caller when its last event paste fails” covers the idle badge after event failure.

## Assumptions

1. `src/harness/delegation/run-outstanding.ts:7` treats a live run with no `pendingClarification` as caller work.
2. `src/harness/input.ts:16` defines `ENTER_DELAY_MS`, so failure may arrive after the question has been cancelled.
3. `src/pty.ts:100` catches a synchronous `proc.write(data)` error and makes the PTY unwritable. Submission can observe synchronous rejection and lease invalidation.

## Existing functionality

1. `src/harness/delegation/caller-writes.ts:97` uses `finish` for the matching in-flight write.
2. `src/harness/delegation/caller-question.ts:80` uses `endClarification` to release one question and resume the live run.
3. `src/remote/serve-delegation.ts:76` calls `waitForCallerAnswer` and projects the child's blocked and resumed states.

## Implementation steps

1. Carry the native rejection result from `src/pty.ts` through `PseudoterminalManager.input` and the far-side `ProcessWrites` and `RemoteProcesses.input` path. Let `typeIntoHarness` report a rejected paste or Enter when the caller-queue entry requests that check. Pass each question's failure callback from the local and remote adapters to `CallerWriteQueue`. The matching queue completion clears the slot and lets the shared question wait release the question before observers recheck. For example, a rejected Enter returns “The delegated caller is not reachable.” and the run reads as running. Run `$janissary/scripts/run.mjs check-diff` using `npm --silent run check:diff -- --quiet`.
2. Add the regression cases and document the error and outstanding state in `product/specs/harness.md`. Run `$janissary/scripts/run.mjs check-diff` using `npm --silent run check:diff -- --quiet`.

## UI design

1. The child receives the existing caller-unreachable tool error. The caller's old ready prompt stays quiet while the run remains active. The remote child's existing resumed state follows the failure.

## Tests

- `src/harness/delegation/delivery.test.ts` covers events-off paste and Enter failures, with synchronous reads at the queue notifications. Abort the first question and register a second before the first Enter fails to verify ID-scoped release.
- `src/remote/serve-processes.test.ts` covers both failure points through the far-host process table and verifies the live run, quiet caller, and resumed child.
- `src/pty.test.ts` checks that a native write exception and subsequent rejected input report failure without throwing to callers.

## Out of scope

PTY rendering or harness acknowledgement after an accepted Enter, changes to idle classification, and the other PR findings.

## Verification

Run `$janissary/scripts/run.mjs check-diff` using `npm --silent run check:diff -- --quiet`. Exercise the production local queue and far-host process queue with deterministic write failure at paste and Enter. Expect the first completion notification to see a running record with no pending question and the caller still outstanding. The far-host caller's existing ready screen must produce no unread transition after either failure.
