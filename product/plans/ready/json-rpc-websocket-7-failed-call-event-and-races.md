# Add the client-call-failed notification event and silence two harmless races

**Complexity: 4/10** — ~15 added lines, 5 files, 5 requirements (p=5.06)

Source plan: `json-rpc-websocket.md`. This subplan depends on no earlier subplan for its code — the notification event plumbing and the two controller guards are independent of the wire — but it lands after `json-rpc-websocket-6-broadcast-and-legacy-cleanup.md` in build order so the reporting subplan that produces this event is next. No producer of the new event exists yet; `json-rpc-websocket-8-failed-notification-reporting.md` adds it.

## Goal

Give the notifications feed its `client-call-failed` event type, explicit and silent by default, and make the two known harmless races — answering a question that is no longer pending and reporting a plugin failure for a closed tab — succeed quietly instead of failing the call, so the reporting middleware never raises a feed line for them. No producer raises the new event in this subplan and no user-visible surface changes here; `json-rpc-websocket-8-failed-notification-reporting.md` produces the feed lines.

## Requirements

1. The notification is its own explicit event type, `client-call-failed`, with no config toggle, recorded even when the tab it is credited to is active. (Source requirement 28.)
2. By default the event shows no desktop banner and plays no sound; like every type it carries a per-type `alerts` entry a user could opt in, but no `events` toggle gates it. (Source requirement 29.)
3. Answering a question that is no longer pending does nothing and raises no error: when the questions manager refuses an answer, `answerQuestion` in `src/controller.ts` consults the tab's pending question only after that refusal and returns quietly if it is absent or its top-level id is another question's, while an answer the pending question itself refuses — same id, invalid answer — still throws `question not found`. (Source requirement 22.)
4. A plugin failure report for a tab that is no longer open does nothing and raises no error: `pluginFailed` in `src/controller/plugin-adapter.ts` returns without calling the host when no open tab has the reported label, while a report naming any open tab, plugin-owned or not, still reaches the plugin host unchanged, host refusal included. (Source requirement 23.)
5. The event's message text is the detail the caller passes, rendered verbatim by `notificationText` in its detail arm (`detail ?? ''` when absent), so the reporting subplan owns the exact wording in source requirement 24. (Source requirement 28 half.)

## Design decisions

- The new event is classified explicit only: an `EXPLICIT_EVENTS` entry, never an `AmbientNotificationEvent`/`AMBIENT_EVENTS` entry and no `NotificationConfig.events` toggle, which is what makes it bypass focus suppression. Its entry carries the rationale comment every `EXPLICIT_EVENTS` entry carries, naming the failed call nobody was waiting on.
- The alert default is no banner and no sound, the same default the ambient events carry, because a failed background call is already visible in the feed and toast without interrupting the user; it is a default only, read through the ordinary per-type `alerts` entry like every other type.
- The harmless-race checks live in the controller entry points that already throw or forward, not in the plugin host or the questions manager — `src/questions.ts` and the host stay untouched — because the manager's refusal is also how a genuinely refused answer surfaces and only the entry point can tell a stale target from a refused one by asking for the pending question after the refusal (Assumptions 1–6).
- No edit lands in `src/config.ts`, `src/config-decode.ts` or `src/notifications/config.ts`: the keyed records in step 1 are the whole plumbing, and the config type, defaults and decode/backfill already follow the union, so an existing `notifications.json` gains the new alerts entry on load with no code change there (Assumptions 7 and 8).

## Preserved behavior

1. An accepted answer to a pending question still succeeds, and `pendingFor` is never consulted on that path — the check runs only after a refusal. It must never regress into a pre-check that calls `pendingFor` before answering. Pinned by `does not throw for a question a tab is waiting on` at `src/controller.test.ts:1806`, which keeps passing unchanged with a questions stub that has only `answer`, so any `pendingFor` call on the accepted path would fail it.
2. A plugin failure report naming an open tab still reaches the host unchanged — including the host's own refusal for an open tab no plugin owns, which must never be silenced by this guard. Pinned by `answers a client failure report for a tab no plugin owns` at `src/plugins/host/index.test.ts:584`, which keeps passing with the host untouched, and by `delegates the plugin surface to the plugin host` at `src/controller/create-adapters.test.ts:76`, whose assertion is unchanged and which only gains an open tab for its label.

## Assumptions

1. A stale answer and a refused answer look the same to the controller because both come back as a refusal (`false`) from the questions manager: `if (!entry || entry.id !== id) return false` at `src/questions.ts:106`, with the refused-answer paths returning `false` at `src/questions.ts:112`, `:116` and `:120`.
2. The pending question distinguishes them, by its top-level id: `pendingFor(tab: string)` at `src/questions.ts:78` returns a view whose `id: string` is the queue id for a single question (`src/protocol/tab.ts:80`) and for a batch (`src/protocol/tab.ts:128`), never a per-step batch id.
3. `answerQuestion` throws on every refusal today: `throw new Error('question not found')` at `src/controller.ts:77` — the exact text the same-id refused case keeps.
4. `pluginFailed` forwards unconditionally today: `managers.plugins.clientFailed(tab, reason)` at `src/controller/plugin-adapter.ts:43`.
5. The host itself refuses a tab no plugin owns, so silencing only the closed tab at the adapter preserves it: `if (!tab?.plugin) throw` at `src/plugins/requests.ts:48`.
6. An absent tab is exactly `byLabel` returning nothing: `byLabel(label: string): Tab | undefined` at `src/tab/manager.ts:119`.
7. The config alerts type needs no new member written anywhere: `alerts: Record<NotificationEventType, NotificationAlert>` at `src/config.ts:25` is type-only, and the default config takes the whole table by reference, `alerts: NOTIFICATION_ALERT_DEFAULTS` at `src/notifications/config.ts:22`.
8. Decoding and backfilling already follow the table, so an existing `notifications.json` missing the new key gains it on load: `Object.entries(fallback.alerts)` at `src/config-decode.ts:89` and the missing-key filter at `src/config-decode.ts:109`, driven by the load-time backfill at `src/notifications/config.ts:51`.
9. The feed refuses a notification credited to its own tab: `if (tabLabel === NOTIFICATIONS_LABEL) return false` at `src/notifications/index.ts:165`, which the reporting subplan relies on for source requirement 27; this subplan does not change that rule.

## Existing functionality

1. The derived explicit classification: `ExplicitNotificationEvent = Exclude<NotificationEventType, AmbientNotificationEvent>` at `src/notifications/index.ts:59`, so a new non-ambient member lands explicit automatically and then fails `EXPLICIT_EVENTS: Record<ExplicitNotificationEvent, true>` at `src/notifications/index.ts:79` until classified.
2. The focus-suppression bypass itself: `if (!isAmbient(event)) return EXPLICIT_EVENTS[event];` at `src/notifications/index.ts:168`, reached before the active-tab check, which is what records the new event while its tab is active.
3. The exhaustive renderer: `notificationText(event: NotificationEventType, tabLabel: string, detail?: string)` at `src/notifications/format.ts:39`, whose defaultless switch stops compiling until the new event has a case, joining the detail arm that ends `return detail ?? ''` at `src/notifications/format.ts:63`.
4. The alert defaults table and its read fallback: `NOTIFICATION_ALERT_DEFAULTS: Record<NotificationEventType, NotificationAlert>` at `src/notifications/alert-defaults.ts:7`, read as `config.notifications?.alerts[notification.event] ?? NOTIFICATION_ALERT_DEFAULTS[notification.event]` at `src/notifications/deliver.ts:60`.
5. `pendingFor(tab: string)` at `src/questions.ts:78` for the stale-answer distinction.
6. The tab lookup the plugin adapter already uses for its default-menu origin: `managers.tab.byLabel(tab)` at `src/controller/plugin-adapter.ts:21`, the same lookup the closed-tab guard uses.

## Implementation steps

Each step ends with `$janissary/scripts/run.mjs check-diff` green — its build command and its proof — and leaves the tree green; no step depends on a later subplan to compile, because step 1 completes every keyed record before any producer exists.

1. **Event plumbing, no producer.** Add `client-call-failed` to `NotificationEventType` and to `EXPLICIT_EVENTS` with its rationale comment in `src/notifications/index.ts`, to the detail arm of `notificationText` in `src/notifications/format.ts`, and to `NOTIFICATION_ALERT_DEFAULTS` in `src/notifications/alert-defaults.ts` inserted in the table's alphabetical order with the no-banner no-sound default. Do not add it to `AmbientNotificationEvent`, `AMBIENT_EVENTS` or any config toggle, and make no edit in `src/config.ts`, `src/config-decode.ts` or `src/notifications/config.ts` (Assumptions 7 and 8). In the same step, exempt `client-call-failed` from the every-explicit-event alert loop in `src/notifications/native.test.ts` (Tests below), or that check is red from this step on. Build with `$janissary/scripts/run.mjs check-diff`.
2. **Stale-answer guard.** Guard `answerQuestion` in `src/controller.ts` per requirement 3: only after `managers.questions.answer` refuses, consult `pendingFor(tab)` and return quietly when it is absent or its top-level id differs from the answered id; otherwise keep throwing `question not found`. An accepted answer makes no `pendingFor` call. `src/questions.ts` is untouched. Build with `$janissary/scripts/run.mjs check-diff`.
3. **Closed-tab guard.** Guard `pluginFailed` in `src/controller/plugin-adapter.ts` per requirement 4: return without calling `managers.plugins.clientFailed` when `managers.tab.byLabel(tab)` is undefined — the lookup `originOf` already uses — and forward unchanged otherwise. The host and `src/plugins/requests.ts` are untouched. Build with `$janissary/scripts/run.mjs check-diff`.
4. **Specs.** In `product/specs/notifications.md`: add a `client-call-failed` bullet to the events-that-notify list saying it is explicit with no toggle, records even while its tab is active, carries the caller's detail verbatim, and defaults to no banner and no sound; add it to the no-toggle list and to the focus-suppression bypass list; and amend the desktop-alerts paragraph so the muted-by-default sentence names the five ambient events plus this one explicit exception. Do not add it to that paragraph's alert-raising events list or to either default-cue list, and do not write the exact `Could not complete …` wording yet — the producer subplan owns it. In `product/specs/application-config.md`, amend the sentence claiming only the ambient types default to no banner and no sound to name this exception and point at the notifications spec. Build with `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/notifications/index.test.ts`: the table-driven explicit cases at `:43` and `:62` cover the new event the moment step 1 lands; add one specific case modelled on `records a tab refusal for its active tab with the warning alert defaults` at `:608` — `notify` on the active tab records the detail verbatim and the defaults entry is the muted pair (requirements 1, 2 and 5). The config tests that compare against `NOTIFICATION_ALERT_DEFAULTS` need no edit; they follow the table.
- `src/notifications/format.test.ts`: one verbatim case modelled on the `mcp-failed` case at `:90`, pinning that the detail is the body with no tab label repeated (requirement 5).
- `src/notifications/native.test.ts`: in `provides defaults for every explicit and ambient event` at `:153`, skip `client-call-failed` in the explicit loop and assert its muted default explicitly — the one explicit exception; modelled on `keeps command-disabled alerts muted by default and permits explicit opt-in` at `:168`, assert a default `notify` of it emits no native-notification event (requirement 2).
- `src/controller.test.ts`: flip `throws for a question no tab is waiting on` at `:1801` to expect no throw under its negated name (real manager, nothing pending); add a different-id case and a same-id refused case, both stubbing `answer` plus `pendingFor` in the `Object.assign` style of `:1809` — quiet for the different id, and `question not found` for the same id (requirement 3). The preserved accepted-answer case at `:1806` is untouched.
- `src/controller/plugin-adapter.test.ts`: add a `pluginFailed` describe block in the fixture's existing style (`seedRootTab` at `:26`, `seedTestTab` as at `:110`, host spy as in the create-adapters case): a label with no open tab calls `clientFailed` never and throws nothing; an open tab's label calls it exactly once with the tab and reason (requirement 4).
- `src/controller/create-adapters.test.ts`: in `delegates the plugin surface to the plugin host` at `:76`, seed an open `image-1` tab first — `seedRootTab` then `seedTestTab(managers.tab, 'image-1')` from `src/tab/root-tab-test-fixture.ts:10` and `:18`, the order the plugin-adapter fixture uses — so the unchanged assertion still exercises the forwarding path (preserved behavior 2).

## Out of scope

- Producing `client-call-failed` feed lines, their exact `Could not complete <method>: <error>` wording, the once-until-success suppression and the tab-credit rules including the `janus` and notifications-tab credits; those are `json-rpc-websocket-8-failed-notification-reporting.md`.
- Any wire change, and any change inside `src/questions.ts`, the plugin host or `src/plugins/requests.ts`.
- A config toggle for the new event, an `AMBIENT_EVENTS` entry, or any edit to the config decode/backfill path.
- Any user-visible surface: the feed line and toast arrive with the producer in `json-rpc-websocket-8-failed-notification-reporting.md`.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` after every step, and once more at the end.
2. Grep `client-call-failed` under `src/`: it appears only in the union, the three keyed records and tests — no production caller passes it to `notify` yet. That is the interim this subplan ships: inert, and compiling because step 1 completed every record keyed by the union.
3. Manual check against the running app (this lands after `json-rpc-websocket-6-broadcast-and-legacy-cleanup.md`, so frames are JSON-RPC): from the browser developer tools, open a second socket to the page's own WebSocket address and send an `answerQuestion` request with a numeric id naming no pending question on an open tab, then a `pluginFailed` request with a numeric id naming a closed tab. Both must be answered without an error — an error reply (`question not found`, or `Plugin tab … not found`), or a feed line for either, is the failure. Sent as requests so the replies distinguish the guards; the same-id refused answer and the open-tab forwarding are pinned by the unit tests above.
4. Read `product/specs/notifications.md` and the amended sentence in `product/specs/application-config.md`: `client-call-failed` is in the event bullet, the no-toggle list and the bypass list, absent from the alert-raising and default-cue lists, and described everywhere as the one explicit event muted by default.
