# Harness delegation 1: run records, status projection, and one terminal settlement

**Complexity: 5/10** — ~150 added lines across new delegation modules, 10 requirements, 14 scenarios (p=5.40).

Source: `./product/plans/complete/harness-delegation.md`
Depends on: nothing; this is the first subplan.

## Goal

The delegation feature needs one authoritative in-memory record per child run before any tool, launch path, or remote projection can act on it. This subplan builds that record and the rules every later producer settles through: the eight-value status vocabulary, the shared status shape, first-terminal-wins settlement, progress and answer storage, retention after the child tab closes, and the `harness://runs/<runId>` link on a terminal result. It adds no I/O, no MCP surface, and no launch path. It is the pure core the next subplans call.

## Requirements

1. Every run has one owner-local record keyed by `runId`, and every status read or terminal write for that run goes through it. (Source requirement 2; design decision “Publish one run record before returning the receipt.”)
2. A record reports `runId`, `status`, `reason`, `updatedAt`, and `resumeAt` when known. List entries and `status` use exactly this shape, and an empty list returns `runs: []`. (Source requirement 32.)
3. `status` is exactly one of `provisioning`, `running`, `waiting_for_input`, `waiting_for_usage_limit`, `completed`, `failed`, `cancelled`, `timed_out`. (Source requirement 38.)
4. Only the child can complete its run successfully; a completion reported by any other identity is refused. (Source requirement 14. Identity is resolved in subplan `harness-delegation-10-caller-identity.md` and ownership is enforced in `harness-delegation-11-run-ownership.md`.)
5. A provisioning failure or a child exit before explicit completion settles the run `failed` with the original reason. (Source requirement 15.)
6. Explicit and caller-lifecycle cancellations settle the run `cancelled`. (Source requirement 16. The cancellation sources are in subplan `harness-delegation-3-cancellation-lifecycle.md`.)
7. The first accepted terminal outcome wins a race among completion, failure, cancellation, and timeout. A later terminal report changes neither the status nor the result. (Source requirement 19.)
8. The final answer is stored and returned exactly as submitted, including an empty answer and multiline text. (Source requirement 43.)
9. The outcome and run link stay accessible after the child tab closes, and the record is discarded when the original caller session ends. (Source requirement 31.)
10. A run's terminal projection carries its `harness://runs/<runId>` link. (Source requirement 39. Reading the link is subplan `harness-delegation-12-run-resource.md`.)

## Design decisions

- **One record, one settlement path.** Launch, the child's own completion, cancellation, timeout, and process exit all report into the same record through one settlement entry point, so no producer can write a second terminal state. This follows the ACP subagent precedent, where a durable run is published synchronously and settled later through one path (`src/subagent/launch.ts:89` `launchSubagent`).

- **The terminal latch lives on the record, not on each producer.** A record holds its accepted terminal status and result once and ignores every later terminal report. Producers may learn late that a workspace became ready or a process exited; they discard that news after settlement instead of opening a new state.

- **Status projection is one pure function.** A single function turns a record into the wire shape used by `list`, `status`, `result`, and the terminal event, so the five surfaces cannot drift. Fields that are not yet known are omitted rather than sent as `undefined` or `null`.

- **The run link is derived from the run ID.** The link is `harness://runs/<runId>`, minted when a terminal result is projected. It is not stored separately, so every projection of the same run produces the same link.

- **Retention follows the caller session, not the child tab.** The record is owned by the original caller's session incarnation. Closing the child tab leaves the record readable. Ending or replacing the caller session discards it. A later tab that reuses the caller's label must never see the old record.

- **The answer is stored as an opaque string.** No trimming, newline normalization, or JSON re-encoding happens on the way in or out. An empty answer stays distinguishable from a missing answer.

## Preserved behavior

None found. This subplan adds new modules and changes no existing behavior.

## Assumptions

1. Run IDs come from Node's `randomUUID()`, the same generator the harness launch uses for memory IDs at `src/harness/tab-spawn.ts:46` (`scoped.memory = randomUUID()`). (Source existing functionality 11.)

## Existing functionality

1. `src/subagent/launch.ts:89` defines `launchSubagent`, the closest precedent for publishing a durable run and returning a receipt before any clone, session, or execution happens. Its record is settled later through one path. Reuse its ownership shape (caller label plus incarnation, immediate receipt, later settlement) rather than inventing a second run model. (Source existing functionality 4; `product/specs/subagent.md:87`.)

## Implementation steps

1. Create `src/harness/delegation/run-record.ts` with the `RunRecord` type: run identity, the caller label and caller incarnation that own it, the child label and process identity once known, the current status, an optional reason, `updatedAt`, an optional `resumeAt`, the latest progress text, an optional pending clarification, an optional final answer, and the terminal status once latched. Keep the type JSON-compatible so the same shape can cross the remote channel in subplan `harness-delegation-22-remote-child-projection.md`.

2. Create `src/harness/delegation/run-status.ts` with the pure projection from `RunRecord` to the shared status shape, the terminal-status predicate, and the `harness://runs/<runId>` link builder. The projection omits unknown fields and always includes `runId`, `status`, `reason`, and `updatedAt`; `reason` is an empty string when no reason is recorded, so the shape never varies by key.

3. Create `src/harness/delegation/run-settlement.ts` with the settle entry point. It accepts a terminal status and an optional result, latches the first one, records `updatedAt`, and returns whether this call was the winner. It refuses a completion reported without the child identity the record carries. It also exposes the non-terminal transitions (`provisioning` to `running`, `running` to `waiting_for_input`, `running` to `waiting_for_usage_limit`, and back), each of which is ignored after the latch.

4. Create `src/harness/delegation/run-registry.ts` with the owner-local map keyed by `runId`, lookup by ID, the caller-session discard entry point, and the retention rule: closing the child tab does not remove a record, while ending the caller session removes every record it owns.

5. Extend `src/harness/delegation/run.test.ts` (created here) with the record and settlement cases below. Use a fake clock for `updatedAt` and a fake child identity so the module runs with no tab, PTY, or workspace.

Each numbered step ends with a green checkpoint: run `$janissary/scripts/run.mjs check-diff` and leave the tree green before the next step.

## Tests

`src/harness/delegation/run.test.ts`:

- A record is published before any provisioning begins, and the receipt projection reports it with `provisioning` as the initial status.
- The empty-list projection returns `runs: []`, and a populated entry carries exactly `runId`, `status`, `reason`, `updatedAt`, and `resumeAt` when known.
- Every status value in the vocabulary round-trips through the projection unchanged.
- A completion from the child settles `completed`; the same completion from another identity is refused.
- A provisioning failure settles `failed` with its original message; an early child exit settles `failed`; a cancellation settles `cancelled`; a deadline settles `timed_out`.
- Each pair of terminal producers raced against each other leaves the first one's status and result in place, and the loser changes nothing.
- A new progress update replaces the previous one, and the record exposes only the latest.
- An empty final answer and a multiline final answer both return byte-for-byte as submitted.
- The terminal projection carries `harness://runs/<runId>`, and the same snapshot is still readable after the child tab is recorded as closed.
- Ending the caller session discards its records, while a reused caller label in a new incarnation finds nothing.

## Out of scope

- Admission and argument validation (subplan `harness-delegation-2-admission-retries.md`).
- Cancellation sources, deadlines, and bounded waits (subplans `harness-delegation-3-cancellation-lifecycle.md` and `harness-delegation-4-deadline-result-wait.md`).
- Delivery of prompts and lifecycle events (subplans `harness-delegation-15-delivery.md` and `harness-delegation-16-event-delivery.md`).
- The MCP tool surface and resource read (subplans `harness-delegation-8-harness-tool.md` and `harness-delegation-12-run-resource.md`).
- Any remote projection (subplan `harness-delegation-22-remote-child-projection.md`).

## Verification

`$janissary/scripts/run.mjs check-diff`

Then read the new test file's output and confirm three claims by inspection: the projection for an empty registry is exactly `runs: []`; a record that lost a settlement race still reports the winner's answer; and a record whose child tab closed is still returned while its caller incarnation lives.
