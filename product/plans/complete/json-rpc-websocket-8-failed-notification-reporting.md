# Report failed notification calls in the notifications feed, once per method until it succeeds

**Complexity: 5/10** — ~50 added lines, 1 file, 10 requirements (p=5.48)

Source plan: `product/plans/complete/json-rpc-websocket.md`. This subplan depends on `json-rpc-websocket-4-server-rpc-adapter.md` (the middleware whose failures it reports) and `json-rpc-websocket-7-failed-call-event-and-races.md` (the `client-call-failed` event type and the harmless-race guards that keep known races silent). It lands after `json-rpc-websocket-6-broadcast-and-legacy-cleanup.md` in build order, so the legacy envelope dispatch is already deleted and there is no legacy path to report from. This is the one user-visible change of the whole feature: a failed call nobody was waiting on now shows in the feed.

## Goal

When a notification call's params are refused or its handler fails, raise one `client-call-failed` feed line per method — credited to the open tab the call names, or to `janus` — and stay quiet for later failures of that method until one of its notification calls succeeds.

## Requirements

1. A notification call whose params are refused adds a notification to the feed. (Source requirement 20.)
2. A notification call whose handler fails, thrown or rejected, adds a notification to the feed. (Source requirement 21.)
3. The notification reads `Could not complete <method>: <error>`, using the first line of the error. (Source requirement 24.)
4. It is credited to the first qualifying name in `tab`, then `label`: the params must be a non-null object, the candidate must be a string other than the notifications tab label, and it must name an open tab by exact label. A candidate failing any of those checks falls through to the next one. (Source requirement 25.)
5. When neither candidate qualifies — absent, non-string, naming no open tab, or naming the notifications tab — it is credited to `janus`, because the feed refuses notifications about itself. (Source requirements 26 and 27.)
6. After a method's failure is reported, its later notification failures raise no notification, whatever tab they would credit, until one of its notification calls succeeds; the next failure after that success is reported again. One suppression set covers the whole server, keyed by method name alone. (Source requirement 30.)
7. A failed request never raises this feed line, and request outcomes do not enter the suppression set: a request failure does not suppress a later notification failure, and a request success does not clear an earlier report. (Source requirements 6 and 30; the request keeps the answer `json-rpc-websocket-4-server-rpc-adapter.md` settled.)
8. A notification that names an unknown method is ignored and raises no notification. (Source requirement 34.)
9. The stale-question race guarded in `json-rpc-websocket-7-failed-call-event-and-races.md` raises nothing here, because its handler now succeeds quietly, so no failure reaches this reporting path for it. (Source requirement 22, reporting half.)
10. The closed-tab plugin-failure race guarded in `json-rpc-websocket-7-failed-call-event-and-races.md` raises nothing here, for the same reason. (Source requirement 23, reporting half.)

## Design decisions

- The reporting lives in the adapter middleware from `json-rpc-websocket-4-server-rpc-adapter.md`, because params refusal, handler failure and success all pass through its one catch. Only the notification side of that catch reports (requirement 7), and only for a registered method, so an unknown-method notification never reaches it (requirement 8); the request side keeps the answers that subplan settled.
- The suppression set is one set of method names created once by the adapter builder beside the shared server instance and held for the server's lifetime — not per connection and not reset by sockets or tabs opening and closing. A reported failure adds the method before raising, a suppressed failure raises nothing, and only a notification success removes it, the once-until-success shape `reported` uses in `src/bus.ts` (Assumption 1). The set is keyed by method alone, not by method and tab, because the source requirement suppresses per method.
- The adapter builder already receives the controller, as `json-rpc-websocket-4-server-rpc-adapter.md` settles, so the middleware reads that controller's `managers` for both the open-tab check and the first argument to `notify` — no per-connection dependency is threaded through `ClientConnectionDeps` for reporting, and no tab scan is copied into the adapter (Assumptions 4 and 5).
- Tab credit tries `tab` then `label` in that order and takes the first candidate that is a string naming an open tab other than the notifications tab, falling through past a candidate that is absent, non-string, closed, or the notifications tab; refused params can hold any shape, so both fields are read defensively and only from a non-null object params value (requirements 4 and 5). The `janus` fallback is credited as-is whether or not a `janus` tab is currently open (Assumption 6).
- The line's text is built with `errorFirstLine` (Assumption 2) and passed as the `notify` message detail with no `openFile` or `openTab` option, so the line gains no link of its own (see UI design).

## Preserved behavior

1. A failed request still answers its caller as `json-rpc-websocket-4-server-rpc-adapter.md` settled — `-32602` for refused params without reaching the controller, `-32603` for a handler failure — and a notification still gets no reply whether it succeeds or fails. The regression that must never occur is the reporting path swallowing a request's answer, replacing its code or text, or replying to a notification. Pinned by that subplan's `src/client/rpc-server.test.ts` cases (refused params answer `-32602` and never reach the controller; a thrown error and a rejected promise answer `-32603`; a notification gets no response whether it succeeds or fails), which keep passing; the no-feed-line assertion for requests is new here, under requirement 7.
2. The `client-call-failed` event's classification from `json-rpc-websocket-7-failed-call-event-and-races.md` is unchanged: explicit, recorded even while its credited tab is active, and no desktop banner or sound by default. The regression that must never occur is this producer routing through a different event type or an ambient toggle. Pinned by that subplan's `client-call-failed` case in `src/notifications/index.test.ts` (recorded while its tab is active, no banner or sound by default), which keeps passing; the same file's existing `is suppressed for %s on the notifications tab itself` case pins the refusal requirement 5 works around.

## Assumptions

1. `reported` at `src/bus.ts:35` (`private reported = new Map<string, Set<AnyListener>>();`) is the once-until-success set: a failure adds the listener at `src/bus.ts:111` (`seen.add(fn);`) and a successful call clears it at `src/bus.ts:100` (`this.removeListener(this.reported, k, fn);`), which is the exact semantics requirement 6 states.
2. `errorFirstLine` at `src/error-text.ts:19` (`export function errorFirstLine(error: unknown, fallback = 'Unknown failure'): string`) returns the trimmed first line of the error text at `src/error-text.ts:21`, or the fallback when the first line is blank, so requirement 3 reuses it rather than splitting lines again.
3. `shouldNotify` refuses the notifications tab itself at `src/notifications/index.ts:165` (`if (tabLabel === NOTIFICATIONS_LABEL) return false;`), and `notify` returns without recording when `shouldNotify` refuses at `src/notifications/index.ts:214`, so crediting `janus` for that tab in requirement 5 is what makes those failures visible at all.
4. The controller exposes its managers as a public field at `src/controller.ts:24` (`managers: Managers = {} as Managers;`), so the adapter builder that holds the controller can reach `managers.tab` and pass the same `managers` to `notify`.
5. `byLabel` is an exact label lookup at `src/tab/manager.ts:119` delegating to `src/tab/lookup.ts:19` (`return tabs.find((tab) => tab.label === label);`), so requirement 4's open-tab check matches on label identity only, never on title or alias.
6. `notify` renders a missing credited tab by its label at `src/notifications/index.ts:217` (`const name = tab?.title ?? tabLabel;`), so the `janus` fallback records correctly even when no `janus` tab is open.

## Existing functionality

1. `notify` at `src/notifications/index.ts:204` (`export function notify(` taking managers, event, tab label and message), called with the `client-call-failed` event type `json-rpc-websocket-7-failed-call-event-and-races.md` adds to `NotificationEventType` and `EXPLICIT_EVENTS`.
2. The middleware in `src/client/rpc-server.ts` from `json-rpc-websocket-4-server-rpc-adapter.md`, whose one catch covers params refusal and handler failure for both requests and notifications; this subplan extends that catch rather than adding a second one.
3. `errorFirstLine` at `src/error-text.ts:19`, already the helper file-operation failures report through, as at `src/file/navigator/open.ts:81` (`notify(port.managers, 'file-operation', sourceLabel, errorFirstLine(error));`).
4. The once-until-success shape of `reported` at `src/bus.ts:35`, cleared on success at `src/bus.ts:100`.
5. The open-tab lookup through the controller's managers: the public `managers` field at `src/controller.ts:24` and `byLabel` at `src/tab/manager.ts:119`.
6. `NOTIFICATIONS_LABEL` at `src/notifications/tab.ts:14` (`export const NOTIFICATIONS_LABEL = 'notifications';`), compared against candidates instead of restating the literal.
7. The fake managers the notification tests already assemble — a tab stub with `tabs`, `byLabel` and `cur` plus a real `NotificationQueue` at `src/notifications/index.test.ts:397`, extended with `fakeNotificationsHost` at `src/notifications/tab-test-fixture.ts:20` when feed visibility is reached — for the adapter test fake in step 1.

## Implementation steps

1. Extend the adapter middleware in `src/client/rpc-server.ts` with the reporting path, and give the fake controller in `src/client/rpc-server.test.ts` from `json-rpc-websocket-4-server-rpc-adapter.md` a `managers` stub in the same step, so that subplan's existing failing-notification case stays green once the middleware can call `notify`: the builder creates the one suppression set beside the shared server instance; on a known method's notification params refusal or handler failure the middleware builds the `Could not complete <method>: <first line>` text with `errorFirstLine`, resolves the credited tab per requirements 4 and 5 through `controller.managers.tab.byLabel`, adds the method to the set and raises `client-call-failed` through `notify(controller.managers, ...)` with no link options unless the method is already suppressed; on a notification's success it removes the method. Request outcomes and unknown-method notifications never enter this path. If `check-diff` reports `src/client/rpc-server.ts` over the 200-line limit, extract the credit resolution and suppression handling into a new `src/client/failed-notification-report.ts` module in this same step, still owned once by the builder. Build with `$janissary/scripts/run.mjs check-diff`.
2. Add the reporting cases to `src/client/rpc-server.test.ts` per the Tests section, asserting on the fake managers' notification queue (event, credited tab label and message) rather than on a rendered feed. Build with `$janissary/scripts/run.mjs check-diff`.
3. Extend the `client-call-failed` entry that `json-rpc-websocket-7-failed-call-event-and-races.md` adds to `product/specs/notifications.md` — that subplan adds the entry while no producer exists, so it cannot name one — to name the adapter middleware in `src/client/rpc-server.ts` as the producer and to state the wording, credit, suppression and request/unknown exclusions from the Requirements. Build with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. **The notifications feed.** A reported failure appears as an ordinary feed line through the existing `notify` pipeline: the usual colored dot, time and credited-tab header (the tab's title when it has one, per `src/notifications/index.ts:217`), then `Could not complete <method>: <first line>`. Placement, newest-first ordering, repeat folding, the 200-entry queue cap and overflow are those of every other notification in `product/specs/notifications.md`; a suppressed repeat (requirement 6) shows nothing at all. The line carries no file or tab link, control or key binding of its own, moves no focus, and is scrolled and read with the feed's existing keyboard and accessibility behavior.
2. **The toast and alerts.** When no feed is on screen the same line appears as an ordinary toast in the upper-right corner, with the usual clamping, timing and click-to-reveal behavior. It raises no desktop banner and plays no sound by default, under the alert defaults `json-rpc-websocket-7-failed-call-event-and-races.md` sets for this event. No new component, surface or style is added.

## Tests

- `src/client/rpc-server.test.ts`: a notification with refused params (whose handler is never called), one whose handler throws and one whose handler rejects are each reported exactly once, with the exact text `Could not complete <method>: <error>`, a multi-line error showing only its first line, and a thrown non-error shown through `errorFirstLine` (requirements 1, 2 and 3). Malformed-params credit cases run through the refused-params branch and handler-failure credit cases through params valid for the chosen method, since only those reach each branch.
- `src/client/rpc-server.test.ts` credit: to the open tab named by `tab`; to the open tab named by `label` when `tab` is absent, non-string, closed or the notifications tab; and to `janus` when neither qualifies, covering a closed name in both fields, non-object params, and the notifications tab named in both (requirements 4 and 5).
- `src/client/rpc-server.test.ts` suppression: a second failure of the same method is quiet even when it would credit a different tab, a different method still reports, a notification success lets the next failure of that method report again, another method's success does not clear the first method's suppression, and a failed request raises nothing, does not suppress the next notification failure, and its success does not clear a report (requirements 6 and 7).
- `src/client/rpc-server.test.ts`: an unknown-method notification raises nothing (requirement 8); a handler that returns quietly, as the two harmless races now do under `json-rpc-websocket-7-failed-call-event-and-races.md`, raises nothing here, while those guards themselves stay pinned by that subplan's cases in `src/controller.test.ts` and `src/controller/plugin-adapter.test.ts` (requirements 9 and 10).

## Out of scope

- Failures in work a handler starts and does not return, such as an editor commit, which already report their own failures and which the server cannot see from the call.
- Any change to request error answers, codes or texts, and any change to the `client-call-failed` event's registration or alert defaults, which `json-rpc-websocket-7-failed-call-event-and-races.md` owns.
- Result-schema refusals, which arrive with `json-rpc-websocket-9-result-schemas.md` after this subplan: not a handler failure here, and that subplan's own cases pin that a notification whose result would be refused raises nothing.
- Any browser or feed-surface change; the line rides the existing feed and toast (see UI design).

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`.
2. On a second socket to a running app's WebSocket address from the browser developer tools, in this order: send `renameTab` with an `id` and empty params and confirm the `-32602` error response arrives and no feed line appears; send the same call twice without an `id` and confirm no response arrives and the feed shows exactly one line, credited to `janus`, reading `Could not complete renameTab: Invalid renameTab params`; send a valid `renameTab` notification with `index` 0 and title `janus`, then the failing notification once more, and confirm a second identical line appears. A second line at the repeated failing send, or none after the valid send, is a failure.
