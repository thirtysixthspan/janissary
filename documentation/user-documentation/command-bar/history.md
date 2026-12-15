# Command history

<img class="agent-float" src="/agents/ahmed-south.png" alt="" />

Every command you run is remembered, and there are three ways back to one: the `↑`/`↓` arrows, ghost-text suggestions as you type, and the `Ctrl+R` picker. You can also [double-click a past prompt line](/user-documentation/getting-started/tabs#shell-output-and-acp-replies) (`❯ <command>`) to run it again.

If the prompt shows a working directory, double-click the command text after it to run it. Double-clicking the directory or text that is still selected does nothing. Drag-select text anywhere in the transcript, including across prompt lines, to copy it without running a command or moving keyboard focus. On an ordinary prompt line, a single click does nothing.

## Arrow-key recall

`↑` walks backward through the current tab's history, most recent first; `↓` walks forward again. If you've already typed a command before pressing `↑`, stepping forward past the newest history entry restores that unexecuted text instead of losing it. This also restores an empty draft when you started with a blank input. Each recalled command and restored draft lands on the input line with the cursor at the end, ready to edit or run. The draft you started from is never itself remembered: it neither joins the tab's history nor shows up in the `Ctrl+R` picker, and it isn't offered as ghost text either.

If what you've typed spans more than one line — whether from `Shift+Enter` or from a long line wrapping — `↑`/`↓` move the cursor between those lines first. Recall only kicks in once the cursor is already on the input's first line (for `↑`) or last line (for `↓`).

## Ghost text

When what you've typed is the prefix of a past command, the rest of the most recent match appears after the cursor as greyed ghost text:

![The command bar showing typed text continued by a greyed ghost-text suggestion.](/screenshots/ghost-text.png)

Press `→` or `End` at the end of your typed text to accept the whole suggestion. If the cursor is elsewhere, those keys move it normally and leave the suggestion unaccepted. Typing more narrows the suggestion or makes it disappear. A suggestion only appears when there is something left to suggest, so typing a command that is already in history in full shows no ghost text. Matching is case-sensitive, and ghost suggestions draw on your history from **all** tabs and previous runs, so a command you typed anywhere can complete everywhere.

## The `Ctrl+R` picker

`Ctrl+R` (or the `hist` command) opens a window listing the tab's recent commands, most recent at the bottom. It shows at most 10 rows, one per unique command: a command you ran more than once appears only at its most recent position. The picker spans the tab's width and sits against the bottom, just above the command bar:

When `hist` is disabled in the Commands tab, `Ctrl+R` and `hist` do nothing; the line is refused by the server.

![The history picker overlay listing recent commands above the command bar, with one row selected.](/screenshots/history-picker.png)

The picker opens with the most recent row selected. `↑`/`↓` move the selection, `Return` runs the selected command, `Escape` closes without running anything. A row can also be clicked. With no history yet, the window shows `(no history)`.

Each row shows the command's first line of non-space text. A multiline command gets a muted `(N lines)` suffix. If the line is too long for the window, it is clipped before the suffix. Choosing the row still recalls or runs the full command; the suffix is not part of it.

In a [shell tab](/user-documentation/command-bar/shell#open-a-shell-tab), `Ctrl+R` lists that shell's own history instead — the lines its command bar sent and the commands typed into its terminal — and `Return` puts the chosen line back in the bar rather than running it. The picker above is a shell tab's own list. In that shell list, an immediate repeat shows once, while a repeat separated by another command keeps both entries.

## What's kept, and where

<img class="agent-float left" src="/agents/aslan-south-east.png" alt="" />

History is per-tab: each tab records its own commands (up to 100; older entries fall off), and that's what arrow-key recall and the picker draw from. Running the same command twice in a row stores it once. Per-tab history lasts as long as the tab does. The shell tab's own list is the exception: it has no 100-entry cap.

What gets stored is the trimmed command with its `##` comment removed, so `ls ## check the log` is remembered as `ls` and the comment never reaches history. The same stripped text is what runs, so the comment is dropped either way.

There's also a global history spanning all tabs and all runs, capped at 1000 entries and stored at `~/.janissary/history.json` — that's what ghost text draws from. A line you submit in a shell tab's command bar lands there too, whether the app ran it or zsh did, so ghost text in a shell tab can complete a command you last ran in a shell; commands typed straight into a shell's terminal don't. Consecutive duplicates are suppressed across tabs too. Empty or whitespace-only commands are not saved, and blank entries in an existing history file are ignored when it loads. The split is deliberate: recall and the picker answer "what was I doing *in this tab*," while ghost text answers "how did I last type this command *anywhere*."

Global-history updates replace the stored file atomically, so an interrupted or failed write leaves the previous valid history available. If the file is malformed or cannot be read or written, the server log reports `warning: global command history unavailable: <reason>` once. After a write failure, a later successful write clears that warning, so a subsequent failure can report again. If the history file cannot be read, Janissary leaves it untouched and stops trying to write to it for the rest of that run. New commands still appear in ghost suggestions from memory; repair the file and restart Janissary to resume saving global history.

Several janus instances can run at once and share the global history. Each update re-reads the file and adds to what's there, so commands typed in one instance aren't erased by another, and ghost text picks up commands another instance recorded. Consecutive-duplicate suppression checks the last command currently in that file, so a command another instance writes in between makes the same command recordable again.
