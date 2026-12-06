# Harness delegation 2: validate a launch, return a receipt, and dedupe retries

**Complexity: 4/10** — ~130 added lines, 8 requirements, 9 scenarios (p=5.07).

Source: `./product/plans/complete/harness-delegation.md`
Depends on: `harness-delegation-1-run-record-settlement.md`.

## Goal

A caller harness starts delegated work with one MCP launch. Before a run exists, the launch's arguments must be checked, and the caller must get an immediate receipt it can keep working from while the child provisions. This subplan builds that admission boundary and the per-session retry index: a valid launch publishes its run record and returns `runId` plus the initial status; a matching retry returns the same receipt; a changed retry is refused; a launch without a request key always starts something new.

## Requirements

1. A caller can start a child with a task and optional context. `launch` requires a nonblank `command` and permits omitted or blank `context`. The task and its context are submitted together in one first prompt. (Source requirements 1 and 25; the prompt write is in subplan `harness-delegation-15-delivery.md`.)
2. A valid launch returns a receipt immediately carrying `runId` and the initial status. The caller can keep working while the child launches. (Source requirement 2; the receipt is published from the record in subplan `harness-delegation-1-run-record-settlement.md`.)
3. An invalid harness, an invalid memory ID, an invalid explicit model/effort combination, or an invalid timeout is refused before a run is created or a workspace is provisioned. (Source requirement 26. Model/effort capability is checked in subplan `harness-delegation-7-model-selection.md`; memory minting is in subplan `harness-delegation-6-launch-environment.md`.)
4. A launch with no `requestId` starts a distinct run.
5. With a `requestId`, a matching retry by the same caller session returns the original receipt.
6. Different arguments for the same caller session and `requestId` are refused as a conflict. (Source requirement 27.)
7. Delegation imposes no limit on depth or outstanding children at admission. (Source requirement 28; per-run deadlines and cascade are in subplans `harness-delegation-4-deadline-result-wait.md` and `harness-delegation-3-cancellation-lifecycle.md`.)
8. Invalid MCP requests report `invalid_request`. A changed retry reports `request_conflict`. (Source requirement 34; the full refusal contract is in subplan `harness-delegation-9-tool-refusals.md`.)

## Design decisions

- **Validate before publishing.** Admission is a pure check that returns either a normalized launch or a refusal. The run record is created only after it passes, so a refused launch leaves no record, no retry entry, and no workspace request. This is the ordering the source requires, and it matches the existing rule that a launch refusal is synchronous while everything after the receipt is the run's own completion (`src/subagent/launch.ts:89`).

- **The retry index is keyed by caller session plus request key.** The caller session is the live tab incarnation, not the label. An entry stores the receipt and a canonical fingerprint of the normalized arguments. A retry with the same fingerprint returns the stored receipt; a different fingerprint is a conflict. A reused label in a new incarnation starts with an empty index.

- **Normalize once.** The same normalized launch object feeds validation, the fingerprint, and the launch call. Optional fields are omitted rather than stored as `undefined`, and `context` is kept verbatim when present, including internal spacing and newlines.

- **Harness names come from the catalog.** Admission accepts exactly the names in `HARNESS_COMMANDS`/`HARNESS_NAMES` (`src/harness/index.ts:6`), so a new bundled harness is admitted without a second list.

- **Memory IDs use the memory store's own check.** A supplied `memoryId` is validated with `isMemoryStoreId` from `src/memory/directory.ts:20`, the same predicate the memory tool uses at `src/memory/validate.ts:55`, rather than a second UUID pattern.

- **Timeout admission is a range check only.** The deadline's start, default, and pause behavior belong to subplan `harness-delegation-4-deadline-result-wait.md`; admission refuses a value that is not a whole number of milliseconds in the allowed range, including a negative, fractional, or over-24-hour value.

## Preserved behavior

None found. This subplan adds new modules and changes no existing behavior.

## Assumptions

1. Janissary's interactive harness names are Claude, OpenCode, and Codex; `src/harness/index.ts:6` defines `HARNESS_COMMANDS` and `src/harness/index.ts:12` derives `HARNESS_NAMES` from its keys. (Source assumption 1.)

## Existing functionality

1. `src/subagent/launch.ts:89` defines `launchSubagent`, which snapshots its inputs, publishes a run, and returns a receipt synchronously. Reuse its receipt-before-work ordering and its rule that post-receipt failures belong to the run, never to a second refusal. (Source existing functionality 4.)

## Implementation steps

1. Create `src/harness/delegation/admission.ts` with the normalized launch type and a pure `admitLaunch` function. It checks the harness name against `HARNESS_COMMANDS`, requires a nonblank `command`, keeps `context` as given, checks that `memoryId` is a lowercase UUID when supplied with `isMemoryStoreId`, checks that `timeoutMs` is a whole number within the deadline's allowed range, and leaves model/effort to the capability check in subplan `harness-delegation-7-model-selection.md`. It returns either the normalized launch or a refusal carrying the error code and message.

2. Create `src/harness/delegation/run-retry.ts` with the per-caller-session index. It canonicalizes the normalized launch into a stable fingerprint, looks up an existing entry by request key, records a new receipt after publication, and drops entries when the caller session ends. It never stores a run ID that a later session could reach.

3. Wire admission into the run service's launch entry point in `src/harness/delegation/run-service.ts`: admit, check the retry index, publish the record, record the retry entry, and return the receipt. No workspace, tab, or PTY call happens before the receipt.

4. Extend `src/harness/delegation/run.test.ts` with the admission and retry cases below, using the fake child from subplan `harness-delegation-1-run-record-settlement.md`.

5. Update `product/specs/harness.md` beside the delegated run records section with the admission and retry behavior: a launch is validated before a record exists, and a repeated request key returns the first receipt or is refused as a conflict. This is the functional spec for the behavior delivered here; the broader delegation surface stays with subplan `harness-delegation-24-specs-instructions.md`.

Each numbered step ends with a green checkpoint: run `$janissary/scripts/run.mjs check-diff` and leave the tree green before the next step.

## Tests

`src/harness/delegation/run.test.ts`:

- A launch with a command and no context is admitted; a blank or missing command is refused with `invalid_request` and creates no record.
- A blank context is admitted and a multiline context is kept verbatim.
- An unknown harness, a malformed memory ID, and an out-of-range timeout are each refused before a record exists and before any fake workspace request is observed.
- Two simultaneous launches with no request key produce distinct run IDs and distinct records.
- A retry with the same session, request key, and arguments returns the original receipt and creates no second record.
- A retry with the same session and request key but different arguments is refused with `request_conflict`.
- The same request key from a different caller session starts a distinct run.
- A record discarded with its caller session also discards its retry entry.

## Out of scope

- Minting the memory ID (subplan `harness-delegation-6-launch-environment.md`).
- Checking the model and effort against the harness capability list (subplan `harness-delegation-7-model-selection.md`).
- Provisioning, tab creation, and cancellation handles (subplan `harness-delegation-5-local-launch.md`).
- Deadline observation and result waits (subplan `harness-delegation-4-deadline-result-wait.md`).
- The MCP tool schema that carries these arguments (subplan `harness-delegation-8-harness-tool.md`).

## Verification

`$janissary/scripts/run.mjs check-diff`

Then run the new test file and read the refusal cases: for each refused launch, confirm the registry is still empty and the fake workspace request count is zero.
