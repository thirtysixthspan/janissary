# Harness delegation 15: deliver the first prompt and queued follow-ups to the child

**Complexity: 4/10** — ~120 added lines, 5 requirements, 7 scenarios (p=5.15).

Source: `./product/plans/complete/harness-delegation.md`
Depends on: `harness-delegation-3-cancellation-lifecycle.md`, `harness-delegation-4-deadline-result-wait.md`, `harness-delegation-5-local-launch.md`, `harness-delegation-7-model-selection.md`.

## Goal

A delegated child is useful only if the task reaches it and later instructions arrive in order. This subplan builds the per-terminal delivery queue: the first prompt carrying the task and its context, follow-ups accepted throughout a live run, and a gate that waits for the terminal to be live, ready, unblocked, and empty before each write. It also keeps a blocked child blocked even when its screen looks idle.

## Requirements

1. The child receives the task and its context in one first prompt. (Source requirement 25.)
2. The caller can send follow-up instructions. `send` accepts them throughout a live run, queues them after the first prompt, and submits them in order as the child becomes ready. (Source requirements 4 and 36.)
3. Before taking the next delegated prompt, delivery verifies that the terminal is live, ready, unblocked, and has an empty composer, using the existing observers plus an empty-composer check. (Source design decision “Use existing observers plus an empty composer check.”)
4. There is one delivery queue per terminal, and only one delegated write is in flight at a time.
5. A run in `waiting_for_input` or `waiting_for_usage_limit` stays blocked even if its tab looks idle. A ready child waiting for a command stays `running` until a terminal outcome is recorded. (Source UI design 7.)

## Design decisions

- **The queue lives on the run record.** It holds the first prompt and then follow-ups in arrival order. A `send` appends; it never inserts ahead of the first prompt. The queue is discarded with the record.

- **The gate reads the existing observers.** Liveness comes from the tab's PTY and runtime, readiness from the busy tracker's capture classification, blockedness from the record's pending question or pending usage-limit resume, and composer emptiness from the latest screen capture. No second screen classifier is written.

- **One write at a time.** A delivery takes the head, types it through the shared harness input path, and waits for the composer to clear and the terminal to settle before taking the next. A failure or tab close discards the queue.

- **Blocked beats idle.** The record's status is authoritative for `waiting_for_input` and `waiting_for_usage_limit`. A capture that says ready does not move the run to `running` while either is set; only an answer or a resume clears it.

- **A ready child stays running.** After a prompt is submitted, the run remains `running` until the child reports a terminal outcome, even if the screen is momentarily idle. This prevents an idle screen from being mistaken for completion.

## Preserved behavior

1. An ordinary launch with a prompt schedules it once. It must never deliver it through the delegation result path or add a second schedule entry. Keep `sets one one-shot schedule entry carrying the prompt on the new tab` in `src/harness/manager.test.ts` passing. (Source preserved behavior 4.)

## Assumptions

None found beyond the source's own wording.

## Existing functionality

1. `src/harness/one-shot-run.ts:6` defines `oneShotRunEntry`, the existing first-prompt mechanism for an ordinary `with <prompt>` launch. The delegation queue is separate; ordinary launches keep using this entry exactly once. (Source existing functionality 2.)
2. `src/harness/input.ts:19` defines `typeIntoHarness`, the shared paste-and-Enter writer. Delivery uses it so harness-specific paste framing stays in one place. (Source existing functionality 10.)
3. `src/harness/busy-status.ts:30` defines `BusyTracker`, whose `observe` already classifies busy, ready, and gate states from captures. Reuse it for the readiness half of the gate.
4. `src/harness/observers.ts:57` defines `harnessRuntime`, which owns the screen reader and capture wiring for a harness tab. Take the latest capture from that runtime.

## Implementation steps

1. Add the delivery queue and its state to the run record in `src/harness/delegation/run-record.ts`: the ordered prompts, the in-flight flag, the last gate decision, and the host-local loop handle the queue uses to wake and stop.
2. Create `src/harness/delegation/delivery.ts` with the gate predicate, the empty-composer check, and the drain loop. It checks the terminal, the record's blocked status, the busy tracker, and the composer capture, then writes one prompt with `typeIntoHarness`. Create `src/harness/delegation/local-delivery.ts` beside it for the local terminal adapter: it reads the recorded child tab, the busy tracker, and the screen capture for the gate, and starts the drain. It is split out because `local-launch.ts` is already at the 200-line production limit.
3. Wire the first prompt at launch: `src/harness/delegation/run-service.ts` seeds the record's queue with the task plus context as one prompt when it publishes the run, so a `send` that arrives during provisioning appends behind it; `src/harness/delegation/local-launch.ts` starts the drain once the child terminal is running and, for OpenCode, after the session selection succeeds. `send` appends through `RunService.send`, and `src/harness/delegation/run-action.ts` routes the action to it instead of the placeholder refusal.
4. Update the run status on each transition: `running` on spawn, `waiting_for_input` while a caller question is pending in `src/harness/delegation/caller-question.ts`, `waiting_for_usage_limit` while a resume is pending through the pause and resume entry points on `RunService` in `src/harness/delegation/run-service.ts` (the continuation subplan owns detecting the limit), and back to `running` when cleared. The pause and resume transitions live in `src/harness/delegation/run-pause.ts`, and the action-ownership table and lookup move to `src/harness/delegation/run-ownership.ts`, both split out to keep `run-service.ts` under the 200-line production limit. `src/harness/delegation/run-settlement.ts` discards the queue and stops the loop on terminal settlement.
5. Extend `src/harness/delegation/delivery.test.ts` with the cases below.
6. Update `src/mcp/handler.test.ts` where earlier subplans pinned `send` as an `invalid_state` placeholder: the same action now returns its queued acknowledgement, so the old expectation would otherwise assert the behavior this subplan replaces.
7. Update `product/specs/harness.md` with a delegated prompt delivery section, since the build workflow requires every delivered feature to be reflected in the functional specs and the plan names no spec file.

Each numbered step ends with a green checkpoint: run `$janissary/scripts/run.mjs check-diff` and leave the tree green before the next step.

## Tests

`src/harness/delegation/delivery.test.ts`:

- The first prompt contains the task and its context, in that order, once.
- A follow-up sent during provisioning waits behind the first prompt and is written after it, in order with later follow-ups.
- Nothing is written while the composer is occupied, the terminal is not live, or the run is blocked.
- A blocked run whose screen looks idle stays blocked until its question is answered or its resume clears.
- A ready child that has received its prompt stays `running` until a terminal outcome.
- A `send` during provisioning is accepted, a `send` during a pause is accepted, and a `send` after settlement is refused.
- A tab close discards the queue and leaves no pending write.

The preserved schedule test still passes unchanged.

## Out of scope

- Lifecycle event delivery and progress replacement (subplan `harness-delegation-16-event-delivery.md`).
- Holding and replaying human keystrokes during a write (subplan `harness-delegation-17-input-serialization.md`).
- Usage-limit detection and continuation (subplan `harness-delegation-18-continuation.md`).
- Remote delivery (subplan `harness-delegation-20-remote-run-host.md`).

## Verification

`$janissary/scripts/run.mjs check-diff`

Then delegate a child, send two follow-ups while it is still provisioning, and confirm from its terminal that the first prompt arrived once and the follow-ups arrived afterward in order, with no write while a permission prompt or a usage-limit screen was up.
