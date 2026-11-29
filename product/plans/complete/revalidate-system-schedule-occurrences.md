# Discard superseded system schedule occurrences
**Complexity: 3/10** — One production file, seven behavior requirements and five scenarios (p=4.35).

## Goal

Keep a resumed system schedule's next run intact when a tick still holds the occurrence that was due before the pause.

## Requirements

1. “Validate the original entry object against the current entry before starting asynchronous preparation.”
2. Preserve the “persisted next run” when preparation finishes after pause and resume.
3. Discard the “stale batch” when preparation finishes after pause and resume.
4. Suppress “its firing notice” when the stale batch is discarded.

## Design decisions

- Use the entry object as the occurrence identity because the manager already replaces rows on pause and resume and keeps unaffected rows by reference (Assumption 1).
- Recheck the occurrence in the tick before preparing it and in `applyFireOutcome` before persisting. The second check covers changes made while preparation awaits the shell (Assumption 2).

## Preserved behavior

1. A paused schedule stays paused when shell preparation finishes. Its batch must never enter the queue. The existing test `stops a deferred firing and appends nothing when a pause is committed during shell preparation` pins this.
2. Same-named schedules each enqueue the batch associated with their own key. One schedule must never consume another's occurrence. The existing test `fires same-named due entries independently by key and persists each outcome` pins this.
3. Successful firing saves the resulting snapshot before enqueueing. A batch must never enter the queue ahead of its persisted outcome. The existing test `saves a due firing before appending its contiguous script batch` pins this.

## Assumptions

1. Pausing or resuming replaces an affected object. `src/schedule/system/mutations.ts:43` creates `{ ...entry, paused: true }` and `src/schedule/system/mutations.ts:57` creates `resumed` with the next future run.
2. Shell startup is the preparation step that can overlap a mutation, as shown by `await managers.systemShell.ensure()` in `src/schedule/system/firing.ts:23`.

## Existing functionality

1. `src/schedule/system/manager.ts:121` iterates due entries in `fireDue`.
2. `src/schedule/system/manager.ts:138` commits the prepared outcome in `applyFireOutcome` before issuing any notice or enqueueing.
3. `src/schedule/system/firing.ts:29` sends each batch through `enqueueSystemScheduleBatch` with the existing schedule key.

## Implementation steps

1. In `src/schedule/system/manager.ts`, check for membership by reference in the current entries before preparing a due claim. In `applyFireOutcome`, replace the key-presence and pause checks with the same membership criterion and use the verified claim while reporting the result. Keep the existing per-key removal and replacement of the schedule row. Run `$janissary/scripts/run.mjs check-diff`.
2. Add the two regression tests in `src/schedule/system/manager.test.ts` and run `$janissary/scripts/run.mjs check-diff`.
3. Clarify how pause and resume affect a pending firing in `product/specs/scheduling.md`, then run `$janissary/scripts/run.mjs check-diff`.
4. Qualify the firing and retry descriptions in `documentation/user-documentation/automation/scheduling.md` to cover a pause during preparation. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The schedule list retains its next-run time after resume. The discarded occurrence produces neither a queued batch nor a firing notice.

## Tests

1. In `src/schedule/system/manager.test.ts`, pause and resume a due recurring schedule while its shell preparation waits on a promise. Release the promise and assert the resumed row stays intact in memory and on disk, the queue stays empty, and the notification feed receives nothing (requirements 2–4).
2. In the same suite, pause and resume the second due row while the first waits for shell preparation. Verify only the first batch prepares and fires and the second row retains its resumed time (requirement 1).

## Out of scope

Schedule formats, recurrence calculations, and already queued runscripts.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a test project with a runscript named `smoke` that prints `schedule-smoke`, enter `schedule system smoke every 1m script smoke`, `schedule system pause smoke`, `schedule system resume smoke`, and `schedule system list`. Verify that the list gives a future next run and that the system shell prints `schedule-smoke` once at that new time. Immediate output or a changed next-run time before then indicates an earlier occurrence was applied. The gated manager tests exercise the overlapping preparation directly.
