<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Remove the dead remote-tab key set left by the collision repair

Existing Issue: `SqlTabs` still maintains a `remoteKeys` collection in `rememberRemote`, `prune` and `dispose`, but nothing reads it now that `keyFor` is gone, so full remote keys are recorded in two places with only one of them authoritative. Severity: 2/10

Existing Risk: 3/10 - A later reader treating the unqueried set as the tab index can reintroduce the store-name routing this range removes, and every future change to remote-tab identity has to keep two collections in step.

Proposal Risk: 1/10 - `remotes`, already keyed by the full session-and-process-and-store key, becomes the single source of remote-tab identity and no tab behavior changes.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2308 "remove the unread remote-tab key set from SqlTabs". In `src/plugins/sql/tabs.ts`, delete the `remoteKeys` field and its `add`, `delete` and `clear` calls in `rememberRemote`, `prune` and `dispose`, leaving `remotes` as the only per-key store and keeping `prune` scoped to the closing key. Confirm `remoteFor` still answers the target for a surviving tab and that the interleaved-read and prune tests in `src/plugins/sql/open-tab.test.ts` and `src/plugins/sql/request.test.ts` keep passing unchanged; no caller of the removed set exists, so no other module needs editing.
