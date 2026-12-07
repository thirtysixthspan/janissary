# Block delegated delivery while a question is pending on the child tab

**Complexity: 3/10** — ~8 added production lines across 2 files, 5 requirements, 3 new test scenarios (p=4.30)

## Goal

The delegated delivery gate decides readiness from the run record and the rendered screen. An ordinary question opened on the child's tab through the question panel is registered in the question manager, leaves no mark on the run record, and does not make the busy classifier report busy. The gate can therefore decide the harness is ready and type a follow-up into a child that is waiting on an answer. This change feeds the tab's pending-question state into the gate so no delegated write happens while a question is open, without conflating the question state with busy.

## Requirements

1. A pending question on the child tab blocks delegated delivery, not only a caller-routed clarification recorded on the run.
2. The question block is separate from busy: an empty composer with `busy` false still permits no write while a question is pending.
3. A queued follow-up stays queued while the question is pending and is delivered once it clears.
4. The existing caller-routed clarification block keeps working.
5. The existing busy, composer-text, in-flight, and tab-close behavior keeps working.

## Design decisions

- Carry `needsInput` on `DeliveryTerminal` and fold it into `deliveryBlocked`, rather than returning `undefined` from `deliveryTerminal`. The terminal is still live when a question is pending; it is blocked, and the gate decision already has a `blocked` field for exactly that distinction.
- Source `needsInput` from `managers.questions.pendingFor(label)`, the same authoritative queue the question panel renders from and the activity projection already reads for its own needs-input flag. Do not infer it from the screen.
- Keep the question state out of `busy`. Busy describes work in progress; a question is a wait on the user, and the busy classifier does not know about it.
- Leave `deliveryTerminal`'s liveness checks unchanged: a pending question does not make the tab, harness, or PTY any less present.

## Preserved behavior

1. A busy harness blocks the write: `queues follow-ups sent during provisioning behind the first prompt and delivers them in order`.
2. An occupied composer blocks the write: `writes nothing while the composer is occupied`.
3. A caller-routed clarification blocks even when the screen looks idle and clears on answer: `stays blocked on a pending caller question even when the screen looks idle, then delivers once answered`.
4. A usage-limit pause blocks until resume: `stays blocked on a usage-limit pause whose screen looks idle until the resume clears`.
5. Closing the child tab discards the queue and stops the loop: `discards the queue and leaves no pending write`.
6. A written prompt must land before the next is taken: `queues follow-ups sent during provisioning behind the first prompt and delivers them in order`.

## Assumptions

1. `src/harness/delegation/local-delivery.ts:8` already resolves the child tab by `record.childLabel` in `deliveryTerminal`, so the pending question is looked up for the same label the panel uses.
2. `src/questions.ts:78` `pendingFor(tab: string)` returns the active question for a tab label; `src/plugins/activity.ts:136` reads it the same way for the needs-input projection.
3. `src/tab/runtime-operations.ts:4` `isBusy` reads only the tab runtime's busy projection, so a panel question leaves it false.
4. `src/harness/delegation/delivery.ts:58` `deliveryGate` is the only consumer of `DeliveryTerminal`, so adding a required field touches no other production caller.
5. `product/specs/harness.md` §Delegated prompt delivery already promises that a prompt is written only when the run is not blocked on a question; the spec gains the explicit note that an ordinary panel question counts.

## Existing functionality

1. `src/harness/delegation/delivery.ts:34` `deliveryBlocked` already checks the record's caller question, resume instant, and waiting statuses; extend it with the terminal's question state.
2. `src/harness/delegation/delivery.ts:48` `composerEmpty` reads the last composer line from the capture; reuse it unchanged.
3. `src/questions.ts:78` `pendingFor` is the server's single answer for whether a tab has an open question; reuse it rather than reading panel state anywhere else.
4. `src/harness/delegation/delivery.test.ts:48` `drain` builds a real `Delivery` over a fake terminal; extend the fake with the new field and add the scenarios beside the existing gate tests.

## Implementation steps

1. In `src/harness/delegation/delivery.ts`, add `needsInput: boolean` to `DeliveryTerminal` with a comment naming it as the question-panel wait the busy tracker does not report. Change `deliveryBlocked` to take the terminal as a second argument and return true when `terminal?.needsInput` is true, ahead of the record checks. Pass the terminal from `deliveryGate`. Run `$janissary/scripts/run.mjs check-diff`.
2. In `src/harness/delegation/local-delivery.ts`, set `needsInput: managers.questions.pendingFor(label) !== undefined` in the returned terminal. Run `$janissary/scripts/run.mjs check-diff`.
3. In `src/harness/delegation/delivery.test.ts`, add `needsInput: false` to the `TerminalState` default, give the `localLaunch` fake managers a mutable `questions.pendingFor` and a setter, and add the tests below. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

`src/harness/delegation/delivery.test.ts`:

- A pending question with an empty composer and `busy` false writes nothing, and the first prompt is written once the question clears (Requirements 1 and 2).
- After the first prompt lands, a follow-up enqueued while a question is pending stays in `record.delivery.prompts`, is never written while the question is open, and is written after it clears (Requirement 3).
- Through `localLaunch`, a question pending on the child tab blocks the first delegated prompt, and clearing it lets the prompt through, proving `deliveryTerminal` maps the question manager's state (Requirement 1).

## Out of scope

- Remote delivery terminals: none exist today; only the local tab adapter constructs `DeliveryTerminal`.
- Question panel rendering, question queueing, and caller-routed clarification behavior.
- User and developer documentation under `documentation/`: owned by `update-documentation.md`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then confirm the new tests fail without the `needsInput` wiring: temporarily reverting `local-delivery.ts` to omit the field should make the `localLaunch` test time out with no write, and reverting the `deliveryBlocked` fold should make the drain tests observe a write into the pending question. Read the gate decision in the failing assertion to see `blocked` false while `needsInput` was true. Also run the delegation test file directly to read the preserved-behavior cases pass.
