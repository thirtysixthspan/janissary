# Diff tab

<img class="agent-float" src="/agents/mahir-south-west.png" alt="" />

Review a project's changes and open a changed file or line from the diff view.

```
diff
diff src
diff on ahmed
```

`diff` opens or focuses the project's diff tab. It compares the selected directory's changes with `HEAD`, including staged, unstaged, and untracked files. `diff src` limits the view to the `src` directory and its contents, even when the command is run from another project directory. The target must be an existing directory inside the project. A file counts as a missing directory, so `diff notes.txt` is refused the same way `diff nowhere` is. The app reports `Cannot diff <notes.txt>: no such directory.` for a missing directory or a file, and `Cannot diff <../other>: it is outside the project root </home/you/project>.` for a path outside the project. The path and the project directory appear inside literal angle brackets.

You can open the project diff from any tab. To compare a shell or harness workspace instead, use `diff on <tab name>`, replacing the name with the tab's label or display alias. Matching ignores case. For example, `diff on ahmed` opens that tab's workspace diff. You cannot combine a path with `on`; the app reports `Usage: diff [path] [on <tab name>]`. The name after `on` is one word, so a tab whose name has spaces can't be reached this way. The word `on` always starts that clause, in any case, so `diff on` with no name reports the same usage line, and a path can't contain `on` as a separate word. A tab without a workspace, or a name that does not identify an open shell or harness tab with one, reports `Cannot diff on <name>: no open shell or harness tab named "<name>" has a workspace.` If its workspace is still being prepared, the app reports `Cannot diff on <name>: the workspace of "<name>" is still being prepared.` In both messages the first `<name>` appears inside literal angle brackets, so `diff on ahmed` starts its refusal with `Cannot diff on <ahmed>:`.

The project diff is always one tab, titled **diff**. Opening it for another project directory changes the directory shown in that same tab. Each workspace has its own tab named for the shell or harness tab that owns it. Shells that share a workspace also share its diff tab. You can open a workspace diff from the shell or harness **Show diff in the workspace** control, or from a live row in [Sessions](/user-documentation/tab-types/sessions). A workspace diff lists its host first when the workspace is on another host, then its directory, then its branch when it has one checked out. The header writes the directory in the app's own shorthand: `$root` for the project's directory, `$workspace/<name>` for a clone, `$git-sync` for the shared clone that [git-synced files](/user-documentation/in-depth/editor-git-sync) live in, and `~` for a path under your home directory. It reads changes over the existing remote connection and keeps that connection alive while the diff tab is open. If the workspace disappears, its diff tab closes.

Both **Show diff in the workspace** buttons stay unpressable while their workspace is still landing. Each route acts for the tab it came from, so closing the tab that first ran `diff` doesn't stop another tab's `diff` or either button.

## Read the changes

The tab opens on staged, unstaged, and untracked changes against `HEAD`, grouped by file in path order. Files your `.gitignore` excludes don't appear. Each heading shows the file path, a status word, and the added (`+`) and removed (`−`) line counts. A file's heading scrolls with its content rather than staying pinned while its lines move under it.

The change source button in the header, beside the plus-minus control, cycles the tab through three views of the repository: **all changes** (the default), **staged changes** only, and the **last commit**'s changes only. The last commit view compares the most recent commit with its first parent, and a repository's first commit reads as every file it added. Its icon shows which one you're looking at, and its tooltip names the next one, for example `Showing all changes. Switch to staged changes`. Switching clears expanded files and comments. Each diff tab keeps its own choice through refreshes, through running `diff` again, and through pointing the tab at another directory. Another diff tab keeps its own choice. Closing the tab forgets the choice, so a new diff tab starts on all changes. A remote workspace diff reads the chosen source on the far side. Only the all-changes view opens files: in the staged and last-commit views, file names are disabled, double-clicking a line or pressing `Return` does nothing, and lines show no pointer cursor and no hover highlight. Comments, the view-cycle button, and the keyboard walk keep working there.

The status is one of **added**, **modified**, **deleted**, **renamed**, **binary**, or **mode**. **added** means the file did not exist before, so a file you only appended to reads **modified**. **mode** is a change to the file's permissions alone and has no code lines. A rename shows the old path, an arrow, and the new path. A binary file appears without a text diff.

Each hunk starts with a header in the form `@@ -start,length +start,length @@`. It tells you where the change begins on each side, and that the lines between two hunks were skipped.

Added lines are green with a `+` beside their number. Removed lines are red with a `−`. The number takes the line's color, green on an addition and red on a removal, and an unchanged line has no sign. Two narrow gutters show the original and new line numbers. The original number is blank on an added line and the new number is blank on a removed one. Both gutters keep the same width for every line in a file, wide enough for the largest line number shown, so crossing a digit boundary does not shift the markers or the code. Removed text is not crossed out. It stays readable in red, with its syntax colors and changed-character marks.

Where a line was replaced, the characters that changed carry a stronger tint of the line's color. Character marks need a long stretch of unchanged text to align against, so unrelated long replacements keep only their line colors and a very long line gets no marks. Long lines wrap in the unified view; the split view keeps both sides aligned and can scroll horizontally in a narrow pane. Indentation, whitespace-only lines, and empty lines appear exactly as they are in the file.

Hover an added or unchanged line in either layout, and it lights with a subtle accent tint and shows a pointer cursor. Removed lines get neither: no hover highlight, no pointer, and no opening on double-click. The green, red, and changed-character colors stay visible under the highlight. In split layout, the shaded empty cells that fill a gap also show no pointer and no highlight.

## Open a changed file

Click a file name to open it. Double-click an added or unchanged line to open the file at that line. A binary file opens in the viewer for its file type. Removed lines and deleted files cannot open a location that no longer exists. Files open only from the all-changes view, not from the staged or last-commit view.

<img class="agent-float left" src="/agents/dogan-south-east.png" alt="" />

Use the arrows-up-down control in a file heading to cycle that file from collapsed to compact diff to full file, then back to collapsed. Double-click the heading to collapse the file or reopen its current view. Full-file context is available for tracked text files. Added, deleted, binary, and mode files have no full-file view, so for them the control switches between collapsed and compact. When full-file context finishes loading, the view restores its previous scroll position. If loading it fails, `Context expansion failed:` and the reason appear beside the control.

Two kinds of change start collapsed. One is a file added, deleted, or rewritten line for line, because none of the old content survives. The other is any change with more than 400 added and removed lines combined. The limit counts the change, not the file, so a large file with one changed line still shows in full. A collapsed file still opens when you click its name. When you collapse or expand a file yourself, the refresh keeps your choice, and the full-file view survives refreshes too. The full-file view is forgotten when the tab changes directory, though, not only when it closes.

## Change the layout

Use the plus-minus control in the header to switch between unified and split layouts. Its pressed state shows whether split is on, and its tooltip names the layout it will switch to. The app remembers your choice when you close and reopen the tab, and a change in one diff tab applies to every open diff tab. In split layout, the original text is on the left and the changed text is on the right, with a divider between the columns. Unchanged lines appear on both sides. A replacement is paired row by row, so each removed line sits beside the added line that takes its place. When one side has fewer lines, shaded empty cells occupy the remaining rows, without a line number or a marker. Each pair of cells keeps the same height, even when one side wraps, so the columns stay aligned. Both columns keep equal, readable widths; when the pane is too narrow for them, that hunk scrolls sideways with both columns moving together, while the whole tab still scrolls up and down as one list. In unified layout, a replacement shows all its removed lines before all its added lines. In both layouts, double-click an added or unchanged line to open the file there.

Syntax highlighting supports Markdown, JavaScript, TypeScript, and JSON files. Keywords, strings, comments, literals, and recognized named identifiers use the same colors on the original and modified sides. In JavaScript and TypeScript, operators use the active theme's operator color too, unless an operator sits inside a string, a comment, a regular expression, or an identifier; those keep their existing colors. Other file types, including files with no extension, appear as plain text. The tab does not guess a language for them. A renamed file uses its old extension on the old side and its new extension on the new side. A side with more than 10,000 lines or 1 MB of visible text also appears as plain text.

The original and modified sides are highlighted separately, from the lines in the visible hunk alone. Omitted context does not decide the colors, so a syntax state that begins in omitted lines does not carry into the hunk. Syntax colors keep the green and red backgrounds and the stronger tint on changed characters visible. They also leave indentation, text selection and copying, and line opening as they were.

Colors follow the active [syntax theme](/user-documentation/command-bar/commands#syntax-theme). Switching themes updates every open diff tab right away, in both layouts.

## Navigate with the keyboard

Click in a hunk to focus the diff, then use:

| Key | Action |
|---|---|
| `↑` / `↓` | Move between changed hunks |
| `j` / `k` | Move between files |
| `←` / `→` | Collapse the current file or cycle its view |
| `Enter` | Open the file at the selected hunk's first added line, or its first line when the hunk only removes lines |

The walk stops at the first and last hunk or file instead of wrapping. `←` collapses a file only while it is open, and `→` on a collapsed file reopens it. A collapsed file keeps an accent border on its left edge while the walk is on one of its hunks, and `Enter` still opens the file there. These keys leave buttons and comment editors alone.

## Add a comment

In unified layout, use the **+** beside a line to write a note about it. `Return` starts a new line in the note and `Escape` cancels it. **Save comment** keeps the note, and it stays disabled until you type something. **Cancel** discards the edit. A saved note offers **Edit comment** and **Delete comment**. If the line changes after you wrote the note, the note shows `Line changed since this comment:` followed by the earlier text.

You can comment on a removed line too, even though the line has no file position to open. Notes on the original and modified sides of the same line number stay separate, so a note on the old text does not appear on the new text. A note on the original side stays available if that line later shows as unchanged context, with its own panel beside the line. While you edit a note, the code beside it keeps its syntax colors, you can still select and copy it, and double-clicking a line still opens the file at that line. Typing in the note does not redraw the unchanged code around it.

Comments are temporary. They stay in the diff tab, are not sent anywhere, and are not written to your files. They survive a refresh, collapsing a file, the full-file view, and a layout change. Split layout hides them until you switch back to unified. They are forgotten when you close the tab, change its directory or change source, or the file's entry disappears.

<img class="agent-float" src="/agents/ekrem-south-west.png" alt="" />

## Diff a workspace on another host

A remote workspace's diff works like a local one. You can open a file, jump to a line, and expand a file to its full text. Files travel through the same cache that a remote [file navigator](/user-documentation/tab-types/file-navigator) uses. When you save a file you opened from the diff, the change is written back to the workspace for as long as the diff tab is open.

## Refresh and errors

The tab refreshes automatically about once a second, so it follows your edits, including a change that only adds or removes whitespace. A refresh leaves what is on screen alone until the new result arrives, so the body never blanks and **No changes** doesn't flicker. Running `diff` again refreshes too. Pointing the tab at another directory or switching the change source clears the body first, because what it held belongs to the directory or source it left. Changing the directory or closing the tab also cancels a read that is no longer needed, so its result can't replace the view.

A directory outside a Git repository shows **This directory is not a git repository**; a repository with no changes shows **No changes**. A Git failure appears in the tab, which continues working and tries again on a later refresh. A read that takes longer than 30 seconds stops and shows `Git diff read timed out after 30000 ms`.

In a repository with no commits yet, the all-changes view shows untracked files as added, and indexed files that are gone from disk as deleted; a staged file that still exists on disk appears only in the staged-changes view. The staged-changes view shows only the files in the index, each as added; files that are not staged do not appear there. The last-commit view shows **No changes**.

In a remote workspace, if the host does not provide a usable change set, the tab shows **The remote host did not answer with a change set.**

The diff is read-only. It never stages, discards, or commits changes, and it never writes to the repository's index. The tab is also a live view, not saved state: restarting the app doesn't bring it back, so run `diff` again. Closing the tab forgets its expanded views, comments, drafts, and keyboard position. Your layout choice is kept.
