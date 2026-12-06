# Single-source the run status vocabulary from one terminal classification

**Complexity: 4/10** — ~10 added production lines in 1 file against 6 requirements and 4 new test scenarios (p=4.38).

## Goal

`src/harness/delegation/run-record.ts` declares the run vocabulary (`RUN_STATUSES`) and the terminal subset (`TERMINAL_RUN_STATUSES`) as two independent arrays. Nothing ties them together: a status added to the vocabulary alone is silently treated as non-terminal by `NonTerminalRunStatus = Exclude<RunStatus, TerminalRunStatus>` and accepted by `transitionRun`, so a record could leave a terminal-looking state without ever setting `terminalStatus` and defeat the first-terminal-wins latch. Classify each status exactly once, in one place, and derive the vocabulary from that classification so no status can become terminal by omission.

## Requirements

1. Every run status is classified exactly once as terminal or non-terminal, and the vocabulary contains each value exactly once.
2. `RUN_STATUSES` is derived from the classified lists instead of being written as an independent array.
3. `RunStatus` remains the union of every classified status, and `TerminalRunStatus` remains derived from the terminal list.
4. `NonTerminalRunStatus` remains `Exclude<RunStatus, TerminalRunStatus>`, so it excludes every terminal status.
5. `isTerminalRunStatus` keeps reading the terminal list, and the existing round-trip test keeps passing.
6. A status classified non-terminal is accepted by `transitionRun` and never sets `terminalStatus`; a status classified terminal is a settlement target and is refused as a transition target.

## Design decisions

- Two classified lists are the single source: `NON_TERMINAL_RUN_STATUSES` followed by `TERMINAL_RUN_STATUSES`, concatenated into `RUN_STATUSES`. Non-terminal first preserves the existing vocabulary order.
- Keep the terminal list as the runtime predicate's source; `isTerminalRunStatus` continues to test membership there.
- Keep `NonTerminalRunStatus` as `Exclude<RunStatus, TerminalRunStatus>` in `run-settlement.ts`: if a status ever appeared in both lists, `Exclude` resolves it as terminal, which is the safe direction for a transition target.
- Pin the type-level classification with a `@ts-expect-error` test that a terminal status is not a valid transition target, so collapsing the classification fails typecheck.

## Preserved behavior

1. Every status round-trips through the projection and `isTerminalRunStatus` agrees with terminal-list membership. Keep `round-trips every status value through the projection unchanged` in `src/harness/delegation/run.test.ts` passing.
2. The first terminal outcome latches across every race pair. Keep `keeps the first terminal outcome in every race and ignores the loser` passing.
3. Non-terminal transitions move the record and are ignored after the latch. Keep `moves through the non-terminal statuses and ignores every transition after the latch` passing.
4. Completion still requires the recorded child identity. Keep `settles a completion from the child and refuses one from another identity` passing.

## Assumptions

1. The run status vocabulary is used only by the delegation modules: `src/harness/delegation/run-record.ts:1` defines `RUN_STATUSES`, and no other production file references it.
2. The vocabulary's array order is not part of any contract: no code indexes `RUN_STATUSES`, so concatenation only has to keep every value present.

## Existing functionality

1. `src/harness/delegation/run-record.ts:14` defines `TERMINAL_RUN_STATUSES`, and `src/harness/delegation/run-status.ts:15` defines `isTerminalRunStatus` reading it. Reuse both; only the vocabulary's source moves.
2. `src/harness/delegation/run-settlement.ts:9` defines `NonTerminalRunStatus` as `Exclude<RunStatus, TerminalRunStatus>`, used by `RunTransition` at `:20`. Keep that derivation.

## Implementation steps

1. In `src/harness/delegation/run-record.ts`, replace the independent `RUN_STATUSES` array with `NON_TERMINAL_RUN_STATUSES` (`provisioning`, `running`, `waiting_for_input`, `waiting_for_usage_limit`) followed by `TERMINAL_RUN_STATUSES` (`completed`, `failed`, `cancelled`, `timed_out`), and define `RUN_STATUSES` as their concatenation. Keep `RunStatus` and `TerminalRunStatus` as element types of their arrays. Checkpoint: `$janissary/scripts/run.mjs check-diff`.
2. Extend `src/harness/delegation/run.test.ts`: every vocabulary status is classified by exactly one list and appears once; a terminal status is rejected as a transition target at compile time; every non-terminal status transitions without latching and every terminal status settles. Checkpoint: `$janissary/scripts/run.mjs check-diff`.

## Tests

`src/harness/delegation/run.test.ts`:

- Every status in the vocabulary is classified by exactly one of the two lists, and no value is duplicated. (Requirement 1)
- Each non-terminal status is accepted by `transitionRun` and leaves `terminalStatus` unset; each terminal status is accepted by `settleRun` and latches. (Requirement 6)
- A `@ts-expect-error` pin proves a terminal status cannot be passed as a transition target. (Requirement 4)
- The existing round-trip and latch tests stay green. (Requirements 3 and 5)

## Out of scope

- Changing the status values or their meanings.
- Changing settlement, projection, or registry behavior.
- Adding a runtime schema or persistence for statuses.

## Verification

`$janissary/scripts/run.mjs check-diff`, then read `src/harness/delegation/run-record.ts` and confirm each status literal appears exactly once across the two lists, `RUN_STATUSES` has no independent literal list, and `NonTerminalRunStatus` still resolves through `Exclude`.
