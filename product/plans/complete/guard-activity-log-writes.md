# Guard activity log writes
**Complexity: 4/10** — ~75 added lines across two existing production files with four requirements (p=5.05).

## Goal

Use the notification record's guarded writer for activity logs so Janissary refuses unsafe log destinations and avoids creating directories for every transcript entry.

## Requirements

1. Refuse a symbolic link anywhere in the project-relative log directory chain, covering the backlog's “planted `.janissary/logs/activity` symlink” case.
2. Refuse a symbolic link or non-regular daily log file, covering the backlog's “symlinked daily log file” and “file-type check” cases.
3. Prepare the directories once for the activity writer, as requested by “the activity log stops paying a mkdir per entry.”
4. Leave an unsafe activity directory outside the retention sweep, consistent with the activity log documentation's promise that the sweep leaves links in place.

## Design decisions

- Move log directory validation, descriptor-based writing and per-writer abandonment into `src/state/guarded-log-writer.ts`.
- Prepare activity directories on the first enabled write, given [Assumption 1](#assumptions).
- Preserve notification truncation as an explicit operation that can run after automatic appends have stopped.

## Preserved behavior

1. Daily files keep newline-delimited JSON and append entries in order. `appends a JSON line to today's log file` guards against replacing the first entry.
2. Disabled logging creates no directory. `writes no entry and creates no directory when logEnabled is false` guards against writing before checking configuration.
3. Activity write failures print one stderr line and end writes for the run. `prints one stderr line and stops writing after a failed write` guards against duplicate reports.
4. Notification persistence stays silent after failures. `swallows a failing write and stops attempting further ones` guards against throwing or retrying silently on later entries.
5. Clearing preserves the record file. `empties the file on clear without removing it` guards against deleting the trail on an explicit clear.
6. Remote serve only reaps activity logs. `points the activity log at the root without recording the transcripts that follow` guards against creating an activity directory on that path.

## Assumptions

1. `src/main.ts:75` calls `initStateDirectories` before `loadConfig`. An initializer that writes immediately would create a directory even when the stored configuration disables logging.

## Existing functionality

1. `src/notifications/record.ts:70` defines `writeRecord` with safe-directory validation, `O_NOFOLLOW`, `O_NONBLOCK`, and a regular-file check.
2. `src/activity-log/logger.ts:54` defines `reapActivityLogs` and delegates file selection to the shared reaper.

## Implementation steps

1. Move checked directory setup and writes into the shared state module and route the notification record through it, preserving migration and clear behavior. Run `$janissary/scripts/run.mjs check-diff`.
2. Route activity append through the same writer. Prepare its directories on the first enabled append and validate the directory chain before retention cleanup. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

Cover directory links, daily file links, and non-regular daily destinations in `src/activity-log/logger.test.ts`. Check that subsequent entries neither retry nor emit a second error. In `src/activity-log/reap.test.ts`, use real temporary directories for the existing retention delegation cases and check that retention skips an unsafe directory. Keep the existing notification and activity suites as compatibility checks.

## Out of scope

User file operations, other state writers, and log formats.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a scratch project with ordinary directories, begin a session and verify that a transcript entry creates a daily file containing the original JSON fields. Confirm startup with `logEnabled` set to `false` leaves the activity directory absent.
