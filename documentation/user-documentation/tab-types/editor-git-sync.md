# Git-synced files

<img class="agent-float" src="/agents/bilal-south.png" alt="" />

Some files can be kept automatically synced with your project's default branch on `origin` (usually `master` or `main`): saving one commits and pushes the change for you, with no separate git workflow to run by hand. It's useful for files meant to be hand-edited right inside the app and kept current on GitHub without a manual `add`/`commit`/`push` cycle. Out of the box, only the product-management folders (`product/backlog/` and `product/plans/`) are configured to sync. You can add other paths, such as hand-edited documentation living in the repo, in configuration.

## Why sync a file at all

<img class="agent-float left" src="/agents/cavus-south-east.png" alt="" />

An [editor tab](/user-documentation/tab-types/editor) already lets you open and edit any file in the project. Git-syncing closes the loop for files whose whole point is to be a shared, living record — a backlog, a plan, a doc page — where a stale local edit that never made it to GitHub is worse than useless to anyone else looking at the repo. Rather than remembering to commit and push after every tweak, a synced file's save button does that for you, so the file on GitHub is never more than one save behind what you're looking at.

It's deliberately narrow: only paths you list are synced, nothing else, and there's no per-file toggle in the editor UI. This keeps it predictable — you decide, once, in configuration, which parts of the repo behave this way.

## Configuring which files are synced

Which paths are eligible to sync is controlled entirely by the `syncPaths` setting in `.janissary/config.json` (see [app configuration](/user-documentation/getting-started/configuration)). There's no runtime command for it — edit the file directly:

```json
{
  "syncPaths": ["product/backlog/", "product/plans/", "documentation/"]
}
```

A fresh config already ships with `["product/backlog/", "product/plans/"]`, the two directories most projects want synced by default. Each entry is one of:

- **An exact file path** — syncs that one file only, e.g. `"README.md"`.
- **A directory path ending in `/`** — syncs every file under it, at any depth, e.g. `"product/backlog/"` covers `product/backlog/bugs.md` and anything nested further down.
- **A `*` wildcard standing in for one path segment** — e.g. `"product/backlog/*"` covers files directly inside that directory but not a subdirectory of it, while `"product/plans/*/*"` covers files exactly two directories deep (matching the `draft`/`ready`/`complete`/`deferred` status folders under `product/plans/`).

Matching `syncPaths` makes a file eligible, but it isn't enough on its own: a file only actually syncs while the checkout that governs it is confirmably on its repository's primary branch too (see the next section). There's no per-file toggle either way — both conditions are decided automatically.

## Which checkout governs syncing

<img class="agent-float" src="/agents/tahir-south.png" alt="" />

A `syncPaths` match only takes effect while the checkout that governs the file is confirmably on that repository's primary branch — the detected default branch from `origin/HEAD`, or exact `master`/`main` membership when that can't be detected. A detached `HEAD`, a checkout outside any git repository, or any git failure all count as unconfirmable and disable syncing.

The governing checkout is:

- The [file navigator](/user-documentation/tab-types/file-navigator) tab's own root repository, for a file activated from that tree, but only while that navigator is rooted at the project directory itself or at a directory inside it, and only once it has finished loading its branch information for that root. A navigator rooted above the project governs nothing, because its tree shows a different repository's branch (or no branch at all), and a navigator that is still loading its branch information does not govern either.
- The app's launch directory, for any other open: a shell tab's `edit`, a plugin opener, and a file activated from a navigator that does not govern as described above. A file opened while its navigator is still loading follows the launch directory instead of counting as off-branch, so opening it right after opening a tree does not open unsynced just because loading has not finished.

When the governing checkout is off its primary branch (or unconfirmable), the file opens as an ordinary editor tab at its real path instead: saves land in the branch's own working tree, nothing is committed or pushed, and there's no sync status icon. The missing icon is the only signal — nothing else calls out the difference.

Janissary checks the current branch when you open the file. If you switch from `master` to a feature branch in a shell, the navigator header can still show `master` until the tree refreshes. Open a backlog file now and your save goes to the feature branch's working tree without a commit or push. A tab you opened before switching branches keeps its original sync behavior.

## How the sync happens on save

The first time you open a synced file, its editor tab may briefly show a loading state while a workspace pulls the latest from the default branch, then shows the file's content. Every config-listed file shares one workspace dedicated to syncing, kept separate from your main project checkout and from any agent's own workspace — it's created the first time any synced file is opened and reused after that for the life of the running app. That workspace is a worktree of the project repository rather than a second clone, so it shares the repository's objects and its remote. It is checked out detached at the default branch's latest commit and sparse-checked-out to `product/`, so it starts at the latest synced commit holding only the product-management files.

That workspace pulls from and pushes to the same default branch that decides whether a file syncs at all: the one `origin/HEAD` names in its own worktree. If that can't be detected, it uses whatever branch the workspace has checked out, and failing that, `master`.

Saving a synced file writes and confirms the save exactly like an ordinary save — the "Saved" flash isn't delayed by anything that happens next. After that:

1. That file alone is committed with the message `sync: <filename>`. Nothing else changed in the shared workspace goes into the commit.
2. The shared workspace pulls the latest from the default branch.
3. The commit is pushed to that branch, with push hooks skipped so a hook defined in the repository cannot reject or delay the sync.

After the push succeeds, the editor reports `Committed to origin` with Git's summary in your notifications. A save with no changes has no commit to report.

Opening, saving, or manually resyncing several synced files queues their sync cycles in request order. Each cycle finishes before the next begins, including recovery after a failed pull. Local save confirmations still appear immediately while a sync waits its turn.

Each git command in a cycle gets 60 seconds. A command that runs longer is stopped, the cycle reports a failure, and the next one in line starts after the stopped cycle finishes cleaning up. One failed cycle never blocks the ones behind it. If you quit Janissary, it cancels the current command and skips queued cycles. If the shared workspace is still being set up, Janissary stops setup and removes any partial worktree so you can sync again the next time you open the project. When several cycles overlap for one tab, only the latest one updates its status icon or reports a failure, so an older cycle can't overwrite a newer result. A tab you close and then reopen under the same name doesn't inherit the old cycle's status.

If that pull fails, including because the same content changed remotely, your local save and its commit stay intact and nothing is pushed. The status icon changes to error and the notification reads `Could not sync <filename>: <reason>`, where the reason is the first line of git's error. A rejected push reports the same way. When git's error runs longer than one line, the notification links to a file that holds all of it. After you address the problem, clicking the icon retries the update. Janissary never silently replaces the saved content with the remote version. Opening a synced file, or another synced file finishing a save, also refreshes the shared workspace from the default branch; any other open, unmodified synced tab whose file changed as a result reloads automatically, the same as any external change to a file you have open (see [Editor](/user-documentation/tab-types/editor)). A synced tab with unsaved changes is left alone, same as always, and saving it shows the overwrite prompt rather than writing your older copy over what the pull brought in.

## Checking sync status, and resyncing manually

A status icon sits next to the connections button in a synced file's header, showing whether that file's sync is being set up, syncing, synced, or has hit an error. If Git can't get your credentials automatically, the pull or push fails without a terminal prompt. You can keep editing after a sync error. The icon shows the error and you can check the [notifications](/user-documentation/tab-types/notifications) tab for details. The header's location also gives it away: a synced file lives in the shared workspace, so its location reads `$git-sync/<rest of the path>`.

While the icon shows synced or error, click it to manually pull the latest from the default branch again, without waiting for another file's save to trigger it — the icon shows syncing while that's in flight. If the initial workspace setup failed, clicking retries with a fresh worktree; you don't need to restart Janissary. If the pull brings in a change and you have no unsaved edits, the new content loads automatically; if you do have unsaved edits, saving afterward shows the same overwrite-confirmation prompt described above. Clicking the icon while it shows provisioning or syncing does nothing, since a pull can't start until whichever one is already in progress finishes.
