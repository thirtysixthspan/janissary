# File navigator

<img class="agent-float" src="/agents/demir-south-west.png" alt="" />

`files` opens a directory tree in its own tab:

```
files            rooted at the tab's working directory
files src        rooted at src
files left       rooted at the working directory, docked in the left sidebar
files right src  rooted at src, docked in the right sidebar
files left with size expand src   docked on the left, sizes shown, src expanded
```

Directories sort before files, both alphabetically and ignoring case. A few VS Code default excludes (`.svn`, `.hg`, `.DS_Store`, `Thumbs.db`) are hidden; `.git` and every other dotfile show like any other entry. A directory's contents are only read when you expand it, so a huge `node_modules` costs nothing until opened. The tab is named `navigator` in the strip, and placed at the *start* of its group, so the tree sits left of the tabs it opens — except while docked to a sidebar, when it leaves the strip entirely (see below). It joins whichever group was active when you opened it, taking that group's bar colour and a dot colour of its own. `navigator` is also the name `close` goes by, with `navigator-2`, `navigator-3`, and so on for later trees; `files` is the command that opens one, not the name it answers to. A malformed command writes one parser-error line in the issuing tab and opens no tree, including a malformed `files print` request.

If a tree is already open on the same root, `files` focuses it rather than opening a duplicate — or, with `left`/`right`, moves it into that sidebar. You can spell the side out as `files on left` or `files on right`; it means the same as the bare form. A target that isn't a directory prints `files: <path>: not a directory`. A `files in <label>` naming a tab that isn't there prints `No tab named "<label>".` and opens nothing. You can also put a path first, as in `files src in claude`, to open `src` under that tab's working directory. The label can itself be `in`: `files src in in` opens `src` under the tab named `in`. With no label value, `files in` treats `in` as the path; after a path, `files src in` reports `files: expected a tab label after "in"` and opens nothing. A target that doesn't exist *yet* still opens a tab, showing "Looking for `<path>`…" until the directory shows up — handy for pointing a navigator at a directory a build or clone is about to create.

A bare `left` or `right` may come before later clauses, and the path stays last. `files left with size expand src` docks the tree on the left, shows sizes, and expands `src`. An explicit `on <side>` after a bare side word still counts and sets the side you get, as in `files left on right`.

Clause words are bare words and you can write them in any case. A quoted word is never a clause. `in`, `on`, and `with` can each appear once. `expand`, `collapse`, `cursor`, `anchor`, and `select` can repeat and combine with them in any order. Each of those view clauses takes one path token. Quote a path that contains spaces or quotes, and escape a matching quote inside it with a backslash. An unterminated quote in a view clause reports `files: unterminated quote` and opens or changes no tree.

A directory named `expand` is still a path when it ends the command. When other words follow it, use a path form such as `files ./expand` so `expand` is not read as a clause. The same path form reaches directories named `in`, `on`, `with`, `left`, or `right`.

A trailing path loses its outer quote marks only when one matching pair encloses the whole path. Quote marks inside bare or partly quoted path text stay as written. A multiword trailing path otherwise keeps its written form, so `files my dir` opens `my dir`. An unterminated quote in the trailing path does not report `files: unterminated quote`, and the path text stays as written.

If a tab label contains spaces or quotes, put it in matching single or double quotes. Escape a matching quote inside the label with a backslash. The quotes are removed before Janissary looks up the tab, whether `in` comes before or after the path: `files in "review team" src` and `files src in "review team"` both open `src` in that tab.

![A file navigator tab: a directory tree with one directory expanded and a row selected.](/screenshots/file-navigator.png)

## Opening from a tab's metadata row

Every shell tab and harness tab has a 📁 button on the right of its metadata row. Its tooltip is "Open file navigator in this workspace" on a workspaced tab and "Open file navigator here" otherwise. Clicking it opens a file navigator rooted at that tab's own working directory, which is the same root `files in <label>` would use, but the two routes differ in where focus ends up: the button leaves focus where it is.

The bare `files` command opens into the center tab strip. A navigator opened from the button, when none is open yet, opens **docked in the left sidebar** by default. If a navigator is already open, clicking the button **retargets the existing navigator** to the clicked tab's working directory, keeping its dock placement. With several navigators open, it retargets the most recently focused one. Focus stays on the tab whose button you clicked, so you keep typing there. `files in <label>` opens or focuses a tree at that tab's directory and gives the tree keyboard focus.

Retargeting clears the tree's expanded directories and move undo/redo history, since they belong to the old root.

## Remote workspaces

The 📁 button on a remote shell or harness opens that tab's workspace **on the remote host**, using its existing SSH connection. `files in <label>` does the same when the label belongs to a remote tab. There is no `files on <address>` form: start a shell or harness on the host first, then navigate through that tab. The tree's header shows the host as plain text before its remote path and branch — the saved host's name when the tab was launched from a saved host, otherwise the bare host; hover over the host for the full destination either way. The workspace root reads as `$workspace/<name>`, and paths below it read as `$workspace/<name>/<rest>` using the remote paths.

If you retarget a navigator while its previous remote workspace is still loading, it stays pointed at the new workspace. If a fresh navigator cannot join the connection, no new tab remains open.

To browse a subdirectory of the remote tab named `build`, run:

```
files src in build
```

Bare `files` from a remote tab starts at its remote working directory when that directory is inside the workspace, or at the workspace root otherwise. Relative paths resolve there too. A leading `~` expands to the remote user's home, and `$root` expands to the remote workspace root. The resolved path must still stay inside that workspace; a path or symlink that escapes it is refused. An outside path reports `"<path>" is outside the remote workspace <workspace>.` While the workspace is still provisioning, the command reports `The remote workspace is not ready yet.` and opens no tree.

After the branch, a connection plug shows whether the remote tree is connected, reconnecting, or provisioning. Hover it for `Connected`, `Reconnecting`, or `Provisioning`. Local trees have no connection plug. The header puts the path and branch beside the buttons in the center strip, stacks the buttons below them when docked, and wraps them when the available width is too narrow.

A remote tree has the same browsing and editing tools as a local one: directory watches, file search, branch and git-status details, open and edit, new file and folder, rename, delete, drag-to-move, copy/cut/paste, and undo/redo. The work happens inside the remote workspace. Opened files use their ordinary viewer or editor, and an editor save writes back to the remote host. If the write fails, the editor stays marked as changed and the notifications feed explains why. A cached remote file keeps that route back only while the navigator you opened it from stays open on that remote root. If that navigator closes, or you retarget it away from that remote root with the 📁 button, saving the editor file is refused in the notifications feed with `Could not save remote file: its file navigator is closed. Reopen the file from the remote navigator to save it.` Janissary does not save the copy locally only. Reopen the file from a remote navigator to save it again. Choosing **Open externally** is refused because it runs outside that save route; plugin-added file actions are unavailable for the same reason.

Cached copies are shared only between navigators that reach the same remote file through the same SSH destination, workspace root, and workspace name. Different remote entries keep separate cached copies and write-back routes, even when they share a host and absolute path, and closing one entry removes only its own cache.

Row sizes, modified times, and permissions come from the remote host. Until those details arrive, the row shows a blank value. A failed detail read is retried on the next refresh.

Moves and copies stay on one machine. A drag onto a tree on another host has no drop highlight, and a cross-host paste is refused without changing anything or clearing the clipboard marks. Dragging a remote row into a command bar, an editor, or a harness inserts a host-qualified absolute path such as `devbox:/srv/project/src/index.ts`; local rows still insert short paths.

An agent's text edit or text write on a remote tree is bounded by the tree's own root, exactly as on a local tree: an absolute path, or one that climbs above the root, is refused as outside the workspace before anything is sent to the remote host, even when it would still land inside the remote workspace.

A navigator opened from a remote tab's 📁 button closes when that tab closes, even if another joined tab keeps using the shared connection. Retargeting the navigator to a local directory removes that tie. Explicitly closing the SSH connection closes every tree and tab using it, and so does a connection lost before the workspace was ready. Once the workspace is ready, a dropped connection does not close the tree. Janissary reconnects on its own and the tree stays open (see [Sleep and resume](/user-documentation/getting-started/sleep-and-resume#remote-sessions)).

## Docking to a sidebar

A file navigator can live in three places: the central tab strip (the default), the left
sidebar, or the right sidebar. `files left [path]` and `files right [path]` open (or move) a
tree straight into that sidebar; a directory literally named `left` or `right` is still reachable
with a path form, e.g. `files ./left`.

While docked, the tree leaves the tab strip and appears in its sidebar instead. Drag the
left-right arrow button in the sidebar's tab strip to resize it (see [Tabs](/user-documentation/getting-started/tabs) for the limits). Only one tree can be docked per sidebar — docking a
second one into an occupied side sends the first back to the center strip rather than
closing it. A docked tree is never the active tab; `files <same path>` (no `left`/`right`) brings
it back to center and focuses it. See [Tabs](/user-documentation/getting-started/tabs) for more on sidebars.

The sidebars are shared with the [notifications](/user-documentation/tab-types/notifications) feed and the
[schedules](/user-documentation/automation/scheduling) tab, which dock the same way — a sidebar can hold a
tree together with a notifications feed and/or a schedules tab, all at once, side by side in that
sidebar's own tab strip. Docking a second tree into an already-occupied side displaces the first
tree back to center; it never displaces a different kind. See
[Tabs](/user-documentation/getting-started/tabs) for how a shared sidebar's strip works.

![A file navigator docked in the left sidebar, with its resize divider on the right edge.](/screenshots/file-navigator-sidebar.png)

## Row detail modes

`files with <mode>` opens (or retargets) a tree showing a detail column beside each row, where `<mode>` is `name`, `size`, `modified`, or `permissions`:

```
files with size                rooted at the working directory, showing file sizes
files in claude with modified  rooted at claude's working directory, showing modified times
```

Every newly opened tree starts in `name` mode — just the filename, no extra column. The other three modes add a right-aligned value: `size` shows a compact size like `22b`, `24k`, `32M`, or `5G`; `modified` shows the last-modified time as `Jul 13 23:29`, with no year, so every value is the same width; `permissions` shows the permission string, `drwxr-xr-x`.

A row with nothing to show for the current mode shows a blank column rather than a dash. That covers a directory in `size` mode, the `..` row, and any row the tree cannot read. A symlink row describes the symlink itself. Its size, modified time, and permissions are the link's own values, not the values of what it points at. The mode belongs to one tree; switching it doesn't affect any other open navigator. If a long filename and its value can't both fit, the filename keeps its full width and the value shrinks and then disappears, rather than the name getting truncated. Any action that changes the tree re-reads the detail of every visible row. Moving, copying, pasting, renaming, deleting, creating a directory, and undoing or redoing all do this, so you do not keep seeing the size, time, or permissions a file had before the change.

The header's detail button cycles a tree through the four modes, one click at a time, with a tooltip naming what the next click shows (`Show size`, `Show modified`, `Show permissions`, `Show name only`). Re-running `files with <mode>` on an already-open tree is a second way to switch it, and `in`/`on`/`with` clauses can combine in any order (`files in claude on left with size`).

A [profile](/user-documentation/automation/profiles) can open a tree in a detail mode, with directories expanded and rows selected, by running the same `files` clauses.

You can also restore a local tree's view with `files` clauses. Clause paths are relative to the tree root and are normalized before use. `..` names the parent row. An absolute path, a `~` path, or a `$root` path becomes tree-relative only when it lands inside the tree. The tree root is accepted by `collapse` and names no row for the other view clauses. A path outside the tree, or one that no longer exists, is dropped silently. Quote paths that contain spaces or quotes. Clauses take effect in the order you write them.

Expand a folder before you name a row inside it with `cursor`, `anchor`, or `select`. `expand` opens any directory that still exists, including one hidden behind a collapsed ancestor. That directory appears open when its ancestors are expanded. `collapse` closes that directory and every expanded directory beneath it. `collapse .` closes all folders. Collapsing a folder that is not open does nothing.

`cursor`, `anchor`, and `select` affect only a row that is visible when that clause runs. Repeated `cursor` or `anchor` clauses use the last path that survives. Repeated `select` clauses add visible rows. A later `collapse` drops hidden selected rows. It moves a hidden cursor to its nearest visible ancestor. It resets a hidden anchor to that cursor. If the command names a cursor while hiding the current anchor, the hidden anchor resets to the command's cursor. A still-visible current anchor stays where it is. If the command names no cursor, a hidden anchor resets to the current cursor.

On a tree that is already open, the command changes only the parts it names. A dropped path counts as not given, so it does not clear an existing part. A command selection never moves keyboard focus. A tree waiting for its root gets no restore, and it does not retry when the root appears. View clauses on a remote tree are parsed but ignored, including selection requests:

```
files expand src expand src/commands cursor src/commands/files.ts anchor src/commands/files.ts select src/commands/files.ts
files expand "my folder" select "my folder/notes.md"
```

`files print <tab>` prints a reusable command for an open tree. `<tab>` can be the tab's name or its display alias. For example, if `navigator` is rooted at the project directory, docked on the left, and showing sizes, it could print:

```
files on left with size expand src expand src/commands cursor src/commands/files.ts anchor src/commands/files.ts select src/commands/files.ts $root
```

A local root inside `.janissary` keeps that path segment in its `$root` form, such as `$root/.janissary/workspace/salih`. A printed path that contains whitespace or a quote is double-quoted, with each double quote escaped as `\"`. A printed path that ends in a backslash does not read back as the same path when you run the printed command again. The root is captured when the request starts. If the same navigator is re-rooted or retargeted before its selection reply arrives, the printed command omits the selection clauses.

## Move a tree between the sidebars and the center

Every tree has a **location** button in its header, wherever it sits. Each click moves the tree one step around the cycle left sidebar → center tab strip → right sidebar → left sidebar. Its tooltip names where the next click will take it (`Move to right sidebar`, `Move to left sidebar`, or `Move to center tab strip`), so you can see where a tree is going before you send it. When it returns to the center, it returns to its current position in the overall tab order. The commands reach the same places: `files left` and `files right` dock it, and `files` on its own, or `files <path>`, puts it back in the strip.

The header has no close button of its own. A tree in the center strip is closed from the strip, and a docked one from its sidebar's tab strip, where the × sits beside the tab's name. `close navigator` works from any tab either way.

## Opening the repository on GitHub

When the tree is rooted inside a git repository whose `origin` remote points at GitHub, its header shows a **GitHub** button (tooltip "Open on GitHub") before the search button. Clicking it opens the repository's commits page for the branch you currently have checked out, in a page tab inside the app rather than your OS browser.

The button doesn't show up for a directory with no `origin` remote, a remote that isn't a `github.com` URL, or a branch the app can't determine. It refreshes along with the rest of the header whenever the tree does.

## Pulling the latest from origin

Anywhere the header shows a branch name, it also shows a **Pull from origin** button (tooltip "Pull from origin"), between the GitHub button and the search button. Clicking it runs `git pull` in the tree's own folder, then refreshes the tree: rows are re-read from disk and the branch text and status colors are recomputed, so what you see matches what the pull brought down. For a tree rooted on a remote host, the pull runs there, inside the workspace.

Files the pull added appear and files it removed disappear, at the top level and inside every folder you had open — and the folders you had open stay open. A folder only closes on a refresh when it is really gone from the folder that held it.

The button tells you how the pull is going. Its icon spins while the pull runs, turns green when the pull works, and turns red when it doesn't — the same signals a [git-synced](/user-documentation/tab-types/editor-git-sync) editor tab's sync icon gives. Hovering names the state. A few seconds after the pull settles the button goes back to normal, so a green or red button always means "just now" rather than "at some point today".

Clicking again while a pull is still running does nothing, so overlapping pulls can't collide — and neither can a pull collide with a commit that is still running, so pulling is also a no-op while a commit is in flight.

A pull belongs to the tree that started it: if the tree closes before the request is handled, nothing runs. Once it is running, its notifications line appears even if the tree closes meanwhile.

Either way it turns out, the pull reports one line in the [notifications](/user-documentation/tab-types/notifications) tab. A pull that works reads `Pulled from origin:` followed by git's own summary — `Already up to date.` when nothing came down, or the count of what changed when something did. A pull that fails (no upstream branch, a merge conflict, an authentication problem) leaves the tree untouched and reads `Could not pull:` followed by the first line of git's own error. When git said more than that, the full text is saved under `.janissary/git-errors/` and the line carries a link that opens it in an editor tab. These files clear the next time janissary starts. Each Git process in a pull, including its refresh and rollback work, has a ten-minute deadline and does not wait for terminal input; a timeout follows the same failure path as another Git error. Outside a git repository there is nothing to pull, and the button doesn't appear. When a pull fails, the button's own hover text points you at that notifications line rather than repeating git's error.

## Committing your changes to origin

Anywhere the header shows a branch name, it also shows a **Commit changes to origin** button right after the Pull from origin button. Hovering names the branch your commit will push to (`Commit changes to origin (branch <name>)`) plus its current state. Clicking it commits and pushes everything that has changed under the tree's root — and when nothing has changed at all, it asks no message and runs no commit: the same `Nothing to commit` line the notifications tab would have shown lands there instead. To commit just some of it, right-click a row and choose **Commit to origin** — that commits the selected file or files, or everything inside a folder if you right-click one.

Either way — or, for the row menu, either way and for the header button whenever the tree does have changes — a one-line field docked to the bottom of the tree opens, in the same style as the **Open with** picker, already filled in with a message. Its title reads `Commit message` for one file, or `Commit message (N files)` for the count otherwise. For the row menu, the pre-filled message is the file's name when one file is involved (`sync: notes.md`), or a count when several are (`sync: 3 files`). For the header button, it's always a count of every change under the tree's root — not just what's visible, and not just what's expanded — so even a single change reads as `sync: 1 file` rather than naming it. Type over it if you want something better. Press `Enter` to commit and push, or `Escape` to cancel. Leaving the field empty and pressing `Enter` cancels too. Clicking away does **not** close this field — it keeps whatever you have typed, so a message you were part-way through writing survives a stray click. Asking for a different commit while the field is open — say, from the row menu after the header button — re-targets it: the field comes back pre-filled with the new target's message, and whatever you had typed over the old default is discarded. Opening the search pop-up closes the commit field as well, since the two would otherwise sit in the same place.

The commit stages what you named, commits it, rebases onto anything new on `origin`, and pushes. A tree rooted at a subdirectory of a repository stages only what it shows, so changes elsewhere in the repository are left alone. If someone else pushed while you were typing, the rebase absorbs their work and your commit still goes up. If that rebase hits a conflict, it is undone, your branch is left exactly where it was, and you are told — sort the conflict out in an editor or a terminal and try again. Any other uncommitted work in the tree — dirty or untracked files this commit was never asked to touch — is set aside before the rebase runs and put back afterward, whether the rebase lands or is abandoned, so the rebase never has to reconcile incoming history against work that has nothing to do with the commit you just made.

The push goes to your current branch's own name on `origin`, even when its configured upstream has a different name. If that branch does not exist on `origin` yet, the push creates it instead of failing, so a brand-new branch gets published the first time you commit from it.

If the commit itself fails before it produces anything — a pre-commit hook that refuses it, or a message git won't accept — you aren't left with what it staged sitting in your repository unexplained. When nothing was staged before you clicked, that staging is undone. When something already was — staged by you, outside the tree — it's left alone rather than risk undoing your own work, and the failure message says so.

The button spins while the commit runs, turns green when it lands, and turns red when it fails, going back to normal a few seconds later. Clicking again while one is running does nothing, so commits can't overlap — and neither can a commit collide with a pull that is still running, so committing is also a no-op while a pull is in flight.

A commit belongs to the tree that started it too, and so does the `Nothing to commit` notice: if the tree closes before the request is handled, nothing runs. Once a commit is running, its notifications line appears even if the tree closes meanwhile.

Each commit reports one line in the [notifications](/user-documentation/tab-types/notifications) tab: `Committed to origin:` followed by git's own summary when it lands, `Could not commit:` followed by the first line of git's own error when it fails (with a link to the rest of it, such as a rejected push's hook output, when there is more), and `Nothing to commit` when there was nothing to send — whether that verdict came from a commit that ran and found nothing staged, or from the header button on a tree that had no changes to begin with. Each Git process in a commit, including staging and rollback work, has a ten-minute deadline and does not wait for terminal input; a timeout follows the same failure and rollback path as another Git error. Once a commit lands, the rows that were colored as changed lose their color.

For a tree rooted on a remote host, the commit runs there, in that host's workspace.

## Finding a file by name

Click the header's magnifying-glass button to open a search pop-up. Type part of a filename and the input shows a ghost completion of the best-matching file, with its full path (relative to the tree root) below, prefixed with `> ` — for example, `> src/tasks.md`. Matching is a case-insensitive substring on the filename, with a name that starts with what you typed ranked first; only the single top match is shown, there's no results list. The pop-up reads the whole tree when it opens, so it says `Searching…` for a moment on a large repository, and it searches every file under the root that git is not ignoring — a `node_modules` or a build directory your `.gitignore` covers is not in there. If the search gets no answer, `Searching…` clears and a non-empty query shows `(no matching files)`. Reopen the pop-up to try again.

When matches have the same rank, the shorter path wins. Paths of the same length sort alphabetically.

Press `Tab` to accept the ghost completion into the input without closing the pop-up. Press `Enter` to jump to the top match: it expands every ancestor directory, selects the file's row, and scrolls it into view. Press `Escape`, or click outside the pop-up, to close it without changing the tree. An empty query shows nothing below the input; a query with no matches shows `(no matching files)` instead of a path.

<img class="agent-float left" src="/agents/dogan-south.png" alt="" />

## The tree stays current

Every visible directory is watched: files that appear, disappear, or get renamed show up in the tree within about a second, even during a burst of changes like a `git checkout`. If watching stops working for a directory (permissions, exotic filesystems), the tree keeps working — collapse and re-expand to refresh by hand. Delete an expanded directory out from under the tree and it collapses itself, its watcher stops, and you get it back the same way as any other closed directory.

When rows disappear or become hidden, the rows still visible stay selected. A cursor on a vanished row moves to its nearest visible parent, or else to the row now near its old position. A vanished anchor resets to the cursor. Re-rooting the tree, or confirming a delete, clears the cursor, anchor, and selection instead.

Two rows behave differently from what their name suggests. A **symlink** is shown as a plain file with no chevron and cannot be expanded, even when it points at a directory; open it like a file instead. The **`..`** row is the way back up, and it re-roots the tree one directory higher.

If the parent directory cannot be read, the tree stays at its current root and the notifications feed reports `Could not navigate to <path>: <reason>.` A remote tree can return to its workspace root, where the `..` row is hidden so you cannot go above it.

The header names the **branch** you have checked out, and on a detached HEAD it reads `HEAD` rather than a branch name. Outside a git repository there is no branch text at all, and the header just shows the path. The branch and status reads behind the header text and the row coloring have a 60-second deadline. A read that exceeds it counts as undeterminable for that refresh, so the tree renders without branch text or coloring rather than waiting on it indefinitely. Anywhere else on this page that a branch name appears — the git buttons, the pull and commit sections — it is this same readout.

Inside a git repository, a file's name is colored by its git status: **green** for a staged change, **red** for an unresolved merge conflict, and **yellow** for anything else changed — an unstaged modification or an untracked file — the same way an editor's Explorer highlights dirty files. A directory takes the color of the most urgent status found beneath it (a conflict beats a staged change, which beats a plain change), even deep inside a collapsed folder, so you can spot changes without expanding everything. Coloring always reflects the git repository the navigator's own root sits in, so it stays accurate when you have more than one navigator open on different folders or repositories. This coloring refreshes along with the tree. A directory that isn't in a git repository simply shows no coloring — nothing is colored and no error appears.

## Mouse

| Interaction | Behavior |
|---|---|
| Click a row | Select it |
| Double-click a file | Use its registered file-type action; Markdown opens in the text editor, video opens in its in-app player, and audio opens or updates the playlist |
| `Shift`+double-click a file | Use its edit gesture; Markdown opens its rendered preview, video and audio go to the configured external player, and other types use their normal edit action |
| Double-click a directory | Expand or collapse it |
| Double-click the `..` row | Re-root the tree one directory up |
| Right-click a row | Open its context menu without changing the selection |
| Header ⊟ button | Collapse everything back to the root |
| Header ⇄ button | Move the tree one step: left sidebar → center strip → right sidebar → left sidebar |
| Header Split button | Move the tree into the other center pane; shown only while the tree is in the center strip |
| Press a row, drag, and release over a directory (or any file inside it) | Moves the dragged file or directory into that directory on disk |

Click a row to replace the selection, and see [Selecting more than one row](#selecting-more-than-one-row)
below for building a bigger one. This row menu is the tree's own; see
[Right-click menus](/user-documentation/getting-started/context-menus) for the default Copy/Paste menu
that answers a right-click everywhere else in the app. The tree's own menu takes the keyboard too:
`↑`/`↓` move through its entries, `Enter` chooses one, and `Escape`, a click elsewhere, or a choice all
put your cursor back in the tree.

A navigator is a quiet tab. Opening or editing a file from the tree records nothing in any transcript and nothing in command history, and it never queues behind a busy agent or interrupts one: it does its own filesystem work and leaves your agent to its turn. Typing `files` is the one thing that does leave a trace, and only in the tab you typed it in: your command appears there as the input, with no output.

Files opened from the tree land in the same [group](/user-documentation/getting-started/groups) as the tree tab —
including while the tree is docked to a sidebar; opened files still land in that group.

If a file type has no built-in opener, double-clicking the file shows a picker with **Edit as text**
and **Open externally**. Choose the action you want, or press `Escape` to close the picker.
**Open externally** hands the file to whichever application your operating system opens that type
with — a `.zip` goes to your system's archive utility.

Right-click a row for **Open**, **Edit**, and **Open with**, followed by the usual file actions. The menu has up to twelve entries in four groups, plus a plugin-contributed selection entry when one applies. Most entries act on the clicked row even when it is part of a selection. **Delete** and **Commit to origin** act on the whole selection when the clicked row is selected, and just that row otherwise. **Edit as text** in the **Open with** chooser also opens every selected file in that case; its other choices still act on the clicked row. When a selection contains only images, **Open** and **Edit** apply to every selected image. The audio plugin adds **Add to playlist** for a multi-row selection made entirely of audio files. The `..` row omits actions that cannot apply to it.
**Open** and **Edit** both open local `.sqlite`, `.sqlite3`, and `.db` files in the SQL tab. Use **Open with** → **Open as sql** to choose it explicitly. The row menu also offers **Open in SQL tab** for one file or a selection of SQLite files. It opens the eligible files in selection order. To browse a remote SQLite database file, first make a local copy. Janissary refuses it with `Open a local copy to browse a remote SQLite database.` A remote harness's memory store is separate. Open it from the harness's **Open memory store** button instead, and it runs in place on that host with no local copy. See [Open a remote memory store](/user-documentation/tab-types/sql-browser#open-a-remote-memory-store).

Right-click a folder and choose **Serve this directory** to open a web server tab. The tab shows the URL on an automatically assigned port. Anyone who can reach that port can read the folder's contents. Close the server tab to stop serving.

**Edit** uses the same file-type actions as the command bar. Text files open in the text editor, images in the image editor, and PDFs in the PDF viewer. With multiple images selected, right-clicking one
of them makes **Open** or **Edit** apply to every selected image. Otherwise, each action affects
only the row you right-clicked, and **Edit** is not shown for directories. **Open with** lets you choose the registered viewer, text editor, or
external application instead. The menu also provides Copy, Paste (when the clipboard is armed),
Duplicate, Copy file path, Rename, Delete, New file, and New folder; the `..` row omits actions that cannot apply to
it.
Paste appears or disappears immediately if the clipboard changes while the menu is open.

## Selecting more than one row

Delete, copy, cut, paste, and drag-and-drop all act on the whole selection, so building one is
usually the first half of the job.

With the mouse: hold `Shift` while you click to select the visible range from the current anchor to
that row, or hold `Cmd` (`Ctrl` on other platforms) to add or remove a single row. A click also
makes that row the keyboard cursor and the new range anchor. A `Ctrl`+left-click never opens a
context menu, even on macOS, where the system would otherwise treat it as a right-click.

From the keyboard: `Shift+↑` and `Shift+↓` build the same range a `Shift`-click builds. Each press
moves the cursor one visible row and selects everything between the anchor and the new cursor, so
reversing direction shrinks the range rather than growing it. At the top or bottom row nothing
happens: the range never wraps, and what you already selected stays selected. `Shift` with `Home`,
`End`, `Page Up`, or `Page Down` collapses back to a single row instead.

`Cmd+A` (`Ctrl+A`) selects the current row's siblings: every visible row in the same directory,
leaving the cursor where it is. A sibling directory that happens to be expanded contributes only its
own row, not its contents. On the `..` row it does nothing.

The `..` row is never part of a selection.

## Moving files by drag-and-drop

Press down on a selected row, drag it onto a directory row (or any file row inside that directory),
and release to move the selection into that directory. Dragging an unselected row first selects
only that row. A small label follows the cursor and shows the lead name plus the number of
additional items. The targeted directory highlights. Dropping onto a selected item, one of its
descendants, or an item already in the destination does nothing for that item. Dropping onto a
file in the tree's root moves the selection into the root. Releasing over empty space, losing
window focus, pressing `Escape`, or closing the navigator mid-drag cancels the drag with nothing
moved.

Before a bulk move starts, duplicate paths and `..` are removed. When a selected directory is an
ancestor of another selected path, the descendant is removed too. Items already in the destination
are also removed from that move. A destination at or inside a selected directory blocks the whole
move. If two selected items have the same output name, both stay in place and appear in the failure
report.

For one item, a name conflict opens a dialog with **Overwrite** and **Cancel**. The check runs
against what is actually on disk, so it catches a conflict the tree cannot show you, such as a file
already sitting in a collapsed destination folder, and nothing is replaced until you press
**Overwrite**. A move in a remote tree is checked the same way, on that host. A bulk move checks
all destinations first. If any conflict exists, the dialog says `Some items already exist in "<folder>".`
and offers **Overwrite all**, **Skip conflicts**, and **Cancel**. Other items still move when an
individual item fails; failures are reported as one line in the notifications feed instead of a
dialog: `Could not move <failed> of <total> items: <names>`, naming up to three failed items and
truncating the rest with `… and N more`. The line also tells you why the operation failed and what
to try next. If items failed for different reasons, each shown name is paired with its own reason.

You can also drag selected rows onto the command bar of the active tab to insert their file names at
the caret without moving anything. Remote paths use `<host>:<absolute path on that host>`,
separated by single spaces, and replace any selected command text. This works when the navigator
is docked and a plain tab or a shell tab is active in the center. It does not work for a view tab, the file tree
itself, or transcript search — nor for a harness tab, whose terminal takes the drop directly instead
(below). Names are inserted exactly as computed, without quotes,
even when a name contains spaces.

Drag selected rows onto a visible plain-text editor to insert their file names, separated
by newlines, as one editor undo step. The editor does not highlight during the drag. The names go
into the editor you release over — with two editors side by side in split panes, that can be the
one that isn't focused. Hidden editors are not drop targets.

Dropping hands keyboard focus to the editor and leaves the cursor just after the name it inserted,
so you can keep typing without reaching for the mouse.

Drag selected rows onto a [harness](/user-documentation/advanced-agents/harness) tab's terminal to
type their paths into the harness. They arrive as if you had typed them, with nothing submitted, and separated by single spaces. A file inside that harness's workspace clone reads as `$workspace/salih/src/index.ts`. Any other file is anchored to the tree's own root as the header shows it, followed by the file's path in the tree. A tree rooted at `$root` gives `$root/src/index.ts`. A tree rooted at `$root/workspace` gives `$root/workspace/other/b.ts` for a file outside the `salih` clone. A remote tree writes each path in host-qualified form. Focus moves to the terminal, so you can
carry on typing from the path you just dropped. The terminal doesn't highlight during the drag, and
a harness that is still provisioning its workspace isn't a target yet. With two harness tabs side by
side, the paths go to the one you released over.

## Creating files and directories

Click the header's **New file** button, or press `Cmd+N` (`Ctrl+N`) while the tree has keyboard focus, to open a fresh, unsaved editor tab named `untitled.md`. The target directory follows your current selection: a selected directory creates the file inside it, a selected file creates it in that file's directory, and no selection (or the `..` row) creates it at the tree root. If that directory already has an `untitled.md`, the next free name opens instead (`untitled-2.md`, and so on).

The new tab's name is highlighted in the editor's metadata row so you can type over it right away. Enter accepts the typed name (it becomes the filename, with no extension added) and updates both the tab and its metadata; Escape keeps the default name even if you had typed something, and either way focus returns to the buffer. You can still rename by editing the tab label instead — the typed text becomes the filename with no extension added. Saving writes to that name; if another new-file tab already saved to it first, your save silently falls back to the next free name instead of overwriting it.

Click the adjacent **New directory** button to create a folder using the same selection rules. It is named `untitled`, or the next available name (`untitled-2`, and so on) if that name already exists. When the new `untitled` directory appears, it's selected automatically and its name is ready to edit right away; if a naming collision gave it a different name instead, select and rename it yourself.

<img class="agent-float" src="/agents/ekrem-south-west.png" alt="" />

## Renaming a file or directory

Press `Cmd+R` (`Ctrl+R`) while a row other than `..` is selected to turn its name into an editable field, pre-filled with the current name. Edit it and press Enter to rename the file or directory on disk in place — an unchanged or empty name is a no-op that just closes the field. Escape, or clicking elsewhere, cancels without changing anything. If the new name collides with a sibling, including one the tree hasn't loaded, the same Overwrite/Cancel dialog used for drag-and-drop moves appears before anything is replaced. A rename doesn't join the undo/redo history described below.

A rename stays in the same directory. A name containing a path separator, such as `docs/notes.md`, is refused with `The name contains a path separator; enter a name without folders`. Use [drag-and-drop](#moving-files-by-drag-and-drop) or cut-and-paste to move an item into another directory.

If the filesystem refuses the rename, the item stays in place. The notifications feed reports it in the form `Could not rename 1 of 1 items: <name>. <reason>.`, naming the item and giving the cause.

If the renamed file is already open in an editor tab, that tab's name and path update automatically, with unsaved content and cursor position preserved. In a local tree, renaming or moving a directory does the same for every open editor on a file inside it: each editor follows to the new path with its unsaved content and state intact. Single moves, bulk moves, and cut-pastes follow the same rule for the files they move.

## Copying, cutting, and pasting

`Cmd+C` (`Ctrl+C`) copies the selected files and directories onto an app-wide clipboard. `Cmd+X` (`Ctrl+X`) cuts them instead, marking them to move rather than duplicate. `Cmd+V` (`Ctrl+V`) pastes into the directory your selection implies — a selected directory pastes inside it, a selected file pastes into its containing directory, and no selection (or the `..` row) pastes at the tree root.

The clipboard is shared across the whole app, so you can copy in one navigator and paste into any other path **on the same host**. A paste onto a different host is refused in the notifications feed, moves nothing, and leaves the clipboard marks in place. Copying with nothing selected leaves the clipboard untouched, and pasting an empty clipboard does nothing.

Copying also puts the paths on your **system clipboard** as text, so you can switch to an [editor tab](/user-documentation/tab-types/editor), a command bar, or any other field and paste them straight in with `Cmd+V` or the right-click **Paste**. The text is one path per line, relative to the tree's own root, or `devbox:/srv/project/src/index.ts` for a remote tree — unlike a drag onto an editor, which inserts file names only. Cutting doesn't do this — a cut is a pending move, so there's nothing useful to paste as text.

Rows on the clipboard are marked in every open navigator that shows them, until you paste, copy or cut something else, or press `Escape` to clear it. A cut shows its rows dimmed with a dashed outline; a copy shows its rows at full strength with a dashed outline, since the originals aren't going anywhere. Pasting a cut selection empties the clipboard, so pasting again does nothing; pasting a copy leaves the clipboard as-is, so you can paste the same selection again elsewhere.

Pasting a copy back into its own directory duplicates it, using the same `-2` naming as elsewhere in the app (`report.md` → `report-2.md`). Pasting a cut back into its own directory does nothing. Any other name collision opens the same Overwrite/Cancel, or Overwrite all/Skip conflicts/Cancel, dialog a drag-and-drop move uses. A paste whose source is gone, or whose destination is inside what you're copying, is reported through the notifications feed like any other failed operation.

When a copy overwrites an existing destination, Janissary prepares the replacement copy before it moves the existing destination aside. If copying or installing the replacement fails, it restores the previous destination. If restoring it also fails, the previous destination stays under a backup name, and the failure reason names that path.

A paste is one step on the tab's undo/redo stack: `Cmd+Z` reverses it and `Cmd+Shift+Z` re-applies it. Undoing a copy-paste deletes what it created; undoing a cut-paste moves the items back to where they came from. Undoing or redoing several steps at once has its own conflict check, and its dialog is worded differently from a move's: where a move names the folder it is colliding in, a grouped undo or redo reads `Some items already exist in their destinations.`

Copy and Paste are also available from a row's context menu, along with **Duplicate**, which makes
that in-place copy in one step: right-click a file or directory, choose Duplicate, and the copy
appears beside it under the next free `-2` name — a directory brings everything inside it. Duplicate
never asks and never overwrites, undoes with `Cmd+Z` like any other paste, and leaves whatever is on
your clipboard alone. Cut remains keyboard-only; dragging is the mouse route for moving files and
directories.

The context menu also offers **Copy file path**, for when you want where a file lives rather than
the file itself. It puts the absolute path on your system clipboard — every selected row, one per
line, if you right-clicked inside a multi-row selection, and just the clicked row otherwise — for a
remote tree written as `devbox:/srv/project/src/index.ts`. It leaves your clipboard marks alone: no
rows are armed for pasting, and a pending copy or cut survives it untouched. It isn't offered on the
`..` row.

## Keyboard

A focused tree captures these keys for itself (tab-switching and other `Ctrl`/`Cmd` chords still work):

| Key | Behavior |
|---|---|
| `↑` / `↓` | Move the selection |
| `Shift+↑` / `Shift+↓` | Extend the selection by one row (see "Selecting more than one row" above) |
| `→` | Expand a collapsed directory; from an expanded one, re-root the tree there; open a file |
| `←` | Collapse an expanded directory; otherwise jump to the parent |
| `Enter` / `Space` | Activate a file, toggle a directory, or (on `..`) go up — Markdown opens in the text editor, video in its in-app player, and audio in the playlist |
| `Shift+Enter` | Use the file's edit gesture, exactly as `Shift`+double-click does — Markdown opens its preview, while video and audio go to the configured external player |
| `Home` / `End` | First / last visible row |
| `PageUp` / `PageDown` | Move by a screenful |
| Type letters | Jump to the next row starting with what you typed |
| `Backspace` / `Delete` | Open a confirmation dialog to delete the selected file or directory |
| `Escape` | Clear the selection and the cursor, and disarm a pending copy or cut |
| `Cmd+Z` / `Ctrl+Z` | Undo the most recent move or paste made in this tab |
| `Cmd+Shift+Z` / `Ctrl+Shift+Z` | Redo the most recently undone move or paste |
| `Cmd+N` / `Ctrl+N` | Create a new file (see "Creating a new file" above) |
| `Cmd+R` / `Ctrl+R` | Rename the selected file or directory in place (see "Renaming a file or directory" above) |
| `Cmd+A` / `Ctrl+A` | Select the current row's siblings (see "Selecting more than one row" above) |
| `Cmd+C` / `Ctrl+C` | Copy the selection onto the clipboard |
| `Cmd+X` / `Ctrl+X` | Cut the selection onto the clipboard |
| `Cmd+V` / `Ctrl+V` | Paste the clipboard into the directory the selection implies |

Deleting uses the same selection normalization as moving. One item asks `Delete "<name>"?`.
Multiple items ask `Delete <count> items?`.

`Escape` only acts when the tree has something to clear. With nothing selected and nothing on the
clipboard it belongs to the window again, so it goes on resetting the transcript scroll the way it
does everywhere else. Clearing the clipboard through it clears the marks in every open navigator,
not only the one you pressed it in.
Both dialogs offer **Delete** and **Cancel**. A confirmed bulk delete continues after individual
failures, reported as one line in the notifications feed instead of a dialog:
`Could not delete <failed> of <total> items: <names>`, naming up to three failed items and
truncating the rest with `… and N more`. The line also gives the cause and what to try next.
Deletion is recursive for directories and cannot be undone.

Confirming a delete clears the selection, so no row is selected afterward. The tree stays scrolled
where it was, and the deleted rows just drop out of the list. Cancelling changes no selection. Right-clicking a row does not select it, so cancelling a delete you opened from the row menu leaves the selection as it was before the right-click. The right-clicked row is selected afterward only if it was selected already. A delete you opened with `Backspace` or `Delete` already has its row selected, so cancelling leaves that row selected.

Undo and redo apply to moves and [copy-paste or cut-paste](#copying-cutting-and-pasting). Each tree keeps its own undo/redo history in memory for as long
as it stays open; closing it clears that history. One bulk move is one history step. Undo reverses
its successful moves in reverse order, and redo reapplies them in forward order. A new move clears
the redo stack. Grouped undo and redo use **Overwrite all**, **Skip conflicts**, and **Cancel** if
destinations now contain conflicts. Failed and skipped items stay available for a later retry.

Undoing a copy first checks that each copied item still has the identity and contents recorded when it was copied. If it changed, the usual conflict dialog opens instead of deleting the newer item: **Skip conflicts** keeps it, and **Overwrite** removes it anyway. A copy that is already gone is reported as a failed item. A grouped undo or redo advances the history stacks only while the step it replays is still the newest entry on the stack it came from. If another action changes that stack mid-replay, the files still move but neither stack changes, so a later undo or redo cannot apply to a mismatched step.

Like other view tabs, a file navigator is a live view — closed with its × button or `close`, and not restored. Closing a tree also stops every directory watch it had open, so a folder that keeps changing stops costing anything the moment you close it.

One thing a tree will not do is reach outside itself. Every path you supply to a file action or to a directory expansion has to land inside that tree's current root; one that points above it is ignored, so a move, rename, delete, or watch can never be aimed at something the tree isn't showing. Walking up to the parent is still available, and lands you in a tree rooted there.

Every change a tree makes is aimed at the tree you made it in. If that tree has closed by the time the request arrives, the change simply doesn't happen and nothing is reported — including when another navigator has since taken its place in the tab list, which never inherits what you asked the old one to do. If a file operation fails, its notification names the affected item, gives the filesystem reason, and suggests a recovery action. Bulk move and delete failures appear together in one notification; it names up to three failed items, then summarizes the rest as `… and N more`.

If a move, paste, undo, or redo gets no reply, there is no overwrite dialog or per-item report. The operation may still have completed before its reply was lost. Check your files before trying it again; Janissary does not retry it.

The command-line view clauses restore a **local** tree's view with `expand`, `collapse`, `cursor`, `anchor`, and `select`. Use paths relative to the tree root, quote paths with spaces, and expand a directory before selecting a row inside it. Clauses run in order: repeat `expand`, `collapse`, or `select` for multiple paths; `collapse .` closes every folder. Missing paths are ignored, and a collapse removes hidden rows from the selection. A collapse also moves a hidden cursor to its nearest visible ancestor and resets a hidden anchor to the current cursor. A command selection never moves keyboard focus. A tree waiting for its root gets no restore and does not retry when the root appears. A [profile](/user-documentation/automation/profiles) can run the same command to open a tree with its view in place. The undo/redo history is never restored. It stays in memory and dies with the tab. On an already-open tree, the command changes only the view parts named; a clause for a path that no longer exists is ignored. View clauses on remote trees are ignored.

`files print <tab>` prints a command in the issuing tab's transcript without opening or changing a tree. `<tab>` can be the tab's name or its display alias. It includes the root, dock side, non-default detail mode, expanded folders, cursor, anchor, and selected rows. A local root inside `.janissary` keeps that segment in its `$root` form. A printed path that contains whitespace or a quote is double-quoted, with each double quote escaped as `\"`. A printed path that ends in a backslash does not read back as the same path. A remote tree prints its owner, dock, detail mode, and root, but no view clauses. If the tree does not answer the selection request before its short timeout, the command still prints without selection clauses. The reply is omitted if the tree closes, is re-rooted, or is retargeted while the command waits. Reordering tabs while the command waits does not substitute another tree's selection. No tab with that name or alias reports `No tab named "<name>".` A tab that is not an open navigator reports `files: "<name>" is not a file navigator`; malformed input reports `Usage: files print <tab>.` or `files: unterminated quote`.

Remote file operations normally wait up to one minute for a reply. Git pull and commit, search, bulk moves, deletes and pastes, undo or redo, whole-file reads or writes, and text edits wait up to ten minutes. Reconnecting does not end the wait early. If the request times out, the notification or returned failure says `The remote machine did not answer in time.`; the operation may have completed even if its reply was lost, so Janissary does not retry it.
