# Wait for the OpenCode child's private session before selecting its model variant

**Complexity: 5/10** — ~90 added production lines across 2 files, 9 requirements, 10 test scenarios (p=5.58).

## Goal

A delegated OpenCode child applies its requested model and effort to the private session its own standalone server creates, before the first prompt. The discovery probe currently runs once at the PTY started edge, before the child's TUI has had time to create that session, so a normal launch with an explicit model can fail and close the child. The probe also has no lower time bound and no top-level filter, so it can select a pre-existing or subagent session in the same workspace. This repair makes discovery retry while the child terminal is alive and the run is unsettled, bounded by a short interval, a deadline, and the run's abort signal, and narrows the candidate to the newest top-level session created since the run started.

## Requirements

1. Session discovery retries instead of returning undefined on the first empty `session.list`, while the child terminal is alive and the run has not settled.
2. Retries use a short interval and a bounded deadline; the wait ends immediately when the run's abort signal fires.
3. Only a top-level session counts: one with no parent, matching `OpencodePoller.resolve`'s `(parent_id IS NULL OR parent_id = '')` bound.
4. Only a session created at or after the run's start instant counts, matching `OpencodePoller.resolve`'s `time_created >= ?` bound.
5. Among eligible sessions the newest by creation time is selected.
6. An exhausted deadline keeps the current failure treatment: the run settles failed with `The OpenCode session for the child is unavailable.` and the child tab is closed.
7. A wait ended by cancellation or settlement changes nothing and closes nothing, because the run is already terminal.
8. A session that is already discoverable on the first probe behaves as before, with no added wait.
9. The installed OpenCode's variant enumeration, variant support, apply, and measured-effort checks are unchanged.

## Design decisions

- **Make `openCodeSessionFor` asynchronous.** It returns `Promise<OpenCodeSession | undefined>`: discovery needs a timer between probes, so the adapter cannot stay synchronous. `selectOpenCodeSession` and the session surface (`variantsFor`, `apply`, `measured`) stay exactly as they are.
- **Inject the wait's environment for tests.** A small `OpenCodeSessionWait` options object carries the abort `signal`, a `settled` predicate, the `since` instant, and optional `now`, `sleep`, `deadlineMs`, and `intervalMs`. Production defaults are `Date.now`, an abortable `setTimeout`, a 10-second deadline, and a 100 ms interval. Tests drive time and cancellation deterministically without real timers.
- **Reuse the poller's bounds, not its SQL.** The API payload is filtered in TypeScript: `location.directory` must equal the tab's cwd, the parent field must be absent, null, or empty, `time.created` must be at or after `since`, and the survivors sort newest first. `parentID` is the API's parent field; the poller reads the same fact from SQLite's `parent_id` column.
- **The run supplies its own lower bound.** `RunRecord.updatedAt` at the started edge is the run's start instant for this purpose: it is at or before the TUI can create its session, and it is captured once before the wait so later transitions cannot move it.
- **Keep the selection at the started edge.** `RunLaunchOutcome.started` still calls `selectSession` after recording the child identity, transitioning to running, and subscribing to the PTY exit. The wait is detached with `void`, and its continuation returns without acting when the run is terminal or the outcome latched, so a late result can neither settle a settled run nor close a closed tab. The launch path delivers no first prompt yet; when the delivery subplan adds one, it is gated by the terminal's readiness, and this selection remains ahead of it in the started edge.
- **An injected session is authoritative.** When `LocalLaunchOptions.openCodeSession` is supplied, its result is used as-is, including `undefined`, so tests can exercise the unavailable path without falling back to the real probe.

## Preserved behavior

1. The model and variant are applied to the private session before any first prompt, and the child keeps running afterwards. Keep `applies the model and variant before the first prompt and keeps the child running` in `src/harness/delegation/run.test.ts` passing; the regression it guards is a child that is closed or settled after a successful selection.
2. A measured effort that disagrees with the request settles the child failed with `OpenCode did not apply the requested model and effort.` and closes its tab. Keep `settles the child as failed when the measured effort disagrees with the request` passing.
3. A missing variant capability refuses the model with a reason containing `cannot enumerate variants`. Keep `refuses a model when the installed OpenCode cannot enumerate variants` passing.
4. The first terminal outcome stays: a losing terminal report must change neither status, reason, nor answer. Keep `keeps the first terminal outcome in every race and ignores the loser` passing; the asynchronous continuation must not settle a run that already settled.
5. A tab with no running terminal has no session to select into, so discovery is never attempted. Keep the `noTerminal` assertion in the discovery test passing.
6. The adapter's call order on a successful selection stays `session.list`, `model.list`, `session.switchModel`, `session.get`.

## Assumptions

1. `src/harness/delegation/local-launch.ts:140` calls `this.selectSession(label);` from the `started` edge, after `attachRunChild` and `transitionRun`.
2. `src/harness/delegation/opencode-session.ts:125` defines `discoverSessionId`, which probes `session.list` once and returns `undefined` when nothing matches.
3. `src/harness/transcript/opencode-poll.ts:84` is the poller's bound: `WHERE directory = ? AND time_created >= ? AND (parent_id IS NULL OR parent_id = '') ORDER BY time_created DESC, id DESC LIMIT 1`.
4. `src/harness/delegation/run-record.ts:51` gives the run `readonly abortController: AbortController`, and `run-record.ts:47` gives it `terminalStatus?: TerminalRunStatus`.
5. `src/harness/delegation/run-record.ts` records no separate creation instant, so the started edge's `updatedAt` is the earliest retained run instant available to bound session creation.

## Existing functionality

1. `src/harness/transcript/opencode-poll.ts:80` `OpencodePoller.resolve` already selects the newest top-level session in the tab directory since launch; the adapter copies its three bounds.
2. `src/harness/delegation/run-wait.ts` already implements a bounded wait that races a promise against a timer and an abort listener and cleans both up on every path; the session wait follows the same abortable shape at a smaller scale.
3. `src/harness/delegation/run-settlement.ts` `settleRun` is the terminal latch, so the asynchronous continuation can call the existing `failSelection` without risking a second settlement.
4. The `OpenCodeApiRunner` seam stays synchronous, so existing fake runners that return a result directly keep working.

## Implementation steps

1. **Extend the adapter.** In `src/harness/delegation/opencode-session.ts`, add the wait constants and `OpenCodeSessionWait` type, an abortable sleep helper, and the top-level and since filter around the existing `records`/`created` decoding. Turn `openCodeSessionFor` into an async function that loops: probe, return on a match, otherwise stop when the terminal is gone, the signal is aborted, the run is settled, or the deadline passed, and sleep before the next probe. Update the surrounding comments to state the retry and the bounds. Build with `$janissary/scripts/run.mjs check-diff`.

2. **Thread the run into the started edge.** In `src/harness/delegation/local-launch.ts`, make `selectSession` async and pass the record's abort signal, a settled predicate, and the captured `updatedAt` instant to `openCodeSessionFor`. Keep `failSelection` for an undefined session after the wait, and return without acting when the outcome latched or the record is terminal after the await. Keep the `void` call in `started` so the rest of the started edge is unchanged. Build with `$janissary/scripts/run.mjs check-diff`.

3. **Cover the behavior.** In `src/harness/delegation/run.test.ts`, adapt the direct discovery test to `await` the adapter, then add cases for a session that appears after several probes, cancellation during the wait, an exhausted deadline, and ignoring an older or child session. Add a local-launch case for an unavailable session settling failed and closing the tab. Build with `$janissary/scripts/run.mjs check-diff`.

## Tests

`src/harness/delegation/run.test.ts`:

- A session that appears only after several probes is found, and the adapter waits exactly between the empty probes (requirement 1).
- Cancellation during the wait stops probing promptly and returns undefined without settling or closing anything (requirements 2 and 7).
- An older top-level session and a newer child session are both ignored in favor of the eligible newest top-level session (requirements 3, 4, 5).
- An always-empty list ends at the bounded deadline with undefined, after a finite number of probes (requirements 2 and 6).
- A tab with no running terminal is not probed at all (preserved behavior 5).
- An unavailable session at the local-launch seam settles the run failed with `The OpenCode session for the child is unavailable.` and closes the child tab (requirement 6).
- The existing selection cases (applied variant, measured disagreement, missing capability) and the call-order assertion still pass (preserved behaviors 1, 2, 3, 6).

## Out of scope

- Converting `OpenCodeApiRunner` and the adapter calls to asynchronous child-process calls; that is the next recorded pull-request backlog entry.
- The per-terminal prompt delivery queue and the first prompt itself, owned by `harness-delegation-15-delivery.md`.
- Remote delegated OpenCode children.
- Editing user or developer documentation; that is owned by `update-documentation.md`.

## Verification

`$janissary/scripts/run.mjs check-diff`

Then run the focused file with `npx vitest run src/harness/delegation/run.test.ts` and confirm: the probe-count assertions show repeated `session.list` calls before a late session is selected, the cancellation case ends with the abort recorded and no extra probe, the bounded case stops after the deadline, and the unavailable-session case reports a failed run with the tab closed.
