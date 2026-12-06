### diff

Open the diff tab to review project changes, changes under one directory, or a selected tab's workspace changes.

**Usage**

`diff`

`diff <path>`

`diff on <tab name>`

`<path>` must be an existing directory inside the project, not a file. `<tab name>` is one word, and you can't combine a path with `on`.

**Use cases**

- Review all project changes against HEAD.
- Focus the diff on one directory.
- Review changes in another tab's workspace.

**Examples**

- `diff` opens the project's changes against HEAD.
- `diff src` limits the diff to the `src` directory.
- `diff on ahmed` opens the workspace diff of the tab named `ahmed`.

**Notes**

- A missing path or a file prints `Cannot diff <notes.txt>: no such directory.`
- A path combined with `on`, or `on` with no name, prints `Usage: diff [path] [on <tab name>]`.
- Each hunk opens with a `@@ -start,length +start,length @@` header. Added lines carry a green `+` and removed lines a red `−`, each beside its line number.
- In a repository with no commits yet, the all-changes view shows untracked files as added, and indexed files that are gone from disk as deleted; a staged file that still exists on disk appears only in the staged-changes view. The staged-changes view shows only the files in the index, each as added, and the last-commit view shows **No changes**, rather than an error.
- A workspace header lists the host first, then the directory, then the branch when the workspace has one checked out.
- Removed text is not crossed out. The line-number gutters keep one width for a file, wide enough for its largest shown number, and indentation, whitespace-only lines, and empty lines appear exactly as they are.
- A diff tab keeps its change-source choice through refreshes, through running `diff` again, and through pointing the tab at another directory. Closing the tab forgets the choice, so a new tab starts on all changes, and other diff tabs keep their own choices.
- In the staged and last-commit views, lines show no pointer cursor and no hover highlight. In the all-changes view, hovering an added or unchanged line highlights it and shows a pointer cursor, with the green, red, and changed-character colors still visible underneath; removed lines and, in split layout, shaded empty cells show neither.
- Keywords, strings, comments, literals, and recognized named identifiers use the same colors on both sides. JavaScript and TypeScript operators use the active theme's operator color unless they sit inside a string, a comment, a regular expression, or an identifier. Each side is highlighted separately, from the lines in the visible hunk alone, without omitted context deciding the colors, and syntax colors keep the change backgrounds, changed-character marks, indentation, selection and copying, and line opening as they were.
- In split layout, a divider separates equal, readable columns; unchanged lines appear on both sides and replacements pair row by row at the same height, even when one side wraps. A narrow pane scrolls that hunk sideways with both columns together, while the tab still scrolls vertically as one list. Shaded empty cells carry no line number or marker.
- Comments survive refreshes, collapsing a file, the full-file view, and layout changes, and an original-side note stays available if its line later shows as unchanged context. While you edit a note, the code beside it keeps its syntax colors, selection and copying still work, double-clicking a line still opens the file there, and typing does not redraw the unchanged code around it. Closing the tab, changing its directory or change source, or losing the file's entry forgets them.
