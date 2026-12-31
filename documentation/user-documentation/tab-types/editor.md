# Editor

This page covers every shortcut, rule, and exception in the editor. If you're new to it, start with [Text Editor](/user-documentation/getting-started/text-editor).

`edit <file>` opens a plain-text editor in its own tab:

```
edit src/main.ts
edit src/main.ts:42         opens with the cursor on line 42
edit notes/new-idea.md      the path doesn't have to exist yet
```

Your `edit` command shows up in the transcript of the tab you typed it in, with no output of its own, and the new editor tab takes focus. Typing `edit` with no file prints `Usage: edit <file>`.

For a bare valid runscript name, `edit deploy` opens the existing project script at `.janissary/scripts/deploy.rs` when no exact file named `deploy` exists in your working directory. A missing runscript prints `No runscript named "deploy".` and doesn't create a file. If the script exists but can't be read, you get `Could not read runscript "deploy".` Explicit paths and names with extensions keep the usual behavior.

An existing file must be text and at most 16 MiB. Anything larger is refused with `edit: <file> is <size> — too large to edit in-app (limit 16 MB).` A file that isn't valid UTF-8 or that contains NUL bytes is refused as well. The check runs again each time the editor loads a file, so a file that has become invalid since its tab opened is refused then too.

The tab shows the file's name, size, and location in a header, with the editable buffer below.
Typing, arrow keys, `Home`/`End`, `PageUp`/`PageDown`, mouse clicks and selection, and paste all
work as you'd expect. The reveal, save, commit, connection, sync, and Split controls that are available stay grouped at the right edge of the header. The save button is enabled when you have unsaved changes and dimmed when the buffer is clean.
Long sentences wrap between words when they reach the editor's edge. A single token wider than the editor can still break so it doesn't create horizontal scrolling.

You can also land in an editor by clicking a `file.ts:42`-style link in any transcript — the file opens with the cursor already on that line, centered in view — or from the [file navigator](/user-documentation/tab-types/file-navigator) with `Shift+Enter` on a file. `Shift+Enter` is the tree's edit gesture, so a Markdown file opens its rendered preview and a video or audio file goes to your system's player instead.

![An editor tab: syntax-highlighted TypeScript under the metadata header, with the Save control lit to show the buffer has unsaved changes.](/screenshots/editor-tab.png)

## Jump to a line in a file you already have open

If the file is already open in an editor tab, `edit` focuses that tab instead of opening a second one. Add a line number and the cursor moves to the start of that line, any selection is dropped, and the line scrolls into view:

```
edit src/main.ts:120
```

That happens on every request, even when you name the same line as last time, so you can scroll away and run the same command to come straight back. Leave the line number off and the cursor stays where it was.

## Focus stays in the buffer

<img class="agent-float" src="/agents/hamza-south.png" alt="" />

Click anywhere in the editor body, including the empty space below the last line, and typing keeps working. Clicking on a line of text moves the cursor there; clicking on empty space doesn't move the cursor, but doesn't take focus away either.

Double-click a word to select it. Triple-click, or click the line number in the gutter, to select the whole line; dragging after either extends the selection a line at a time. `Shift`-click extends the selection from where it already starts.

While you drag a selection, moving the pointer off the editor tab freezes the selection at the last position reached inside the tab. It does not jump to the start or end of the buffer, and it follows the pointer again once the pointer returns over the tab.

With text selected, press `Cmd+I` on macOS or `Ctrl+I` elsewhere to start a new chat with that text. Right-clicking opens the app's default menu and leaves the selection in place. It offers **Copy**, **Paste**, and **Paste from clipboard…**, followed by **Search for this** and **Chat about this** when text is selected. With no selection, **Copy**, **Search for this**, and **Chat about this** are absent, but the menu still offers **Paste** and **Paste from clipboard…**. Paste targets the editor buffer even though the pointer is over rendered text. See [Right-click menus](/user-documentation/getting-started/context-menus) for the other menu behavior.

A plain click on the header (the file name, size, or location) puts focus straight back in the buffer once you release the mouse, so your cursor and typing pick up right where they were. If you drag to select header text instead, for example to copy the file's path, focus stays in the header so the selection sticks.

## Reveal the file in the file navigator

Click the **Reveal in file navigator** folder icon at the start of the editor's header actions to find the file you're editing in the [file navigator](/user-documentation/tab-types/file-navigator). The tree opens at the file's place, or the one already open moves there: the folders above the file expand, its row is selected, and the keyboard moves into the tree so the arrow keys work straight away. When the tree is docked, the editor stays visible beside it. A tree in the center strip becomes the active tab instead, so the editor goes behind it.

For a local file, the tree roots at the workspace clone that contains the file when there is one. Otherwise it roots at the project root when the file sits strictly inside it, or at the file's own directory, where the file is a single row with nothing to expand.

A remote file is a cached copy opened from a file navigator on a remote host. The reveal goes back to that navigator, selects the file at its current root, and doesn't move the navigator, since that navigator is the file's only route to the remote host. If the tree was re-rooted inside the workspace and the file now sits outside the current root, it first re-roots to the workspace root and then selects the file. A navigator that has been retargeted leaves the cached copy with no route back, so the icon is blocked just as it is after the navigator closes.

A file synced with GitHub is revealed inside the shared git-sync worktree that holds it. The tree shows that copy, with no mapping back to your main checkout.

If the file, or a folder above it, has disappeared from disk since you opened it, the click still opens or retargets the tree as usual. The missing row selects nothing and nothing is reported. A root that is no longer a folder is different: nothing happens, no tree opens, and no open tree moves.

A click on this icon is the one header click that doesn't put focus back in the buffer, because the tree keeps it. That's the point: the next arrow key should move through the tree, not the text. Every other click in the header behaves as it always has.

The tree takes the keyboard when the file's row arrives, which on a large or remote tree can take a moment. If you move the tree's cursor or press a row after asking for the reveal, your choice wins: the pending reveal is dropped and changes nothing, and the row you picked stays selected. A press from before the reveal request doesn't drop it, so you can work in the tree and then reveal a file.

The icon is dimmed and inert when it has nowhere to take you, and its tooltip says why. On a new file that hasn't been saved yet it reads `Reveal in file navigator (save the file first)`; saving the file makes the icon available again. On a remote file whose navigator has since closed it reads `Reveal in file navigator (reopen from a remote navigator)`; reopening the file from a remote navigator gives it a route again.

On macOS, `Cmd+Shift+E` in the buffer does exactly what clicking the icon does. Elsewhere the icon is the only route, because `Ctrl+Shift+E` keeps its editor meaning and extends the selection to the end of the line.

There is no command and no right-click entry for this action, and it never reports an outcome as a notification: you either see the tree change or nothing happens. The icon's blocked state is recomputed whenever the tab updates, so a source navigator closing dims the icon right away without reopening the editor.

On a narrow pane, the header's whole actions group wraps to its own line instead of being clipped.

## Keyboard input

Typing, arrow keys, `Home`/`End`, `PageUp`/`PageDown`, and the usual editing keys all work as you'd expect, including holding a key down to repeat it. `Shift` with any arrow extends the selection, the same in both directions.

The chords you already know from other editors work too:

| Key | Action |
|---|---|
| `Cmd+A` | Select the whole file |
| `Cmd+C` / `Cmd+X` | Copy / cut the selection |
| `Cmd+S` | Save the file |
| `Cmd+Shift+E` | Reveal the file in the file navigator |
| `Cmd+Z` / `Cmd+Shift+Z` | Undo / redo |
| `Cmd+←` / `Cmd+→` | Start / end of the line |
| `Cmd+↑` / `Cmd+↓` | Start / end of the file |

A set of emacs-style keys answers as well, for a keyboard without those chords:

| Key | Action |
|---|---|
| `Ctrl+A` / `Ctrl+E` | Start / end of the line |
| `Ctrl+B` / `Ctrl+F` | Cursor one character left / right. `Ctrl+F` moves right here; `Cmd+F` opens find |
| `Ctrl+N` / `Ctrl+P` | Cursor one visual row down / up |
| `Ctrl+D` | Delete the character after the cursor |
| `Ctrl+K` | Delete from the cursor to the end of the line |
| `Ctrl+Y` | Paste back what `Ctrl+K` cut |
| `Ctrl+S` | Save the file |
| `Ctrl+Z` / `Ctrl+Shift+Z` | Undo / redo |
| `Ctrl+Home` / `Ctrl+End` | Start / end of the file |

Note that `Ctrl+A` and `Ctrl+D` mean something different here than they do in a [file navigator](/user-documentation/tab-types/file-navigator): in the editor they move to the start of the line and delete forward.

The app's other shortcuts keep working while you type. `Cmd+Shift+[` and `Cmd+Shift+]` switch tabs, `Ctrl+←` and `Ctrl+→` move this tab along the strip, `Ctrl+G` opens the tab navigator, `Ctrl+R` the command history picker, `Cmd+P` [Quick Open](/user-documentation/command-bar/quick-open), and `Cmd+T` a new shell tab. Where a chord means something in both places, the buffer keeps its own: `Ctrl+A` and `Ctrl+E` stay the start and end of the line, so no task picker or queue popup opens from here, `Ctrl+P` and `Ctrl+N` move the cursor, `Escape` collapses the selections, and `Cmd+F` opens the line search below.

A picker opened that way appears over the editor and takes every keystroke while it is up. Nothing you type reaches the file, pasting does nothing, and the caret is hidden until you close it, at which point the caret is back and you can type again.

A long line wraps across several visual rows instead of scrolling horizontally. `↑`/`↓` (or `Ctrl+P`/`Ctrl+N`) move the cursor one visual row at a time, so crossing a wrapped line takes as many presses as it has rows on screen; once you reach the wrapped line's first or last row, the next press continues into the line above or below it.

Typing with an IME — composing characters from several keystrokes, as Japanese or Chinese input methods do — works normally: the editor waits for composition to finish before applying what you typed.

## Comment and uncomment code

Press `Cmd+/` to comment the lines your selection covers. With no selection, it comments the line under the caret. Press `Cmd+/` again to remove the same comment, and use `Cmd+Z` to undo the whole change in one step.

JavaScript, TypeScript, and JSON use `//`. Ruby, shell scripts, Python, YAML, and plain text use `#`. Markdown and HTML wrap the selected lines in `<!-- -->`, while CSS uses `/* */`. A file with an unknown extension, or no extension, is left unchanged.

Line comments align at the least-indented selected line, so the block keeps its relative indentation. Blank lines in the selection are included, and a line that was blank before you commented comes back blank when you press the shortcut again, indentation and all. If the selection mixes commented and uncommented lines, the shortcut adds one comment marker to every line; the next press removes that one marker again.

## Indent and outdent lines

Press `Cmd+]` to indent and `Cmd+[` to outdent the selected lines by two spaces. With no selection, the shortcut acts on the caret's line. `Tab` also indents a selection that spans more than one line, and `Shift+Tab` outdents in every case. A single-line selection or bare caret still inserts a tab character when you press `Tab`.

Outdent removes up to two leading spaces from each line, so a line with only one leading space can still move left. Blank lines keep their exact contents. Leading tab characters become two spaces on lines the shortcut changes, but tabs inside the text are untouched. The behavior is the same for every file type, and one `Cmd+Z` undoes the whole block.

## Edit repeated text at once

Put the caret inside a word and press `Cmd+D` to select it. Press `Cmd+D` again to add the next exact occurrence, then type once to replace every selection together. For example, two selected instances of `oldName` both become `newName` when you type the replacement.

Matching is case-sensitive and can find a selected fragment inside a longer word. It searches forward, wraps at the end of the file, and stops changing the selection once every occurrence is selected. You can also select text across several lines before pressing `Cmd+D`.

Each selection has its own caret. Typing, `Backspace`, `Delete`, and paste apply at every caret as one undoable edit. Copy and cut join the selected texts with newlines in document order. If pasted text has one line per selection, each caret receives its corresponding line; otherwise every caret receives the full pasted text. Every caret ends at the start of what it received, the same as with a single caret.

Press `Cmd+U` to drop the most recently added selection. Press `Escape` to collapse all of them to the most recent one. A click in the buffer, `Cmd+F`, saving, or an automatic reload also returns to one caret. Switching tabs and back keeps the selections. Arrow keys and selection-extension keys move every caret independently, though vertical movement uses whole document lines when several carets are active.

These editing shortcuts come from editor plugins bundled with the editor. Editor plugins are part of the Janissary build. There is no installation, marketplace, filesystem discovery, or way to load a third-party editor plugin. They are a separate family from [tab plugins](/user-documentation/command-bar/plugins): an editor plugin only answers a shortcut with text edits and selections. It opens nothing and shows no UI of its own. A plugin's implementation is fetched the first time one of its chords is pressed and reused for every press afterward. A session that never presses a plugin chord never downloads that plugin.

Loading a plugin and running its handler each have `1000 ms`. A handler that runs over that limit fails with `handler timed out after 1000 ms`. If one fails, its attempted change is discarded and that plugin stops responding for the rest of the session. An answer that names a position outside the document, or edits or selections that overlap, is refused whole. No part of it is applied, its positions are not clamped to fit, and no undo step is recorded. The notifications feed reports `Editor plugin "<plugin>" disabled: <reason>.`, attributed to the editor tab where you pressed the shortcut, and repeat failures from an already-disabled plugin add nothing further. Other editing features keep working, and reloading the page gives the failed one a fresh start. While a persona suggestion is waiting for review, or while the in-editor persona query line has focus, plugin shortcuts do nothing; `Tab` still completes a persona name in the query line.

These shortcuts run in your browser. Pressing one does not consult the server and needs no network connection to get its answer. Only the failure report above travels to it. When a shortcut has nothing to do, such as `Cmd+/` in a file type with no comment syntax, the press changes nothing: no edit, no undo step, and no message. When no plugin claims a handed-over key, including because its plugin is disabled, the editor's own action for that key runs instead. `Tab` and `Shift+Tab` insert a tab character, and `Escape` collapses the selections again.

## Caret and scroll

The blinking caret marks where text will be inserted. It is an accent-colored vertical line, 2 pixels wide, blinking hard on and off on a 1-second cycle. It sits at the exact character column without shifting the surrounding text. The caret is only visible while the editor tab holds keyboard focus — switching away hides it. It also goes out when focus leaves the editor for another field, such as the file's rename input, the buffer's find field, the command bar, or the other pane, and starts blinking again at the same spot once the editor takes focus back.

Moving the cursor, whether by typing, arrow keys, a click, or paging, always scrolls it into view, and the whole line it lands on comes with it — never clipped at an edge, never left below the fold. Staying in place doesn't re-scroll. At the very top or bottom of the visible area, `↑`/`↓` still moves the cursor by exactly one visual row and scrolls by that same row to keep it in sight, rather than jumping to the start or end of the file. That means the view scrolls by screen rows, not whole lines: holding `↓` through a wrapped paragraph moves down it a row at a time instead of skipping the whole paragraph in one press. Once there is nothing left to scroll — the view is already at the start or end of the file — that same press moves a whole line instead. `PageUp`/`PageDown` always page through buffer lines rather than screen rows, so a page through heavily wrapped text covers more than one screen.

Pasting is the one edit that doesn't move the view. The clipboard's plain text goes in at the caret, replacing any selection, and the caret stays at the start of the pasted text, so the pasted lines appear under the place you were working instead of the view chasing the caret to the end of a long paste. One `Cmd+Z` takes the whole paste back, even for a one-character paste. Clipboard content with no text inserts nothing.

Switching to another tab and back leaves your scroll position exactly where you left it, even if the cursor itself is out of view — only an actual cursor move while the tab is active pulls the view back to it.

## Find a line

Press `Cmd+F` to search the file you're editing. A small input labeled `Search buffer` opens at the bottom of the tab:

```
Search buffer
 171  ### Syntax highlighting
 173  The editor colors text by its syntactic role…
 179  Highlighting composes with the caret and selection…
```

Type a fragment of the line you're after — the characters must appear together in the same order, and case doesn't matter, so `synt` finds `### Syntax highlighting`. There is no regex, case-sensitivity switch, or whole-word option. Up to ten matching lines are listed with their line numbers, and the matched text is highlighted. A line too long for the overlay is cut short with an ellipsis rather than wrapped — its number and the jump still identify it — and two identical lines show up as two rows with their own numbers, in the order they appear in the file.

Press `Cmd+F` again while the input has focus to select the whole query, so typing replaces it.

The highlight follows the matching text in the original line even when lowercasing changes a character's length.

`↑`/`↓` move down the list and the buffer jumps to each line as you go, placing the match about one quarter of the editor's height from the top so you can read below it. That works near the end of the file too: the buffer scrolls past its last line to make room, and the empty space shrinks away as you scroll back up. The matched text is highlighted in the file too, the same way the list shows it, until the search closes. Press `Return` to close the search with the cursor on the highlighted line; if you arrowed to it, the buffer does not scroll. `Escape` closes it and leaves the cursor on the last line you looked at, ready to type. Clicking a row does the same jump. `Escape` still closes the overlay if you've clicked back into the file while it's open.

A query that matches nothing shows `No matching lines`. Clearing it brings back the `type to search` hint.

The search runs over the buffer as it stands, so it finds edits you haven't saved. It only ever searches the file in front of you — not other tabs, not other files on disk — and it finds without replacing. Jumping doesn't count as an edit, so `Cmd+Z` still undoes your last real change. Switching tabs closes the overlay; `Cmd+F` opens a fresh, empty one.

While a persona suggestion is waiting for your review, every keystroke goes to that review, `Cmd+F` included, so the find overlay can't open on top of it.

`Ctrl+F` is not the same key here: it stays the Emacs-style "move the cursor right". In a shell tab, `Cmd+F` opens this same search over the terminal's transcript. See [Search a transcript](/user-documentation/command-bar/transcript-search).

## Saving

<img class="agent-float left" src="/agents/mahir-south-east.png" alt="" />

Click the save button or press `Ctrl+S` / `Cmd+S` to write the buffer to disk. On success a brief
"Saved" flash appears in the header; on failure the error is shown there and the save button stays
enabled. The save atomically replaces the file while keeping its existing permissions, so a failed
write leaves the previous on-disk file and your unsaved editor state intact.

If you save again while a save is still running, unchanged text waits for that same write. If you have edited more, the newer save waits its turn and checks against the preceding successful save, so the editor's earlier write doesn't trigger an overwrite conflict. Edits made after the last requested save remain unsaved. A failed write rejects saves waiting behind it; you can retry afterward. Choosing Save in the close dialog also waits for the requested content to reach disk. A failed save leaves the tab open so you can address the error and retry.

If a save receives no answer before its wait expires, the editor shows `request timed out` and keeps your buffer unsaved. The file may still have been written, so Janissary won't repeat the save automatically; you can save again when you're ready.

A file you opened from a remote [file navigator](/user-documentation/tab-types/file-navigator) saves with the same care on the remote machine. If the replacement fails, the remote file keeps its contents and permissions, and your buffer stays unsaved. The failure arrives as a notification that reads `Could not save remote file: <reason>`.

If the path didn't exist when you ran `edit`, the file shows a size of "unknown" and isn't created until your first save; that first save also replaces "unknown" with the file's real size. Opening that same not-yet-existing path again doesn't focus the first tab the way opening an existing file would; each open gets its own independent, unsaved tab, since none of them has a real file to converge on yet. If you save one of those tabs without renaming it, and another tab already saved a file under that name in the meantime, your save doesn't overwrite it: it picks the next free name in the same folder instead, such as `untitled.md` becoming `untitled-2.md`, and updates the tab to match.

An editor opened on an authorized target that is still missing behaves differently on its first save. That save creates the target and any missing parent folders under its root in one exclusive create. If another process creates the file first, nothing is written, and the usual overwrite prompt appears instead. A save refused by containment, secret, or protected-path rules creates no folder. If that first-save write fails for any other reason, the partial file is removed so no truncated file is left behind, and the write error is reported in the editor.

Beside the save button, the **Commit to origin** icon saves the file and then commits exactly that one file and pushes it to your current branch — the same commit-and-push cycle the [file navigator's](/user-documentation/tab-types/file-navigator) commit uses, with a generated `sync: <filename>` message. The icon spins while the commit runs, turns green on success and red on failure, and each outcome also lands as one line in the [notifications](/user-documentation/tab-types/notifications) tab. Hovering names the branch the push will go to (`Commit to origin (branch <name>)`) plus its current state, the same as the file navigator's own commit button — or just `Commit to origin` when the branch can't be determined. Files on a remote host commit from their navigator instead. Clicking it while a commit is already running does nothing, so a second click can't collide with the first.

If you rename the file while a commit runs, the result still appears on the renamed tab. The color lasts three seconds after the result. When there is nothing to commit, the icon returns to its resting state immediately.

## Renaming a tab renames the file

Unlike other tab kinds, editing an editor tab's label doesn't just set a display alias. It renames the file itself: type `notes.txt` and that becomes the file's actual name. The `rename` command does the same when it runs against an editor tab, and a refusal is then printed as the command's reply as well as sent as a notification. For a file that hasn't been saved yet, this only updates where the first save will write to. A file tab opened from the [file navigator](/user-documentation/tab-types/file-navigator)'s New file action starts with its default name (`untitled.md`, or the next free name) already highlighted in the metadata row, so you can type the real name and press Enter without touching the tab label; pressing Escape keeps the default name. The metadata row's file name itself is also double-click to rename, just like the tab label. For a file that already exists on disk, whether opened as an existing file or saved for the first time from a new one, renaming moves it to the new path right away. The Enter that accepts a typed name never reaches the buffer, so it doesn't insert a line break, and focus returns to the buffer.

Renaming a file from a remote navigator, including a new file you just created there, renames it on the remote machine too, and later saves go to the renamed file. If the remote machine refuses, a notification reads `Could not rename remote file <path> to <name>: <reason>`. When the name is already taken, the reason is `a file with that name already exists`.

Either way, the buffer is never reloaded: your unsaved content, cursor position, and undo history stay exactly as they were, and focus returns to the buffer once the rename finishes. Renaming the same file from the [file navigator](/user-documentation/tab-types/file-navigator) has the same effect on an editor tab that already has it open.

A rename can't replace another file or move the file into a different folder. Its containment check uses a local boundary, never the authorization root an editor carries for saving on a remote host. A local file uses its harness root or launch directory as that boundary, and a remote file uses the directory holding its cached copy, so a remote editor renames by the same local rules and keeps its authorization for later saves. If the name you type is already taken in that folder, the rename is refused with `Could not rename <old> to <new>. The destination already exists; choose another name.` A name containing a path separator, or a name of `.` or `..`, is refused with `Could not rename <old> to <new>. The name contains a path separator; enter a name without folders.` Both show up as a file-operation notification, and the tab and the file stay exactly as they were. Changing only the capitalization of the file's own name is fine. Pressing Enter or clicking away accepts a typed name; if the name hasn't changed, nothing is renamed. Escape keeps the current name.

The reserved name `system` is refused from the tab strip and the metadata filename, regardless of capitalization. The file keeps its name, and the notification reads `Cannot use "system": that name is reserved for the system tab.`

## Closing with unsaved changes

Closing a dirty editor tab — × button, `Cmd+W`/`Ctrl+W`, or `close` (including `close <name>` typed in another tab) — asks first: "Do you want to save changes to this file?" with **Save** (the default), **Don't Save**, and **Cancel**. Press `y` to save and close, `n` to close without saving, or `Escape` to keep the editor open, make it current, and continue editing. The dialog is modal; input elsewhere is blocked until you choose.

The dialog belongs to the tab it was raised for, not to whatever is in front of it. Tabs opening, closing, or reordering behind the dialog do not redirect a single button, so **Don't Save** always means the file you were editing. If that tab is gone before you answer, the dialog steps aside on its own and closes nothing in its place.

**Save** closes the tab only once the file is written. If the save doesn't succeed — the server reports an error, or the file changed on disk and you get the overwrite prompt instead — the dialog steps aside, the tab stays open with your changes intact, and focus returns to the buffer so you can see what happened. Close it again once the save goes through.

While a save is pending, **Save** is disabled, including its keyboard shortcuts. You can still choose **Cancel** or **Don't Save**. Cancelling keeps the tab open even if the write later finishes. A cancelled save cannot close another tab or dismiss a later close prompt; it may still finish writing the file.

## When the file changes outside the editor

Janissary watches the file behind an open editor tab for changes made by anything else, another process, a git checkout, another tool. If your buffer has no unsaved changes, the new content loads automatically and your cursor stays on the same line. The watch stays attached across atomic replacement and across deletion followed by recreation, so changes after the file comes back still load, or prompt, as usual. If you opened the file through a symlink, changes to the file it points at load too.

A file you opened from a remote file navigator is watched on its own host, so a change made there loads the same way. This works for as long as the editor can still save back to that host. If the changed file can't be read or has grown past the editor's size limit, the editor keeps the content it has.

This continues after you save, including after repeated saves. Your own save does not trigger an external-change reload or an overwrite prompt.

Your typing always wins if you start editing while Janissary is still reading an external change. The in-progress reload cannot replace your new text. If several external changes arrive close together, only the newest completed read can update a clean buffer.

The same applies while a file is first opening: a newer external read takes precedence over the original load, and typing before that load finishes stays in your buffer. The latest successful read remains the version your next save checks against.

If you do have unsaved changes, your edits are left alone. The next time you try to save, a dialog appears instead: "This file changed on disk. Overwrite it with your changes?" with **Overwrite** and **Cancel**. Overwrite writes your buffer over the external change; Cancel leaves your buffer as it is, still unsaved, and shows the same prompt again on your next save attempt. Either answer puts focus back in the buffer, ready for you to keep typing.

Every save also checks the file on disk at the moment you save. If the file no longer matches what your buffer was loaded from or last saved as, nothing is written and the same dialog appears, even if the change was never picked up while it happened. A save can't quietly replace content you never saw. For a remote file, that check runs on the remote machine, and a refused save changes neither the remote file nor your local copy.

As you type, the editor also keeps a transient, unsaved copy of your buffer synced to the server a moment after you stop, so a [monitor](/user-documentation/automation/monitoring#what-a-monitor-sees) watching the tab can see your in-progress edits without you having to save. The monitor gets the full buffer the first time, then a size-capped diff only when the content changes. That draft is never written to disk and never shown back in the editor; it's cleared the moment you do save.

If the connection drops, a monitor may temporarily see an older draft. Once reconnected, the current draft is sent again automatically, even if you have stopped typing.

If a draft send fails or receives no answer before its wait expires while the connection stays open, the editor retries a few times. A later edit starts fresh retries; if they are exhausted, the current draft will be sent again after another edit or reconnection.

## Syntax highlighting

<img class="agent-float" src="/agents/orhan-south-west.png" alt="" />

Markdown, JavaScript, TypeScript, and JSON files are colored by syntax, chosen by file extension (`.md` and `.markdown`, `.js`, `.mjs`, `.cjs`, and `.jsx`, `.ts`, `.tsx`, `.mts`, and `.cts`, and `.json`); anything else renders as plain text. Highlighting keeps up with your edits without slowing typing down — including when several editor tabs are open on files of the same language, since each tab highlights on its own — and is skipped for very large buffers (over 10,000 lines or 1 MB) so they stay responsive.

JavaScript and TypeScript symbol operators use the active syntax theme's operator color. Symbols inside strings, comments, regular expressions, and recognized named identifiers keep their existing syntax colors. The diff tab shares this treatment.

One theme applies to every editor and diff tab at once. Switch it with `syntax theme <name>`, or run bare `syntax theme` for a picker — the choice persists across restarts. See [Application commands](/user-documentation/command-bar/commands).

## Ask a persona for a change


Press `>` at the very start of an empty line to open a request line, right there in the buffer, and ask an AI persona to make a change — for example `> assistant tighten this paragraph`. The persona's proposed edits preview inline for you to accept or decline. See [Asking a persona for a change](/user-documentation/tab-types/editor-persona-query) for the full syntax, keyboard shortcuts, and review flow.

## Keeping a file synced with GitHub

Saving a synced file automatically commits and pushes the change to the project's default branch on `origin`. When you open a file, Janissary checks both its path in the app's [configuration](/user-documentation/getting-started/startup#configuration) and the branch currently checked out. On a feature branch, a newly opened file saves locally. See [Git-synced files](/user-documentation/tab-types/editor-git-sync) for the branch rules and what happens on save.

## Lifecycle

Editor tabs are live views: they aren't restored, so save before quitting. The buffer, cursor, undo history, and scroll position do survive tab switches within a session.
