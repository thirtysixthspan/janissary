# Diff Tab

The diff tab answers the question a shell cannot: not *what does `git diff` print*, but *what changed in
this workspace, and where*. By default it shows every change the working tree holds against `HEAD` — staged and
unstaged together, untracked files included — and a header button switches it to only the staged changes or only the
most recent commit's. It renders them the way GitHub renders the files-changed view of a pull
request: one entry per changed file, its add and delete counts on the entry's header, and beneath it the
changed hunks with added lines green and removed lines red. Clicking a file's name opens that file in an
editor tab; double-clicking an added or context line opens the file at that line. Removed lines are
inert for opening files because their positions no longer exist in the file. The code is read-only: nothing in the tab stages,
discards, or commits, and nothing writes to the repository's index.

Before it, the only way to inspect changes was to type `git diff` into a shell tab and read the
unified-diff text it printed, where no line was clickable and reaching the line a hunk concerned meant
re-finding it by hand in the editor.

### Opening the tab

There are two kinds of diff tab. **The project-root diff** is one tab: `diff` opens it or focuses it, `diff <path>`
opens it scoped to that path's changes, and a bare `diff` scopes it to the project's launch directory. It is titled
**diff**, and a route for another root re-scopes the open tab in place rather than opening a second one. A path that is
not a directory inside the project is refused before the tab opens, as is a path argument combined with the clause
below, which would have two answers for which directory it means.

**A workspace diff** is one tab per workspace, named after the tab whose workspace it is. Three routes open one: the
**Show diff in the workspace** button in the metadata row of a shell or harness tab that has a workspace, the same
button in the action group of every **sessions** tab row for a live channel, and `diff on <tab name>`
typed in any tab. The name matches an open shell or harness tab by label or display alias, ignoring case. A tab with no
workspace, and a name no open tab holds, are refused with
`Cannot diff on <name>: no open shell or harness tab named "<name>" has a workspace.` A name whose workspace has not
landed yet — the clone is still running, or the far side has not answered — is refused instead with
`Cannot diff on <name>: the workspace of "<name>" is still being prepared.` Both buttons stay inert while the
workspace is still landing. Placeholder delimiters in these refusals are shown literally in the transcript. Combining
a path and the `on` clause is refused with `Usage: diff [path] [on <tab name>]`, whose placeholder delimiters are
also shown literally. A workspace diff is titled **diff: <workspace label>**, and two tabs sharing one clone — the
metadata row's ➕ opens a sibling shell in the same one — share one diff tab, because they are looking at the same
changes.

Every route acts for the tab it came from. Closing the tab that first ran `diff` doesn't stop `diff` or either button
from opening or focusing a diff tab from any other tab.

The header names the directory being diffed in the application's own abbreviated form — `$root` for the
launch directory, `$workspace/<name>` for a workspace clone, `$git-sync` for the shared git-sync worktree, `~` for a
path under home. Workspace metadata is
aligned on the left in host, path, branch order, matching the file navigator's metadata row. A workspace on another
host shows its host first; a workspace with a checked-out branch shows that branch last.

### A workspace on another host

A remote workspace's changes are read on the far side and carried back over the channel the tab already holds, so the
tab shows the same change set a local one does. Holding one open keeps that session alive the way a remote file
navigator does: the diff tab joins the channel and releases it when it closes. A row's name opens the file, a
double-click on an added or context line opens it at that line, a binary entry opens its media tab, and the
arrows-up-down control expands a text file — all of them fetched over the diff tab's own channel and materialized
through the same cache a remote file navigator's rows open through, so a save from that editor writes back to the
workspace for as long as the tab holds the channel.

Closing a remote workspace diff releases its channel, so opening that workspace's diff again joins the channel
afresh rather than reviving the closed tab.

A workspace diff whose workspace is gone closes itself: the clone was deleted locally, or the remote session ended,
and there is nothing left to read. The project-root diff says a non-repository directory is not one instead, because
that is an answer rather than a loss.

### What the tab shows

One entry per changed file, in file path order, each entry's header carrying the file's project-relative
path, its add and delete counts, and — for a renamed file — its old path and its new one. The header
names what happened to the file — **added**, **modified**, **deleted**, **renamed**, **binary**, or a
mode-only change — as a word beside the counts, with the color behind the word as the second cue. A
file is **added** when it did not exist before and **modified** when the change only added or removed
lines, because an append reads as additions with no deletions and the two are not to be told apart by
counting. Consecutive
entries are set off from each other by a rule and a little space, so a change set of many files reads as
separate sections. A file whose only change is its mode is an entry with no hunks. A deleted file's
header is inert, because there is no file to open, and so are its hunks. A binary file is one entry
naming it as such with no hunks, and its header opens the media tab the file's extension already opens —
the image, video, audio, or PDF tab — rather than an editor tab. A file's header scrolls with its own
content: it sits at the top of its entry and goes by with the hunks beneath it rather than staying
pinned while the list moves.

Every hunk is expanded and introduced by the range it occupies, `@@ -start,length +start,length @@`,
so the reader sees where the change begins and ends on each side and that the lines between two hunks
were skipped rather than removed. Every file entry's header carries a **Font Awesome arrows-up-down
button** that cycles the entry through closed, compact diff, and expanded full-file views. Whole-file
changes start closed without a reason message. A double-click on the header toggles between the closed
state and the current visible view. Each hunk line carries its file's number on both
sides: two narrow right-aligned gutters in the unified layout, the original number blank on an added
line and the new number blank on a removed one, and in the split layout the original number in the left
column with the modified one in the right. In unified layout, a line longer than the body's width wraps at word boundaries onto as many rows as it needs, so the whole line reads without a horizontal scrollbar and a wrapped line's number stays beside its first row. Split layout wraps text within each column and preserves readable column widths through horizontal scrolling in narrow panes.

Every added line carries a **+** beside its number and every removed line a **−**, and the number itself
takes the row's own color — a saturated green on an addition, a darker red on a removal — so a change
reads by its sign with the color as the secondary cue and a surviving line is the row without either.

Removed text is not crossed out in either layout. The red background, minus sign, gutter color, syntax colors, and changed-character marks remain visible, while removed lines remain inert.

Unified layout displays each unchanged line once. Within a replacement, the complete block of removed lines appears immediately before the complete block of added lines. A file's gutters keep a consistent width across all its visible original and modified line numbers, so crossing a digit boundary does not shift the markers or code. Indentation, whitespace-only lines, and empty source lines are preserved exactly.

Where a line was replaced rather than added or removed whole, the characters that changed carry a
stronger tint of the row's own color — the numerals in `timeout = 30` against `timeout = 60`, or a
parameter name after an unchanged declaration prefix — so the edit reads at a glance in both layouts.
The lines need a long contiguous run of unchanged text for character-level marks; unrelated long
replacements, such as prose replaced by a short sentence, keep only their added and removed line
colors. A line too long to align within the responsiveness limit also carries no character marks.

An entry whose change left nothing of the old content — a file added, a file deleted, or a file rewritten
line for line — opens **collapsed**, showing only its header. The view-cycle button reveals its changed
lines, and a **double-click on the header** also toggles those lines. A click on the file's name still
opens the file, expanded or not. The keyboard walk counts such
an entry's hunks wherever they happen to be shown, so **Return** opens the file at the walked hunk's
first changed line either way.

An entry whose change holds **more than 400 added and removed lines combined** also opens collapsed
without a line-count message; the view-cycle button or a double-click expands it. The cap is on the
change, not the file: a large file with one changed line shows that line in full.

The tab recomputes on its own every second, so the change set stays live while files are edited around
it. Each read is bounded to 30 seconds. If a read reaches that limit, the tab shows the failure reason
and a later recompute can refresh it. Changing the directory or closing the tab cancels an obsolete
read without letting its result replace the current view. Re-running the command recomputes as well.
A whitespace-only edit appears as a change, including when it is the repository's only change.
A recompute leaves the tab showing what it already shows until its result lands, so the refresh never
blanks the body: on an empty change set **No changes** stays put rather than vanishing with each
redraw. Re-scoping the tab to another directory and switching its change source are the cases that
clear the body first, because what it held belongs to the directory or source it left.

### Change source

The header's action group carries a **change source** button beside the layout control. Each click moves the tab to
the next of three sources, in this order, and back to the first:

- **All changes** — the working tree against `HEAD`: staged and unstaged changes and untracked files. Every tab opens
  here.
- **Staged changes** — what the index holds against `HEAD`, leaving unstaged edits and untracked files out. Before
  the first commit, every staged file reads as added.
- **Last commit** — the most recent commit against its first parent. The first commit reads as every file it added;
  a repository with no commits shows **No changes**.

The button's icon names the source shown now — a layer stack for all changes, a checklist for staged changes, and a
commit for the last commit — and its tooltip names both the current source and the one a click switches to, for example
`Showing all changes. Switch to staged changes`. Switching clears the body until the new source's change set lands,
and forgets expanded files, comments, and drafts, because they belong to the source the tab left. The chosen source
holds through every once-a-second recompute, through re-running `diff`, and through re-scoping to another directory,
and full-file views read from the same source. It belongs to one tab: other diff tabs keep their own, and closing the
tab forgets it. A remote workspace diff reads the chosen source on the far side, the same way a local one does.

Only the all-changes view opens files. In the staged and last-commit views nothing opens one: file names are
disabled, including a binary file's, a double-click on a line does nothing, and **Return** on the walked hunk does
nothing. Lines show no pointer cursor and no hover highlight there, because the working-tree file may no longer hold
what those views show. Comments, the view-cycle button, and the keyboard walk keep working.

### Syntax highlighting

Unified and split diff code use the same font size and syntax colors as the editor tab. Markdown, JavaScript, TypeScript, and JSON are highlighted by file extension; unsupported extensions render as plain text. A renamed file uses its original extension on the old side and its current extension on the new side.

Keywords, strings, comments, literals, and recognized named identifiers use their language's syntax roles. JavaScript and TypeScript symbol operators also use the active theme's operator color. Existing string, comment, regular-expression, and identifier colors take precedence, so symbols inside those constructs keep their original treatment. The same syntax role has the same color on the original and modified sides. Unsupported and extensionless filenames remain plain text without guessing a language.

The old and new text are highlighted independently within each visible hunk, preserving multiline syntax across the lines available in that hunk. Omitted context is not available for determining syntax state. A side containing more than 10,000 lines or 1 MB of visible text renders as plain text to keep the tab responsive.

The active syntax theme applies to every open editor and diff tab, and switching it updates both diff layouts immediately. Syntax colors preserve change backgrounds and character marks, indentation, text selection and copying, and the existing line-opening behavior.

### Reading the diff

Hovering an added or context line highlights it with a subtle accent tint and shows a pointer cursor in both unified and split layouts. Removed lines remain inert: they have no pointer cursor or hover highlight, and double-clicking them does not open a file. Addition, removal, and changed-character colors remain visible beneath the highlight. Empty split alignment placeholders do not highlight or show a pointer cursor. Moving the mouse away clears the highlight; double-clicking an added or context line opens the file at that line.

The header carries a layout control:

- **Plus-minus icon** — switches between the unified layout, with one column per line, and the split
  layout, with old and new content in separate columns and each side carrying its own line numbers.
  The button's pressed state shows whether split layout is active, and its tooltip names the layout it
  will switch to. The layout is saved as a plugin setting and the tab opens in the last chosen layout,
  including after the tab is closed and reopened.

Split layout shows original content on the left and modified content on the right. Unchanged lines appear on both sides, and replacements are paired row by row. When one side has fewer lines, shaded empty cells occupy the remaining rows without a number or marker. Each pair of cells has the same height even when one side wraps, keeping the columns aligned. A divider separates the old column from the new one.

Both columns retain equal, readable widths. When the available space is too narrow, each hunk scrolls horizontally with both columns moving together. All files and both sides continue sharing the tab body's vertical scroll. Added lines remain green, removed lines remain red, and each column keeps its own line numbers, signs, syntax colors, and character-change marks.

The code body is focusable for navigation. Clicking into a hunk focuses it, and while the body itself holds focus the
**down and up arrows walk the changed hunks**, hunk by hunk, across every file entry in file order,
stopping at the first and last change rather than wrapping and scrolling a file into view as the walk
reaches it. **Left collapses the file containing the walked hunk. Right cycles that file through its
closed, compact, and expanded views.** **j and k move between files**, one file
at a time — the next file's first hunk and the previous one's — stopping at the first and last file
rather than wrapping. **Return** opens the file at the walked hunk's first changed line. A click on a
hunk selects it and focuses the body, so the walk continues from where the mouse left off.
When the walked hunk's file is collapsed, its entry keeps the accent left border so the keyboard
selection remains visible while the hunk is hidden.

Navigation shortcuts leave comment editors and buttons alone. In a comment editor, arrows move the caret, Return inserts a new line, and Escape cancels the draft.

Opening a file reuses the editor tab's existing de-duplication: a file already open in an editor tab is
focused rather than duplicated, exactly as every other path into the editor behaves. A double-click on
an added or context line of a file that exists opens that line. A removed line opens nothing because
its position no longer exists in the file. A deleted file's lines answer nothing, because the file they
name is gone.

### Inline comments

In unified layout, each source line has a **+** comment control. It opens a plain-text editor beside that line; **Save comment** keeps the note locally, **Cancel** discards the current edit, and an empty comment cannot be saved. Saved comments can be edited or deleted. These controls also work on removed lines without opening their missing file positions. Original and modified comments at the same line number remain separate.

Comments retain the source text they were written against. If an annotated line changes, the note identifies that change and shows the earlier text. Original-side notes remain available when their line becomes unchanged context. Comment editing preserves source selection, syntax colors, and line targeting, and typing a note does not rerender unchanged source code.

Saved comments and drafts are temporary, remain local to this tab, and are not sent to an external service or written to source files. While the same file entry remains present, they survive refresh, file collapse, full-file expansion, and layout changes. Split layout temporarily hides the comment interface; returning to unified layout restores it. Closing the tab, changing its directory or change source, or removing the file entry forgets its comments and drafts.

### File views

Tracked text-file entries can expand from the compact three-line diff to show every unchanged line in
the file. The arrows-up-down button requests that full-file view and then cycles back through the
closed and compact views. Expanded context remains during periodic refresh and is forgotten when the
tab closes or changes directory. The current scroll position is restored when the full-file view
arrives. Added, deleted, binary, and mode-only entries have no additional full-file context to reveal.

Left and a header double-click collapse an expanded file while keeping its full context. Right or
another double-click then reopens the full view. Cycling an open full view with Right or the button
closes the file and requests compact context for the next opening. While the request is pending,
the button is disabled and Right leaves the file as it is. A refused request shows **Context expansion failed**
and the reason next to that file's button, even when the file is closed.

A manual choice to open or close a file follows it through refreshes. Changing directory or source,
or removing the entry from the list, clears that choice and any request failure for the entry.

### Empty and failure states

- A directory outside a git repository shows **This directory is not a git repository**.
- A directory with no changes shows **No changes**.
- A git failure shows the failure's reason as one line, and the tab keeps working — the next recompute
  runs normally.
- A far side that does not answer with a change set, and one that fails to answer at all, shows **The
  remote host did not answer with a change set.** — the same line whether the answer was unusable or
  never arrived.

A repository with no commits yet reads as every file added, rather than as an error.

### Lifetime

The diff tab is a live, in-memory view tab like every other plugin tab. It is not persisted and is not
restored. Closing the tab forgets what it held — the hunks it showed, the change source, temporary comments and drafts,
the expansions and the keyboard walk. The layout is the one thing kept: it outlives the tab that chose it. A workspace
diff also releases the channel it joined when it closes.
