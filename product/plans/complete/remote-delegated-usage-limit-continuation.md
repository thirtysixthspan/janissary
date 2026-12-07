# feat(remote): continue a delegated child's usage limit on its owning host

**Complexity: 6/10** — ~120 added production lines, 5 files, 8 requirements, 7 scenarios, 6 new units (p=5.75).

## Goal

A delegated child that runs on a remote host is owned by that host's run service, but its usage-limit continuation is not: the far-side auto-resumer reports the limit to the near side as a `resume-event`, the near-side tab schedule resumes the child, and the run record never enters `waiting_for_usage_limit`, so the caller receives no blocked or resumed lifecycle event. This change moves the continuation for delegated children to the far host that owns the run, reusing `RunContinuation`, so the record is badged and the events are queued exactly as they are for a local child, and the near-side tab schedule no longer resumes the same child.

## Requirements

1. A delegated child on the far host that stops on a usage limit enters `waiting_for_usage_limit` on its run record and queues one blocked event for its caller. (Entry summary and Existing Issue.)
2. For OpenCode and Codex, the run's blocked status mirrors the far-side auto-resume entry, and the far side owns exactly one resume for the blockage. (Entry Proposal; `product/specs/harness.md` § Delegated usage-limit continuation.)
3. For Claude, a native wait keeps the run blocked with no Janissary fallback beside it; a recognizable non-native stop schedules at most one fallback, and only with a trusted reset and an empty composer. (Existing continuation contract.)
4. When the wait ends, the run returns to `running` and queues one resumed event for the caller. (Entry summary.)
5. The resume prompt is written into the far-side child terminal through the ordinary serialized prompt path, and the far-side resume is cancelled when the run settles.
6. For a delegated child, the far side sends no `resume-event` or `resume-cancel`: the near-side tab schedule must not also resume the same child. (Entry Proposal.)
7. An ordinary remote harness tab keeps its current split: the far side reports the limit and the near-side tab schedule resumes it. (Entry Proposal, "leave ordinary tabs' auto-resume unchanged".)
8. No resumed event is queued by withdrawing a continuation at settlement. (Existing continuation contract.)

## Design decisions

- **The run continuation owns the far-side resume.** The far host already owns the record, the child PTY, and the write boundary, so it can schedule and write the resume itself. The near side then has nothing to schedule for a delegated child, which is what removes the second resumer entirely rather than trying to coordinate two.
- **Reuse `RunContinuation` unchanged.** Its native-wait-first, one-gated-fallback, mirror-parked, and block/resume transitions already encode the contract; only the five host adapters (`parked`, `pending`, `schedule`, `cancel`, `now`) differ on the far side. This follows the local `startContinuation` shape in `src/harness/delegation/local-delivery.ts`.
- **Keep the existing far-side auto-resumer as the OpenCode/Codex detector.** `HarnessAutoResumer` already owns their detection, margin, and unchanged-screen rule. For a delegated child its `schedule`, `cancel`, `onScheduled`, and `onSettled` are redirected from the client frames to a host-local timer through new `ResumeHandlers`, so there is still exactly one resumer.
- **The continuation is fed from the far-side screen reader.** `HarnessScreenReader.observe` already supports additional capture consumers (added for the local continuation), so `HarnessDetection` exposes it instead of building a second reader.
- **The resume is an ordinary automated write.** It goes through `typeIntoHarness` against `remotePty(processes)`, the same paste-and-submit and write-boundary path the tab schedule uses, so a follow-up or a human keystroke cannot interleave with it.
- **The timer lives with the continuation adapter.** It is armed from the reset plus margin, cleared by `cancel` and by `stop`, and fires once; no schedule manager is needed on the far host because the run continuation is the only owner of that instant.

## Preserved behavior

1. An ordinary remote harness tab still reports a recognized limit as a `resume-event` with its capture, and `resume-cancel` when it clears. Must never regress: a delegated-child change must not stop the client from scheduling an ordinary remote tab's resume. Pinned by `src/remote/serve-processes.test.ts` → `reports a recognized usage limit as a resume-event, with its screen capture` and `sends resume-cancel when a reported limit clears before its reset`.
2. A local delegated child still starts its continuation from `local-delivery.ts` and schedules on the local tab schedule. Must never regress: the local path must keep its native-wait-first and one-fallback rules. Pinned by `src/harness/delegation/delivery.test.ts` → `feeds the run continuation from the child terminal reader`.
3. An unchanged limit screen still never re-arms a resume. Pinned by `src/harness/auto-resume.test.ts` → `schedules nothing for a screen redrawn unchanged`.
4. A settled run still withdraws its pending continuation without queuing a resumed event. Pinned by `src/harness/delegation/delivery.test.ts` → `withdraws a scheduled continuation when the run settles`.

## Assumptions

1. `src/remote/serve-processes-detect.ts` builds the only far-side resumer, in `buildHarnessDetection`, and its callbacks are the only place a `resume-event` is sent. Settled by reading the file: `onScheduled: (reset, _resumeAt, capture) => send({ type: 'resume-event', ... })`.
2. `src/remote/serve-delegation-launch.ts` is the only far-side launch of a delegated child, and its process id is the run id. Settled by `spawnChild`: `const processId = record.runId;`.
3. `src/harness/screen.ts` exposes `observe(observer)` for additional capture consumers, and `HarnessDetection` currently drops it. Settled by `HarnessScreenReader.observe` and `latestCapture: () => reader.latestCapture()`.
4. `typeIntoHarness` accepts any `HarnessPty`, and `remotePty(processes)` supplies the process table's input and write boundary. Settled by `src/remote/serve-delegation-terminal.ts` `remotePty`.
5. `RunContinuation` is host-agnostic: it reads only the record, the harness name, the clock, and the five adapters. Settled by `src/harness/delegation/continuation.ts` `ContinuationDeps`.

## Existing functionality

1. `src/harness/delegation/continuation.ts:43` defines `RunContinuation`, the per-run state machine to reuse.
2. `src/harness/delegation/local-delivery.ts:92` defines `startContinuation`, the local adapter to mirror.
3. `src/harness/auto-resume.ts:235` defines `HarnessAutoResumer` with `isParked`, `onCapture`, and `onSettled`, already built far side by `buildHarnessDetection`.
4. `src/harness/screen.ts:70` defines `HarnessScreenReader.observe`, the capture stream the continuation needs.
5. `src/harness/delegation/run-settlement.ts:63` calls `record.continuationStop` on settlement, so the far-side continuation gets its teardown edge from the existing record handle.
6. `src/remote/serve-delegation-terminal.ts:11` defines `remoteTerminal`, the far-side terminal adapter this wiring extends.

## Implementation steps

1. Extend `src/remote/serve-processes-detect.ts`. Add a `ResumeHandlers` type (schedule, cancel, scheduled, settled) and expose `observe` and `parked` on `HarnessDetection`. When handlers are supplied, build `HarnessAutoResumer` with them instead of the client-frame callbacks: `schedule` replaces the stub, `cancel` replaces `send({ type: 'resume-cancel' })`, `onScheduled` calls `scheduled(resumeAt)`, and `onSettled` calls `settled()`. Without handlers the current frames are sent unchanged. Checkpoint: `$janissary/scripts/run.mjs check-diff`.
2. Thread the handlers through the process table. Add `resume?: ResumeHandlers` to `RemoteSpawnOptions` in `src/remote/serve-processes-types.ts`, pass `options.resume` to `buildHarnessDetection` in `src/remote/serve-processes.ts`, and add `observeCapture(id, observer)` and `resumeParked(id)` reads beside `resumeDelivered`. Checkpoint: `$janissary/scripts/run.mjs check-diff`.
3. Add the far-side continuation adapter to `src/remote/serve-delegation-terminal.ts`. A `startRemoteContinuation` factory returns the `ResumeHandlers` to hand to the spawn and a `start`/`stop` pair. It constructs `RunContinuation` with `parked` from `resumeParked`, `pending` from the instant recorded by `scheduled`, and `schedule`/`cancel` backed by one `setTimeout`; the timer writes `RESUME_PROMPT` through `typeIntoHarness(remotePty(processes), processId, harnessName, ...)` and then settles the owner (the resumer for OpenCode/Codex, the continuation for a Claude fallback). `start` subscribes to `observeCapture`, feeds non-settled captures to the continuation, and installs `record.continuationStop`; `stop` unsubscribes, clears the timer, and stops the continuation. Checkpoint: `$janissary/scripts/run.mjs check-diff`.
4. Wire it into `src/remote/serve-delegation-launch.ts`. In `spawnChild`, create the adapter before `processes.spawn`, pass its handlers in the spawn options, and after `transitionRun(running)` start it. Nothing else in the launch changes: the delivery, the announced edges, and the lease release stay as they are. Checkpoint: `$janissary/scripts/run.mjs check-diff`.
5. Update `product/specs/harness.md` § Delegated usage-limit continuation and `product/specs/remote-server.md` where they state the far side never resumes, so both describe the delegated-child owner split: the run host continues its own child, while an ordinary remote tab still reports to the client's schedule. Checkpoint: `$janissary/scripts/run.mjs check-diff`.
6. Add the tests below to `src/remote/serve-mcp.test.ts`, keeping the existing delegation tests green. Checkpoint: `$janissary/scripts/run.mjs check-diff`.

## Tests

`src/remote/serve-mcp.test.ts`, in the `delegation on the far host` describe:

- Requirement 1, 3, 4: Paint a Claude limit stop with a trusted reset and an empty composer on the delegated child's process id. Expect the run status to read `waiting_for_usage_limit` with its `resumeAt`, the record to hold a `scheduled` continuation, one blocked event written to the caller, no `resume-event` frame. Advance past the reset plus margin: expect `resume the task you were working on.` written into the child, then paint a cleared screen and expect the status back to `running` with one resumed event.
- Requirement 2, 6: Paint a Codex limit on a delegated child. Expect the run to mirror the far-side entry and no `resume-event`; advance to the reset and expect one resume write and a cleared status.
- Requirement 3: Paint a Claude native wait on a delegated child. Expect `waiting_for_usage_limit` with a `native` continuation and no timer armed.
- Requirement 7 (preserved): Paint the same limit on an ordinary remote harness tab. Expect the existing `resume-event` frame and no far-side resume write.

## Out of scope

- The near-side projection of the child tab, its busy badge, and the child-state frames; this change only makes the run record and caller events agree with the far-side state.
- The resume clock split for ordinary remote tabs, which still schedule on the client.
- Any change to the local continuation, its detectors, or the schedule manager.

## Verification

`$janissary/scripts/run.mjs check-diff`, then run the new `serve-mcp.test.ts` cases and confirm each one fails without its step: removing the `resume` handlers brings back the `resume-event` and leaves the status `running`; removing the timer leaves the run blocked after the reset.
