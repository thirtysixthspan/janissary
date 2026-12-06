# Copy a retried receipt before returning it from the retry index

**Complexity: 1/10** — ~4 added lines in 1 file, 2 requirements, 1 test scenario (p=3.25)

## Goal

A caller that receives a receipt from a matching retry can currently mutate the retry index through it: `RunRetryIndex.lookup` hands back the stored entry, and `RunService.launch` returns that same stored receipt object on every retry. Return a fresh entry with a copied receipt so a caller-side mutation cannot change what later retries receive.

## Requirements

1. A lookup returns a fresh entry whose receipt is a copy of the stored one, never the stored entry itself.
2. Mutating a receipt returned by a retry does not change the run ID or status a later matching retry returns.

## Design decisions

- Copy on lookup in `RunRetryIndex.lookup` rather than freezing at record time: the requirement is about what callers receive, and a copy keeps the stored value private without changing `record`'s contract.

## Preserved behavior

1. A retry with the same arguments still returns the original run ID and initial status and starts nothing new. Pinned by `returns the original receipt for a matching retry and publishes no second record` in `src/harness/delegation/run.test.ts`.
2. A retry with different arguments under the same key is still refused with `request_conflict`. Pinned by `refuses a retry whose arguments changed for the same session and request key`.
3. Retry entries remain scoped to the caller incarnation and are still discarded with the session. Pinned by `discards a run record together with its retry entry when the caller session ends`.

## Assumptions

1. `src/harness/delegation/run-retry.ts:39` `lookup(caller: RunCaller, requestId: string): RetryEntry | undefined` is the only read path into the retry index; `src/harness/delegation/run-service.ts:48` is its sole caller.
2. `src/harness/delegation/admission.ts:42` `LaunchReceipt = Readonly<{ runId: string; status: RunStatus }>` is a flat two-field object, so a shallow spread copies it fully.

## Existing functionality

1. `src/harness/delegation/run-retry.ts:43` `record` already stores its own copy, `receipt: { runId: receipt.runId, status: receipt.status }`; lookup can reuse that same copy shape when handing the entry out.

## Implementation steps

1. In `src/harness/delegation/run-retry.ts`, change `lookup` to read the stored entry and return a new `RetryEntry` carrying the same fingerprint and a spread copy of the receipt, passing `undefined` through unchanged. Run `$janissary/scripts/run.mjs check-diff`.
2. In `src/harness/delegation/run.test.ts`, add a case to `describe('run service launch and retries')` that launches with a request ID, takes the retried receipt, mutates its run ID and status, and asserts the next matching retry still returns the original run ID and status. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/harness/delegation/run.test.ts`: `returns a copy of a retried receipt so a caller cannot mutate the retry index through it` covers requirements 1 and 2 by mutating a retried receipt and comparing the next retry against the first receipt.

## Out of scope

- Freezing receipts at record time; copying on lookup is sufficient.
- Changes to `RunService.launch`, the retry key, or the launch fingerprint.

## Verification

`$janissary/scripts/run.mjs check-diff` passes, and reverting the lookup copy locally makes the new test fail on the mutated run ID, confirming the test pins the fix.
