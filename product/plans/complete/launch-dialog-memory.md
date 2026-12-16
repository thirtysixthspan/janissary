# Keep remembered launch fields in the app shell

**Complexity: 3/10** — About 29 added production lines across three files, with eight test scenarios (p=4.49).

## Goal

Give each app window its own remembered harness and schedule selections while preserving dialog reopens.

## Requirements

1. "Lift the launch dialogs' remembered field values out of module-level state" means a newly mounted app starts the harness dialog from its defaults even after edits in another mounted app.
2. Apply the same isolation to the schedule dialog.

## Design decisions

- Store each remembered field object in AppMain and pass it down with a callback for updates.
- Calculate edits in the event handler and publish the validated selections there. Publish schedule catalog reconciliation from the existing effect.

## Preserved behavior

1. The harness dialog restores selections and focuses Create on reopen, as pinned by “focuses the Create button when reopened with remembered settings”. The current mount must keep its initial focus behavior during edits.
2. The harness dialog clears stale catalog values on reopen, as pinned by “restores a remembered model that is still in the catalog and clears one that is not” and “resets a remembered role that is no longer delivered to (none) on reopen”.
3. The schedule dialog restores its target and script, as pinned by “remembers the project target and runscript across dialog reopens”, and focuses Schedule as pinned by “focuses the Schedule button when reopened with remembered settings”.
4. Removed scripts stay cleared if they return to the catalog, as pinned by “keeps a removed runscript cleared after catalog refresh and dialog reopen”.

## Assumptions

1. `web/src/AppMain.tsx:105` conditionally mounts `HarnessLaunchDialog` and `ScheduleDialog` while AppMain remains mounted.

## Existing functionality

1. `web/src/harness/HarnessLaunchDialog.tsx:53` uses `nextFields` and `modelValid` to separate a draft from a selection valid for a future launch.
2. `web/src/ScheduleLaunchDialog/ScheduleDialog.tsx:35` uses `reconcileScheduleFields` for catalog and target changes.

## Implementation steps

1. Lift memory into AppMain, inject it into both dialogs, remove the reset functions, and migrate the existing suites to fixtures that mount and unmount the dialogs under a persistent owner. Run `$janissary/scripts/run.mjs check-diff`.
2. Test isolation between owners and clarify the window lifetime in the harness and scheduling specs and user guides. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- `web/src/harness/HarnessLaunchDialog.test.tsx` checks that a separate owner starts with the default workspace choice while reopens under the original owner keep edits, focus, and catalog validation.
- `web/src/ScheduleLaunchDialog/ScheduleDialog.test.tsx` checks that a separate owner starts with a blank name while reopens under the original owner keep edits, focus, and script reconciliation.

## Out of scope

Server snapshot state and command dispatch.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Open each dialog, change a field, cancel, and reopen it. The field should retain its edited value in the same window. Reload the page and open each dialog again to check that defaults have returned.
