# Editor Tab

An **editor tab** displays a plain-text file opened with the `edit` or `open` command, using the
editor opener (see Open). `edit` opens the plain-text editor for every file type except those a
plugin claims the verb for — an image opens its own editor instead (see [[open]] and [[image-tab]]).
It is a non-agent **view tab**: the file's text is shown as an editable
buffer in place of the usual transcript and command bar, controlled by direct keyboard input and
mouse selection. It behaves like a markdown tab — same lifecycle and tab-strip treatment — differing
in the editable content and keyboard handling.

When the `edit` command runs, a transcript entry for the command appears in the originating tab
before the editor tab opens and takes focus. The command text is recorded as the entry's input; the
output is empty since the editor tab is the side-effect.

An editor tab is created like a shell tab (see Tabs) — placed contiguously within the active tab's
group, inheriting that group's number and bar color and taking a distinct dot color. Focus moves to
the new editor tab, and keyboard focus lands in the buffer once its content has loaded, with the
cursor on the first line (or the requested line, if one was given). If a file is already open in an
editor tab, opening it again focuses the existing tab instead of creating a duplicate. If the new
open request includes a line number, the existing tab's cursor moves to the start of that line, any
selection is dropped, and the line is scrolled into view. This happens on every such request, even
when it names the same line as the one before. A request without a line number leaves the cursor
where it was.

Unlike a shell tab, an editor tab has no shell, agent session, browser, transcript, or command
history, and no persisted agent state. It is a live, in-memory view — like markdown tabs and image
tabs, it is not saved and is not restored. When the target already exists it must be a regular file within the editor's 16 MiB ceiling, quoted in refusals as `limit 16 MB`, and its bytes must decode as strict UTF-8 with no NUL bytes; an empty file and an extensionless file both count as text, while binary content is refused.

The file-content reference used by an editor is valid only while that editor owns the current file.
Opening an already-open file does not leave an additional reference behind, changing the editor's
target invalidates its previous reference, and closing the tab invalidates its final reference.

### Scrubbing

The editor buffer follows the same scrubbing rules as the terminal input (see CLI → Scrubbing):
keypresses that carry text are masked from the transcript log, while navigation keys (arrows, page
up/down, etc.) are not.

### Layout

- **Metadata header** — a single row showing the file's name, size, and location. The location is
  abbreviated using the `$root` and `~` shortcuts (see `root-path.md`), the same as elsewhere the
  application displays a path. A git-synced file lives in the shared git-sync worktree, so its location
  reads as `$git-sync/<rest>` rather than `$root/workspace/git-sync/<rest>`.
- The metadata header groups every action at the right edge of that same row: the
  reveal-in-file-navigator icon, the sync-status icon when present, save, commit to origin,
  connections status, and Split when available. The save button is enabled when the buffer has
  unsaved changes and disabled and dimmed when the buffer is clean. The connections-status button
  opens the tab's connections window (see [[connection]]) and is dimmed and inert when no
  connection is open.

### Revealing in the file navigator

The metadata row's first action is a folder icon button that reveals the edited file in a file
navigator. It is the same icon the shell and harness metadata rows use for their own
file-navigator button. Its enabled tooltip and accessible name are both
`Reveal in file navigator`. A blocked button appends its reason to that same text in parentheses,
for the tooltip and the accessible name alike:
`Reveal in file navigator (save the file first)` for a new file whose target does not exist on
disk yet, and `Reveal in file navigator (reopen from a remote navigator)` for a remote cached file
whose source navigator has closed or been retargeted. The button is dimmed and inert in both
blocked states.

For a local file, the reveal roots the tree at the file's own place. The tree roots at the
workspace clone that contains the file when there is one, otherwise at the project root when the
file sits strictly inside it, otherwise at the file's own directory, where the file is a single row
with nothing to expand. A click opens a fresh navigator docked in the left sidebar when none is open,
and otherwise retargets the most recently focused navigator to that root, exactly as those buttons
do (see `file-navigator-tab.md`). A retarget clears the navigator's expanded directories and its
move undo/redo history, even when it was already on that root; the navigator keeps its identity,
its position, and its dock placement.

A remote file is a cached copy opened from a remote navigator. It is revealed in that source
navigator at the navigator's current root, and no navigator is retargeted, because the source
navigator is the file's only live route back to the remote host. When a re-root inside the
workspace has left the file outside the current root, the navigator re-roots to its workspace root
first and the file is selected there. A source navigator that has closed or been retargeted leaves
the cached copy with no route back, which is the blocked state above. A file synced with GitHub is
revealed inside the shared git-sync worktree that holds it, under the same local root rule, with no
mapping back to the main checkout.

When the file, or a directory above it, has gone from disk since the editor opened it, the click
still opens or retargets the navigator as usual. Ancestors that no longer exist collapse on the
next rebuild, the missing file selects nothing, and nothing is reported. The reveal's focus hint
remains pending on the server in that case, because the missing row is never applied or dropped, and
a later reveal or an ordinary `files` hint replaces it. A resolved root that is no longer a directory
changes nothing: no navigator opens and no open one is retargeted.

The tree takes keyboard focus when the reveal's focus hint arrives, unless the user has already
overtaken the reveal with a press of their own. The file's row becomes the cursor, the anchor, and
the only selected row as soon as that row exists in the tree, which on a remote tree or a large
local one can be a moment later, and the tree scrolls it into view. A pending selection is dropped
if the user moves the tree's cursor or presses any row after asking for the reveal — including a
row that is already selected — or if the navigator is re-rooted or retargeted before the row
arrives. A dropped reveal changes no selection and moves no focus, and the row the user chose stays
the cursor and the selected row. A press from before the reveal request does not drop it, so asking
for a reveal after working in the tree still selects and focuses the file. A click on this button is
the one metadata-header click exempt from the header's focus-restoring mouse-up, so the tree keeps
the focus the editor would otherwise take back. Otherwise the button is ordinary: Tab reaches it,
Enter or Space activates it, and it opens nothing of its own. On a narrow pane the whole actions
group moves to its own line rather than being clipped.

A docked navigator becomes the sidebar's selected entry, and the editor stays visible beside it. A
navigator in the center strip becomes the active tab, so the editor goes behind it. A fresh
navigator opens docked left, so the editor stays visible.

While the editor buffer has focus, Cmd+Shift+E on macOS does exactly what a click does, and it
does nothing while the button is blocked. Ctrl+Shift+E keeps its editor meaning everywhere: it
extends the selection to the end of the line. Outside macOS the button is the only route. There is
no command and no context-menu entry for this action.

The blocked state is recomputed from the current state on every tab broadcast rather than stored,
so a source navigator closing dims the button without the editor being reopened. No outcome is
reported as a notification: every result is either a visible tree change or silence. The server
resolves the file's root, chooses the navigator, expands the ancestors, and writes the selection
and the focus hint; the client renders the result, forwards the click, and reports that the focus
hint was used.

### Committing to origin

The metadata header also carries a **Commit to origin** icon, the file navigator's commit-to-origin
button applied to this one file (see `file-navigator-tab.md`). Clicking it saves the current buffer
to disk first, exactly as the save path does — a failed save aborts the commit with the row's usual
error shown — then stages just that one file, commits it with the navigator's generated single-file
message (`sync: <filename>`), rebases onto whatever `origin` has moved to, and pushes to the current
branch's own name. The icon says where the cycle is: it spins while committing, turns the success
color when a commit lands and the error color when one fails, and returns to rest a few seconds
after settling. Its tooltip names the branch the push will go to, exactly as the navigator's own
commit button does, as `Commit to origin (branch <name>)`, with the committing/committed/failed
state appended after it — and just `Commit to origin` when the branch can't be determined. Each
outcome is reported as one line in the notifications feed, named the same way the navigator's commit
is reported. A click while a commit is already running does nothing — the in-flight one is the one
that counts. A file editor open on a remote tree's file cannot commit from
here: the attempt is refused with a notifications line pointing at the navigator, since committing a
remote file runs in that file's own navigator.

If you rename the file while a commit runs, the indicator shows the result on the renamed editor tab and then returns to rest. A subsequent commit gets its own full flash. When there is nothing to commit, the indicator returns to rest immediately.
- **Editor body** — fills the remaining space. Scrolls independently.

### Focus protection

Clicking in the editor body outside any text line (blank space below the last line) must not steal
focus from the hidden textarea. A plain click in the metadata header restores textarea focus on
mouse-up, so the cursor position and keyboard input remain uninterrupted. Drag-selecting metadata
text leaves focus alone instead, preserving the native selection so it can be copied.

### New files

For the command-line `edit` command only, a bare valid runscript name opens the existing `.janissary/scripts/<name>.rs` file when no exact target exists relative to the issuing tab's working directory. An existing exact target wins. A missing runscript returns `No runscript named "<name>".` without opening an editor or creating a file or directory. Paths, names with extensions, and `:line` targets keep their ordinary file behavior. Profiles and other direct editor opens are unaffected.

The `edit <file>` command can open a path that does not yet exist on disk. The editor opens with
an empty buffer showing the file's name, a size of "unknown", and the resolved path in the metadata
header. The file is not written to disk until the user explicitly saves (Ctrl+S / Cmd+S). On the
first save, the file is created at the given path and the size display updates to reflect the new
on-disk size. Subsequent saves overwrite the file as usual.

An editor opened on an authorized target that is missing on its source host creates the target and
any missing parent folders under that root in one exclusive create on its first save. If another
process creates the file first, nothing is written: the external file and the unsaved draft both
stay as they are and the usual overwrite prompt appears. Confirming overwrite applies the draft to
that file; Cancel or Escape leaves the buffer dirty and focused. A save refused by the workspace's
containment, secret, or protected-path rules creates no folder. If that first-save write fails for
any other reason, the partial file is removed so no truncated file is left to be read as a complete
save, and the write error is reported to the editor.

Because there is nothing on disk to read, a new file's editor opens its empty buffer without
reading anything at all — it never reports a failure to load the file it is about to create. The
buffer is editable and focused from the moment the tab opens, and starts clean: the save indicator
appears only once something has been typed. This applies wherever a new file is opened, including
the file navigator's New file button, its keyboard shortcut, and its context menu entry.

Opening the same not-yet-existing path more than once (for example, creating several new files in
the same directory from the file navigator without renaming any of them) does not focus an
existing tab the way opening an already-existing file would — each open creates its own new,
independent unsaved tab, since none of them has a real file to converge on yet.

Editing an editor tab's label never sets a display-only alias (unlike other tab kinds, see Tabs →
"Tab display alias") — it always sets the underlying file's name itself, literally: typing `notes`
targets a file named exactly `notes` (no extension is appended), and typing `notes.txt` targets
`notes.txt`. For a not-yet-saved new-file tab this just updates the pending target path; once the
file exists on disk (whether it was a new file that has since been saved, or an editor opened on a
file that already existed), renaming the tab renames the file in place and the editor stays pointed
at the new path. Renaming never reloads the document: any unsaved content, dirty state, cursor, and
undo history remain in the live editor buffer, and the next save writes that content to the renamed
path. Once the rename commits, keyboard focus returns to the editor buffer so the user can keep
typing immediately, without needing to click back into it.

A rename never moves the file out of its folder and never replaces another file, matching the file
navigator's rename. A name containing a path separator, or a name of `.` or `..`, is refused with
`Could not rename <old> to <new>. The name contains a path separator; enter a name without folders.`
A name already taken in the same folder is refused with `Could not rename <old> to <new>. The
destination already exists; choose another name.`, and this applies to a not-yet-saved new-file
tab too, since its first save would otherwise write over the existing file. A case-only change of
the file's own name is not a clash. Either refusal is posted as a file-operation notification, and
the tab label, the file name, the path, and the file on disk all stay as they were.

The exact name `system` is reserved for the managed system tab. The tab strip and the editor metadata filename both refuse it, ignoring case and surrounding whitespace. The file-operation notification reads `Cannot use "system": that name is reserved for the system tab.` and the editor stays on its original file.

The containment check for a rename uses a local boundary, never the authorization root an editor
carries for saving on a remote host. An editor opened through an MCP file tool carries its own local
boundary that already exists: a local file uses the harness root or launch directory, and a remote
file uses the directory holding its cached copy. A remote editor whose authorization root does not
exist on this machine renames by the same local rules as any other editor, keeps that authorization
for later saves, and reports the rename to the remote host; it is not refused or failed merely because
the source-host root is absent locally. Renaming a not-yet-saved nested file updates its pending name
without an error even though its own parent folder does not exist yet. When no local boundary is
available, the containment check is skipped but path separators, dot names and names reserved by the
workspace's protected-path rule stay refused. A target that resolves outside the editor's local folder
is still refused as outside the workspace.

A new-file tab starts its own rename session the moment it opens: the file's name — `untitled.md`,
or the next free name on a collision — is highlighted with keyboard focus directly in the metadata
row's file-name display, so the default can be typed over without touching the tab label. The edit
works like the tab-label rename: Enter (or clicking away) accepts the typed name and the tab label
and metadata row update together; the accepted name follows the same literal-filename rules above.
If the accepted name equals the current one, nothing is renamed. Escape keeps the default name even
when characters had been typed over it. After accepting or dismissing, keyboard focus and the input
caret return to the top of the editor buffer; the Enter that accepts the name is never also typed
into the buffer, so the caret stays on line 1 and the buffer is unchanged. The metadata row's file name keeps working as a
double-click-to-rename field afterwards, the same way a tab label is renamed.

Renaming the same file from the file navigator instead (see `file-navigator-tab.md`) has the same
effect on an already-open editor tab: its name and path update to match, with its unsaved content,
dirty state, cursor, and undo history preserved exactly as above — the buffer is never reloaded.

If the user never renames a new-file tab and saves while a file named the same as the pending
target already exists in that directory (created by another new-file tab saved first), the save
does not overwrite it — it silently picks the next free name in the same directory (`untitled.md` →
`untitled-2.md` → `untitled-3.md`, …) and updates the tab's displayed name and path to match. This
also replaces the editor's file-content reference as part of the retargeting, so the reference no
longer reaches the conflicting original file. This only applies to a new-file editor's still-unsaved
target; once any file has been saved, further saves on that tab overwrite it normally, exactly like
any other editor tab.

### Keyboard input

Printable characters (letters, digits, symbols, and space) and special keys (arrows, page up/down,
home, end, enter, tab, backspace, delete, escape) are handled by the editor — tab inserts a tab
character except where it indents a selection, see Indenting. Pressing and holding
a printable key repeats the character — the key press is applied directly to the buffer on each
repeat event. Shift+←/→ extends the selection horizontally, exactly like Shift+↑/↓ extends it
vertically; switching tabs while the editor has focus uses Cmd+Shift+[ / Cmd+Shift+] instead (see
Tabs), so the horizontal and vertical arrow pairs behave consistently.

The buffer keeps only the keys it binds. Every other window shortcut works while the buffer has
focus, exactly as it does from any other tab: Cmd+Shift+[ / Cmd+Shift+] switch tabs, Ctrl+← / Ctrl+→
move the tab, Ctrl+G opens the tab navigator, Ctrl+R the command history picker, Cmd+P Quick Open,
and Cmd+T a new shell tab (see Keyboard Navigation). Where the buffer binds a chord that also has a
window meaning, the buffer wins: Ctrl+A and Ctrl+E move to the line's start and end, Ctrl+P and
Ctrl+N move the cursor, and Escape collapses the selection. An overlay opened from the editor
appears over the editor tab and takes every keystroke until it is dismissed. The buffer is not
edited underneath it, a paste does nothing, and the caret is hidden. Once the overlay closes,
keyboard focus is back in the buffer.

A line too long to fit the editor's width soft-wraps across several visual rows. Pressing ↑/↓ (or
Ctrl+P/Ctrl+N) moves the cursor one visual row at a time. Normal text wraps at whitespace so a word
is never split merely because it reaches the edge; a single unbroken token wider than the available
space may break to prevent horizontal overflow. A wrapped line takes as many presses
to cross as it has visual rows, matching how the line actually appears on screen. Once the cursor
reaches the wrapped line's first or last visual row, the next ↑/↓ press continues into the
neighboring line, same as for unwrapped lines.

Clicking anywhere in the editor body — including empty space below the last line — keeps the textarea focused so keyboard input continues to work. Clicks on text lines move the cursor; clicks on empty space do not change cursor position but do not disarm the editor. A double click selects the word under the pointer; a triple click selects the entire line, the same whole-line selection a gutter click produces, and dragging after either a gutter click or a triple click extends the selection a full line at a time.

While dragging a selection, moving the pointer off the editor tab freezes the selection at the last position reached inside the tab — it does not jump to the start or end of the buffer. The selection follows the pointer again once it returns over the tab.

During IME composition, key events are deferred to the compositing text input and are not processed
as editor actions until composition ends.

Paste (Cmd+V / Ctrl+V) flows through the browser's native paste event and is not captured by the
editor's key bindings. The clipboard's plain text is inserted at the cursor, replacing any
selection, and the cursor is left at the **start** of the pasted text rather than its end — so a
paste lands under the place being worked on and the view does not scroll away to follow a long
paste down the file. A paste is always a single undo step, however short the pasted text is.
Clipboard content that carries no text inserts nothing.

### Saving

The editor saves with the metadata header's save button or Ctrl+S / Cmd+S. The save writes the
current buffer content to a same-directory temporary file and atomically replaces the file at its
path, preserving an existing file's permission bits. The live tab, draft, watcher, and sync state
advance only after replacement succeeds, so a failed save leaves the prior file and editor state
intact. On success a "Saved" flash appears in the metadata header for a moment, and a second save in that moment restarts it for its full duration; on failure the server error
message is shown and the save button remains enabled.

Saves from the button, keyboard shortcut, overwrite confirmation, commit action, and close dialog share one ordered sequence per editor. Repeating a pending save of the same text waits for that write. Saving changed text while a write is pending waits its turn and checks against the preceding successful save, so the editor's own earlier write does not raise an overwrite conflict. A failed write rejects the saves waiting behind it; the user can retry afterward. Edits made after the last requested snapshot remain unsaved.

An editor save that receives no reply within its deadline reports `request timed out`, keeps the buffer dirty, and rejects saves queued behind it. The server may still have completed the write, so the editor does not replay it automatically; a later user save retries against the last confirmed file contents.

Saving a file opened from a remote navigator uses the same guarantee on the remote host: its
existing bytes and permission bits remain in place if the replacement fails, and the local cache,
draft, and saved indicator advance only after the remote write succeeds. The editor and its draft
stay visible when that navigator's harness closes, but every later save through the released port is
refused with `The remote connection ended.` and leaves the cached copy untouched.

Renaming such an editor's file, including naming a new file just created from a remote navigator,
renames the file on the remote host too. The cached record follows to the editor's new local name as
soon as the local rename happens, so the renamed editor stays saveable; its remote name advances only
after the host confirms. A save made while that confirmation is outstanding waits for it and then
writes to the name the host settled on. A refusal, conflict or failure leaves the remote file and its
remote name unchanged, so every later save of that editor still writes to the original remote file
and a notification reports the problem. Renaming a target that is not yet on disk only changes its
pending name and sends no remote rename.

### Live draft sync

As the buffer changes, the editor keeps the server updated with the current in-progress content
shortly after typing pauses, so the server holds a transient copy of the unsaved buffer without the
user having to save. The sync is debounced — it happens a moment after editing stops rather than on
every keystroke — and covers every way the buffer changes, including typing, paste, undo/redo, and
an automatic reload of an external change. Pure cursor movements and selections do not trigger a
sync, since the text itself is unchanged.

This draft copy is entirely transient and server-side: it is never shown back in the editor, never
written to disk, and never persisted or restored. A successful save clears it, since
the saved file is then the current content; further editing builds a fresh draft again. If the
connection drops, the server's copy can lag while disconnected. Reconnecting resends the current draft without requiring another edit. A draft is considered delivered only after the server acknowledges it; edits made while waiting are coalesced into the next update. Replies from an earlier connection or file reference cannot mark newer content delivered. Closing the editor stops its pending updates. This recovery replaces transient draft content only and does not repeat disk saves or other commands.

If a send fails while the connection stays open, the editor retries the latest draft a limited number
of times. A later edit starts a fresh retry budget; after retries are exhausted, another edit or
reconnection can send the current draft again.

An unanswered draft update has a bounded wait. Its timeout is treated like a transient send failure and uses the same limited retry policy; it never causes a disk save to be repeated.

The one consumer of this draft is a monitor watching the tab (see [[monitoring]]): it is fed the
draft so it can see unsaved changes without a save, even though the draft is never shown back in the
editor itself.

### Closing with unsaved changes

Closing an editor tab that has unsaved changes triggers a confirmation dialog: "Do you want to save changes to this file?" with three buttons — Save, Don't Save, and Cancel. Save is selected by default. The dialog appears whether the close comes from the tab strip's × button, the Cmd+W / Ctrl+W keyboard shortcut, or typing `close` / `exit` at the command line — bare, or as `close <name>` / `exit <name>` naming the editor tab from another tab. A named close of a tab with nothing unsaved closes it straight away.

- **Save (y):** saves the file to disk, then closes the tab. The close happens only once the file is actually written. If the save does not succeed — the server reports an error, or the file changed on disk and the overwrite prompt goes up instead — the dialog is dismissed, the tab stays open with its changes intact, and focus returns to the editor so the error or the prompt is visible. Closing again after the save succeeds closes the tab as usual.
- **Don't Save (n):** closes the tab without saving.
- **Cancel (Esc):** dismisses the dialog and leaves the tab open with changes intact. If a named close raised it from another tab, the target becomes current. Focus returns to the editor at the current cursor position.

While Save is pending, repeated Save clicks and keyboard shortcuts do nothing. Cancel and Don't
Save remain available. Cancelling, discarding, replacing the prompt, or closing the application
window prevents that save's later completion or failure from closing a tab, dismissing a newer
prompt, or moving focus. A write already started may still finish. Each current save closes only
the tab it asked about, named by its label, wherever that tab sits when the save completes.

Like the quit dialog, the save dialog is modal — all keyboard and click input is trapped until a choice is made. A click outside the dialog does nothing.

The dialog stays attached to the tab it was raised for. Tabs can still appear, disappear, and reorder while it is open or while a save is running — an agent opening one, a schedule firing, a monitor's reporting tab arriving — and every button acts on the tab that was asked about rather than on whatever occupies its former position. If that tab is gone by the time a button is pressed, the dialog dismisses and no tab is closed in its place.

Typing `quit`, or closing the last remaining tab, asks about every tab with unsaved changes through this same three-button dialog, one tab at a time. Each prompt is titled `Do you want to save changes to <name>?` using the tab's name, and **Save** writes the file without closing the tab. See `quit-confirmation.md` for the walk's order, which tabs are shown, and what happens on Cancel or a failed save. Closing the actual browser tab or window (not through the app itself) shows the browser's own native "leave site?" confirmation instead, if any tab has unsaved changes.

This dialog is not the editor tab's alone. Any tab that registers unsaved work with the application reaches it on the same three close paths, with the same three buttons and the same wording; an image tab with unsaved edits is the first such tab, and there **Save** replaces the original image file (see [[image-tab]]). Nothing about the editor tab's own behavior changes because of that: it gains no tab-strip marker, and its dialog, its guard, and everything described above stay exactly as they are.

### Live reload of external changes

Saving an editor file preserves observation of later external edits, including after repeated
saves. The save itself does not trigger an external-change reload or overwrite-conflict prompt.

While an editor tab is open, its underlying file is watched for changes made by other processes
(outside the app). If the buffer has no unsaved changes, an external change is loaded automatically
— the buffer refreshes to the new on-disk content and the cursor stays on the same line. The
watch remains attached across atomic file replacement and deletion followed by recreation. The
editor's own saves never trigger this reload; only changes made elsewhere do.

A file opened through a symlink reloads when the file the link points at changes, and when the link
is pointed at another file.

A remote file is watched on the host that owns it. When it changes there, a clean editor reloads to
the new remote content and an editor with unsaved changes is left alone, exactly as for a local
file, including after the file is renamed from its editor. A change to another file in the same
directory does not reload it. The reload uses the same route to the host as a save, so it stops once
that route closes. If the changed file cannot be read, has been deleted, or has grown past the
editor's size limit, the editor keeps the content it has.

If the buffer has unsaved changes when an external change is detected, the buffer is left alone —
the user's in-progress edits are never overwritten silently. Instead, the next time the user tries
to save (Ctrl+S / Cmd+S, or via the close-tab save prompt), a dialog appears: "This file changed on
disk. Overwrite it with your changes?" with two options — Overwrite and Cancel.
This protection also applies when the user starts editing while an automatic reload is still
reading the file. When several external changes arrive close together, only the newest completed
reload can update a clean buffer.

An external change detected while the editor's initial file read is still pending supersedes that
initial read. The newest successful read supplies both the buffer content and the baseline used by
the next save. If the user edits while the initial read is pending, the read may establish the disk
baseline but never replaces the user's buffer.

A save never writes over content the buffer has not seen. Each save is checked against the file as
it is on disk at that moment: if the file no longer holds what the buffer was last loaded, reloaded,
or saved as, nothing is written and the same overwrite prompt appears, even when the change was
never detected while it happened. The same check runs on the host that owns a remote file, so a
refused save changes neither the remote file nor its local cached copy. This check does
not apply to a new file's first save or to an explicitly confirmed overwrite.

- **Overwrite (y):** writes the buffer to disk, replacing the external change.
- **Cancel (Esc):** dismisses the dialog and leaves the buffer as-is, still unsaved. The next save
  attempt shows the same prompt again.

Either answer returns keyboard focus to the buffer, so typing continues and the next Ctrl+S / Cmd+S
reaches the editor, without the buffer scrolling. This holds however soon the answer comes: the
prompt has keyboard focus from the moment it appears.

Reaching this prompt through the close dialog's **Save** does not close the tab: the question is
still open and nothing has been written. The close dialog steps aside so this one can be answered,
and closing the tab again after the overwrite succeeds closes it.

Like the other editor dialogs, this prompt is modal — all keyboard and click input is trapped until
a choice is made, and a click outside the dialog does nothing.

### Caret

A blinking vertical bar marks the cursor position — where text will be inserted when typing. The caret is an accent-colored vertical line, 2 pixels wide, that blinks hard on/off on a 1-second cycle. It sits at the exact character column in the text flow without shifting the surrounding text. The caret is only visible while the editor tab holds keyboard focus: switching to another tab or opening a picker hides it, and so does moving focus out of the editor body — to the file's rename field, the buffer's find field, the command bar, or another pane. The bar goes out without shifting the surrounding text and resumes blinking at the same column as soon as the editor takes focus again.

### Syntax highlighting

The editor colors text by its syntactic role — keywords, strings, comments, and so on — for Markdown, JavaScript, TypeScript, and JSON files. The language is chosen by the file's extension (`.md`/`.markdown`, `.js`/`.mjs`/`.cjs`/`.jsx`, `.ts`/`.tsx`/`.mts`/`.cts`, `.json`); files with any other extension, or no extension, render as plain text, exactly as before.

JavaScript and TypeScript symbol operators use the active theme's operator color. Symbols inside text already recognized as a string, comment, regular expression, or named identifier keep that construct's syntax color. The diff tab uses the same treatment.

Highlighting recomputes immediately when a file finishes loading, and shortly after each edit (a brief pause after typing stops, so keystrokes are never slowed down by it). Highlighting is skipped — the file renders as plain text — for buffers larger than 10,000 lines or 1 MB, so opening a very large file never becomes sluggish.

Each editor tab highlights independently: a tab only redraws the lines its own edit changed, and editing in one tab never costs anything in another, including when several open tabs hold files of the same language.

One theme is active at a time, shared by every open editor and diff tab. `syntax theme <name>` switches it; `syntax theme` alone opens a picker overlay listing every available theme, with the active one marked by a checkmark. Arrow keys move the selection, Return picks the highlighted theme, Escape closes the picker without changing anything, and clicking a row picks it directly. The chosen theme persists across restarts (see Application Config).

Right-clicking an editor selection leaves that selection unchanged and offers **Copy**, **Paste**, **Paste from clipboard…**, **Search for this**, and **Chat about this** in the default context menu; Search for this and Chat about this follow a divider after the other three (see [[context-menu]]). With no selection, right-clicking the editor still opens that menu, offering **Paste** and **Paste from clipboard…** — the editor is no longer a surface where an empty-selection right-click opens nothing. Either way, a right-click keeps the keyboard in the buffer: Paste lands in the buffer, and typing reaches the buffer again as soon as the menu closes.

Highlighting composes with the existing caret and selection rendering: a token under the caret or inside a selection still shows the caret bar / selection background exactly as it would in unhighlighted text.

### Commenting

Cmd+/ comments and uncomments code. It acts on the whole lines the selection covers, or on the
caret's line when nothing is selected. The comment style comes from the file's extension: `//` for
JavaScript, TypeScript, and JSON; `#` for Ruby, shell, Python, YAML, and plain text; `<!-- -->` for
Markdown and HTML; and `/* */` for CSS. A file with any other extension, or none, is left alone —
Cmd+/ does nothing at all there, records no undo step, and shows no message, the same quiet
treatment a file the editor cannot syntax-highlight already gets.

For a language with a line comment, each line in the range gains the marker followed by one space.
The marker goes at the first non-whitespace column of the least-indented line in the range, and
every line receives it at that same column, so code keeps its relative indentation and the markers
line up. Blank lines inside the range are commented too, so the block reads as contiguous. For
Markdown, HTML, and CSS — which have no line comment — the whole range is wrapped in one
open/close pair instead.

The toggle uncomments only when every non-blank line in the range already carries the marker; blank
lines do not count against that test, so a commented block with a blank line in it still uncomments.
Otherwise it comments, including lines that were already commented, which end up with two markers.
Pressing Cmd+/ twice therefore returns the text to exactly what it was, blank lines included; the one
exception is described below.

Uncommenting removes one marker and one following space if there is one, and finds the marker
wherever it sits on the line, so a hand-edited block still uncomments cleanly. A line that holds
nothing but the marker comes back empty, so a blank line that commenting lined up with the rest of
an indented block is blank again afterwards. A line of only spaces, no longer than that indent,
comes back empty too, since commenting lines it up the same way. The selection follows
the toggle — a selected range keeps covering the same whole lines and a bare caret keeps its
position relative to the text — so a second press is the exact inverse of the first. However many
lines a press changed, one undo restores all of them at once.

### Indenting

Cmd+] indents and Cmd+[ outdents by two spaces. Both act on the whole lines the selection covers, or
on the caret's line when nothing is selected. Tab and Shift+Tab reach the same two commands: Tab
indents whenever the selection spans more than one line, and Shift+Tab outdents in every case. A
selection inside a single line is still replaced by a tab character on Tab, and Tab with nothing
selected still inserts one, both exactly as before.

Indenting adds two spaces to every line in the range. Outdenting removes what each line has, up to
two spaces: a line with one leading space loses that space, and a line with none is left alone while
its neighbours still move, so a ragged block shifts as far left as it can. Blank and whitespace-only
lines are skipped in both directions and keep their exact contents, so indenting never leaves
trailing whitespace behind.

On any line a shift touches, each tab in the line's leading whitespace becomes two spaces before the
shift applies; tabs after the first non-whitespace character are never touched, and neither is a
line the shift skips. Nothing else in the file is reindented.

The selection follows the shift — a selected range keeps covering the same whole lines, so repeated
presses keep moving the same block, and a bare caret keeps its position relative to the text.
Outdenting a range with no leading whitespace to remove does nothing at all: no edit, no undo step,
and no message. However many lines a press changed, one undo restores all of them at once.

Indentation here is not language-aware: the amount is always two spaces, whatever the file type,
and nothing indents automatically as you type.

### Multiple selections

Cmd+D selects the next occurrence of the selected text in addition to the one already selected. With
nothing selected, the first press selects the word under the caret — the same word a double click
picks — and the press after that starts adding occurrences. Matching is exact and case-sensitive:
with `foo` selected, `foobar` is an occurrence and `Foo` is not. A selection spanning several lines
is a valid search term and finds its next multi-line occurrence.

The search runs forward from the most recently added selection and continues from the top of the
file once it passes the end, skipping anything already selected. Once every occurrence in the buffer
is selected, a further press does nothing at all: no change, no undo step, no message.

Every selection is highlighted and shows its own caret. Typing, Backspace, Delete, and paste apply
at every selection at once, and however many the buffer has, one undo restores all of them together.
Arrow keys, Home/End, and shift-extension move each caret independently, keeping the set alive; two
carets that land in the same place become one. Vertical movement with several carets moves each by a
whole line rather than by a visual row, which is the one place a wrapped line behaves differently
than it does with a single caret. Nothing counts the selections on screen — the highlights are the
only indication that there are several.

Cmd+C copies each selection's text joined by newlines, in the order the selections appear in the
file, and Cmd+X does the same and then deletes at every one of them. Cmd+V distributes: pasting text
whose line count matches the number of selections gives each selection its own line, and pasting
anything else puts the whole text at every selection. Every caret is left at the start of what it
received, as it is with a single caret.

Cmd+U drops the most recently added selection, one press at a time. Escape drops all of them at once,
leaving the most recently added as the only caret; a second Escape then clears that selection the way
Escape always has. Clicking anywhere in the buffer, opening the find overlay, saving, and an
automatic reload of an external change each collapse back to a single caret as well. Switching to
another tab and back does not — the selections are still there, like the cursor and the scroll
position.

### Editor plugin bindings

Commenting, indenting, and multi-selection are contributed by editor plugins rather than built into
the editor (see [[editor-plugins]]). Other chords may be contributed the same way.

The editor's own key bindings win, apart from the three it explicitly hands over: a plugin is
otherwise offered a chord only where the editor itself has none, so nothing a plugin does can shadow
saving, undo, find, or any other built-in editing key. The three handed over are Tab, while the
selection spans more than one line; Shift+Tab; and Escape, while more than one selection is active.
If no plugin claims one of them, the editor's own action for it runs instead, so Tab keeps inserting
a tab character and Escape keeps collapsing the selection even when the plugin bound to it
has stopped responding. A plugin chord does nothing while a persona suggestion is pending review,
and nothing while the ephemeral agent query line holds focus — where Tab still completes a persona
name — exactly like every other keystroke in those states.

A plugin may change the buffer's text and the selections, and nothing else — it cannot save, scroll,
rename, close, or open anything. Its change lands as a single undo step. If a plugin answers with
something that does not fit the buffer, nothing is applied at all: the text, the selections, and the
undo history are left exactly as they were, that plugin stops responding for the rest of the
session, and one line naming it and the reason appears in the notifications tab.

### Scrolling

The editor body scrolls vertically within the tab. After typing, the scroll position stays where it
was — the view does not jump to the top of the document.

After any cursor movement (typing, arrow keys, mouse click, page up/down), the caret is scrolled
into view to ensure it remains visible. Moving the cursor to a different line or column triggers the
scroll; staying in position does not. What comes into view is the whole screen row the caret lands
on, not the caret alone: a cursor movement can never leave the line the caret is on clipped at the
top or bottom edge of the view, or off the page entirely.

Keyboard cursor movement keeps this scrolling smooth at the edges of the view. When the caret sits
on the first or last visible row, or has been scrolled out of view entirely (for example with the
mouse wheel), pressing ↑/↓ moves the cursor a single visual row from where it was and the view
scrolls by that same single row to bring the caret back into sight — the cursor never jumps to the
start or end of the document from an arrow press. Scrolling this way advances by screen rows, not
by whole buffer lines: a soft-wrapped line at the edge of the view is crossed one row per press,
exactly as it is in the middle of the view, so holding ↓ through a wrapped paragraph scrolls it
smoothly rather than a whole wrapped line at a time. Each press at the edge scrolls the view by
exactly one screen row, so the caret keeps its place against that edge instead of drifting past it
as the view falls behind. A row that is only partly visible at the edge counts as not visible: the
view brings it into place before the press resolves, so ↓ at the bottom of the view behaves exactly
like ↑ at the top of it. Only when there is nothing left to scroll —
the view is already at the top or bottom of the document — does the press fall back to moving a
whole line.

PageUp/PageDown still move a viewport's worth of buffer lines rather than screen rows, so a page
through heavily wrapped text covers more than one screen.

Switching away from an editor tab and back leaves its scroll position exactly as it was, even if the
cursor is outside the visible viewport when the tab was left. Returning to the tab does not snap the
view back to the caret — only an actual cursor movement while the tab is active does that. The caret
comes back on the same line and column it had, and returning the focus to the tab never pulls the
view to the top of the file. This holds however the tab left the screen: focusing a different tab in
the same pane, or, in a split, being replaced by another tab in its own pane while the focus sits in
the other one.

Clicking a `path:line` link in the transcript (see Transcript) opens the editor with the cursor
already on the target line, scrolled to the middle of the tab so the surrounding context is visible
on first open. Subsequent cursor movement in that tab follows the normal into-view scrolling above.

### Finding a line

Cmd+F opens a find overlay at the bottom of the editor tab, with its own focused text input
whose placeholder, also its accessible name, is "Search buffer". It searches the tab's own buffer —
the lines as they are right now, including unsaved edits — and nothing else: not the transcript, not
other tabs, and not files on disk. Reaching another file is still Quick Open's job (see
[[quick-open]]). The browser's own find bar never appears. Pressing Cmd+F again in the overlay's
input selects the whole query, so typing replaces it. Ctrl+F is unaffected and keeps moving the
cursor one character to the right.

Typing matches lines that contain the query as a contiguous, case-insensitive sequence and lists up
to ten results, best-scoring first. Each row is the line's 1-based number, dimmed, beside the line's
text with the matched characters emphasized. A
line too long for the overlay is clipped with an ellipsis rather than wrapped; its number and the
jump still identify it. Matching is contiguous, case-insensitive substring matching, with no regex,
case, or whole-word options. Case-insensitive matches emphasize their original text even when
lowercasing changes a character's length. Two identical lines appear as two rows with their own line
numbers, in first-in-file order.

↑/↓ move the highlighted row and immediately move the editor cursor to that line, scrolling the
buffer behind the overlay so the match sits about one quarter of the editor body's height below its
top edge. Clicking a row does the same and keeps focus in the overlay's input. Return closes the
overlay and leaves the cursor on the highlighted row's line, with focus back in the buffer. After
arrowing to a result the cursor is already there, so Return closes the overlay without scrolling the
buffer; if the query was typed and no row was navigated to, Return first moves the cursor to the
highlighted (first ranked) match. With no matches, Return just closes the overlay. The cursor move is not an edit: it never dirties the buffer and never becomes
an undo step, so an undo right after a jump undoes the last real edit.

A match too close to the end of the file to reach the quarter mark still gets there, rather than
staying at the bottom of the view behind the overlay. The buffer scrolls past its last line into
empty room below it, and that room is exactly as tall as the preview needs: none at all when the
file's own lines are enough. The room has no gutter number and no text, a press in it does nothing,
and it never dirties the buffer. It stays when the overlay closes, so closing still leaves the view
where it was. Scrolling back up gives it back: the room shrinks to the part the view still reaches
into and is gone once the last line is back at or above the bottom edge. Only a find preview adds
it; typing, cursor movement, and ordinary scrolling never do, and switching away from the tab and
back keeps whatever room the restored scroll position needs. The run-out is an empty element after
the buffer's rows, grown by `positionCaretAtQuarter` and trimmed on body scroll by `trimRunout` in
`web/src/editor/find-runout.ts`.

While the cursor sits on the highlighted row's line, the buffer behind the overlay highlights that
row's matched characters the same way the overlay row emphasizes them: the accent background with
the text in the background color, over any syntax color. Only the highlighted row's match is painted,
not other occurrences on the line or other rows' matches, and it moves as the highlighted row moves.
A typed query nobody has navigated to yet paints nothing in the buffer until the cursor reaches its
line. The highlight is presentation only and never changes the text, cursor, or selection. It goes
away as soon as the overlay closes.

Escape closes the overlay and leaves the cursor on the last previewed line, with focus back in the
buffer ready to type. Closing the overlay never scrolls the buffer: the view stays exactly where it was. Escape closes the overlay the same way when focus has moved back into the
buffer while it is open; that Escape only closes the overlay and does not also collapse a selection.
Switching away from the editor tab also closes it; returning to the tab shows
no overlay, and Cmd+F opens a fresh, empty one. Nothing about the overlay — its query or its
selection — survives a close.

An empty query shows a "type to search" hint with no rows, and a query matching no line shows
"No matching lines". While a persona suggestion is pending review (see In-editor persona
suggestions), Cmd+F is suppressed along with every other keystroke.

### GitHub syncing

A file is kept automatically synced with its repository's default branch on `origin` when two conditions hold: its
project-relative path is covered by the application config's sync-paths setting (see Application
Config), and the governing checkout is on its default branch (described in the next paragraph). Both
conditions are decided automatically — there is no button or toggle anywhere in the editor to turn
syncing on or off for a file, and nothing a user can do to a file makes it sync when either
condition fails. The path condition is the one that is configured: each entry in the list
is either an exact file path, a directory path written with a trailing slash (covering every file
under that directory, at any depth), or a wildcard pattern using `*` to stand in for a single path
segment (for example `product/backlog/*` covers files directly inside that directory but not in a
subdirectory of it, while `product/plans/*/*` covers files exactly two directories deep).

The second condition is that the governing checkout is confirmably on that checkout's
repository's default branch — the branch its remote points its default at, falling back to
`master` or `main` when the remote's default branch cannot be determined. The governing checkout
is the checkout containing the root of the file navigator the file was opened from, but only while
that navigator's root is the project directory itself or a directory inside it — the region the
config-path half of the rule is matched against. A navigator rooted above the project (browsing the
project from its parent directory) lists project files while showing a different repository's
branch, or none at all, and so governs nothing. For it, and for a file opened with no navigator
involved (a shell tab's edit command or a saved-tab restore), the governing checkout is the app's
project launch directory itself. A file navigator that has not yet finished loading the branch
information for its current root — a tree just opened, or just re-rooted — cannot govern the
decision either, and such an activation also follows the project launch directory rather than
counting as off-primary; on a large repository that load takes long enough to be noticeable, and
without this a file activated immediately after opening a tree would open unsynced while the same
activation a moment later would not. A detached-HEAD checkout, a checkout outside any git
repository, or any git failure all count as off-primary and disable syncing. When either condition
is not met, the file opens instead as an ordinary editor tab against the real file where it lives —
its saves commit and push nothing — with no sync status icon, and nothing else announces the
difference: the absent icon is the entire signal. Each eligible open checks the governing checkout's
current branch, even if the navigator header still shows a previous branch. After a shell switch
from `master` to a feature branch, the first open uses the local checkout. A synced tab already
open when the checkout switches branches keeps its sync behavior.

Every file that does sync is edited from inside a single shared workspace dedicated to syncing,
separate from the main project checkout and from any agent workspace. A config-listed file that does
not sync — because the governing checkout is off its default branch — is edited in the project
checkout itself, and never reaches that workspace. The shared workspace is created the first time
any file is opened through syncing, and is reused for every other synced file opened afterward —
opening a second synced file never creates a second copy of the shared workspace. It persists for the life of the application, not just for as long as any one synced tab
stays open.

The shared workspace pulls from and pushes to the same default branch the second condition checks
against: the branch its own worktree records as the remote's default. When that cannot be determined,
it falls back to the branch the shared workspace has checked out, and then to `master`. The branch
is worked out once, when the shared workspace is ready, and used for every sync that follows; a
workspace discarded after a failed provisioning attempt works it out again once the fresh one is
ready. Below, "the sync branch" means this branch.

If the shared workspace does not exist yet when a synced file is opened, its editor tab opens
immediately showing a loading state instead of content, and only loads the file's real content once
the workspace is ready. While the tab shows this loading state, its sync status icon spins to
communicate that syncing is in progress. If provisioning fails, the failed workspace is discarded;
the next open, save, or manual resync starts a fresh provisioning attempt without requiring an
application restart. Opening a synced file — or another synced file finishing a save — also pulls
the latest sync branch from `origin` into the shared workspace; any other open, unmodified synced tab whose
file changed as a result refreshes automatically, exactly like an ordinary external file change (see
"Live reload of external changes"). A synced tab with unsaved changes is left alone, same as always,
and its next save shows the overwrite prompt instead of writing over the pulled content. Every pull
into the shared workspace re-checks every open synced tab straight away rather than waiting for the
file change to be noticed. The shared workspace is a worktree of the project repository, checked out
detached at the remote's default branch and sparse to the `product/` directory, so it starts at the
latest synced commit and holds only the files git-sync is configured to sync. It shares the
repository's objects and remote rather than cloning a second copy.

If setup is cancelled while Git is looking up the starting commit, Janissary skips worktree creation. If Git is adding the worktree, Janissary stops the add. If the add has finished but setup is still in progress, Janissary stops before making the workspace available. Cancellation reports `git worktree add cancelled.` and removes any partial worktree from Git and disk so the next attempt can reuse the same location.

Saving a synced file writes and confirms the save exactly as an ordinary save does — the "Saved"
flash is not delayed by anything that happens next. After that, the saved file alone is committed
with the message `sync: <filename>` (the saved file's name); nothing else changed in the shared
workspace goes into that commit. The shared workspace is then brought up to date with the sync
branch on `origin`, and the commit is pushed to that branch. The push skips the repository's push
hooks, so a hook the project defines cannot reject or delay a sync. If updating with it fails, including because
of a conflicting remote change, the local save and its commit remain in the shared workspace, the
push is skipped, and the sync enters its error state. A later manual resync retries the update
without silently replacing the saved content with the remote version. Any failure of this
save-triggered sync, including a rejected push, is also posted to the notifications tab as
`Could not sync <filename>: <reason>`, where the reason is the first line of git's error. When that
error runs longer, the whole of it is kept in a file the line links.

When a save creates a commit and the push succeeds, the notifications tab credits the originating editor with `Committed to origin: <git summary>`. If Git provides no summary, the line reads `Committed to origin`. A save cycle with no new commit adds no success notification. A successful commit is reported even if a later cycle owns the sync icon, provided the originating editor is still open.

Sync cycles from opens, saves, and manual resyncs run one at a time in request order across all synced files. Each Git command, including branch discovery and failure recovery, has a 60-second deadline. A timed-out command is stopped before the cycle reports failure, and the cycle finishes its bounded recovery before the next begins. A failed cycle does not prevent later requests from running. When the application shuts down, its active Git command is cancelled and queued cycles finish without starting more commands. Waiting for another file's sync does not delay the local save confirmation.

When several sync cycles overlap for one editor, only the latest cycle for that still-open tab updates its status icon or reports a save failure under that tab. Closing an editor and opening another under the same tab label does not transfer the older cycle's status to the new editor. Every completed pull still refreshes all open synced files it may have changed.

The metadata header's connections-status button area also shows a status icon for a synced file,
reflecting whether that file's sync is currently being provisioned, syncing, synced, or has hit an
error. A sync error (for example a network problem, an authentication failure, or a conflicting
remote change) never blocks editing or shows a dialog; it only
changes the status icon and is otherwise reported through the notifications tab.

Git sync disables terminal credential prompts. If a pull or push needs a username or password that Git cannot obtain automatically, the sync reports an authentication error. The worktree's starting ref lookup, sparse checkout and removal each have a 60-second deadline.

While the icon shows synced or error, clicking it manually pulls the latest sync branch from `origin` into
the shared workspace again, or reprovisions the workspace if its initial clone failed. This is the
same sync an open or a save-triggered cycle already runs, showing
syncing while that's in flight. If the pull brings in a change and the tab has no unsaved edits, the
fresh content loads automatically; if it does have unsaved edits, the change is remembered and
surfaces as the usual overwrite-confirmation prompt the next time the tab is saved. Clicking the icon while it shows
provisioning or syncing does nothing, since either state means no pull can start yet.

### In-editor persona suggestions

An editor tab can ask an AI persona for a change to the text it is editing and apply the answer
inline, without leaving the buffer and without opening a monitor reporting tab (see [[monitoring]]
for that separate, batched flow — both read the same live buffer, but this one is a single-shot
request fired directly from the editor).

A request is entered in an ephemeral agent query line, not as buffer text. Pressing `>` while the
caret sits at the very start of an otherwise-empty line opens the query line inline, right at that
line's on-screen position, visually distinct from ordinary buffer rows — including showing no line
number in its gutter, unlike every ordinary row. Lines after the query row keep the gutter numbers
they would have shown if the query row's line were not present, so the query reads as an insertion
between two lines of real text rather than a replacement of one of them; typing `>` anywhere else —
mid-line, after other text, or when it would replace a selection — inserts a literal `>` exactly as
before. Because the query line is not buffer text, it is never saved to disk, never counted toward
whether the tab is dirty, and never sent to a monitor watching the buffer's live draft; opening,
typing in, or closing it leaves the buffer exactly as it was. One consequence of triggering only on
an empty line: a Markdown blockquote whose `>` is meant to be the very first character of an empty
line can't be typed by pressing `>` first — type the blockquote's body first, then insert the
leading `>` once the line is no longer empty.

Editing the buffer and editing the query line are interchangeable while the query line is open:
clicking into the buffer moves keyboard focus there so ordinary typing edits the document, and
clicking back into the query row moves focus back to it, all without closing the query line or
losing either one's text. Only whichever one currently holds focus shows a caret.

The query line shows a `>` prompt marker. The request itself follows the same shape as before: the
name of an available persona immediately after the `>`, then the request text, for example
`> assistant rewrite this paragraph in one sentence`. Typing `>>` at the start of the query is a
shorthand for `> assistant`, naming that persona without typing its name out. The personas offered
here are the ones written for in-editor requests, a separate set from the personas `monitor`
offers — a persona made for watching a transcript and one made for editing a buffer are different
jobs. While the caret sits in the persona-name word right after `>`, pressing Tab completes it
against the available persona names — this is the only place the editor completes anything; it
does not add general word-completion elsewhere in the buffer. Once the query is a complete, runnable
request, pressing Tab anywhere else on it instead moves keyboard focus to its status pill,
highlighting it; pressing Enter while the pill holds focus sends the request, the same as clicking
it. Any other key clears the pill's focus and returns to ordinary editing of the query text.
Shift+Enter inserts a line break in the query instead of sending the request, so a query can span
several lines; a paste or IME commit while the query line is focused lands in the query text rather
than the buffer.

Apart from Tab and Enter, the query line accepts the same keybindings as the main buffer:
Left/Right/Home/End and Backspace/Delete edit the query text; Cmd+S (Ctrl+S) saves the editor file,
the same as saving from the buffer; Cmd+Z (Ctrl+Z) undoes and Shift+Cmd+Z (Shift+Ctrl+Z) redoes,
scoped to the query line's own edits — a fresh query line never inherits undo history from a
previous, already-closed one; Cmd+A (Ctrl+A) selects all of the query text; Cmd+C/Cmd+X
(Ctrl+C/Ctrl+X) copy and cut the selection; and Cmd+Left/Right/Up/Down and the Ctrl emacs subset
move the caret the same way they do in the buffer.

Up/Down arrows move the cursor within the query's lines when there is a neighboring query line to
move to. Pressing Up on the query's first line, or Down on its last line, instead moves keyboard
focus into the buffer, landing on the line just above (Up) or below (Down) the query's anchor line,
at the same column — the same as if the query line weren't there. The reverse works the same way:
pressing Up or Down in the buffer, when it would land the cursor exactly on the query's anchor
line, instead moves focus into the query line, landing on its last line (moving up) or first line
(moving down) at the same column. Either direction is a no-op where there's no line to cross onto —
Up/Down at the query's edge when the anchor sits at the document's first or last line, same as
before.

Pressing Enter, Ctrl+Enter (Cmd+Enter on macOS), or clicking the `run` pill all send the request
once it is a valid `> <persona> <prompt>`; any of them while the query isn't yet runnable is a
no-op — Enter in the query line never inserts a buffer newline, since keyboard focus is in the
ephemeral query, not the buffer. Escape closes the query line at any point, discarding whatever was
typed and returning keyboard focus to the buffer at the line the query was anchored to, with nothing
inserted. If a request had already been sent and is still awaiting a reply, closing with Escape
discards that reply when it arrives — no pending review panel opens from it. The named persona is
primed with the editor's current buffer content exactly as it
stands at that moment — including any unsaved edits, and excluding the query text itself, since it
was never part of the buffer — plus the request text.

An editor persona query goes through the tab's core ACP pipeline under the persona's role, so it
uses that role's session, grants and primer rather than opening anything of its own. No connection
is created for the persona. A persona sharing a role with an earlier query continues that role's
conversation in the tab; a persona with a different role uses that role's own core session. The
persona body, the hunk format for the reply, the current buffer content and the request line are all
sent on every request, including the first. A second query fired while that role already has a
prompt running doesn't queue or cancel it: it surfaces `ACP: a prompt is already running.` through
the `<persona>: <message>` notification while the active prompt carries on untouched.

With no persona-owned session, there is nothing for the editor to drop when an agent fails to start
or exits: no `<persona> (acp)` connection row disappears and no per-persona exchange is discarded.
A query that fails, including one whose agent dies mid-request, reports through the same
`<persona>: <message>` notification as any other failed query. A fatal loss ends the role's core
session, so the next query under that role starts fresh; a failure that leaves the session viable
leaves it open for later queries. There is no separate notification for a persona agent that dies
between requests, since the editor holds no session for that persona. The role's core connection
row closes through the ordinary connections controls (see [[connection]]).

The persona may propose one or more edits anywhere in the file, not only at the request line's own
location. Every proposed change previews inline at once, directly in the buffer at the position it
would apply: the lines it would remove are struck through in the diff "remove" color, immediately
followed by the lines it would insert, shown in the diff "add" color with a `+` in place of a line
number. When two or more changes are proposed at once, a banner above the buffer reads "Accept or
decline each change below" along with a count of how many of the proposed changes remain unresolved;
when only a single change is proposed, the banner is not shown — its own inline accept/decline icons
are the only affordance needed.

Each proposed change's inserted lines carry their own thumbs-up/thumbs-down icon pair, right-aligned
on the last inserted line — the same icons and click-to-resolve interaction as a monitor reporting
tab's suggestion (see [[monitoring]]). Clicking thumbs-up applies that one change; thumbs-down drops
it; either resolves that change independently of any others still pending, which keep previewing
until resolved in turn — there is no required order. Each accepted change is its own undo step, the
same as a plugin's change: an undo right after an accept restores the buffer exactly as it was
before that accept, and the edits made before the request stay in place for later undos to reach.
Accepting a change leaves the caret, and any other selections, where they were, pulled back to the
nearest position that still exists if the change shortened their line or removed it. A change whose
text no longer matches the buffer is dropped without touching the buffer or recording an undo step,
and declining a change never writes to the buffer at all. A control for a change that is no longer
pending is ignored: clicking it does nothing and leaves the buffer and the remaining changes
untouched. While any change is pending, every keystroke
other than the accept/decline clicks is suppressed rather than reaching the buffer, so editing is
blocked until the whole set is resolved. Switching to another tab and back leaves the pending set
exactly as it was.

Only one request may be in flight (or awaiting resolution) per editor tab at a time; firing another
request while a suggestion is still pending is ignored until the current one is fully resolved.

Once every proposed change has been accepted or declined, the query line closes only if at least one
change was accepted. If every change was declined, or the persona had nothing to propose, the query
line stays open with its text intact so it can be edited and retried.

If the named persona doesn't exist, the request fails, or the persona's reply proposes no change at
all, a notification appears in the notifications tab naming the persona and the outcome, and the
buffer and the query line's text are left untouched.

A status pill, styled as a colored badge (matching the agent-color badge shown on a cross-tab
notification) and right-aligned at the end of the row, is rendered on the query line, tracking its
progress: `agent?` before a known persona has been named, `query?` once the persona is named but
no request text has been typed yet, and `run` once both are present — clicking `run` sends the
request, the same as pressing Ctrl+Enter (Cmd+Enter on macOS), or pressing Enter while the pill
holds keyboard focus (see above). While the request is in flight the pill reads `running...`; if
the reply proposes no change at all, or the request fails before a reply arrives, it reads
`no suggestion` until the query is edited. A failed request clears its in-flight state, so another
request can be sent from the same query line afterward. While a proposed change is pending
accept/decline, the pill is hidden — the pending-change prompt above the buffer is the request's
state at that point, and the buffer's own caret is suppressed while the query line holds keyboard
focus.

Nothing about an in-editor suggestion is saved or restored — like the rest of an editor tab's state,
it exists only in memory for as long as the tab is open. The query line follows the same rule: it is
never persisted or restored across a relaunch.
