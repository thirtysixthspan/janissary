# Settle and report server background dispatches
**Complexity: 6/10** — About 78 added production lines across 22 existing files, with 5 requirements and 7 scenarios (p=5.94).

## Goal

Keep a rejected background dispatch from taking down the server, and give the affected call sites a consistent way to report failures or explicitly keep expected cleanup and readiness outcomes quiet.

## Requirements

1. The named fire-and-forget dispatches must have an “explicit failure owner” and keep returning immediately.
2. A failed plugin-owned close reports the “tab's label” through the existing notification path and leaves the plugin enabled.
3. The default diagnostic is the “one-line stderr report.” A custom reporter that fails cannot cause an unhandled rejection.
4. An “intentionally quiet” cleanup or readiness observer remains quiet and documents why. Awaiters of readiness still receive the original rejection.
5. Keep command validation, plugin disablement, and expected domain errors with the handlers that already own them.

## Design decisions

- Add `settleInBackground` under `src/`. Callers still start work at their existing synchronous boundary. The helper observes the returned promise and bounds reporter failures.
- Expose the utility from the existing server plugin API entry point so diff and video retain their import boundary. The helper receives an already-started promise and passes no host capabilities to callers.
- Use the existing tab notification event for close failures. Capture the label before closing because the tab disappears synchronously.
- Preserve silent observer policy for already-handled timeouts, readiness, and best-effort cancellation. Report unexpected failures in the named background dispatches through stderr when no tab-specific reporting applies.

## Preserved behavior

1. A plugin close still uses the ordinary resource walk and retains its last-tab guard. `src/plugins/close-own-tab.test.ts` pins both in “releases the tab's resources through the ordinary close path” and “does not close, or quit the app, when the tab is the only one counting for quit.”
2. A timed-out plugin activation still disposes a late successful result. `src/plugins/host.test.ts` pins it in “times out activation and disposes a late result.”
3. ACP delivery still settles its owning queue and transcript. `src/acp/subagent-delivery.test.ts` covers serialized delivery and stale callers.
4. Video snapshot validation still delivers its refusal synchronously, and its decode can finish after the command returns. `src/plugins/video/activate.test.ts` covers the existing snapshot results and validation.

## Assumptions

1. `src/tab/manager.ts:187` exposes `closeTab` as an optional promise. The synchronous visibility update precedes the cleanup rejection.
2. `src/plugins/video/snapshot.ts:52` returns a promise only after validation and an origin lookup.
3. The remote readiness promises in `src/remote/entry-factory.ts:73`, `src/remote/serve-mcp.ts:74`, and `src/remote/acp-session.ts:79` are kept for later consumption.

## Existing functionality

1. Reuse `errorFirstLine` in `src/error-text.ts:9` for failure messages and the stderr pattern from `src/bus.ts:26`.
2. Reuse `notify` in `src/notifications/index.ts:201` and the existing tab event for close failures.
3. Preserve `deliverBackground` in `src/plugins/background-delivery.ts` as the host-state plugin failure owner.

## Implementation steps

1. Add the shared observer. Wire it into the named plugin, conversation, controller, navigator, launch, agent, subagent, and remote targets. Keep readiness observations separate from their original promises and keep synchronous throws visible to their current handlers. Run `$janissary/scripts/run.mjs check-diff`.
2. Add reporter and plugin-close regressions, update the three conversation, controller, and navigator promise-returning fakes, and describe the tab notification in `product/specs/tab-plugins.md`. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

An owned tab closes immediately as before. Its asynchronous release error uses the existing Notifications feed and toast under the closed tab's label.

## Tests

1. In `src/background.test.ts`, pass a fulfilled promise, a rejected promise with a custom reporter, a multiline default error, a synchronous reporter throw, and an asynchronous reporter rejection. Check that reporting settles without an unhandled rejection.
2. Attach a silent readiness observer and confirm awaiting the same promise still rejects with the original reason.
3. In `src/plugins/close-own-tab.test.ts`, reject an ordinary tab resource release and verify the notification uses that tab's label while the plugin stays active.

## Out of scope

Unlisted server dispatches, changes to the user-facing results of existing domain failures, and making callers await background work.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Exercise a plugin tab close whose release fails with “Closing tab failed.” The tab should disappear, its label should identify the notification, and the plugin should remain active. The test fixture supplies this failure through the ordinary tab close path.
