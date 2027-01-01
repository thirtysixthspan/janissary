# Fix the resetAcp test to pin the tab lookup

**Complexity: 1/10** — test-only change, 0 production lines or files, 4 requirements, 2 scenarios (p=3.12)

## Goal

Make the resetAcp tests in `src/message/core-rpc.test.ts` fail when the handler looks up the wrong tab or skips the lookup, so a wrong-tab ACP reset cannot pass them. The production handler already derives its index from the tab named in the request; only the test's pin on that argument is missing.

## Requirements

1. The test "resetAcp returns the executeCommand promise with the ask-reset arguments" fails if `managers.tab.findIndex` is called with anything other than the requested tab label `'shell1'`, is not called exactly once, or is not called at all.
2. The test "resetAcp propagates the executeCommand rejection" also fails under the same wrong-lookup conditions, because it exercises the same lookup before `executeCommand` runs.
3. The shared `findIndex` fake in that test file returns index 2 only for the label `'shell1'` and -1 for any other label, mirroring `Array.findIndex` semantics, so a wrong lookup also changes the index passed to `executeCommand` away from the asserted 2.
4. Production behavior is unchanged: `resetAcp` still returns the `executeCommand('ask-reset', 'ask reset', params.tab, findIndex(params.tab))` promise, and its rejection still propagates.

## Design decisions

- Pin the lookup in the two existing resetAcp tests rather than adding a new test case, because both tests already name `'shell1'` and assert the resulting index 2.
- Assert the lookup exactly once with the exact label, because the requirement names both the argument and the single lookup the handler performs.
- Make the fake argument-sensitive in the shared `makeController`, because only the resetAcp tests call `findIndex` in this file and both pass `'shell1'`, so no other case changes behavior.

## Preserved behavior

1. Returning the `executeCommand` promise for `ask-reset` must continue, and the regression it guards against is a handler that drops or unwraps the promise; the representative existing test is "resetAcp returns the executeCommand promise with the ask-reset arguments" in `src/message/core-rpc.test.ts`, which asserts result identity and resolution to `'reset done'`.
2. Propagating an `executeCommand` rejection must continue, and the regression it guards against is a handler that swallows the failure; the representative existing test is "resetAcp propagates the executeCommand rejection" in `src/message/core-rpc.test.ts`.

## Assumptions

1. `resetAcp` derives its index from the requested tab: `src/message/core-rpc.ts:56` contains `controller.managers.tab.findIndex(params.tab)`.
2. The real `findIndex` returns -1 for an unknown label: `src/tab/manager.ts:112` contains `findIndex(label: string): number` delegating to `tabs.findIndex`.

## Existing functionality

1. The fake controller in `src/message/core-rpc.test.ts:15` provides `findIndex: vi.fn(() => 2)`; tightening its implementation reuses the same fake at the same place.
2. The exact-call matcher is already used in this file: `src/message/core-rpc.test.ts:159` contains `toHaveBeenCalledExactlyOnceWith`, so the new assertions follow the neighboring style.

## Implementation steps

In prose, in landing order: first make the shared `findIndex` fake in `src/message/core-rpc.test.ts` return 2 only for `'shell1'` and -1 otherwise, then add the exact-once-with-`'shell1'` assertion on `managers.tab.findIndex` to both resetAcp tests, then run `$janissary/scripts/run.mjs check-diff` — invoked as `npm --silent run check:diff -- --quiet` — to confirm lint, typecheck, and the related tests pass. No production file changes.

## Tests

- `src/message/core-rpc.test.ts`, "resetAcp returns the executeCommand promise with the ask-reset arguments": pin `findIndex` exactly once with `'shell1'` alongside the existing `executeCommand` arguments, promise identity, and resolution assertions (Requirements 1, 3, 4).
- `src/message/core-rpc.test.ts`, "resetAcp propagates the executeCommand rejection": pin `findIndex` exactly once with `'shell1'` alongside the existing rejection assertion (Requirements 2, 3, 4).
- No new test cases: the strengthened existing cases are the scenarios the backlog entry names, and each now fails for a reason its neighbors cannot (a wrong or missing lookup).
- A temporary mutation check during verification (wrong lookup label, then reverted) demonstrates the strengthened tests reject a wrong implementation that previously passed.

## Out of scope

- Any production change to `resetAcp` in `src/message/core-rpc.ts`.
- The separate `findIndex` fake in `src/message/handler.test.ts`, which has no resetAcp case.
- Spec or help changes: no user-visible behavior changes, and the existing specifications already describe running `ask-reset` for the target tab.

## Verification

Run `npm --silent run check:diff -- --quiet` after the edit and confirm it passes. Then temporarily change the handler's lookup label in `src/message/core-rpc.ts` to a wrong label, run the same check, confirm the resetAcp tests fail, revert the temporary change, and run the check again to confirm it passes on the restored code. Read the final diff to confirm only `src/message/core-rpc.test.ts`, this plan's promotion, and the resolved backlog entry changed.
