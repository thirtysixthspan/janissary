# bugs

<!-- Accepts Problem Items. Format: ai/guidelines/backlog.md -->

## ready

* Saving a backlog or plan file opened from the file navigator can commit and push straight to `master` after the user has switched to another branch in a shell.
Severity: 8/10, Risk: 5/10
The file navigator recomputes its branch only when its tree refreshes, and creating a branch in a shell does not refresh it. With a navigator open on `master`, `git switch -c todays-special` in the janus tab left its header on `master` for at least nine seconds, and expanding a directory or running `files` again did not correct it. `src/file-navigator/manager.ts` decides whether an activated file syncs from that stored branch, so `product/backlog/issues.md`, which the default `syncPaths` covers, opened as a synced file. Saving it committed the change and pushed it to `master` on `origin`, although the checkout was on `todays-special`. This was reproduced against a local bare `origin`. Clicking **Open file navigator here** after the switch does refresh the branch, and a navigator opened on a detached `HEAD` does not sync. `product/specs/file-navigator-tab.md` says the branch is never recomputed between refreshes, so the header follows the spec, but `product/specs/editor-tab.md` allows syncing only while the checkout is on its default branch, which it was not.
Work meant for a branch can reach a shared `master` without review, and the user's own branch does not get the change. The stale header gives no warning before the save, and the commit is already on `origin` when the notification reports it, so undoing it takes a revert or a force-push.


## development

## deferred

## declined
