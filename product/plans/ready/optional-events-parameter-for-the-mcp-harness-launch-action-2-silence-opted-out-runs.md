# Silence events for an opted-out delegated run

**Complexity: 5/10** — 11 requirements, 15 test scenarios and 3 production files (p=5.45)

## Goal

Honor an admitted `events: false` for exactly one run: queue no lifecycle event on its record, start no event drain, and write no event prompt into its caller's terminal, whether the child runs locally or on a remote host. Every other surface, including `status`, `list`, `send`, `cancel`, settlement, `result`, the run resource, and caller-routed questions, keeps working exactly as before. The source plan is `./product/plans/complete/optional-events-parameter-for-the-mcp-harness-launch-action.md`. This subplan depends on `optional-events-parameter-for-the-mcp-harness-launch-action-1-admit-events-field.md`, which delivers the admitted `events` field on `NormalizedLaunch`.

## Requirements

1. A launch that omits `events`, or passes `events: true`, records and delivers every run event exactly as today. Source: feature text, "existing callers omit the parameter and keep the event stream".
2. A launch with `events: false` writes no run event prompt (started, blocked, resumed, progress, or terminal) into the caller's terminal for that run. Source: feature text, "the launch skips startEventDelivery and event recording for that run".
3. A launch with `events: false` queues no run event on the run's record. Source: feature text, "skips ... event recording for that run".
4. `status`, `list`, `send`, and `cancel` answer identically for a run launched with `events: false` and one launched without it, including the latest `progress` and a pending `questionId` and `question` in the snapshot. Source: feature text, "Status polling, list, send/cancel, and settlement still work exactly as before".
5. A run launched with `events: false` settles exactly as one launched without it. Source: feature text, same sentence.
6. `result` on a settled run launched with `events: false` returns the answer and the `harness://runs/<runId>` run link. Source: feature text, "the final answer remains available through result" and "it should also be included in the result projection when events are disabled so nothing is lost".
7. A remote-hosted child launched with `events: false` writes no run event prompt into its caller's terminal, the same as a local child. Source: feature text, "the flag must be threaded into both the local and remote launch paths so behavior is identical regardless of where the child runs".
8. Opting one run out leaves every other run's events unchanged, including another run of the same caller. Source: feature text, "new callers opt out per run rather than losing events globally".
9. A caller-routed question (`question` with `audience: "caller"`) from the child of a run launched with `events: false` is still written into the caller's terminal as today. Only lifecycle events are silenced. Source: user answer, "Still write it to the caller's terminal".
10. The run's events setting is never shown when the run is read: the `status`, `list`, and `result` snapshots and the `harness://runs/<runId>` resource keep exactly today's shape. Source: user answer, "Not visible anywhere".
11. A nested launch made from a child's tab follows only its own `events` field, defaulting to `true`, whatever its parent run's setting is. Source: user answer, "No inheritance; each launch decides".

## Design decisions

- Store the opt-out as a new optional `eventsOff?: true` field on `RunRecord` and `RunRecordInit`, copied by `createRunRecord` only when set. The name `events` is already taken by the record's `RunEventQueue`, so it cannot also name the flag. `RunService.launch` passes the field to `this.runs.publish` from the admitted launch. See Assumptions 1, 2, and 3.
- Gate on `events === false` from the admitted launch, never on the presence of an `events` key. The first subplan's `normalizeLaunch` drops an explicit `true`, so both an omitted field and `events: true` reach this work unit as no field, and both keep delivering events. Only `false` sets `eventsOff`. See Assumption 3.
- Gate at the producer. `recordRunEvent` returns before building or queuing an entry for a record with `eventsOff`, and its return type becomes `void`. Its three callers in `run-settlement.ts` ignore the returned entry and no test reads it, so they need no edit. This covers the local service and the far host's own `RunService` with one guard, and no late prompt can be queued. See Assumptions 4 and 5.
- Do not start the drain for an opted-out run. `EventDelivery.start` returns before installing `record.eventLoop` and before arming its first tick. Both launch adapters reach that one method, `startEventDelivery` for local launches and `new EventDelivery(...)` for remote ones, so neither adapter changes. This matters because `src/harness/delegation/local-launch.ts` is already close to ESLint's 200 counted-line limit (`eslint.config.mjs:62`). Without the skip, the first tick would still call `CallerWrites.for` and register a writer for an empty queue. See Assumptions 6, 7, and 8.
- Leave the caller's shared `CallerWrites` alone. An `EventDelivery` that never starts neither installs a writer nor disposes the queue it was handed, so caller-routed questions keep their writer. See Assumption 9.
- Leave the status and result projections untouched. `projectRunResult` already includes the run link for every terminal run, whatever the events setting. See Assumption 10.
- Derive the flag from the admitted launch of this run only. `RunService.launch` already records a parent run link in `options.callerRunId`; that link is not an events setting, so a nested launch with `events` omitted records events regardless of its parent. See Assumption 11.

## Preserved behavior

1. Event order and delivery for a default launch. Started, blocked, resumed, and terminal events still arrive in order in the caller's terminal when `events` is omitted. The regression to guard against is a default launch that silently stops emitting events. Pinned by `delivers started, blocked, resumed, and terminal events in that order` in `src/harness/delegation/delivery.test.ts`, which must keep passing. This entry is tracked as a requirement of this subplan.
2. Reading a settled result without events. A settled run's result, with its answer and run link, stays readable whether or not a terminal event was delivered. The regression to guard against is a result that loses its answer or run link. Pinned by `reads a settled result without any terminal event delivery` in `src/harness/delegation/run.test.ts`, which must keep passing. This entry is tracked as a requirement of this subplan.
3. Remote event delivery for a default launch. A remote run launched without `events` still delivers exactly one terminal event carrying its answer. The regression to guard against is the remote path dropping events for a default launch. Pinned by `delivers one terminal event and one child close for a completed remote run` in `src/remote/serve-mcp.test.ts`, which must keep passing. This entry is tracked as a requirement of this subplan.
4. Caller questions and events never share a write. A caller-routed question and a run event still go through the caller terminal's shared write queue one paste and Enter at a time. The regression to guard against is skipping the event drain in a way that also bypasses or disposes the shared `CallerWrites` queue that questions use. Pinned by `never shares a write between a caller question and an event` in `src/harness/delegation/delivery.test.ts`, which must keep passing. This entry is tracked as a requirement of this subplan.

## Assumptions

1. `src/harness/delegation/run-record.ts:117` `events: RunEventQueue;` names the record's event queue, and `src/harness/delegation/run-record.ts:121` `export type RunRecordInit` is the published-record input shape.
2. `src/harness/delegation/run-record.ts:141` `export function createRunRecord` builds a record from that input, copying optional fields with conditional spreads, so the new flag can follow the same pattern.
3. `src/harness/delegation/run-service.ts:106` `const record = this.runs.publish({` is where launch state reaches the record, and `src/harness/delegation/run-service.ts:94` `launch(` receives the `NormalizedLaunch` carrying `events` from the first subplan.
4. `src/harness/delegation/events.ts:16` `export function recordRunEvent` is the single queueing point for run events, and `src/harness/delegation/run-settlement.ts:72`, `:93`, and `:101` are its only callers, each ignoring the returned entry.
5. A progress entry is the only replaceable slot, keyed by `progressIndex` on the queue at `src/harness/delegation/events.ts:19`; an opted-out run must leave both `entries` and `progressIndex` untouched.
6. `src/harness/delegation/events.ts:57` `start(): void {` installs `record.eventLoop` and calls `this.kick()` to arm the first tick, and `src/harness/delegation/events.ts:95` `const writes = this.writes.for(this.record.caller, {` in `tick` registers the shared writer before inspecting the queue.
7. `src/harness/delegation/local-delivery.ts:83` `export function startEventDelivery` constructs `EventDelivery` for a local launch, called from `src/harness/delegation/local-launch.ts:69` `startEventDelivery(record, this.managers, this.callerWrites);`.
8. `src/remote/serve-delegation-launch.ts:47` `new EventDelivery(record, {` is the remote adapter's own construction, so the same `start` guard covers it without editing the adapter.
9. `src/harness/delegation/events.ts:54` `this.ownsWrites = deps.writes === undefined;` means a delivery handed the service's `CallerWrites` never disposes it; `src/harness/delegation/caller-writes.ts:101` `for(caller: RunCaller, deps: CallerWriteDeps)` keeps one queue per caller incarnation for caller-routed questions.
10. `src/harness/delegation/run-status.ts:49` `...(isTerminalRunStatus(record.status) && { runLink: runLink(record.runId) })` already adds the run link for every terminal run, and `src/harness/delegation/run-status.ts:32` `export function projectRunStatus` is the one status projection used by status, list, result, and the resource.
11. `src/harness/delegation/run-service.ts:111` `...(options.callerRunId !== undefined && { callerRunId: options.callerRunId })` records only a parent link, so a nested launch's own admitted `events` is the only setting its record can carry. `src/harness/delegation/run.test.ts:1094` `it('links a nested launch to the caller tab run and cancels it as a descendant without a tab close'` is the setup to extend for a nested launch with `events` omitted.

## Existing functionality

1. `createRunRecord` at `src/harness/delegation/run-record.ts:141` is the one record factory, so the per-run flag needs no second store.
2. `recordRunEvent` at `src/harness/delegation/events.ts:16` is the one event-queueing function, so one guard silences settlement, transitions, and progress on both hosts.
3. `EventDelivery.start` at `src/harness/delegation/events.ts:57` is the one drain entry point, so one guard covers `startEventDelivery` at `src/harness/delegation/local-delivery.ts:83` and the remote construction at `src/remote/serve-delegation-launch.ts:47`.
4. `CallerWrites` at `src/harness/delegation/caller-writes.ts:97` already owns the caller's shared write queue, so the opt-out reuses it untouched for caller-routed questions.
5. The local-launch test at `src/harness/delegation/delivery.test.ts:1058` `it('delivers local launch events despite unchanged input text'` builds a `RunService` whose `startRun` runs a real `LocalLaunch` against fake managers, the setup an events-off local test can copy.
6. The remote fixture at `src/remote/serve-mcp.test.ts:1752` `it('delivers one terminal event and one child close for a completed remote run'` drives the far-side executor and reads the caller PTY's writes, the setup an events-off remote test can copy.

## Implementation steps

1. In `src/harness/delegation/run-record.ts`, add `eventsOff?: true` to `RunRecord` and `RunRecordInit`, using a comment that names the existing `events` queue as the reason for the different field name. Have `createRunRecord` copy the field only when the init supplies it, using the same conditional-spread pattern as `callerRunId`. No behavior changes at this checkpoint. Build: `$janissary/scripts/run.mjs check-diff`.
2. In `src/harness/delegation/run-service.ts`, have `launch` pass `eventsOff: true` into the `this.runs.publish` init when the admitted launch has `events: false`, and omit it otherwise. The record now carries the setting but no consumer reads it yet, so all existing tests stay green. Build: `$janissary/scripts/run.mjs check-diff`.
3. In `src/harness/delegation/events.ts`, have `recordRunEvent` return immediately for a record with `eventsOff`, change its return type to `void`, and have `EventDelivery.start` check `eventsOff` first and return before the existing `eventLoop` guard, before installing `record.eventLoop` and before arming a tick. Leave `src/harness/delegation/local-launch.ts`, `src/harness/delegation/local-delivery.ts`, `src/harness/delegation/run-settlement.ts`, and `src/remote/serve-delegation-launch.ts` unchanged. Build: `$janissary/scripts/run.mjs check-diff`.

   Observable example: a caller launches `{"action":"launch","harness":"claude","command":"summarize README","events":false}`, receives `{"runId":"...","status":"provisioning"}`, then calls `result` with `waitMs: 30000`. Its terminal shows no `Delegated run ... event started` or `... event terminal` prompt at any point, and `result` returns `"status":"completed"`, the `answer`, and `"runLink":"harness://runs/..."`.

## Tests

- `src/harness/delegation/delivery.test.ts`, `caller events`: with a record published from an `events: false` launch, drive `transitionRun` to running, waiting, and running again, then `setRunProgress` and `settleRun`. Assert `record.events.entries` stays empty, `record.events.progressIndex` stays undefined, and `EventDelivery.start` leaves `record.eventLoop` undefined (requirement 3).
- `src/harness/delegation/delivery.test.ts`, `caller events`: copy the local-launch test's setup with `events: false`, then start, cancel, and tick. The caller PTY receives no `"event":` prompt and `result` returns the terminal status and run link (requirements 2, 5, 6).
- `src/harness/delegation/delivery.test.ts`, `caller events`: repeat that local-launch setup with an explicit `events: true` and with `events` omitted. Both deliver the started and terminal prompts, pinning the default (requirement 1).
- `src/harness/delegation/delivery.test.ts`, `caller events`: one caller launches two runs, one with `events: false` and one without; only the default run's started and terminal events reach the caller PTY (requirement 8).
- `src/harness/delegation/delivery.test.ts`, `caller writes`: extend the setup of `never shares a write between a caller question and an event` at line 1260 with an `events: false` launch, then assert the caller-routed question is still written to the caller PTY and answerable through `answer` (requirement 9).
- `src/harness/delegation/run.test.ts`, `run records and settlement`: `status`, `list`, and `result` snapshots for an `events: false` run have exactly the same keys as a default run's, with neither an `events` nor an `eventsOff` key, and still carry `progress` and a pending `questionId`; `send` and `cancel` on the opted-out run return the same outcomes as on a default run (requirements 4, 10).
- `src/harness/delegation/run.test.ts`, nested launch: extend the nested-launch setup at line 1094 so the parent run is launched with `events: false` and the child launch omits `events`; assert the child's `record.events.entries` grows on a transition or progress report (requirement 11).
- `src/remote/serve-mcp.test.ts`: give the `launched(f, harness = 'claude', extra: { events?: boolean } = {})` helper at line 1257 a third parameter spread after `context` in the nested `launch` object it passes the far-side executor, and copy the remote completion test with `extra = { events: false }`. After `complete` and the timer advance, the caller PTY has no `event` prompt, `status` reports `completed`, and `result` carries the answer and run link (requirements 6, 7). The original default-launch test stays unchanged and keeps passing.
- `src/mcp/manager-http.test.ts`: extend the run-resource test pattern at line 639 with an `events: false` launch, cancel it, and assert the resource JSON has exactly the same keys as the `result` JSON and carries no field naming the events setting (requirement 10).
- The existing tests named in Preserved behavior keep passing unchanged; no test reads the old `recordRunEvent` return value.

## Out of scope

- Accepting, validating, and advertising the field, which the first subplan owns.
- Spec edits, which the third subplan owns.
- Turning events off globally or per caller, a per-caller default, a terminal-only mode, changing a live run's setting, exposing the field on any surface other than the MCP `harness` launch action, showing the setting in any read surface, or silencing caller-routed questions.

## Verification

Run `$janissary/scripts/run.mjs check-diff` after each implementation step.

Manual check in a scratch instance (`ai/tasks/workspace/start-application.md`): open a Claude harness tab with MCP on and ask it to call `harness` with `{"action":"launch","harness":"claude","command":"Reply with the word done and call complete.","events":false}`, then `result` with `waitMs: 30000` until the run is terminal. Expected: the caller's terminal shows no `Delegated run <runId> event ...` prompt before or after the result, and the result carries `answer` and `runLink`. Then repeat without `events`. Expected: `event started` and `event terminal` prompts appear as today. A visible failure is any event prompt in the first run's caller terminal, or a missing started or terminal prompt in the second.
