# Show the serving entry in the progress event that commits a role attempt

**Complexity: 3/10** — ~18 added lines, 2 files, 4 requirements (p=4.44)

## Goal

The first progress report on a role run commits the running attempt and names the serving entry, but the caller event queued for that very report still shows the attempt running with no serving entry, because the event is rendered before the commit. Reorder the progress path so the event snapshot agrees with the status projection taken at the same moment, while every other progress behaviour stays as it is today.

## Requirements

1. The queued progress event for the first progress report on a role run carries the served attempt outcome and the serving entry, the same snapshot a status call returns immediately afterwards.
2. A progress report on a settled (terminal) record commits nothing: the role walker is not reported to, no progress field or event is written, and the progress action is refused as today.
3. A progress report on a run with no role walker queues exactly the same progress event as today, with neither attempts nor a serving entry appearing.
4. A progress report that does not commit (for example after a usage-limit latch, or after the attempt already committed) still queues its progress event once, showing the attempt outcome the walker actually holds.

## Design decisions

- Split the progress write in `src/harness/delegation/run-settlement.ts` into a field write gated by the existing terminal predicate and a separate progress-event queueing step, keeping `setRunProgress` as the composition of the two so its existing callers and behaviour are unchanged. This avoids duplicating the terminal predicate in the service.
- In `RunService.progress`, write the progress fields, then report the progress signal to the role walker and copy any resulting serving entry onto the record, then queue the progress event. This mirrors the ordering in `beginClarification`, where the walker report precedes the transition that queues its event.
- Leave event rendering untouched: `recordRunEvent` already renders the snapshot eagerly when the entry is appended, so queueing after the commit is sufficient.

## Preserved behavior

1. Explicit-run progress events keep replacing the single undelivered progress entry with the latest update only; the regression guarded against is a second queued entry or a stale first update surviving. Representative test: `leaves only the later of two undelivered progress updates in the queue` in `src/harness/delegation/delivery.test.ts`.
2. A failure after a progress report settles with no fallback and keeps the serving entry; the regression guarded against is the reorder losing the commit or re-reporting it. Representative test: `settles with no fallback on a failure after a progress report, keeping servedBy` in `src/harness/delegation/run.test.ts`.
3. Attempts and the serving entry are projected only on role runs, never on explicit launches; the regression guarded against is either field leaking onto an explicit snapshot through the new ordering. Representative test: `projects attempts from publication and servedBy after a walker commit only on role runs` in `src/harness/delegation/run.test.ts`.
4. A held caller clarification still commits the attempt before its blocked event; the regression guarded against is the shared settlement helpers changing clarification ordering. Representative test: `commits on a held clarification and then parks a later limit for the same child` in `src/harness/delegation/run.test.ts`.

## Assumptions

1. `src/harness/delegation/run-service.ts:155` — `setRunProgress(record, message, this.now())` runs before the walker report at `src/harness/delegation/run-service.ts:157` (`record.roleWalk.report({ kind: 'progress' })`), so the queued event predates the commit it may cause.
2. `src/harness/delegation/events.ts:18` — `eventPrompt(projectRunEvent(record, event))` renders the prompt eagerly when the entry is appended, so later record changes never rewrite an already queued progress event.
3. `src/harness/delegation/run-settlement.ts:98` — `record.terminalStatus !== undefined` is the one success-only gate for progress writes, and the walker report must stay behind it.

## Existing functionality

1. The terminal gate and field write in `setRunProgress` at `src/harness/delegation/run-settlement.ts:97` (`record.terminalStatus !== undefined`) can be reused as the field-write half of the split without a new predicate.
2. The walker-before-event ordering in `beginClarification` at `src/harness/delegation/caller-question.ts:63` (`record.roleWalk.report({ kind: 'clarification' })` before `transitionRun`) is the pattern the progress path should mirror.
3. The single status projection at `src/harness/delegation/run-status.ts:44` (`record.attempts` and `record.servedBy` spreads) already carries both fields into every event snapshot, so no projection change is needed.
4. The walker commit in `createRoleWalk.report` at `src/harness/delegation/role-walk.ts:74` (`current.outcome = 'served'` with `walk.servedBy ??=`) mutates the attempts array the record already points at, so reporting before queueing is enough for the event to show it.

## Implementation steps

1. Split `setRunProgress` in `src/harness/delegation/run-settlement.ts` into an exported field write (terminal gate, progress and updated-at fields, no event) and an exported progress-event queueing step, with `setRunProgress` recomposed from the two so direct callers keep today's behaviour. Build: `$janissary/scripts/run.mjs check-diff`.
2. Reorder `RunService.progress` in `src/harness/delegation/run-service.ts` to write the fields, report the progress signal to the role walker and copy its serving entry onto the record when present, and only then queue the progress event; a refused field write still returns failure before any walker report. Build: `$janissary/scripts/run.mjs check-diff`.
3. Add the regression tests named below, then update the Delegated run events passage in `product/specs/harness.md` to state that the progress event queued by a committing first progress report already shows the served attempt and serving entry. Build: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. Caller terminal: the structured progress event prompt keeps its header and JSON shape; only the snapshot contents change, so a committing first progress report on a role run now shows the served attempt outcome and the serving entry instead of a running attempt with no serving entry. No layout, focus, key binding, or other state changes.

## Tests

- `src/harness/delegation/run.test.ts`: a new regression test drives the first progress report on a role run through `RunService.progress` and asserts the single queued progress event's rendered snapshot contains the served attempt outcome, the serving entry, and the progress text (Requirement 1; fails on today's ordering).
- `src/harness/delegation/run.test.ts`: a new test settles a role run and asserts a later progress report is refused, commits nothing on the walker, writes no progress field, and queues no progress event (Requirement 2).
- Preserved behavior tests named above keep passing unchanged, covering explicit progress replacement (Requirement 3), non-committing and post-commit reports (Requirement 4, through the existing failure-after-progress test), and the clarification commit ordering.

## Out of scope

- Any change to role classification, to clarification/working commit signals, or to event rendering and queue replacement semantics.
- Any `help/` page: no command, flag, or key binding changes.
- Any page under `documentation/user-documentation/` or `documentation/developer-documentation/`.

## Verification

- `$janissary/scripts/run.mjs check-diff` passes, covering lint, typecheck, and the related tests.
- Manual check: launch a role run in a scratch instance, have the child send its first progress report, and read the caller terminal — the progress event prompt's JSON shows the attempt outcome `served` and a `servedBy` entry naming the serving harness/model; today's behaviour shows `running` and no `servedBy`, which is the visible failure this fix removes.
