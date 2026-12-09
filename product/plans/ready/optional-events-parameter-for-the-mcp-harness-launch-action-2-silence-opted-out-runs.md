# Silence run events for opted-out local and remote runs

**Complexity: 5/10** — ~9 production lines across 3 files, 11 requirements and 16 scenarios (p=5.47)

Source plan: `./product/plans/complete/optional-events-parameter-for-the-mcp-harness-launch-action.md`. Earlier subplan: `optional-events-parameter-for-the-mcp-harness-launch-action-1-accept-and-admit-events.md`.

## Goal

Make an admitted `events: false` launch stop recording lifecycle events and stop starting the caller's event drain, on both local and remote hosts, while every other run action keeps its current behavior. The opt-out is per run and stays invisible in every snapshot. This subplan consumes the admitted `events` field delivered by `optional-events-parameter-for-the-mcp-harness-launch-action-1-accept-and-admit-events.md`; it does not change the tool schema or admission rules.

## Requirements

1. A launch with `events: false` queues no `started`, `blocked`, `resumed`, `progress`, or `terminal` entry on the run's `events` queue (source requirement 4).
2. A launch with `events: false` writes no run event prompt into the caller's terminal for that run (source requirement 3).
3. A remote-hosted child launched with `events: false` writes no run event prompt into its caller's terminal (source requirement 9).
4. Opting one run out leaves every other run's events unchanged, including another run of the same caller; the default run still delivers its started and terminal events (source requirement 10).
5. `status`, `list`, `send`, and `cancel` answer identically for an `events: false` run and a default run, including the latest `progress` and a pending `questionId` and `question` in the snapshot (source requirement 5).
6. An `events: false` run settles exactly as a default run (source requirement 6).
7. `result` on a settled `events: false` run returns the answer and the `harness://runs/<runId>` run link (source requirement 7).
8. A caller-routed question (`audience: "caller"`) from the child of an `events: false` run is still written into the caller's terminal and answerable through `answer`; only lifecycle events are silenced (source requirement 11).
9. The run's events setting never appears in `status`, `list`, or `result` snapshots or in the `harness://runs/<runId>` resource; those shapes keep exactly today's keys (source requirement 12).
10. A nested launch made from a child tab follows only its own `events` field, defaulting to `true`, whatever its parent run's setting is (source requirement 13).
11. A launch that omits `events` or passes `events: true` still records and delivers every run event exactly as today (source requirement 2, shared with `optional-events-parameter-for-the-mcp-harness-launch-action-1-accept-and-admit-events.md`, which owns the acceptance half).

## Design decisions

- Store the setting as a new optional `eventsOff?: true` field on `RunRecord` and `RunRecordInit`, copied by `createRunRecord` only when set. Reuse of the name `events` is impossible because `RunRecord.events` already names the `RunEventQueue` at `src/harness/delegation/run-record.ts:117`. The field is present only for an opted-out run, so an ordinary run's record keeps its current shape.
- Set it in `RunService.launch` when publishing the record, deriving it solely from `launch.events === false` and never from `options.callerRunId`. A nested launch therefore reads only its own admitted request. `RunService.launch` is the shared host-independent boundary used by both `LocalLaunch` and `RemoteRunLaunch`.
- Gate the producer in `recordRunEvent`: return before rendering a prompt, touching the queue, or kicking the loop for a record with `eventsOff`. Change its return type to `void`. Its three callers in `src/harness/delegation/run-settlement.ts` (`settleRun`, `transitionRun`, and `setRunProgress`) ignore the returned entry, and no test reads it, so no consumer breaks.
- Gate the drain in `EventDelivery.start`: return before installing `record.eventLoop` and before arming the first tick. Both adapters reach this one method through `startEventDelivery` (local) and `new EventDelivery(...).start()` (remote), so neither adapter changes. Without this skip the first tick would still call `this.writes.for(this.record.caller, …)` at `src/harness/delegation/events.ts:95` and register a writer for a caller with an empty queue. Skipping leaves the service-owned `CallerWrites` untouched, because an `EventDelivery` constructed with `writes` never disposes them (`this.ownsWrites = deps.writes === undefined` at `src/harness/delegation/events.ts:54`).
- Do not edit `src/harness/delegation/local-launch.ts`, `src/harness/delegation/local-delivery.ts`, `src/remote/serve-delegation-launch.ts`, or `src/harness/delegation/run-settlement.ts`. `local-launch.ts` is already at 198 counted lines against the 200-line limit at `eslint.config.mjs:62`, leaving no room for an adapter-local guard.
- Leave `projectRunStatus`, `projectRunResult`, `projectRunList`, and the run resource untouched. `projectRunResult` already adds `runLink` for every terminal run at `src/harness/delegation/run-status.ts:49`, so no new code is needed for the result link, and no projection reads `eventsOff`. The field stays host-local: the far host's own `RunService` sets it from the request that host admits, so no setting crosses the remote channel.
- Keep the producer guard and the drain guard in this one subplan. The producer guard alone still arms a timer that registers a caller writer; the drain guard alone still fills the queue with prompts that another drain could render. Both are needed for requirements 1, 2, and 3 on their own commit.

## Preserved behavior

1. Event order and delivery for a default launch. Started, blocked, resumed, and terminal events still arrive in order in the caller's terminal when `events` is omitted. The regression to guard against is a default launch that silently stops emitting events. Pinned by `delivers started, blocked, resumed, and terminal events in that order` in `src/harness/delegation/delivery.test.ts`.
2. Reading a settled result without events. A settled run's answer and run link stay readable whether or not a terminal event was delivered. The regression to guard against is a result that loses its answer or run link. Pinned by `reads a settled result without any terminal event delivery` in `src/harness/delegation/run.test.ts`.
3. Remote event delivery for a default launch. A remote run launched without `events` still delivers exactly one terminal event carrying its answer. The regression to guard against is the remote path dropping events for a default launch. Pinned by `delivers one terminal event and one child close for a completed remote run` in `src/remote/serve-mcp.test.ts`.
4. Caller questions and events never share a write. A caller-routed question and a run event still go through the caller terminal's shared write queue one paste and Enter at a time. The regression to guard against is skipping the event drain in a way that also bypasses or disposes the shared `CallerWrites` queue that questions use. Pinned by `never shares a write between a caller question and an event` in `src/harness/delegation/delivery.test.ts`.

## Assumptions

1. `RunRecord` is at `src/harness/delegation/run-record.ts:82`, `RunEventQueue` at `:74`, `RunRecord.events` at `:117`, `RunRecordInit` at `:121`, and `createRunRecord` at `:141`, where optional init fields are spread at `:150`–`:153`.
2. `RunService.launch` is at `src/harness/delegation/run-service.ts:94`, publishes via `this.runs.publish` at `:106`, records `callerRunId` at `:111`, and hands the normalized launch to `startRun` at `:121`–`:125`. The local and far-side callbacks are at `src/harness/delegation/local-service.ts:20` and `src/remote/serve-delegation.ts:106`.
3. `recordRunEvent` is at `src/harness/delegation/events.ts:16`; `run-settlement.ts` calls it at `:72` (terminal), `:93` (transition), and `:101` (progress), and no other caller consumes its returned entry.
4. `EventDelivery.start` is at `src/harness/delegation/events.ts:57`, `kick` at `:63`, `tick`'s `writes.for` at `:95`, the constructor's writes selection at `:53`, and `ownsWrites` at `:54`.
5. `startEventDelivery` is at `src/harness/delegation/local-delivery.ts:83`, called by `LocalLaunch.start` at `src/harness/delegation/local-launch.ts:69`; the remote path constructs its own delivery at `src/remote/serve-delegation-launch.ts:47`–`:50`.
6. `projectRunStatus` is at `src/harness/delegation/run-status.ts:32`, `projectRunResult` at `:46`, the terminal run link at `:49`, and `runResourceResult` at `src/harness/delegation/run-action.ts:112`; none reads a new record field.
7. `src/harness/delegation/delivery.test.ts:1058` builds a real `LocalLaunch` through a `RunService`, `:900` pins default event order, and `:1260` pins the caller-question write queue. `src/harness/delegation/run.test.ts:1552` pins result without terminal delivery, `:747` pins a matching retry, `:552` pins omitted optional fields, and `:1094` drives a nested launch from a child tab.
8. `src/remote/serve-mcp.test.ts:1257` defines `launched(f, harness)`, whose nested `launch` object merges `harness`, `command`, and `context`; `:1752` pins the default remote terminal event. An optional extra-launch-fields parameter merged into that object is the place to pass `events: false` for the far-side fixture.
9. The counted-line budgets are `src/harness/delegation/run-service.ts` 177, `src/harness/delegation/run-record.ts` 99, and `src/harness/delegation/events.ts` 87 against the 200-line `max-lines` rule at `eslint.config.mjs:62`; the small additions fit without extraction. No new import is needed for `eventsOff`, so the `.js` import rule in `ai/guidelines/imports-and-barrel-files.md` is untouched.

## Existing functionality

1. `createRunRecord` at `src/harness/delegation/run-record.ts:141` already copies optional `RunRecordInit` fields conditionally, so `eventsOff` uses the same spread pattern.
2. `setRunClarification` at `src/harness/delegation/run-settlement.ts:105` keeps a pending caller question on the record, separate from the event queue, so gating events cannot clear it.
3. `CallerWrites` is owned by `RunService` at `src/harness/delegation/run-service.ts:79` and `:87`, passed to `LocalLaunch` at `src/harness/delegation/local-service.ts:21` and to the remote delivery at `src/remote/serve-delegation-launch.ts:49`, so one shared queue serves both hosts and caller questions.
4. The local-launch event test at `src/harness/delegation/delivery.test.ts:1058` and the remote completion test at `src/remote/serve-mcp.test.ts:1752` are the fixtures to copy for the opted-out cases.

## Implementation steps

1. Add `eventsOff?: true` to `RunRecord` and `RunRecordInit` in `src/harness/delegation/run-record.ts` and copy it in `createRunRecord` only when set. In `src/harness/delegation/run-service.ts`, spread `eventsOff: true` into the `this.runs.publish` init when `launch.events === false`. In `src/harness/delegation/events.ts`, make `recordRunEvent` return `void` and return before building or queuing an entry for a record with `eventsOff`. In `src/harness/delegation/delivery.test.ts`, add the queue-level test: publish from an `events: false` launch, drive `transitionRun` to running and waiting, `setRunProgress`, and `settleRun`, then assert `record.events.entries` stays empty and `record.eventLoop` is undefined. Build: `$janissary/scripts/run.mjs check-diff`. This step leaves the tree green on its own commit.
2. In `src/harness/delegation/events.ts`, make `EventDelivery.start` return before installing `record.eventLoop` or calling `kick` when the record has `eventsOff`. In `src/harness/delegation/delivery.test.ts`, copy the local-launch setup at `:1058` with `events: false` and assert no `"event":` prompt reaches the caller PTY while `result` still returns terminal status and run link; add the two-run test where only the default run's events reach the caller; add the caller-routed-question test whose prompt is still written and answerable. In `src/remote/serve-mcp.test.ts`, give `launched` an optional extra-launch-fields parameter, copy the completion test with `events: false`, and assert no `event` prompt, `completed` status, and answer plus run link in `result`. Build: `$janissary/scripts/run.mjs check-diff`. This step leaves the tree green on its own commit and keeps the four preserved tests passing.
3. In `src/harness/delegation/run.test.ts`, add snapshot-equality tests for status, list, result, and the run resource: an `events: false` run and a default run carry the same keys, neither names the setting, and both still carry `progress` and a pending `questionId` and `question`. Compare key sets with `Object.keys` so a newly leaked field fails the test; use the `createHarnessExecutor` and `runResourceResult` setup already imported at `:30`. Keep `send` and `cancel` acknowledgements identical for the two runs and assert both settle the same way. Add the nested-launch test from a child tab with `events` omitted under an `events: false` parent and assert the child's events are recorded. No production change is needed in this step. Build: `$janissary/scripts/run.mjs check-diff`. This step leaves the tree green on its own commit.

Observable example for step 2: a caller launches `{"action":"launch","harness":"claude","command":"summarize README","events":false}`, gets a receipt with `status` `provisioning`, then calls `result` with `waitMs: 30000`. Its terminal shows no `Delegated run … event started` or `… event terminal` prompt at any point, and `result` returns `completed`, the `answer`, and `runLink` as `harness://runs/…`.

## Tests

- `src/harness/delegation/delivery.test.ts`, `caller events`: with a record published from an `events: false` launch, `transitionRun` to running, waiting, and running again, `setRunProgress`, and `settleRun` queue no entry on `record.events.entries`, and `EventDelivery.start` leaves `record.eventLoop` undefined (requirement 1).
- `src/harness/delegation/delivery.test.ts`, `caller events`: copy the local-launch test's setup with `events: false`, then start, cancel, and tick. The caller PTY receives no `"event":` prompt, and `result` returns the terminal status and run link (requirements 2, 6, and 7).
- `src/harness/delegation/delivery.test.ts`, `caller events`: one caller launches two runs, one with `events: false` and one without; only the default run's started and terminal events reach the caller PTY (requirement 4).
- `src/harness/delegation/delivery.test.ts`, `caller writes`: a caller-routed question from the child of an `events: false` run is still written to the caller PTY and answerable through `answer` (requirement 8).
- `src/harness/delegation/run.test.ts`, `run records and settlement`: `status`, `list`, `result`, and run-resource snapshots for an `events: false` run have exactly the same keys as a default run's, with no field naming the setting, and still carry `progress` and a pending `questionId` and `question`; `send` and `cancel` answers and settlement match (requirements 5, 6, 7, and 9).
- `src/harness/delegation/run.test.ts`, nested launch: a launch from the child tab of an `events: false` run with `events` omitted records events, using the `createHarnessExecutor` setup at `:1094` (requirement 10).
- `src/remote/serve-mcp.test.ts`: add the optional extra-launch-fields parameter to `launched` and copy the remote completion test with `events: false`; after `complete` and the timer advance, the caller PTY has no `event` prompt, `status` reports `completed`, and `result` carries the answer and run link (requirement 3).
- The pinned tests `delivers started, blocked, resumed, and terminal events in that order`, `reads a settled result without any terminal event delivery`, `delivers one terminal event and one child close for a completed remote run`, and `never shares a write between a caller question and an event` must keep passing (preserved behaviors 1 to 4).

## Out of scope

- Tool schema, `readLaunch`, `admitLaunch`, `normalizeLaunch`, retry-key behavior, and `HARNESS_DESCRIPTION`, owned by `optional-events-parameter-for-the-mcp-harness-launch-action-1-accept-and-admit-events.md`.
- Spec edits, owned by `optional-events-parameter-for-the-mcp-harness-launch-action-3-update-events-specs.md`.
- Turning events off globally or per caller, a per-caller default, a terminal-only mode, toggling a live run, exposing the setting on another surface, showing it in a snapshot or resource, an `MCP_INSTRUCTIONS` hint, silencing caller-routed questions, and changing any launch adapter.

## Verification

Run `$janissary/scripts/run.mjs check-diff` after each implementation step; each must be green at its own commit. Then repeat the scratch-instance check from the source plan using `ai/tasks/workspace/start-application.md`: with MCP on, ask a Claude harness tab to call `harness` with `{"action":"launch","harness":"claude","command":"Reply with the word done and call complete.","events":false}`, then `result` with `waitMs: 30000` until terminal. Expected: no `Delegated run <runId> event …` prompt before or after the result, and the result carries `answer` and `runLink`. Repeat without `events`: `event started` and `event terminal` prompts appear as today. Any event prompt in the first run's caller terminal, a missing started or terminal prompt in the second, a lost answer or run link, or a caller question that no longer reaches the terminal is a visible failure.
