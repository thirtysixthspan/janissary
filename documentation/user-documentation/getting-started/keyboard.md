# Keyboard shortcuts

Use these shortcuts to run commands, move between tabs, scroll transcripts, and move focus through the Janissary layout.

<img class="agent-float" src="/agents/cavus-south-west.png" alt="" />

The command bar accepts the shortcuts below while a shell tab is active. Window shortcuts work when the key event reaches Janissary; focused full-screen harness and SSH terminals send most keys to their program, and an embedded web page keeps its browser keys. An [editor tab](/user-documentation/tab-types/editor)'s text buffer keeps the keys it edits with and passes other window shortcuts through. `Ctrl+W` also closes the current tab from an embedded web page. It does nothing while any modal overlay is on screen, while the quit dialog is up, or while any other modal dialog is open, such as a save-changes prompt, a launch or schedule dialog, a file-navigator conflict dialog, or a confirmation. The dialog keeps the chord, and no tab behind it closes.

| Key | Action |
|---|---|
| `Return` / `Ctrl+Enter` | Execute the input line |
| `Ctrl+C` | No window action. In a shell command bar, interrupt zsh or copy selected command text; in a focused shell, harness, or SSH terminal, send it to the program |
| `←` | Move the input cursor left |
| `→` | Move the input cursor right |
| `Shift+←` / `Cmd+Shift+[` | Switch to the previous tab; no-op with only one eligible center tab |
| `Shift+→` / `Cmd+Shift+]` | Switch to the next tab; no-op with only one eligible center tab |
| `Ctrl+←` | Move the current tab one position left, within its group |
| `Ctrl+→` | Move the current tab one position right, within its group |
| `↑` | Walk backward through command history; in a shell tab, recall a line sent from that tab's command bar |
| `↓` | Walk forward through command history; in a shell tab, recall a line sent from that tab's command bar |
| `Shift+↑` / `Ctrl+↑` | Scroll the transcript up with acceleration |
| `Shift+↓` / `Ctrl+↓` | Scroll the transcript down with acceleration |
| `Ctrl+P` | Scroll the transcript up one line |
| `Ctrl+N` | Scroll the transcript down one line |
| `PageUp` | Scroll the transcript up by half a terminal height |
| `PageDown` | Scroll the transcript down by half a terminal height |
| `Escape` | Reset the transcript scroll to the bottom |
| `Ctrl+R` | Open the command history picker; in a shell tab, open that tab's own history |
| `Ctrl+D` (shell tab) | Send end-of-input to zsh while its command bar is focused |
| `Ctrl+Z` (shell tab) | Suspend the running zsh command while its command bar is focused |
| `Ctrl+Shift+V` / `Cmd+Shift+V` | Open the [clipboard-history popup](/user-documentation/command-bar/clipboard) (typing `clip` does the same): everything you have copied inside Janissary this session, newest at the bottom; choosing an entry pastes it at the cursor. `Ctrl+V` and `Cmd+V` are untouched |
| `Ctrl+A` | Open the task picker |
| `Ctrl+G` | Open the fuzzy tab navigator, or close it if it is open |
| `Ctrl+E` | Open the [queue popup](/user-documentation/command-bar/queue#edit-queued-commands) for a shell tab; does nothing on a tab that lacks a command queue or a command bar, such as a harness |
| `Cmd+W` / `Ctrl+W` | Close the current tab |
| `Cmd+F` | Open the find bar in an editor tab, over a shell tab's terminal [transcript](/user-documentation/command-bar/transcript-search), or in a [PDF tab](/user-documentation/tab-types/pdf-viewer#finding-text); does nothing in other tabs |
| `Cmd+Shift+F` | Open or focus the [project search tab](/user-documentation/command-bar/project-search) when the key reaches Janissary; a focused harness or SSH terminal sends it to its program |
| `Cmd+P` | Open Quick Open when the key reaches Janissary; a focused harness or SSH terminal sends it to its program |
| `Cmd+T` | Open a new [workspaced shell tab](/user-documentation/advanced-agents/workspaced-agent) |
| `Cmd+I` / `Ctrl+I` | Start a chat with the current text selection |
| `Tab` | Complete a file path, agent name, connection, browser subcommand, or window ID |
| `Backspace` | Delete the character before the cursor |
| `Delete` | Delete the character after the cursor |
| Printable characters | Insert at the focused text cursor; in a focused shell, harness, or SSH terminal, send to its program |

The command-backed shortcuts `Ctrl+R`, `Ctrl+A`, `Ctrl+E`, `Cmd+Shift+F`, and `Cmd+T` also honor the Commands tab: when `hist`, `tasks`, `queue`, `search`, or `shell` is disabled, the shortcut does nothing. The block is attributed to the tab that has focus, or to the active tab when the key wasn't pressed inside one. Janissary reports it once per key press: holding the shortcut keeps it blocked, but auto-repeated keydowns aren't reported again.

`Shift+↑`, `Shift+↓`, `Ctrl+↑`, and `Ctrl+↓` start with a one-line step (22 px), double the distance every second you hold an arrow key, and stop at 10 lines (220 px). Releasing the key or changing direction resets the step. Use `Ctrl+P` or `Ctrl+N` for a steady one-line scroll. The mouse wheel also scrolls the transcript. No wheel step is set, so a wheel tick moves by the platform default — browser scrolling for the transcript, and terminal scrolling in a shell tab — not by a fixed number of lines.

Starting a command returns a transcript you've scrolled up back to the bottom, so you see its output as it arrives.

While an inline terminal card in a transcript has focus, plain keys and `Ctrl+T` go to the program running in the card. Every other `Ctrl` or `Shift` chord reaches Janissary instead, so shortcuts such as switching tabs still work with the card focused.

## Move focus between application sections

The window can contain four application sections: a left sidebar, the center action area, a right sidebar, and the reporting section. The center is always present. A sidebar appears only when it contains a docked tab, and reporting appears only when it contains a monitor.

<img class="agent-float left" src="/agents/demir-south.png" alt="" />

Press `Shift+Tab` to move focus to the next section in this order: left sidebar, center, right sidebar, reporting. The shortcut skips sections that are not present and wraps from the last present section to the first. The section's currently visible tab receives focus. If the center is already the only section, focus stays in the center.

Focus follows the section under the pointer too. Pressing `Shift+Tab` after clicking a docked tab therefore starts from that sidebar rather than from the center.

![The Janissary window layout showing the central tab area and surrounding application sections.](/screenshots/app-overview.png)

The focused section changes without sending a command to the application.

<img class="agent-float" src="/agents/hamza-south-east.png" alt="" />

`Shift+Tab` works while a file navigator or harness tab has focus. It is handled before those views receive the key, so you can always leave them. A file navigator still captures its own arrow keys, `Home`, `End`, `PageUp`, `PageDown`, `Enter`, `Space`, and printable characters for tree navigation. A harness receives its other keystrokes, including `Ctrl+C`.

An editor tab is different. While you're typing in its text, `Shift+Tab` outdents the current lines instead of moving focus (see [Editor](/user-documentation/tab-types/editor)). To leave an editor tab, press `Cmd+Shift+[` or `Cmd+Shift+]`, or click another section.

A pending question panel keeps `Shift+Tab` too. On the panel's buttons or in its answer field, `Shift+Tab` moves backward through the buttons and stays in the panel (see [Agent questions](/user-documentation/advanced-agents/agent-questions)). From the command line, it still moves to the next section.

Bare `Tab` keeps its command-completion behavior in the command bar.

## While an overlay is open

The eight overlays that float above the command bar are mutually exclusive: only one is ever on screen. When more than one could be open, a fixed order decides which wins and which one your keystrokes go to:

1. syntax-theme picker
2. application-theme picker
3. Quick Open
4. tab navigator
5. command history picker
6. command queue popup
7. task picker
8. profile picker

Any overlay a plugin contributes ranks below all eight, so a built-in always wins and a chord pressed while a contributed overlay is open never reaches it. When two contributed overlays could open at once, the same one wins every time: they resolve in the order their plugins are declared. The [clipboard-history popup](/user-documentation/command-bar/clipboard) is one of these. It opens only when none of the eight is up, and while it is open it claims keystrokes the same way. `Shift+Tab` does not move focus between sections, and `Ctrl+W` closes no tab.

Whether the clipboard-history popup shows depends on the tab. It shows on a shell, editor, harness, or ssh tab. On other tab types, such as a markdown, image, PDF, web page, video, SQL, or conversations tab, the chord still opens the popup and it holds the keyboard, but nothing appears on screen. See [Clipboard history](/user-documentation/command-bar/clipboard#tabs-without-a-command-line) for the full behavior.

Each overlay rests on the command bar at its current height, inside the tab's colored left edge and spanning to the tab's right side. It leaves the bar and the colored edge visible, and a multi-line draft leaves no gap or overlap. A plugin tab with no command bar places its overlays at the bottom of the tab instead.

An open overlay claims every keystroke. Nothing underneath it scrolls the transcript, switches tabs, or reorders them, and the shortcut that would open another overlay does nothing until the open one is dismissed. Quick Open holds its own text input and answers its own typing, arrows, `Enter`, and `Escape` there. The command queue popup is the one exception: its selected command is edited in the command bar, so the bar keeps working while it is open, with only `Enter`, the arrows, and `Backspace`/`Delete` on an empty line reserved by the popup.

## Keys inside a dialog

`Cmd+W`/`Ctrl+W` and `Shift+Tab` do nothing while a modal dialog is open. The dialog keeps both, so no tab behind it closes and focus stays inside the dialog.

A two-button confirmation takes `y` and `n` as direct shortcuts, `←` and `→` to move the selection, `Enter` to run the selected option, and `Escape` to cancel. Cancel is selected when the dialog opens. Every other key is swallowed rather than reaching whatever is under the dialog, and a click outside it is swallowed the same way.
