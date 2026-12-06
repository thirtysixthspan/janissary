# Settle a rejected OpenCode session selection instead of leaving an unhandled rejection

**Complexity: 2/10** — ~5 added lines in 1 production file, 3 requirements, 3 scenarios (p=3.75).

## Goal

`RunLaunchOutcome.started` fires the asynchronous OpenCode selection with `void this.selectSession(label)`, discarding the promise. Session discovery, variant application, and the measured read-back can all reject (the session provider or one of its awaited lookups), and nothing catches that rejection: it surfaces as an unhandled promise rejection, which Node turns into process termination by default. The synchronous predecessor threw inside `LocalLaunch.start`'s try/catch and was reported as a provisioning failure. This repair restores that outcome for the asynchronous path: a rejected selection settles the run failed with the error text and closes the child tab, while a rejection that arrives after the run already settled changes nothing.

## Requirements

1. A rejection from the detached OpenCode session selection settles the run `failed` with the error's text and closes the child tab exactly once.
2. A rejection that arrives after the run is already terminal changes nothing: the existing status, reason, and tab state stay as they were.
3. The existing selection outcomes stay unchanged: a successful selection keeps the child running, a refusal settles failed with its reason, and a measured-effort disagreement settles failed.

## Design decisions

- **Attach the handler at the call site.** `void this.selectSession(label).catch((error) => { this.failSelection(label, errorText(error)); })` keeps `selectSession`'s linear async structure and puts the rejection settlement in the one place the promise is discarded. `errorText` is already imported for the launch's other error reporting.
- **Close the tab only when the failure actually settled the run.** `settleRun` already refuses a terminal record, and the outcome's `settle` latches the first terminal edge, but `failSelection` currently closes the tab unconditionally after settling. Guard it on the settle result so a late rejection is a no-op and the tab close stays single.

## Preserved behavior

1. A successful selection leaves the child running. It must never settle a run whose model and variant applied cleanly. Keep `applies the model and variant before the first prompt and keeps the child running` in `src/harness/delegation/run.test.ts` passing.
2. A measured effort that disagrees with the request settles failed and closes the tab. It must never leave the child running after a mismatch. Keep `settles the child as failed when the measured effort disagrees with the request` in `src/harness/delegation/run.test.ts` passing.
3. Cancellation wins over a late selection result. A result arriving after cancellation must never reopen or re-close the tab. Keep `ignores a selection result that arrives after the run settled` in `src/harness/delegation/run.test.ts` passing.
4. An unavailable session settles failed with its fixed reason and closes the tab. Keep `settles the child as failed and closes its tab when the session is unavailable` in `src/harness/delegation/run.test.ts` passing.

## Assumptions

1. `settleRun` refuses an already terminal record: `src/harness/delegation/run-settlement.ts:37` `if (record.terminalStatus !== undefined) return false;`.
2. The outcome's `settle` latches the first terminal edge and returns the settlement result: `src/harness/delegation/local-launch.ts:195` `private settle(...): boolean`.
3. The detached promise is `src/harness/delegation/local-launch.ts:141` `void this.selectSession(label);`.
4. `failSelection` settles then closes unconditionally: `src/harness/delegation/local-launch.ts:170` `private failSelection(label: string, reason: string): void`.
5. `errorText` is already imported: `src/harness/delegation/local-launch.ts:2` `import { errorText } from '../../error-text.js';`.

## Existing functionality

1. `src/harness/delegation/local-launch.ts:149` `selectSession` already checks `this.terminal || this.record.terminalStatus !== undefined` after each awaited step, so a normal result that arrives late is discarded. The rejection path is the one route that bypasses those guards.
2. `src/harness/delegation/local-launch.ts:195` `settle` is the single terminal latch for this outcome: it unsubscribes the exit listener, clears `stopChild`, and delegates to `settleRun`. Reuse it through `failSelection`.
3. `src/harness/delegation/run.test.ts:1170` `openCodeLocalLaunch` injects a fake `OpenCodeSession`, so a rejecting `variantsFor` is driven directly in a test.

## Implementation steps

1. In `src/harness/delegation/local-launch.ts`, replace `void this.selectSession(label);` in `started` with a call that attaches a rejection handler settling through `failSelection(label, errorText(error))`.
2. In the same file, guard `failSelection` on the result of `this.settle(...)`: return without closing the tab when it did not settle the run.
3. Extend the `OpenCode session selection` suite in `src/harness/delegation/run.test.ts` with the two cases below.

Each step ends with `$janissary/scripts/run.mjs check-diff` green.

## Tests

`src/harness/delegation/run.test.ts`:

- A session whose `variantsFor` rejects settles the run failed with the rejection's message and closes the tab once (requirement 1).
- A `variantsFor` that rejects after the run was cancelled keeps the cancelled status and reason and adds no tab close (requirement 2).

The preserved-behavior tests above still pass unchanged (requirement 3).

## Out of scope

- Other launch rejection sources: `LocalLaunch.start` already catches a synchronous throw from `openDelegated`.
- Prompt delivery and any other consumer of the selected session.

## Verification

`$janissary/scripts/run.mjs check-diff`

Then run `npx vitest run src/harness/delegation/run.test.ts -t "OpenCode session selection"` and confirm both new cases pass with no unhandled-rejection report; without the handler the first case rejects unhandled and the second closes the tab a second time.
