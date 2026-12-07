# Harness delegation 16: queue lifecycle events for the original caller

**Complexity: 3/10** — ~80 added lines, 5 requirements, 6 scenarios (p=4.83).

Source: `./product/plans/complete/harness-delegation.md`
Depends on: `harness-delegation-15-delivery.md`.

## Goal

The original caller should learn what its child is doing without polling. This subplan queues started, blocked, resumed, and terminal events on the caller's own terminal, delivers them one at a time when that harness can accept another prompt, replaces progress in place, and makes the terminal event final: it carries the answer and run link and is delivered exactly once.

## Requirements

1. Started, blocked, resumed, and terminal events are queued for the original caller and delivered when the harness can accept another prompt. (Source requirement 22.)
2. Each new progress update replaces the previous one. (Source requirement 43.)
3. Each event carries `runId`, `event`, and the corresponding status snapshot. (Source UI design 6.)
4. The terminal event carries the final answer and `runLink` when available and is delivered exactly once. (Source UI design 6 and implementation step 4.)
5. The final answer and run link are recorded before the child is closed through the existing tab lifecycle. (Source implementation step 4.)

## Design decisions

- **Events are a projection of record transitions.** A transition appends one event with its kind and snapshot. The queue holds at most one undelivered progress event per run, replaced in place, while started, blocked, resumed, and terminal events keep their order.

- **The caller's terminal is the delivery target.** The same per-terminal gate from subplan `harness-delegation-15-delivery.md` decides when the event prompt can be written: the caller must be live, ready, unblocked, and have an empty composer.

- **The terminal event is enqueued at settlement.** Settlement records the answer and link first, then appends the terminal event. Closing the child tab happens after that record, so the caller's event cannot depend on a tab that no longer exists.

- **Delivery is at-most-once per event and at-least-once for the terminal state.** A terminal event that cannot be delivered because the caller session ended is dropped with the record; it is never duplicated into a later incarnation.

## Preserved behavior

None found. This subplan adds new behavior to new modules.

## Assumptions

None found beyond the source's own wording.

## Existing functionality

1. `src/harness/input.ts:19` `typeIntoHarness` is the shared writer for prompt-shaped input, so event prompts use the same transport as the child's prompts.
2. `src/harness/busy-status.ts:30` `BusyTracker` supplies the caller terminal's ready state for the gate.

## Implementation steps

1. Add the event queue and its loop handle to the run record in `src/harness/delegation/run-record.ts`: one ordered list of entries carrying the event kind and its rendered snapshot, one replaceable progress slot, the in-flight entry, and the last gate decision. Move the event-kind union there from `src/harness/delegation/tool.ts`, which keeps the event view and its projection.
2. Append events from the status transitions, progress updates, and settlement in `src/harness/delegation/run-settlement.ts`, in that order, so a blocked event is recorded by the transition that caused it and the terminal event only after the answer and run link are on the record, before any child teardown.
3. Create `src/harness/delegation/events.ts` with the structured event prompt, the progress replacement, and the caller drain loop: it reuses the delivery gate's live, ready, unblocked, empty-composer check against the caller's terminal and writes one event prompt at a time with `typeIntoHarness`, waiting for a settled post-write capture before the next.
4. Extend `src/harness/delegation/local-delivery.ts` with the caller terminal adapter and the start of the event drain, and call it from `src/harness/delegation/local-launch.ts` before the child launch so even a launch that fails before its tab exists still reports its terminal event. Stop the drain when a caller session is discarded or the server disposes in `src/harness/delegation/run-registry.ts`.
5. Extend `src/harness/delegation/delivery.test.ts` with the cases below.
6. Update `product/specs/harness.md` with a delegated run events section, since the build workflow requires every delivered feature to be reflected in the functional specs and the plan names no spec file.

Each numbered step ends with a green checkpoint: run `$janissary/scripts/run.mjs check-diff` and leave the tree green before the next step.

## Tests

`src/harness/delegation/delivery.test.ts`:

- Started, blocked, resumed, and terminal events are delivered in that order.
- Two progress updates leave only the later one in the queue.
- The terminal event carries the answer and link and is delivered once.
- A terminal event delivered after the child tab closed still names the run.
- A caller with an occupied composer receives no event until it is empty.
- Events for a discarded caller session are dropped.

## Out of scope

- The child's prompt queue (subplan `harness-delegation-15-delivery.md`).
- Human keystroke serialization (subplan `harness-delegation-17-input-serialization.md`).
- Remote event projection (subplan `harness-delegation-22-remote-child-projection.md`).

## Verification

`$janissary/scripts/run.mjs check-diff`

Then delegate a child that starts, asks a caller question, resumes, and completes, and confirm the caller's terminal shows one event per transition in order, with a single terminal event carrying the answer and link.
