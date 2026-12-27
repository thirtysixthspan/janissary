# File Navigator Tab

A **file navigator tab** shows a directory tree, opened with `files [path]`. It is a non-agent **view
tab**: a keyboard-navigable tree of files and directories shown in place of the usual transcript
and command bar, controlled by direct interaction (clicking, arrow keys) rather than a command
line. It behaves like a markdown tab (see Markdown Tab) — same lifecycle and tab-strip
treatment — differing only in what fills the body and how that body is navigated.

When the `files` command runs, a transcript entry for the command appears in the originating tab
before the file navigator tab opens and takes focus. The command text is recorded as the entry's input;
the output is empty since the file navigator tab is the side-effect.

If a `files` command is malformed, it produces one transcript entry containing the parser error and
does not open a tree. This includes malformed `files print` requests.

A file navigator tab is created like a shell tab (see Tabs) — placed contiguously within the active
tab's group, inheriting that group's number and bar color and taking a distinct dot color. Focus
moves to the new file navigator tab.

Unlike a shell tab, a file navigator tab has no shell, agent session, browser, transcript, or command
history, and no persisted agent state. It is a **live, in-memory view** — like markdown and image
tabs, it is not saved and is not restored.

### `files [path]`

`files` opens a tree rooted at the issuing tab's cwd; `files <path>` opens it rooted at `path`
instead (resolved against the issuing tab's cwd if relative). If the resolved target exists but is
not a directory, an error (`files: <path>: not a directory`) is appended to the issuing tab's
transcript and no tab is created.

If the resolved target does not exist yet, a file navigator tab still opens immediately, showing
"Looking for `<path>`…" in place of the (empty) tree while it waits. The tab polls until the
directory is created, then populates with its contents and starts watching it like any other file
tree tab — no error, and no need to re-run `files`. Closing the waiting tab stops the poll.

If a file navigator tab is already open on the same root, `files` **focuses that tab** instead of
opening a duplicate — there is one tree per root, the same way there is one Explorer per
workspace in a conventional editor.

From a remote shell or harness tab, bare `files` uses that tab's remote cwd when it is inside the
provisioned workspace, and the workspace root otherwise. While the remote workspace is still
provisioning, it reports `The remote workspace is not ready yet.` and opens no tree. If the
navigator cannot join the source connection, no new navigator remains open. A remote path
argument resolves relative to that remote cwd; `~` uses the remote user's home and `$root` uses the
remote workspace root. A resolved path outside the workspace is refused with
`"<path>" is outside the remote workspace <workspace>.` This containment rule also applies to
`files in <label> <path>` when `<label>` is remote. A path that follows a symlink outside the
workspace is refused as well.

The parent-directory row navigates a remote tree back toward the workspace root. Returning to the
workspace root is allowed; the parent row is hidden there so the tree cannot navigate above it.

### `files left`/`files right [path]`

A leading `left` or `right` keyword docks the tree into that sidebar instead of the central tab
strip — see `sidebars.md` for sidebar mechanics. The bare side word may precede the other clauses,
such as `files left with size expand src`. Every clause is recognized at its clause position, and
the tree path remains last.

- **Bare `files [path]`** behaves exactly as above. If a tree on that root already exists and is
  currently docked, focusing it means **undocking it back to the center strip and making it
  active** — focusing a tree must make it visible somewhere the user is looking.
- **`files left [path]` / `files right [path]`**: if a tree on that root already exists (docked
  anywhere, or sitting in the strip), it **moves** to the requested sidebar. Otherwise a new tree
  is created exactly as `files [path]` would, then immediately docked. Either way, if the target
  sidebar already holds a different tree, that tree is **displaced back to the center strip**
  (non-destructive — nothing is closed as a side effect of docking).

### `files in <label>`/`files on <side>`

`files in <label>` opens (or focuses/redocks) a tree rooted at the cwd of the tab named `<label>`
instead of the issuing tab's own cwd. If no tab has that label, an error (`No tab named
"<label>".`) is appended to the issuing tab's transcript and no tree is opened or moved.
The label may also follow a path: `files <path> in <label>` opens the path under that tab's cwd.
An unquoted label is one word; a label containing spaces or quotes may be written as a fully quoted
single- or double-quoted value. A backslash escapes the matching quote inside that value, and the
outer quotes are removed before the tab is looked up. This works in either clause position, as in
`files in "review team" src` and `files src in "review team"`.
A bare `in` with no following value at the start of a target is the path itself: `files in` opens a
directory named `in`, and `files left in` opens it in the left sidebar. After a path, `in` starts a
tab-label clause. A final bare token after that clause is its label even when the token is literally
`in`: `files src in in` opens `src` under the tab named `in`. If no token follows the clause, as in
`files src in`, the command reports `files: expected a tab label after "in"`.
When `<label>` names a remote shell or harness, the tree is rooted in that tab's workspace on the
remote host and uses that tab's existing ssh channel. There is no `files on <address>` form: a
remote tree can only be opened through a tab that already owns a workspace and connection there.

`files with <mode>` opens (or retargets) the tree showing a per-row detail beside each name, where
`<mode>` is `name`, `size`, `modified`, or `permissions` — see "Row detail modes" below. Like `in`
and `on`, it is an independent clause recognized only in that position, so a directory literally
named `with` is still reachable through a path form (`files ./with`), and the clauses may appear in
any order (`files in claude on left with size`). When the command lands on a tree that is already
open — focusing, redocking, or retargeting it rather than opening a second one — the clause still
applies, so re-running `files with modified` is a second way to switch an open tree's mode.

The `in`, `on`, and `with` clauses keep their existing value rules and can each appear once. The
view clauses `expand <path>`, `collapse <path>`, `cursor <path>`, `anchor <path>`, and `select
<path>` may be repeated and combined with them in any order. Keywords are bare words and
case-insensitive. A directory named `expand` at the end of the command is still a path; use
`files ./expand` when it is followed by other words that would make `expand` a clause. A keyword
with a path value reads one token. Quote a path containing spaces or quotes with single or double
quotes; a backslash escapes the matching quote inside the quoted token. An unterminated quote in a
view clause reports `files: unterminated quote` and opens or changes no tree. A trailing path loses
its outer quote marks only when one matching pair encloses the entire path; quote marks embedded in
otherwise bare or partly quoted path text remain verbatim. A multiword trailing path otherwise
keeps its existing verbatim form.

`files on left`/`files on right` is an explicit spelling of the same docking `files left`/`files
right` provides. The two clauses are independent and may be combined in either order — `files in
<label> on <side>` or `files on <side> in <label>` — to root the tree at another tab's cwd and dock
it in one command, e.g. `files in claude on left`. Like `left`/`right`, `in` and `on` are only
recognized as clause keywords when followed by values, so a directory literally named `in` or `on`
is still reachable through a path form (`files ./in` or `files ./on`). A valueless `in` at the start
of the target is itself a path, as described above.

The view clauses are also recognized after a leading bare `left` or `right`; for example,
`files left with size expand src` docks and expands `src`. An explicit `on <side>` after that bare
word is still parsed and sets the requested side. A quoted keyword is never treated as a clause.

The `help files` page lists the supported path, tab-target, sidebar-placement, and detail-mode forms
with examples.

### Opening from a tab's metadata row

Shell and harness tabs and harness tabs carry a folder-icon file-navigator button in their metadata row (see "Metadata
row" in `tabs.md`). Clicking it opens a file navigator rooted at that tab's own working directory.
Unlike the bare `files` command — which opens into the center tab strip — a navigator opened this
way, when none is open yet, opens **docked in the left sidebar** by default.

If a file navigator is already open somewhere, clicking the button does not open a second one:
instead it **retargets the existing navigator** — the most recently focused one if more than one is
open — to the clicked tab's working directory, replacing its root in place. The retargeted tab keeps
its identity, its position, and its dock placement (a docked navigator stays docked where it was);
its expanded directories, and its move undo/redo history, are cleared, since they no longer apply to
the new root. Either way — fresh open or retarget — focus stays on the tab whose button was clicked;
opening or retargeting the navigator does not steal focus.

On a remote tab the same button opens or retargets the navigator to that tab's remote workspace over
its existing ssh channel. That navigator is tied to the remote tab whose button was clicked and
closes when that tab closes. Retargeting it to a local root removes the tie; retargeting any
navigator to a remote root transfers the tie to that remote tab. A navigator opened from a local
tab keeps its independent lifetime. If the navigator is retargeted before the first remote
workspace is ready, that workspace's later readiness does not move the navigator back. If a fresh
navigator cannot join the remote connection, no navigator remains open.

The editor tab's metadata row carries its own folder icon button, but its route differs: it
reveals the edited file rather than the tab's working directory, expanding the directories above
it, selecting the file's row, and moving keyboard focus into the tree. It is the one metadata-row
route that moves focus and selects a file. For a local file it follows the same open-or-retarget
rule described above; for a remote cached file it reveals it in the source navigator without
retargeting anything. The root rule, the blocked states, and the timing of the selection are in
`editor-tab.md`.

### Remote trees

A tree rooted in a remote workspace has the same rows, detail modes, branch and git-status metadata,
git pull, commit to origin, search, watches, open/edit actions, creation, rename, delete, move,
clipboard actions, and undo/redo as a local tree. Every filesystem operation runs on the remote host and is contained
within the workspace provisioned for the channel. The header shows the host as ordinary text in the
same style as the root path and branch, ahead of them; hovering the host shows the full remote
destination. The workspace root reads as `$workspace/<name>`, and a path beneath it reads as
`$workspace/<name>/<rest>`, using the remote host's paths. The underlying root stays absolute for
filesystem operations. After the branch, a flags group shows the remote connection plug: connected
while the channel is live, reconnecting while it recovers, and provisioning until its workspace is
ready. A local tree has no connection plug.

A remote row's size, modified time, and permissions come only from the remote host. Until they
arrive the row shows no detail, rather than whatever the local machine happens to hold at the same
relative path, and a detail read that fails is asked for again on the next refresh.

Opening or editing a remote file reads it into the local remote-file cache and then uses the normal
opener for its type. Saving a cached editor file writes the content back over the channel, and the
local cached copy is updated only once the remote has accepted it. A failed write is reported in the
notifications feed, leaves the editor dirty, and leaves the cached copy as it was, so it never holds
content the remote did not receive. When the file changes on the remote host, the cached copy follows
it and an open editor reacts as it does to any external change (see [[editor-tab]]). A cached file
keeps its route back only while the navigator it
was opened from stays open on that remote root: once that navigator closes or is re-rooted, saving
the file is refused with a notification saying so, rather than being saved only locally, and the
file can be reopened from a remote navigator to save it again. Cached files are shared by navigators
that reach the same remote file within one SSH destination, workspace root, and canonical workspace
label. Different remote entries keep separate cached copies and write-back routes, even when they
share a host and absolute path; ending one entry removes only its own cache. `open external` is not
allowed for a remote row: choosing it is refused in the notifications feed because an external
application has no route to save its changes back.
Plugin-contributed selection actions are likewise not offered for remote rows.

Clipboard and tree-to-tree drag operations may cross navigator roots only when both roots are on
the same host. A cross-host drag has no drop target. A cross-host paste is refused in the
notifications feed without changing the filesystem or clearing the clipboard marks. Dragging a
remote row into a command bar, an editor, or a harness inserts `<host>:<absolute-remote-path>`;
local rows retain their relative-path behavior.

An agent's text edit or text write on a remote tree is bounded by the tree's own root, exactly as on
a local tree: a path that is absolute or climbs above that root is refused as outside the workspace
before anything is sent to the remote host, even when it would still land inside the remote workspace.

An action naming a path outside the workspace is refused on the remote host, and nothing it named
runs — including the parts of a multi-item action whose own paths were inside the tree. The refusal
reads exactly as it does on a local tree: the same message, attached to the same item, and for a
multi-item action a per-item report rather than a single failure for the whole action. Refusals a
remote tree cannot describe that way — reading a directory, a file, or row details, where there is
no per-item result to carry the message — are still reported, as an operation failure.

Remote trees are live views only. They are not restored by
a launch restore, and close if their channel drops. The connection-ended failure is
reported once through the notifications feed; a refused individual filesystem operation is reported
as an operation failure and does not close the channel.

### Tree contents

The tree shows, for the root and every directory the user has expanded:

- **Directories before files**, each group sorted alphabetically, case-insensitive.
- **Default excludes**: `.svn`, `.hg`, `.DS_Store`, `Thumbs.db` (VS Code's `files.exclude`
  defaults) are never shown. `.git` and every other dotfile (`.env`, `.gitignore`, …) are shown
  like any other entry — `.git` as an ordinary, expandable directory.
- **Symlinks** (to a file or a directory) render as a leaf file — never expandable.

A directory's children are read from disk only once it is **expanded** — an unopened directory
(e.g. `node_modules`) costs nothing until the user opens it.

**Branch metadata.** When the tree is rooted inside a git repository, the tab's header shows the
currently checked-out branch name next to the root path. A detached-HEAD checkout shows `HEAD`. A
tree rooted outside any git repository, or where the branch cannot be determined, shows only the
path with no branch text. The branch refreshes together with the tree itself (on open, on reroot,
and on every automatic or interactive refresh), never on a timer of its own, and is never recomputed
between refreshes. The same branch also governs syncing: a file activated from this tree is opened
through GitHub syncing (see [[editor-tab]]) only while the header's branch is the repository's
default branch, and as an ordinary editor tab for branch content otherwise. This applies only while
the tree is rooted at the project directory or inside it; a tree rooted above the project shows a
branch that need not belong to the project's own repository, so activations from it follow the
project directory's branch rather than the header's. Until the branch has
been loaded for the tree's current root — while the header still shows no branch text on a freshly
opened or freshly re-rooted tree — this tree governs nothing, and an activation from it follows the
project launch directory's own branch instead. Nothing about the header's rendering changes either
way.

**Git-status coloring.** When the tree is rooted inside a git repository, a file row's name renders
in a color reflecting its git status: **green** when the file has staged changes (added to the
index, including a file that is staged and then further edited), **red** when the file has an
unresolved merge conflict, and **yellow** for anything else git considers changed — an unstaged
working-tree modification or an untracked (new) file. A directory row renders in the color of the
highest-priority state found among the files beneath it, at any depth — a conflict outranks a
staged change, which outranks a plain change — even inside a collapsed subtree that has not been
expanded, so changes are visible without walking the whole tree. Coloring reflects the git
repository containing the tree's own root, regardless of where that root sits relative to any other
open file navigator or the app's own working directory — each navigator's colors always match `git
status` run at its own root. The coloring refreshes together with the tree itself (on open and on
every automatic or interactive refresh), never on a timer of its own, and is computed without
blocking the interface. A tree rooted in a directory that is not part of a git repository, or where
git status cannot be determined, shows no coloring and no error. The branch and status reads behind
the header branch text and the coloring have a 60-second deadline; a read that exceeds it counts as
undeterminable for that refresh, so the tree renders without branch text or coloring rather than
waiting on it indefinitely.

### Row detail modes

Each row can show one value to the right of its name, right-aligned so the values line up as a
column. Four modes cycle in this order:

- **`name`** — just the filename, left-aligned. This is the default for every newly opened tree.
- **`size`** — a compact human-readable size: `22b`, `24k`, `32M`, `5G`.
- **`modified`** — the last-modified time as `Jul 13 23:29`. The time is always shown and the year
  never is, so every value is the same width regardless of a file's age.
- **`permissions`** — the permission string, `drwxr-xr-x`. Owner and group are not shown.

A row that has no value for the current mode shows nothing at all — no dash and no placeholder.
That covers directory rows and the `..` row in `size` mode, and any row whose details cannot be
read, the same quiet degradation the tree applies when git status cannot be determined. A symlink
describes itself rather than what it points at, matching the way the tree already renders it as a
leaf file.

The values are always current for what is on screen. Any action that changes the tree — moving,
copying, pasting, renaming, deleting, creating a directory, and undoing or redoing any of those —
re-reads the detail of every visible row as part of the redraw it triggers, so a tree never shows
the size, timestamp, or permissions a file had before the change.

The mode belongs to one tree: switching it in one navigator leaves every other open navigator
alone. The filename always takes precedence over the value: when a row cannot fit both — a long
name, a squeezed sidebar — the name keeps its full width and the value gives way, shrinking and
then disappearing behind it rather than truncating the name. The mode itself is unchanged, so
widening the tree, or moving to a row with a shorter name, brings the value straight back.

### Watching

Every currently visible directory (the root, plus every expanded directory) is watched for
changes. When a watched directory's contents change — a file or directory appears, disappears, or
is renamed — the tree updates within about a second (changes are debounced so a burst of
filesystem activity, like a `git checkout`, coalesces into a single refresh). If an expanded
directory is deleted, it collapses automatically and its watcher stops; a tree with a broken
watcher (permission denied, exotic filesystem, file-descriptor limits) keeps working — it simply
stops refreshing automatically and can be refreshed manually by collapsing and re-expanding. A
watcher event invalidates reads already in flight for that directory, so an older listing or detail
result cannot restore stale rows after the refresh begins; results for unchanged directories remain
usable.

### Mouse interactions

| Interaction | Behavior |
|---|---|---|
| Click a row | Replace the selection with that row, make it the keyboard cursor and range anchor, and give the tree keyboard focus |
| Shift-click a row | Replace the selection with the visible range from the anchor to that row; `..` is omitted from ranges |
| Cmd-click / Ctrl-click a row | Add or remove that row, then make it the keyboard cursor and range anchor; a Ctrl+left-click never opens a context menu, even on macOS, where the system would otherwise treat it as a right-click |
| Double-click a file row | Select it and open it (with `open`) — for Markdown files, this opens the plain-text editor instead (with `edit`); the context menu's **Open with** offers the other routes |
| Double-click a directory row | Select it and toggle expand/collapse |
| Double-click the `..` row | Navigate the tree up one directory |
| Shift+double-click a file row | Select it and edit it (with `edit`) — the plain-text editor for most files, and the image editor for an image, since `edit` dispatches by file type (see [[open]]); for Markdown files this instead opens the rendered preview (with `open`), and for video files it hands the file to the configured external player (with `open external`), since a binary video has nothing to edit as text |
| Chevron (a caret icon, pointing right when collapsed and down when expanded) | Visual affordance only — the whole row is the click target |
| Double-clicking any row | Does not select the row's text |
| Header collapse-all button | Collapse every expanded directory back to just the root |
| Scroll wheel / trackpad | Scrolls the row list |
| Right-click a row | Open that row's context menu at the pointer, leaving the selection exactly as it was |
| Click-drag a row and release it over a directory row, or any file inside that directory | Moves the dragged file or directory into that directory on disk |

If moving the tree to its parent fails because that directory cannot be read, the tree stays at its current root and the notifications feed explains the failure.

Opening or editing a file from the tree resolves against the tree's own root — never the currently
focused tab's working directory, which may point elsewhere. The opened file's tab lands in the same
group as the tree tab. The activation is the navigator's own request, not a typed command: it
records no entry in any tab's transcript or command history, and a busy agent never queues or
interrupts it.

Every activation of a file row asks the opener registry what that file's open and edit should be,
whether it came from the mouse or the keyboard, so the two agree on every file type and a plugin
that claims a file type reaches its own presentation from either. The registry's answer is also
what a file type with no registered opener turns into a chooser.

If a file has no registered opener, double-clicking it presents a chooser with **Edit as text** and
**Open externally**. Selecting an option runs that action for the file; Escape closes the chooser.

**Open with** in a row's context menu forces that chooser open even for a file type that does have
a registered opener and would otherwise open straight away. For such a file the chooser lists three
options: the registered opener's own action first (**Open as markdown**, **Open as image**, and so
on, named after the opener), then **Edit as text** and **Open externally**. For a file no opener
claims, **Open with** shows the same two options double-clicking already offers.

### Row context menu

Right-clicking a row opens a menu at the pointer instead of the browser's own. The menu belongs to
the row that was clicked and most of its entries act on that row alone, whether or not it is part
of the current selection — right-clicking never changes what is selected, so an existing multi-row
highlight stays visible underneath the menu. A right-click opens it whether or not Ctrl is held, but
a Ctrl+left-click only changes the selection and shows no menu at all, neither this one nor the
browser's or the app's default menu. **Delete** is one exception: choosing it deletes the
whole current selection when the clicked row is part of it, and just the clicked row otherwise, so
right-clicking any row inside a multi-row highlight and deleting removes every highlighted row.
**Commit to origin** follows the same rule, so one commit carries every highlighted row.
Choosing **Edit as text** from that row's **Open with** chooser is another: it opens every selected
file when the clicked row belongs to the selection. The chooser's other options still act on the
clicked row alone.

The menu holds up to twelve entries in four groups, separated in this order: **Open**, **Edit**,
**Open with**, and **Serve this directory**; **Copy**, **Paste**, **Duplicate**, and **Copy file path**; **Rename**, **Delete**,
and **Commit to origin**; **New file** and **New folder**.
Open does what double-clicking the row does. Edit is offered only for a file and asks for that
file's edit outright, without the row's own gesture: ordinary files reach the plain-text editor
and images reach the image editor because editing dispatches by file type (see [[open]]). It is
the plain entry, so a Markdown row still reaches the editor and a video is not handed to a player.
Both **Open** and **Edit** open `.sqlite`, `.sqlite3`, and `.db` files in the SQL tab. **Open with** lists **Open as sql** first for those extensions.
When the clicked row is part of a multi-row selection containing only images, **Open** and **Edit**
each apply to every selected image in selection order instead; mixed selections keep the normal
right-clicked-row behavior.
**Serve this directory** appears only on directory rows other than `..`. It opens a web server tab for the clicked directory on an automatically assigned port, even when several rows are selected. See [[serve-web]] for serving limits and where the server runs.

Copy, Paste, Rename, Delete, New file, and New folder run the same flows their keyboard chords and
header buttons do, including every confirmation and name-conflict dialog. **Duplicate** copies the
right-clicked file or directory — a directory with everything inside it — into the directory it
already lives in, under the next free `-2` name, exactly as pasting a copy into its own source
directory does. It has no keyboard chord of its own and is the one entry with no dialog to raise:
it never prompts and never overwrites, since a name is always available. The copy it creates lands
on the tab's undo/redo stack like any other paste. Duplicate neither reads nor disturbs the
clipboard, so it is offered whether or not anything has been copied, and a pending copy or cut
survives it untouched. **Copy file path** is like Duplicate in that it neither reads nor disturbs
the clipboard: it writes the copy-paste buffer alone, placing the **absolute path(s)** of the
selected rows on the system clipboard as text — every selected row, one per line, when the
clicked row is part of a multi-row selection, and the clicked row alone otherwise — leaving the
file clipboard and the row marks exactly where they were. For a remote tree each path takes the
`<host>:<absolute-remote-path>` form. It is not offered on the `..` row, which names no path of
its own.

**Commit to origin** opens the commit-message field described below and, when it is confirmed,
builds and pushes one commit carrying the selected file or files. Unlike **Edit**, it is offered on
a directory row, where it commits everything beneath that directory; selecting a folder and a file
inside it commits the folder once rather than naming the file twice.

Pull, commit, and the **Nothing to commit** notice are always directed to the navigator tab that
requested them. If that navigator closes before its request is handled, the request has no effect.

Entries that do not apply are left out rather than shown greyed, so the menu's height varies with
context: **Paste** is absent when nothing has been copied or cut, **Edit** is absent for directories,
**Commit to origin** is absent wherever the header shows no branch text, and **Open**, **Edit**,
**Open with**, **Duplicate**, **Rename**, and **Commit to origin** are absent on the `..` row.
If the app-wide clipboard is armed or cleared while the menu is open, **Paste** appears or disappears immediately.

One further entry can appear between the Open and Copy groups. A plugin may contribute an action for a local selection containing only files of types it opens. **Add to playlist** queues multiple selected audio files in order (see [[audio-tab]]). **Open in SQL tab** opens the clicked SQLite file or all selected SQLite files when invoked on one of those rows. Mixed selections and selections containing a directory have no contributed entry.
The label comes from the plugin; the navigator itself knows nothing about what kind of files it is
looking at. Activating the entry re-resolves the selection against the tree's own root before the
plugin ever sees it, so the paths a plugin acts on are always inside the tree being browsed.
If another menu opens or the current menu closes before the plugin replies, that pending reply is
discarded and cannot add an entry to a later menu.

The `Enter` key and double-click gestures are unaffected: they keep opening the cursor row alone.

The menu is keyboard-navigable — `↑` and `↓` move the highlight and `Enter` activates the
highlighted entry. Escape, clicking outside it, or choosing an entry closes it, and closing returns
keyboard focus to the tree so the arrow keys move the cursor again immediately.

If the menu would run past the right or bottom edge of the window, it shifts back inside rather
than being clipped.

### Moving files by drag-and-drop

Pressing down on a selected row and dragging it onto a directory row — or onto any file row inside
that directory — then releasing, moves the selection into that directory. Dragging an unselected
row first replaces the selection with that row. While a drag is in progress, a small label showing
the lead row's name follows the mouse cursor. With multiple rows it reads `<name> +<additional count>`.
The directory currently targeted is highlighted on its own row, whether
the pointer is directly over that directory row or over one of the files inside it; empty space
shows no highlight, and releasing there does nothing. Dropping onto the dragged item itself, or
onto one of its own descendants (if it's a directory), is also blocked outright: no highlight is
shown, and releasing there does nothing. Releasing over a file at the root of the tree moves the
dragged item into the root itself — since the root has no row of its own, nothing highlights for
this target, but the move still happens.

Before a move, duplicate paths, `..`, and descendants of selected directories are removed from the
operation without changing the visible highlights. Items already in the destination are individual
no-ops; the other selected items still move. A destination at or inside any selected source
directory is blocked for the whole selection.

For one item, a name conflict offers **Overwrite** or **Cancel**. A conflict among rows already on
screen opens the dialog before anything is sent. Every other single-item move is checked against
disk by the server before anything moves, including a drop into a collapsed folder whose contents
the tree has not loaded. The server never replaces an existing entry unless the request came from
the dialog's **Overwrite**. When it finds one, it moves nothing and answers with the conflict, and
the same dialog opens. **Cancel** leaves both items where they were. This holds for remote trees as
well as local ones. A bulk move
preflights every destination before moving anything. If conflicts exist, one dialog says
`Some items already exist in "<folder>".` and offers **Overwrite all**, **Skip conflicts**, and
**Cancel**. Two selected sources with the same output name are left unmoved and reported as
failures. Other per-item failures do not stop the batch. Rather than a dialog, any failures are
reported as one line in the notifications feed: `Could not move <failed> of <total> items:
<names>`, naming the failing items in selection order and truncating past three names with
`… and N more`. The line then gives the filesystem cause and a recovery action. One cause shared
by every named item appears once after the names; different causes use `Reasons: <name>: <reason>
| <name>: <reason>` for the named items.

If the window loses focus while a drag is in progress — switching to another application or
virtual desktop with the mouse button still held — the drag is cancelled outright: the drag label
disappears and nothing is moved, the same as releasing over empty space.

Pressing Escape at any point during a drag also cancels it outright, with the same result: the
drag label disappears and nothing is moved.

Closing or unmounting the navigator while a drag is in progress cancels it the same way: the
window listeners the gesture held are released, so a later mouse release cannot act on the
navigator that has already gone, and nothing is moved or inserted.

### Dragging a row into the command bar

The same click-drag-release gesture used to move a file also has a second possible destination:
the command bar of whichever tab is active. Releasing there inserts every selected visible row's
file name at the current caret position, separated by single spaces and replacing any active text
selection, without moving anything on disk. The tree-relative path is not inserted — a path is
useful to a command that takes several trees at once, not one that names a file to act on; the
name is what the user was pointing at. A remote tree instead inserts each path as
`<host>:<absolute-remote-path>`, where a bare name would not resolve to the file.
While the drag is over the command
bar, it is highlighted the same way a valid directory drop target is; releasing over it never
triggers the file-move flow, and no move confirmation or conflict dialog can appear for it.

Both file and directory rows can be dropped this way. The name is inserted exactly as computed,
never wrapped in quotes, even when it contains spaces.

The command bar is only a valid drop target while it is actually visible for the active tab — it
is not present for a view tab (an image, a markdown preview, an editor, notifications, or the file
tree itself when that tree is the active, non-docked tab), for a harness tab — whose terminal takes
the drop directly instead — or while transcript search has replaced it. Dragging over where the
command bar would otherwise be in any of these cases has no effect: no highlight, no insertion. In practice, dropping a row onto a command bar
therefore only happens when the file navigator is docked into a sidebar while a different, plain tab or a shell tab is
active in the center — a docked tree's own active-tab command bar is never a target for itself.
A shell tab's command bar takes the drop into its own line, highlighted while the drag is over it,
whether the shell is in the center or docked beside the tree.

### Dragging a row into an editor tab

Releasing a selection over an open plain-text editor inserts every selected visible row's file
name at the editor's current cursor position, separated by newlines and recorded as one editor
undo step, without moving anything on disk. As with a command-bar drop, the file name is
inserted rather than the tree-relative path. Unlike dropping onto the command bar, the editor
body shows no highlight while a drag passes over it.

The drop moves keyboard focus to the editor, and leaves the cursor at the end of the path it
inserted — the end of the last one where several were dropped at once — so typing carries straight
on from there. Without that, focus would stay in the file tree the drag started in, where the next
letters typed select a row rather than entering text.

For a remote tree, each inserted editor name uses the same `<host>:<absolute-remote-path>` form
as a command-bar drop.

An editor tab is a valid drop target while it is visible, whether or not it holds focus. The drop
lands in the editor under the pointer and nowhere else: with two editors showing side by side in
split panes, releasing over the unfocused one inserts into that one and leaves the focused editor
untouched. Dragging over an editor tab that is not currently displayed has no effect.

### Dragging a row into a harness tab

Releasing a selection over a harness tab's terminal types every selected visible path into that
harness, exactly as if it had been typed there, without moving anything on disk. Nothing is
submitted: the paths arrive as text, and the harness sees them at whatever prompt it is showing.

A harness terminal is a command line, so the paths take the same form a command-bar drop uses
rather than the editor's — separated by single spaces. A local path is anchored with the same
shortcuts the metadata row uses: `$workspace/<clone-name>/…` when the file is inside that harness
tab's own workspace clone, and otherwise `$root/…` (or the `~` / absolute form where the tree's
root is not under `$root`). A path no longer depends on which tab is active or on the harness's
working directory. For a remote tree, a path is written as `<host>:<absolute-remote-path>`. Paths are
inserted exactly as computed, never quoted, even when one contains spaces. Newlines are never used
as a separator here, since each one would submit the path before it to the harness as a command.

Like the editor, and unlike the command bar, the terminal shows no highlight while a drag passes
over it. The drop moves keyboard focus to the terminal, so typing carries straight on from the
dropped path instead of returning to the file tree, where the next letters typed would select a row.

Every visible harness terminal is its own drop target, so with two harness tabs side by side in
split panes the paths reach the one actually released over — not whichever is the active tab. A
harness tab still provisioning its workspace has no terminal to type into yet and is not a target.

### Undoing and redoing a move

A focused file navigator tab captures `Cmd+Z` (`Ctrl+Z` on other platforms) to undo the most recent
move made in that tab, reversing it back to where the moved item came from; `Cmd+Shift+Z`
(`Ctrl+Shift+Z`) redoes, re-applying whatever undo just reversed. Each tab keeps its own stack of
past moves and a separate stack of undone moves, in memory only — both start empty when the tab
opens and are discarded when it closes; reopening a tree on the same root does not restore them.
The same holds for the tree's watchers, listings, stats and git results: they belong to the open
tab, so a tree opened later under a label a closed tree held starts with none of them.

One bulk move is one history step. Undo replays its successful pairs in reverse order and redo
replays them in forward order. Making a new forward move clears the redo stack. If there is
nothing to undo or redo, the corresponding chord does nothing.

For a single-item undo or redo, an occupied destination opens the ordinary **Overwrite** / **Cancel**
conflict dialog for that item. Cancelling leaves both history stacks and the filesystem unchanged;
overwriting retries the same undo or redo against the recorded source and destination.

Grouped undo and redo preflight every destination before moving anything. Conflicts offer
**Overwrite all**, **Skip conflicts**, and **Cancel** under the title
`Some items already exist in their destinations.` Successful pairs move to the opposite history
stack; failed and skipped pairs remain available for a later retry, and any failures are reported
as a notifications-feed line the same way a move or delete's failures are.

A replay advances the history stacks only while the step it is replaying is still the most recent
entry on the source stack. If another action changes that stack while the replay is running, the
files still move, but neither history stack is changed, so a later undo or redo cannot apply to a
mismatched step.

A user-initiated deletion is not covered by undo/redo — a file or directory removed with Backspace
or Delete cannot be restored this way. A paste is undoable, however, and undoing one may delete the
items it created — see Copying, cutting, and pasting below.

### Restoring a tree's view

The `files` command can restore a local tree's own view, unlike its undo/redo stacks, with ordered
clauses such as `files expand src cursor src/a.ts anchor src/a.ts select src/a.ts`. Clause paths are relative to
the tree root. Relative paths are normalized; `..` names the parent row, and an absolute, `~`, or
`$root` path is converted to a tree-relative path only if it lands inside the tree. The tree root
is accepted by `collapse` and names no row for the other view clauses. A path outside the tree or
one that no longer exists is dropped silently.

Each clause takes effect in written order. `expand` opens any directory that still exists, including
one hidden behind a collapsed ancestor; it appears open when its ancestors are expanded. `collapse`
closes that directory and every expanded directory beneath it; `.` collapses all folders. A collapse
of a folder that is not open does nothing. `cursor`, `anchor`, and `select` affect only a row visible
when that clause runs. Repeated cursor or anchor clauses use the last path that survives, and repeated
`select` clauses add visible rows. A later collapse drops hidden selected rows, moves a hidden cursor
to its nearest visible ancestor, and resets a hidden anchor to that cursor. If the command names a
cursor while hiding the current anchor, that hidden anchor resets to the command's cursor; a
still-visible current anchor is preserved. If the command names no cursor, the client resets a hidden
anchor to its current cursor.

On an already-open local tree, the command changes only the parts it names; a dropped path counts as
not given, so it does not clear an existing part. A command selection never moves keyboard focus.
A tree waiting for its root receives no restore and does not retry when the root
appears. View clauses on remote trees are parsed but ignored, including selection requests, because
the remote listings are asynchronous.

`files print <tab>` prints one command in the issuing tab's transcript without opening, focusing, or
changing a tree. It resolves the name or display alias of an open file navigator and prints its
root, dock, non-default detail mode, sorted expanded folders, cursor, anchor, and selected rows in
that order. A local root inside `.janissary` retains that path segment in its `$root` form. The
client selection is requested once; if no client replies before the timeout, the command is printed
without the selection clauses. The reply is tied to the navigator by its stable tab label, so a tab
reorder while waiting cannot substitute another tree's selection. A navigator remounted under the same label still answers: its predecessor's teardown does not remove the successor's published selection. Its root is captured when the
request starts; if the same navigator is re-rooted or retargeted before the reply arrives, the reply's
selection clauses are omitted. If the target tree closes before its selection arrives, its selection
clauses are also omitted. A remote tree prints its owner, dock, detail mode, and `$root` path, but no
view clauses. A path containing whitespace or a quote is
double-quoted, with each double
quote escaped as `\"`; because quoted tokens do not escape a final backslash, that path spelling
does not round-trip. The exact replies are `No tab named "<name>".`, `files: "<name>" is not a file
navigator`, `Usage: files print <tab>.`, and `files: unterminated quote`.

### `files` command completion

At a `files` clause position, Tab offers matching clause keywords before matching filesystem paths.
It completes `in` with open tab labels, `on` with `left`/`right`, `with` with the four detail modes,
and `print` with open file navigator labels. After `print`, it completes only those navigator labels.
After the target label is complete, or when another argument follows it, Tab leaves the input
unchanged and offers no candidates instead of falling back to filesystem paths.
After a view clause it completes paths relative to the tree root named by an earlier local
`in <label>`, or the issuing tab's cwd when there is no `in`. A fully quoted label is decoded before
the local root is looked up, so quoted labels with spaces or escaped quotes use the same root as an
unquoted label. A remote or unknown `in` target has no path completions. A completed path or label
that contains whitespace or a quote is quoted, and no completion is offered while a quote remains
open. Whitespace inside a quoted directory does not end the path token, so `files expand "my dir"/ne`
completes children under `my dir`; the inserted path remains quoted when needed. After a completed
quoted path and a space, ordinary clause suggestions are available again.

### Deleting a file or directory

Pressing Backspace or Delete normalizes the selection using the same rules as moving. One path
opens `Delete "<name>"?`; multiple paths open `Delete <count> items?`. Both dialogs offer
**Delete** and **Cancel**. A confirmed bulk delete continues after individual failures; rather than
a dialog, any failures are reported as one line in the notifications feed: `Could not delete
<failed> of <total> items: <names>`, naming the failing items in selection order and truncating
past three names with `… and N more`, followed by the shared or per-item cause and recovery action.
The tree already watches every visible directory, so the removed row disappears automatically once
the watcher picks up the change, the same as any other on-disk change made outside the app.
Acting on the dialog always returns keyboard focus to the tree. Confirming clears the cursor, the
anchor, and every selected row, the same empty state Escape leaves, so no surviving row is selected
once the deletion lands. The row list keeps its scroll position: the deleted rows drop out and
nothing scrolls to bring another row into view. Canceling leaves the file that was about to be
deleted as the active row.

### Renaming a file or directory

Pressing Cmd+R (Ctrl+R on other platforms) while a row is selected (any row other than `..`) turns
that row's name into an editable text field, pre-filled with the current name. Editing the name
and pressing Enter renames the file or directory on disk in place — only if the name actually
changed; an unchanged or empty/whitespace-only name is a silent no-op that just closes the field.
The rename stays within the same directory; typing a name with a path separator is not a way to
move the item elsewhere (drag-and-drop remains the only way to move an item into a different
directory). Escape, or the field losing focus, cancels and restores the original name with no
on-disk change. If the new name collides with a sibling already in the same directory, the same
Overwrite/Cancel confirmation dialog used for a drag-and-drop move appears. The host checks the
actual destination too, so a conflict the tree has not loaded also opens the dialog before anything
is replaced. Overwrite replaces the existing entry and completes the rename; Cancel returns to the
still-open edit field. This check runs on the remote host for remote trees as well. A rename is
not added to the tab's move undo/redo stack and cannot be reversed with Cmd+Z. If the filesystem
refuses the rename, the item stays in place and a `Could not rename 1 of 1 items: <name>. <reason>.`
line in the notifications feed gives the cause and recovery action.

If the renamed file is already open in an editor tab, that tab updates to the new name and path
automatically — its unsaved content, dirty state, cursor, and undo history are preserved exactly as
when the same file is renamed from the editor tab's own label (see `editor-tab.md`).

When a local navigator moves or renames a directory, every open editor for a file inside it follows
the new path, preserving the editor's unsaved content and state. Single moves, bulk moves, and cut-
pastes do the same for their moved files. A move or cut-paste that names a file still being written
by a live shell transcript is refused before any item in the operation moves.

After a successful rename, the renamed row replaces its old path in the cursor, anchor, and
selection while other selected rows remain selected. Keyboard focus returns to the tree.

### Copying, cutting, and pasting

`Ctrl+C` (`Cmd+C`) copies the current selection onto an app-wide clipboard; `Ctrl+X` (`Cmd+X`)
cuts it the same way, arming it to be moved rather than duplicated. `Ctrl+V` (`Cmd+V`) pastes into
the directory the keyboard cursor implies — the same rule New file and New directory use: a
selected directory row pastes inside it, a selected file row pastes into its containing directory,
and no selection (or the `..` row) pastes at the tree root. The clipboard is app-wide and lives on
the client, so a selection copied in one navigator pastes into any other, even one rooted at an
unrelated path. `Ctrl+C` with nothing selected leaves the clipboard untouched; `Ctrl+V` with an
empty clipboard is a silent no-op.

Rows on the clipboard are marked in every open navigator that shows them, until the paste lands, a
later `Ctrl+C`/`Ctrl+X` replaces the clipboard, or Escape disarms it. A cut renders its rows dimmed with a muted dashed
outline — they are about to leave. A copy renders its rows at full strength with an accent dashed
outline — the originals stay exactly where they are, so nothing about them is faded. Either mark
takes precedence over the cursor's own outline on the same row, and a row being dragged onto still
reads as the drop target. After a successful cut-paste the
clipboard empties, so a second `Ctrl+V` does nothing; a copy-paste leaves the clipboard as-is, so
the same selection can be pasted again elsewhere.

Pasting a copy into the source's own directory always duplicates it with the same `-2` naming used
elsewhere in the app (`report.md` → `report-2.md` → `report-3.md`); this never prompts and never
overwrites, since duplicating a file in place is the point of the gesture. Pasting a cut back into
its own directory is a silent no-op. Every other name collision — one item or several, within one
navigator or across two — raises the same Overwrite/Cancel or Overwrite all/Skip conflicts/Cancel
dialogs a drag-and-drop move already uses. A paste whose source has vanished, or whose destination
lies inside the very directory being copied, counts as a failure the same way a move or delete
failure does — reported through the notifications feed with its cause and recovery action, never a
dialog.

An overwrite copy is prepared before the existing destination is moved aside. If copying or
installing the replacement fails, the previous destination is restored. If restoration also fails,
the previous destination remains under a backup name, and the failure reason names that path.

A copy also places the same rows on the **system clipboard**, as text, so the selection can be
pasted straight into an editor tab, a command bar, or any other field that takes text — through that
surface's own `Cmd+V` or its right-click **Paste** (see [[context-menu]]). The text takes each path
relative to the tree's own root, one per line, and `<host>:<absolute-remote-path>` for a remote
tree. Cutting does not write text this way — a cut
is a pending move, and pasting it as text elsewhere would do nothing about that move. A copy with
nothing selected leaves the system clipboard untouched along with the file clipboard, and `Escape`
disarms only the file clipboard; whatever a copy last placed on the system clipboard stays there.

A clipboard remains app-wide across local and remote trees, but its contents may only be pasted on
the host they came from. A cross-host paste is refused with a notifications-feed reason, changes
nothing, and leaves the clipboard and its visible row marks armed.

A paste is one step on the tab's own undo/redo stack, so `Cmd+Z` reverses it and `Cmd+Shift+Z`
re-applies it. Before undo removes a copied item, it checks that the file or directory still has
the identity and contents recorded when the copy was made. If it changed, undo opens the usual
conflict dialog instead of deleting the newer item; **Skip conflicts** keeps it, while choosing
**Overwrite** explicitly allows undo to remove it. A missing copy is reported as a failed item.
Undoing a cut-paste moves items back to where they came from, even when that source lay in a
different navigator's tree entirely. Redo re-applies either.

Copy and Paste also appear in a row's context menu, alongside **Duplicate**, which performs this
in-place copy on the right-clicked row in one step without going through the clipboard at all. Cut
has no menu or mouse route — `Cmd+X` / `Ctrl+X` remains the only way to cut, since drag-and-drop
already moves files with the mouse.

### Keyboard interactions

A focused file navigator tab captures its own keys, following the ARIA treeview pattern (see
`keyboard-navigation.md`):

| Key | Behavior |
|---|---|
| `↑` / `↓` | Move the keyboard cursor to the previous / next visible row and collapse selection to it |
| `Shift+↑` / `Shift+↓` | Move the cursor one visible row and select every row between the anchor and it; at the first / last row, nothing changes |
| `→` | Collapsed directory: expand. Expanded directory: reroot. File: open, as `Enter` does. `..`: no-op |
| `←` | Expanded directory: collapse. Otherwise: move selection to the parent directory |
| `Enter` / `Space` | File: open (mirrors double-click, including its Markdown destination). Directory: toggle expand/collapse. `..`: navigate to parent directory |
| `Shift+Enter` | File: edit it (mirrors Shift+double-click, including its image, Markdown, and video destinations) |
| `Home` / `End` | Move the cursor to the first / last visible row and collapse selection to it |
| `Page Up` / `Page Down` | Move the cursor by one viewport of rows and collapse selection to it |
| `Backspace` / `Delete` | Delete the normalized selection after one confirmation |
| `Escape` | Clear the selection and the keyboard cursor, and disarm any pending copy or cut |
| Printable characters | Type-ahead: jump to a matching row and collapse selection to it |
| `Cmd+Z` / `Ctrl+Z` | Undo the most recent move made in this tab |
| `Cmd+Shift+Z` / `Ctrl+Shift+Z` | Redo the most recently undone move |
| `Cmd+N` / `Ctrl+N` | Create a new file (see "Creating a new file") |
| `Cmd+R` / `Ctrl+R` | Selected file or directory (not `..`): begin renaming it in place (see "Renaming a file or directory") |
| `Cmd+C` / `Ctrl+C` | Copy the normalized selection onto the clipboard |
| `Cmd+X` / `Ctrl+X` | Cut the normalized selection onto the clipboard |
| `Cmd+V` / `Ctrl+V` | Paste the clipboard into the directory the cursor implies |
| `Cmd+A` / `Ctrl+A` | Select every visible row sharing the cursor row's parent directory |

Chords carrying Ctrl or Cmd (tab switching, tab reordering, closing the tab, etc.) are not
captured by the tree and reach the normal window-level bindings instead, except for the
undo/redo chords, `Cmd+N`/`Ctrl+N`, `Cmd+R`/`Ctrl+R`, `Cmd+A`/`Ctrl+A`, and `Cmd+C`/`Cmd+X`/`Cmd+V`
(`Ctrl+C`/`Ctrl+X`/`Ctrl+V`) above, which the tree captures for itself — the same way an editor tab
captures its own `Cmd+Z`/`Cmd+Shift+Z` for text undo/redo.

Keyboard navigation, type-ahead, search reveal, and new-directory auto-selection collapse the
selection to their resulting cursor. Open, expand/collapse, reroot, New file, New directory, and
rename act only on the cursor.

`Shift+↑` and `Shift+↓` are the keyboard's route to a multi-row selection, building exactly the
range a Shift-click builds: the cursor moves one visible row and the selection becomes every row
between the fixed anchor and the new cursor, so reversing direction shrinks the range instead of
growing it, and `..` is omitted. From a cleared tree the anchor falls on the top row, so `Shift+↓`
selects the first two rows. At the first row `Shift+↑` does nothing and at the last row `Shift+↓`
does nothing — neither wraps, and neither clears what is already selected. `Shift` combined with
`Home`, `End`, `Page Up`, or `Page Down` still collapses the selection to the cursor.

`Cmd+A` / `Ctrl+A` selects the cursor row's siblings: every visible row sharing its parent
directory, leaving the cursor and anchor where they are. A sibling directory that happens to be
expanded contributes only its own row, not its contents. With no cursor, or with the cursor on the
`..` row, the chord selects nothing and clears nothing.

Escape clears cursor, anchor, and every selected row at once, the same empty state the tab starts
in — a cleared tree resumes navigating from the top row, exactly as one that has never been
touched: `↓` selects its second row, `↑` and `Home` its first. It also disarms the clipboard, so a
pending copy or cut is abandoned and its marks disappear; because the clipboard is app-wide, that
clears the marks in every open navigator, not only the one Escape was pressed in. The tree only
takes Escape when it has something to clear; with nothing selected and nothing on the clipboard the
key falls through to the window-level bindings untouched.

When rows disappear or become hidden, surviving visible selections remain. A missing cursor moves
to its nearest visible ancestor, or falls back near its former row index. A missing anchor resets
to that cursor. Changing the navigator root clears cursor, anchor, and selection, and so does
confirming a delete (see "Deleting a file or directory").

### Tab strip: name and close button

In the tab strip a file navigator tab reads exactly like an ordinary tab — same dot, group bar, active
highlight, and ordering — with three differences:

- **Placement.** A file navigator tab is placed at the beginning of its tab group (other tab types land
  at the end), so the tree sits left of the content it navigates.

- **Name.** The tab label is always `navigator` (for the first tree tab; subsequent ones are (the tree's root path is shown in the tab's own
  header using the standard metadata display, not in the strip). The path is abbreviated using the
  `$root` and `~` shortcuts. Per
  [[tab-label-no-markers]], no type or status marker is appended.
- **Close button.** A close control is shown right-aligned within the tab, identical to other
  view tabs (markdown, image, editor).

While a file navigator tab is **docked** into a sidebar (see `sidebars.md`), it leaves the tab strip
entirely — there is no duplicate representation of a docked tree in the strip.

### Header buttons

Every file navigator tab's own header carries a **Search files** button, **New file** and **New
directory** buttons, a **detail button**, and a **location button**. Search files opens the search pop-up — see
"Finding a file by name" below. New file opens a fresh, unsaved editor tab named `untitled.md`;
New directory creates a folder beside or inside the selected row — see the creating sections
below. The detail button cycles that tree through the four row detail modes — name → size →
modified → permissions → name — one step per click, with a tooltip naming what the next click will
show (`Show size`, `Show modified`, `Show permissions`, `Show name only`); it is present whether or
not the tree is docked. The location button cycles the tree through left sidebar → center tab strip → right sidebar → left
sidebar, one step per click, with a tooltip naming the destination. The header itself carries no
close button — while docked, the sidebar's own strip (see `sidebars.md`) shows the tab's name and
the close affordance, so a docked tree is closed from there (`close files` by label still works as
a fallback).

A remote tree's header begins with a host chip ahead of the root path and branch. It shows the saved
name the host was launched under when it was launched from a saved host, in place of the bare host,
and uses the full remote destination as its tooltip either way, matching the chip in the owning tab's
metadata row.

In the centre tab strip the header is a single line, with the root path and branch at the leading
edge and the buttons at the trailing edge. Docked into a sidebar it takes two lines instead: the
host chip, root path, and branch on the first, and the buttons alone on the second, still at the
trailing edge. Docking changes only how the header is laid out — the same buttons are offered
either way, apart from the split control a docked tree already withholds.

A header too narrow for its buttons never lets them run past its edge. In the centre strip, when
the buttons no longer fit beside a short stretch of the root path, they move below the path, as in
the docked layout. Wherever the buttons are still too wide for one line, they wrap onto as many
rows as they need, staying at the trailing edge.

When the tree is rooted inside a git repository whose `origin` remote points at GitHub, the header
also carries a **GitHub** button, shown before Search files. Clicking it opens that repository's
commits page for the currently checked-out branch (for example
`https://github.com/thirtysixthspan/janissary/commits/master/`) in an in-app page tab — the same
kind of tab the `open` command opens a URL into — not a native browser tab. The button is absent
when there is no `origin` remote, the remote isn't a `github.com` URL, or the current branch can't
be determined — the same quiet degradation as the branch text. It refreshes together with the
branch metadata above.

When the tree is rooted inside a git repository — the same condition under which the branch text is
shown — the header also carries a **Pull from origin** button, shown between the GitHub button and
Search files. Clicking it runs `git pull` at the tree's own root (on the remote host inside the
workspace, for a remote tree) and then refreshes the whole view: every visible directory is re-read
from disk, and the branch text and git-status coloring are recomputed, without waiting on the
directory watchers a git-driven replace may not deliver. A click while a pull is already running in
that tab does nothing rather than starting an overlapping pull, and reports nothing — and so does a
click while a commit is running in that tab, since a pull and a commit collide on the same git
lockfiles a second pull would.

The refreshed tree is the tree the pull left behind: every file the pull added appears and every
file it removed is gone, at the root and at every level inside a directory the user had expanded.
The refresh replaces the rows; it never rearranges them. Directories that were expanded stay
expanded, and one is only ever closed by the refresh when the directory it lived in no longer
lists it. A remote tree, whose rows arrive a moment after the pull rather than with it, is held to
the same two rules — what it fills back in is what the pull brought down, never a listing that was
read before the pull landed.

Every pull that runs reports its outcome as exactly one line in the notifications feed. A pull that
succeeds reads `Pulled from origin: <git summary>`, carrying git's own account of what it did —
`Already up to date.` when there was nothing to take, otherwise the count of what changed. When git
reports no summary at all the line is `Pulled from origin`. A pull that fails leaves the tree exactly
as it was and reads `Could not pull: <git error>`, carrying the first line of git's own error. When
git's error runs past one line — everything the git process wrote, hook output included — the whole
of it is kept in a file the line links, which opens in an editor tab, so the feed never shows more
than the one line. The outcome is reported whether the tree that started the pull is still open or
still rooted where it was. Each Git process started by a pull or commit, including staging and
rollback commands, has a ten-minute deadline and never waits for terminal input. A timeout follows
the same failure and rollback path as any other Git error.

The button also says what is happening on its own face, in the same vocabulary an editor tab's sync
icon uses (see [[editor-tab]]): its icon spins while the pull runs, turns the success color when the
pull succeeds, and turns the error color when it fails. Its tooltip names the same three states, and
the failure tooltip points at the notifications tab for git's own error. A settled state holds
briefly and then the button returns to its ordinary resting appearance — the notifications line is
the durable record, not the button. The button stays clickable throughout; a click while it is
spinning is coalesced away like any other.

The button is absent wherever the header shows no branch text —
outside a git repository, or while a waiting tree has no metadata yet — the same quiet degradation
as the branch text.

### Committing to origin

Under the same condition that shows the branch text, the header also carries a **Commit changes to
origin** button, shown immediately after the Pull from origin button, so the pair reads down-then-up.
It is the pull button flipped: where the pull takes what `origin` has, this sends what the tree has.
Clicking it commits and pushes every change in the tree's repository. The row context menu's **Commit
to origin** entry does the same for the selected file or files instead.

Both ask for a commit message first — except that the header button on a tree with no changes at
all asks for none: a click there opens no field, runs no commit, and reports `Nothing to commit`
in the notifications feed instead, since the changed count it already displays is exactly the
set the whole-tree commit would carry. A single-line field, docked to the bottom of the tree in the same
shape as the **Open with** picker, opens already filled in with a generated default. Its title bar
reads `Commit message` when exactly one file is involved, and `Commit message (N files)` naming the
count otherwise. For the row menu's named selection, the
pre-filled message is the file's own name when one file is involved (`sync: notes.md`), and a count
when several are (`sync: 3 files`). The header button's default is named after every change under the
tree's root, not only the rows the tree currently happens to be showing, and it counts rather than
names even a single change (`sync: 1 file`), since it commits everything under the root regardless of
what is expanded — its title bar counts the same way. `Enter` commits
and pushes what is in the field, and `Escape`
cancels with nothing written; an empty or whitespace-only message cancels in the same silent way an
emptied rename does. Those two keys are the only things that close it. Unlike the search pop-up and
the rename field, clicking away does not dismiss it — the field keeps its text and stays open,
because what it holds is a sentence the user composed rather than something reconstructible from
what is on screen. Closing it returns keyboard focus to the tree, and the keys typed into it never
reach the tree's own cursor.

Choosing `Commit to origin` while the field is already open re-targets it rather than being refused:
the field comes back pre-filled with the new target's default, and it comes back as a fresh field,
so a message typed over the previous target's default is gone — the re-target was the user's
deliberate choice of a different commit, and a stale default naming one file over a whole-tree
commit is the worse thing to lose. Opening the search pop-up closes the commit-message field rather
than drawing the two single-input cards on top of each other.

What runs is: stage what the action names — the selected files and directories, or everything under
the tree's root for the header button — commit with the given message, rebase onto whatever `origin`
has moved to in the meantime, and push. A tree rooted at a subdirectory of a repository commits only
what that tree shows; changes elsewhere in the repository are left alone. Someone else having pushed
first is absorbed by the rebase and is not an error. A rebase that hits a conflict is abandoned, the
branch is left exactly where it was, and the failure is reported; resolving that conflict is done in
an editor or a terminal.

Anything still uncommitted once the commit lands — a file the action was never asked to touch, dirty
or brand new — is set aside before the rebase runs, and put back once the rebase settles, whether it
lands or is abandoned, so the rebase never has to reconcile incoming history against content that
has nothing to do with the commit just made. A tree with nothing left over runs no such step at all.

The push goes to the current branch's own name on `origin`, never to any other branch, even when its
configured upstream has a different name. That upstream remains the source for the rebase. When the
current branch does not yet exist on `origin`, the push creates it there instead of failing, and no
rebase runs first, since there is nothing yet on `origin` for this branch to rebase against.

A commit that fails before it produces a commit object does not leave what it staged sitting in the
user's repository: if nothing was staged before the action ran, the staging it added is undone, and
the failure is reported as usual. If the index already held changes of the user's own before the
action touched it, nothing is undone — unwinding it would destroy that prior staging instead of
protecting it — and the failure names that the staging was left in place. Once the commit itself has
landed, nothing is undone if the rebase or the push that follows fails; a real commit exists by then,
and it is left exactly as it landed.

Every commit that runs reports its outcome as exactly one line in the notifications feed. One that
lands reads `Committed to origin: <git summary>`, carrying git's own account of what it did, or
`Committed to origin` when git reported no summary. One that fails reads `Could not commit: <git
error>`, carrying the first line of git's own error; a longer error — a rejected push with its
pre-push hook's output, say — is kept whole in a file the line links, the same way a failed pull's
is. When a commit runs and finds nothing to commit — a selection
whose files are all unchanged — the line reads `Nothing to commit`, since the user armed the action
and is owed an answer about why nothing happened. The header button on a clean tree reports the
same line without running any commit at all. The outcome is reported whether or not the tree
that started the commit is still open or still rooted where it was. After a commit lands, the tree's
git-status coloring is recomputed, so rows that were marked changed stop being marked.

The button says what is happening on its own face in the same three-state vocabulary the pull button
uses: its icon spins while the commit runs, turns the success color when it lands, and turns the
error color when it fails, with tooltips naming the same three states and the failure tooltip
pointing at the notifications tab. A settled state holds briefly and then the button returns to rest.
Nothing to commit returns it to rest directly rather than showing failure, since nothing failed. A
click while a commit is already running in that tab does nothing rather than starting an overlapping
one, and reports nothing — and so does a click while a pull is running in that tab, since a commit and
a pull collide on the same git lockfiles a second commit would. The button stays clickable throughout.

The button is absent wherever the header shows no branch text, exactly as the pull button is. Its
tooltip names the branch the push will go to — the tree's checked-out branch, which is also where
the push lands on `origin` (see its own paragraph below) — as `Commit changes to origin (branch
<name>)`, with the committing/committed/failed state appended after it.

### Finding a file by name

Clicking the header's **magnifying-glass** button opens a small search pop-up with a single text
input. As the user types part of a filename, the input shows an inline ghost completion of the
single best-matching file when its name starts with what's typed, and a line below the input shows
that match's full path relative to the tree root, prefixed with `> ` (for example, `> src/tasks.md`).
Matching is a case-insensitive substring on the
filename only (not the full path), with a filename-prefix match ranked ahead of any other substring
match; ties are broken by the shortest path. The searchable set is every file under the tree's root
that is not excluded by `.gitignore` (or, outside a git repository, the same default excludes the
tree itself applies) — matching how a conventional editor's "Go to File" behaves. There is no
results list; only the single top match drives the ghost text and the path line.

An empty query shows neither ghost text nor a path line. A query with no matches shows
`(no matching files)` in place of the path line, with no ghost text, and `Enter` does nothing.
While the candidate list is still loading, the path line reads `Searching…`.

Pressing `Tab` accepts the ghost completion into the input without closing the pop-up. Pressing
`Enter` acts on the current top match: it closes the pop-up, expands every ancestor directory of
the match in the tree, selects that file's row, and scrolls it into view. Pressing `Escape`, or
clicking outside the pop-up, closes it with no change to the tree and returns focus to the tree.

### Creating a new file

Clicking the header's **New file** button, or pressing `Cmd+N` (`Ctrl+N`) while the navigator has
keyboard focus, opens a fresh, unsaved editor tab named `untitled.md`. The target directory comes
from the tree's current keyboard-cursor selection: a selected directory row creates the file
inside that directory; a selected file row creates it in that file's containing directory; no
selection (or the `..` row) creates it at the tree root. If the target directory already contains
a file named `untitled.md` on disk, the next free name is opened instead (`untitled-2.md`,
`untitled-3.md`, …), so New file always opens a fresh, uncreated file rather than reopening an
existing one.

The target is resolved against the navigator's own tree root, not against the working directory of
whichever tab happens to be active. A navigator rooted at one project therefore creates the file in
that project even while a workspaced tab, whose shell runs inside a separate clone, holds focus.

The user names the file by editing the new editor tab's label — the typed text becomes the
filename literally, with no extension appended (see Editor Tab → "New files"). The new tab opens
its name pre-selected with keyboard focus in the editor's metadata row, immediately after the
default `untitled.md` (or the next free name), so the name can be typed over right away without a
separate select-then-rename step. Enter accepts the typed name and updates both the tab label and
the metadata row; Escape keeps the default name even if characters had been typed, and either way
keyboard focus returns to the top of the editor buffer. On save, if the
directory already contains a file with that name because the tab was never renamed and another
new-file tab already saved to it first, the save silently writes to the next free name
(`untitled-2.md`, `untitled-3.md`, …) instead of overwriting anything, so several new-file tabs can
be created and saved side by side without colliding.

### Creating a new directory

Clicking the header's **New directory** button creates a directory named `untitled`. It uses the
same target rule as New file: a selected directory row creates inside that directory, a selected
file row creates in its containing directory, and no selection (or the `..` row) creates at the
tree root. If `untitled` already exists at the target, the new directory uses the next free name
(`untitled-2`, `untitled-3`, …). The tree refreshes to show the created directory. New directory
has no keyboard shortcut. Like New file, it resolves its target against the navigator's own tree
root rather than the active tab's working directory.

When the new directory (named exactly `untitled`, with no collision) appears in the tree, it is
selected automatically and its rename field opens immediately, pre-filled with `untitled`, so the
name can be typed over right away without a separate select-then-rename step (see "Renaming a file
or directory"). If a collision meant the directory was created under a different name
(`untitled-2`, …), it is not auto-selected or auto-renamed — the user selects and renames it like
any other row. The existing `untitled` directory that caused the collision is left alone too: it
is not selected and its rename field does not open.

This same dock/location-cycle mechanism is shared with the notifications tab (see
`notifications.md`), which is the other dockable tab kind. The two can share one sidebar side at
the same time, switching between them via the sidebar's own tab-switcher (see `sidebars.md`'s
"Sharing a sidebar"); a second file navigator tab docking into the same side still displaces the first.

### Closing

Explicit paths supplied to scalar file actions and directory expansion are contained within the
navigator's current root. An escaping path is ignored, so file moves, renames, deletes, and
watchers cannot operate outside that root. The parent-navigation action remains available when it
does not supply an explicit path.

Every request that changes files — a delete, move, paste, rename, undo, redo, the overwrite or skip
retry after a conflict, or a new file or folder — is addressed to the navigator it was made in. If that navigator
has closed by the time the request reaches the server, nothing happens and nothing is reported,
even if another navigator now sits where it used to be in the tab list. Closing another tab while
such a request is in flight never redirects it onto a different tree.

Closing a file navigator tab (via its close button, the `close` command, or app shutdown) stops every
watcher it opened. Because a file navigator tab owns no shell, agent session, browser, or workspace,
the rest of ordinary tab teardown simply does nothing for it. Closing the last remaining tab quits
the app, exactly as the `close` command does elsewhere (see `tabs.md`).

A remote navigator additionally releases its reference to the shared ssh channel. Its local file
cache is removed when that channel's last user closes. A navigator opened from a remote tab's metadata button closes when that owning tab
closes; one opened locally remains independent. A dropped remote channel closes all navigators
using it.

### Reordering and grouping

A file navigator tab is an ordinary member of the tab strip: it belongs to a group, stays contiguous
within it (see Tabs → Tab grouping), and can be reordered within its group like any other tab.
This applies while it sits in the strip; a docked tree keeps its group membership latent and
returns to its position on undock.
