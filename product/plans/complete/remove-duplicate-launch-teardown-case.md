# Remove duplicate launch-teardown case from the handler tests

**Complexity: 1/10** — 0 production lines added, 0 production files edited, 3 requirements, 3 scenarios (p=3.07)

## Goal

Remove the second `closeHarnessLaunch` case in `src/message/handler-launch-teardown.test.ts` that now runs the identical dispatch and assertion as the first, together with its stale acknowledgement comment, so the file no longer presents two scenarios as covered where only one dispatch is still checked.

## Requirements

1. `src/message/handler-launch-teardown.test.ts` no longer contains the case "acknowledges a teardown even when the controller records nothing" or the comment above it describing an acknowledgement.
2. The retained case "closes the harness launch the client names nothing about" still dispatches `closeHarnessLaunch` with `{}` and asserts the controller was called with no arguments.
3. No runtime behavior changes: no production file is edited, and the distinct schedule-launch and terminal-colour cases in the same file are unchanged.

## Design decisions

- Delete the second case rather than invent a new distinguishing assertion for it, because the acknowledgement it formerly asserted through `handle` no longer exists at this layer: the joined-map handler simply calls the controller and returns nothing, so any reworded second case would still test the same dispatch as the first.
- Leave the schedule-launch and terminal-colour cases untouched, because they exercise different methods and ingress validation and remain distinct.

## Preserved behavior

1. The case "closes the harness launch the client names nothing about" in `src/message/handler-launch-teardown.test.ts` must keep passing, pinning that a `closeHarnessLaunch` call with no named launch reaches the controller with no arguments. The regression that must never occur is losing the only direct coverage of that dispatch when the duplicate is removed.
2. The case "closes the schedule launch" in `src/message/handler-launch-teardown.test.ts` must keep passing, pinning that `closeScheduleLaunch` reaches its own controller method. The regression that must never occur is the schedule-launch dispatch breaking while only the duplicate harness case is deleted.
3. The case "forwards a valid pair with the pty id it came from" in `src/message/handler-launch-teardown.test.ts` must keep passing, pinning that valid terminal colours still forward. The regression that must never occur is a terminal-colour case being disturbed by the duplicate removal.

## Assumptions

1. `src/message/handler-launch-teardown.test.ts:27` defines "closes the harness launch the client names nothing about" dispatching `closeHarnessLaunch` with `{}` and asserting `toHaveBeenCalledWith()`, and `src/message/handler-launch-teardown.test.ts:44` defines "acknowledges a teardown even when the controller records nothing" with the identical dispatch and assertion.
2. `src/message/handler-launch-teardown.test.ts:43` is the stale comment "The client is closing its own half of a launch, so neither arm waits for the child to report back" above the second case, describing an acknowledgement neither case asserts.
3. `src/message/core-rpc.ts:58` defines the `closeHarnessLaunch` handler as calling `controller.closeHarnessLaunch()` with no return value, so no acknowledgement reply exists at the joined-map layer to restore.

## Existing functionality

1. `src/message/handler.ts:9` exports the joined `rpcHandlers` map that the test's `dispatchCall` helper indexes, with no `handle` wrapper remaining.
2. `src/message/core-rpc.ts:58` holds the `closeHarnessLaunch` entry the retained case exercises through that map.

## Implementation steps

1. Delete the case "acknowledges a teardown even when the controller records nothing" and its preceding acknowledgement comment from `src/message/handler-launch-teardown.test.ts`, leaving every other case unchanged. Build with `$janissary/scripts/run.mjs check-diff`.

## Tests

No new tests: this is a test-only deduplication, and the retained cases named in Preserved behavior are the scenarios that must keep passing under `$janissary/scripts/run.mjs check-diff` — the retained harness-launch dispatch, the distinct schedule-launch dispatch, and a valid terminal-colour forward.

## Out of scope

- The other entries in `product/backlog/pull-request.md`, which are separate findings left untouched.
- Any production code change: the handler map and controller routing are already correct and are not edited.
- Any spec, help, or documentation change: no user-visible behavior, command, flag, or key binding changes, and the specs describe behavior rather than test placement.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm lint, typecheck, and the related tests pass. Then search `src/message/handler-launch-teardown.test.ts` for "acknowledges a teardown" and confirm it no longer appears, while "closes the harness launch the client names nothing about" appears once; before the fix both titles appear. A failure would show as the retained title missing from the search or as a failing test in the diff check if the wrong copy was removed.
