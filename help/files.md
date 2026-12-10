### files

Open a file navigator in the current tab's working directory, or target a path or working directory in another tab. Dock it in a sidebar, choose which detail appears beside each row, or restore its local view from the command line. Remote paths are resolved in that host's workspace. If the navigator cannot join the remote connection, no new tab remains open.

**Usage**

`files [left|right] [path]`

`files [path] in <label>`

`files in <label> [on <side>] [with <name|size|modified|permissions>] [path]`

`files on <side> [in <label>] [with <name|size|modified|permissions>] [path]`

`files with <name|size|modified|permissions> [in <label>] [on <side>] [path]`

`files [clauses] [path]` also accepts repeated `expand <path>`, `collapse <path>`, and `select <path>` clauses, plus `cursor <path>` and `anchor <path>`. A leading bare `left` or `right` may come before `in`, `on`, `with`, and view clauses, with the path last. An `on <side>` after a bare side word sets the side.

`files print <tab>` prints a command that reopens an existing navigator.

Press `Tab` to complete clause words before matching paths. The once-only `in`, `on`, and `with` clauses disappear after use; `print` is available only as the first word. After `in`, Tab offers open tab labels and display titles; after `on`, sides; after `with`, detail modes; after `print`, open navigator labels. Once you enter the target of `files print`, Tab offers no more candidates. Paths after a view clause use the local working directory named by `in`, or the current tab's directory if you omit it. An unknown or remote target has no path suggestions.

**Use cases**

- Browse the current working directory or start at a specific path.
- Open a navigator rooted in another tab's working directory or a path within it. With `in <label>`, a path before that clause is resolved from the other tab's directory; a path after the clauses opens a subdirectory there.
- Write a tab label with spaces or quotes as one single- or double-quoted value; escape a matching quote inside it with a backslash. The same form works before or after a path.
- Dock the navigator in the left or right sidebar with a leading `left` or `right`, or with `on <side>`.
- Choose which file details appear beside each row with `with <name|size|modified|permissions>`.
- A symlink row describes the link itself, not what it points at. Moving, copying, pasting, renaming, deleting, creating a directory, undoing, or redoing re-reads the detail of every visible row.
- Use the `in`, `on`, and `with` clauses in any order before the path.
- Use each of `in`, `on`, and `with` once. Repeat `expand`, `collapse`, `cursor`, `anchor`, and `select`; each takes one path token. Clause words are bare and case-insensitive, and a quoted word is never a clause. Quote a path with spaces or quotes and escape a matching quote. An unterminated quote in a view clause reports `files: unterminated quote`.
- A keyword with no following value at the end is the path itself, as in `files expand`. Use a path form such as `files ./expand` or `files ./in` for a directory named like a clause word when more words follow. A trailing path drops its outer quotes only when one matching pair encloses the whole path. Quote marks inside the path stay, and a multiword trailing path keeps its written form.
- Restore a local tree's expanded folders and selection with view clauses; their paths are relative to the tree root and can be quoted when they contain spaces or quotes. Clauses run in written order. `..` names the parent row. An absolute, `~`, or `$root` path becomes tree-relative only when it lands inside the tree. The tree root is accepted by `collapse` and names no row for the other view clauses. A path outside the tree or one that no longer exists is dropped, and a dropped path counts as not given.
- `expand` opens a directory even when an ancestor is collapsed. `collapse` also closes expanded directories beneath it, and `collapse .` closes all folders. Collapsing a folder that is not open does nothing. `cursor`, `anchor`, and `select` affect only rows visible when the clause runs. Repeated `cursor` or `anchor` clauses use the last surviving path, and repeated `select` clauses add visible rows. A later `collapse` drops hidden selected rows, moves a hidden cursor to its nearest visible ancestor, and resets a hidden anchor to the cursor, using the command's cursor when the command names one.
- A command selection never moves keyboard focus. A tree waiting for its root gets no restore and does not retry, and view clauses on a remote tree are parsed but ignored.
- Print a tree's opening command with `files print <tab>`. `<tab>` can be the tab's name or display alias.
- Saving a cached remote file is refused after the navigator it came from closes or is retargeted away from that remote root, with `Could not save remote file: its file navigator is closed. Reopen the file from the remote navigator to save it.` Reopen the file from a remote navigator to save it again.

**Examples**

- `files src` opens a navigator at `src`.
- `files $root` opens a navigator at the project root. A path can also start with `~` for your home directory. In a remote tab, `$root` is that tab's remote workspace and `~` is your home directory on that host.
- `files right src` opens `src` in the right sidebar.
- `files left with size expand src` docks the tree on the left, shows sizes, and expands `src`.
- `files ./expand` opens a directory named `expand`.
- `files in janus` opens a navigator at the `janus` tab's working directory.
- `files src in janus` opens `src` relative to the `janus` tab's working directory.
- `files src in in` opens `src` relative to the tab named `in`.
- `files in "review team" src` opens `src` relative to the `review team` tab's working directory.
- `files in janus on left with modified` opens the `janus` tab's working directory in the left sidebar and shows each row's modified time.
- `files with size src` opens `src` with each row's size.
- `files expand src cursor src/index.ts select src/index.ts` opens `src` and selects `src/index.ts`.
- `files print navigator` prints a `files` command for the open `navigator` tree.

Malformed `files` commands, including malformed `files print` requests, write one parser error in the issuing tab and open or change no tree. `files print <tab>` resolves `<tab>` by name or display alias and prints the tree's root, dock side, non-default detail mode, expanded folders, cursor, anchor, and selected rows. A local root inside `.janissary` keeps that segment in its `$root` form. A printed path with whitespace or a quote is double-quoted, with each double quote escaped as `\"`; a printed path ending in a backslash does not read back as the same path. The root is captured when the request starts. If the navigator does not answer the selection request before the timeout, closes, is re-rooted, or is retargeted, it prints without selection clauses. Reordering tabs while the command waits does not substitute another tree's selection. No matching tab reports `No tab named "<name>".` A remote tree's printed command has no view clauses.

When a copy overwrites an existing destination, Janissary prepares the replacement copy before it moves the existing destination aside. If copying or installing the replacement fails, it restores the previous destination. If restoring it also fails, the previous destination stays under a backup name named in the failure reason. File-operation failures are reported in the notifications feed with the affected item, reason, and recovery guidance. Bulk move and delete failures use one line and name up to three failed items. If a move, paste, undo, or redo gets no reply, there is no overwrite dialog or per-item report. The operation may still have completed before its reply was lost, so check your files before trying it again. Remote file requests wait up to one minute; git pull and commit, search, bulk operations, history replay, and whole-file transfers wait up to ten minutes. A timed-out request reports `The remote machine did not answer in time.` and is not retried because the operation may have completed despite its lost reply.
