# Scope outstanding work lookups to the current incarnation
**Complexity: 4/10** — ~50 added lines, 4 files, 3 requirements, 6 scenarios (p=4.86)

## Goal

Every harness capture and delegation recheck asks whether a tab has outstanding delegated work. Today that check copies every retained run record, scans the copy for the caller's runs, and scans the registry again for the child run. Settled records stay until their caller session ends, so a long delegation session makes every unrelated capture more expensive. Scope the check to the records the incarnation owns or serves, without changing which tabs count as outstanding.

## Requirements

1. "Avoid copying or visiting unrelated records on capture." `isRunOutstanding` reads only the caller incarnation's records and the run whose child is that incarnation, with no `RunRegistry.all()` copy.
2. "Keep the lookup within the registry's caller and child ownership data." The registry's caller and child indexes stay current through launch, child attach, role-attempt replacement, child retirement, caller discard, and disposal.
3. "Including a caller that remains outstanding only because a settled run has an undelivered event." A settled run with a queued event keeps its caller outstanding until the queue drains.

## Design decisions

- Index records by caller incarnation in a map of sets maintained by `publish` and removal. A record's `caller` is readonly ([Assumption 1](#assumptions)), so the index cannot go stale on that key.
- Index records by child incarnation. The child identity is written outside the registry by `attachRunChild` ([Assumption 2](#assumptions)), so the registry installs a host-local `childIncarnationChanged` hook on each published record. `attachRunChild` calls it with the replaced incarnation, and `closeChildTab` reindexes directly.
- `childRun` validates the indexed record's current `childIncarnation` before returning it. This bounds the risk of a missed update to a false negative rather than a wrong record.
- Removal and disposal clear the hook, so an attach on a discarded record cannot re-enter the index.
- `owned(caller)` uses the caller index too, keeping `list`, `ownedRecords`, and `discardCallerSession` on the same data.

## Preserved behavior

1. A retired or discarded child stops counting, and a reused label starts with no work. "ignores unknown, retired, discarded and reused incarnations until they own work" must keep passing.
2. A settled caller stays outstanding through terminal event handoff until Enter succeeds. "keeps a settled caller outstanding through terminal event handoff and successful Enter" must keep passing.
3. A nested caller counts independently of its own child run. "counts a nested caller independently of its own ineligible child run" must keep passing.
4. Pending caller writes count before any run record is read. "counts a shared pending write before its paste starts" must keep passing.

## Assumptions

1. `src/harness/delegation/run-record.ts:86` declares `readonly caller: RunCaller`, and `run.test-d.ts` pins that reassignment is a type error.
2. `src/harness/delegation/run-settlement.ts:170` `attachRunChild` and `run-registry.ts` `closeChildTab` are the only production writes of `childIncarnation`.

## Existing functionality

1. `src/harness/delegation/run-registry.ts` `discardCallerSession` already defines which records a caller session owns (label and incarnation).
2. `src/harness/delegation/run-record.ts` already carries host-local runtime handles such as `stopChild` and `continuationStop`, which are never projected.

## Implementation steps

Add the `childIncarnationChanged` runtime handle to `RunRecord` and have `attachRunChild` call it after changing the child incarnation. In `RunRegistry`, add the caller and child indexes, `callerRecords(incarnation)`, a validated `childRun`, and index maintenance in `publish`, `closeChildTab`, `discardCallerSession`, and `dispose`. Replace the `runs.all()` scan in `isRunOutstanding` with a loop over `callerRecords`. Run `$janissary/scripts/run.mjs check-diff` using `npm --silent run check:diff -- --quiet`.

## Tests

Extend `src/harness/delegation/run-outstanding.test.ts`:

1. With unrelated settled runs retained, caller and child checks never call `RunRegistry.all` or `directChildren`.
2. A settled run with an undelivered terminal event keeps its caller outstanding until the queue empties, while another caller's live run is unaffected.
3. A role attempt that retires the child and attaches a new incarnation moves the child count to the new incarnation. A direct re-attach also drops the old incarnation.
4. Discarding the caller forgets its live child and leaves another session of the same label intact. A late attach on the discarded record is ignored.
5. Disposal forgets every caller and child, and a late attach is ignored.

## Out of scope

`directChildren` and `all` keep their full walks: they run on cancellation and shutdown, not on capture.

## Verification

`npm --silent run check:diff -- --quiet` passes.
