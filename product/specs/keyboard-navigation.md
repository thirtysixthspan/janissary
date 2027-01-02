# Keyboard Navigation

| Key | Action |
|---|---|
| Return | Execute input |
| Ctrl+C | Quit application |
| ← / Ctrl+B | Move input cursor left |
| → / Ctrl+F | Move input cursor right |
| Shift+← / Cmd+Shift+[ | Switch to the previous main-strip root slot and show that root's body (see [[tabs]]) |
| Shift+→ / Cmd+Shift+] | Switch to the next main-strip root slot and show that root's body (see [[tabs]]) |
| Ctrl+← | Move the current tab one position left. While focus is on a sibling or child control in the nested harness strip, this instead moves that sibling or child one position among its own run's entries (see the nested-strip paragraph below) |
| Ctrl+→ | Move the current tab one position right. While focus is on a sibling or child control in the nested harness strip, this instead moves that sibling or child one position among its own run's entries (see the nested-strip paragraph below) |
| ↑ | Walk backward through command history |
| ↓ | Walk forward through command history |
| Cmd+W / Ctrl+W | Close the current tab (also works when focus is inside an embedded web page; no-op while any modal overlay is on screen — the syntax-theme or app-theme picker, Quick Open, the tab navigator, the history, queue, task, or profile picker, or a plugin-contributed overlay such as the clipboard-history popup — while the quit dialog is up, or while any modal dialog is open, such as the save-changes prompt, a launch or schedule dialog, a file-navigator conflict dialog, or a confirmation; the dialog keeps the chord and no tab behind it closes) |
| Shift+↑ / Ctrl+↑ | Scroll transcript up (accelerated — distance doubles each second held) |
| Shift+↓ / Ctrl+↓ | Scroll transcript down (accelerated — distance doubles each second held) |
| Ctrl+P | Scroll transcript up (fixed — one line per press) |
| Ctrl+N | Scroll transcript down (fixed — one line per press) |
| Ctrl+R | Open command history picker; blocked when `hist` is disabled |
| Ctrl+Shift+V / Cmd+Shift+V | Open the clipboard-history popup (see [[clipboard-history]]). `Ctrl+V` and `Cmd+V` are untouched — in an editor tab they are the browser's own paste |
| Ctrl+A | Open the task picker; blocked when `tasks` is disabled |
| Ctrl+G | Open the fuzzy tab navigator (also closes it if already open) |
| Ctrl+E | Open the command queue popup for a tab with a queue and an application command bar (see [[command-queue]]; otherwise no-op); blocked when `queue` is disabled |
| Cmd+P | Open the Quick Open file finder from any focused tab |
| Cmd+Shift+F | Open the project-wide search tab from any focused tab (see [[search-tab]]). Distinct from Cmd+F, which searches an editor buffer, a shell tab's transcript, or a PDF tab's document; blocked when `search` is disabled |
| Cmd+T | Open a new workspaced shell tab (same as typing `shell`); blocked when `shell` is disabled |
| PageUp | Scroll transcript up by half terminal height |
| PageDown | Scroll transcript down by half terminal height |
| Escape | Reset scroll to bottom |
| Backspace / Delete | Delete character before cursor |
| (printable) | Insert character at cursor |
| Tab | Complete the token at the cursor: a file path, a `connections close` connection string, or a `browser` subcommand / window id |
| Shift+Tab | Move keyboard focus to the next application section (left sidebar → center → right sidebar → reporting, wrapping back to left, skipping any section that is not currently present; if the section holding focus is no longer present, focus moves to the center section), with a collapsed question bar as an added stop immediately after the usual stop of the section holding it. The section's currently-visible tab receives focus. Does nothing while a modal dialog or keyboard-capturing overlay is open, so focus stays with that surface. Left to an editor tab's text buffer, where it outdents (see [[editor-tab]]), to a pending question panel's controls, where it moves backward between the panel's controls and its **Roll up question** button while the panel is expanded (see [[agent-questions]]), and to a shell tab, where it moves between the terminal and the command bar, or among them and its collapsed question bar while that question is collapsed (see [[shell-tab]]); in the nested harness strip on a displayed harness tab it moves backward natively inside the strip. |

`Ctrl+R`, `Ctrl+A`, `Ctrl+E`, `Cmd+Shift+F`, and `Cmd+T` are command-backed: each runs `hist`, `tasks`, `queue`, `search`, or `shell` respectively. When that command is disabled in the Commands tab, the shortcut is blocked instead of opening its picker or running, and the client reports it to the server so the ordinary `command-disabled` notification can be recorded. A blocked shortcut is attributed to the tab that holds focus, or to the active tab when the key was not pressed inside a tab. Holding a blocked shortcut reports it once per key press: auto-repeated keydowns are still blocked but are not reported again.

The UI is composed of up to four **application sections**: the left sidebar, the center action
area, the right sidebar, and the reporting section below it. A section exists only when it holds
at least one visible tab (the center is always present). Moving keyboard focus into a section always
focuses that section's currently-visible tab — the docked tab shown in a sidebar, or the selected
monitor in the reporting section.

Center tab cycling and the navigator skip hidden system tabs. Cmd+W/Ctrl+W closes the focused tab; if it is a hidden-system-capable tab marked as the system shell, that close hides it without asking about unsaved work or quitting. The hidden tab is not selected by later passive navigation.

A focused file navigator tab captures arrow keys, Home/End, PageUp/PageDown, Enter, Space, and printable
characters (type-ahead) for its own tree navigation instead of the bindings above — see File Navigator Tab.
Shift+Tab is intercepted ahead of that file-navigator capture and ahead of a focused harness terminal, so
section navigation still escapes them. An editor tab's text buffer is the exception: it binds Shift+Tab to
outdent, so the chord reaches the editor there instead of moving focus. Anywhere else in an editor tab,
such as its metadata row, Shift+Tab still moves to the next section.
A pending question panel's buttons and text field are a second exception: the chord steps backward
through the panel's controls there, so focus stays in the panel. A choice form's radios and typed-answer
field claim the chord the same way, so it steps among the form's controls instead of cycling sections.
While the panel is expanded, its **Roll up question** button is part of that claimed panel and steps
backward to **Cancel**; the collapsed bar makes no such claim and intercepts no Tab chord. Section
navigation instead stops on the collapsed bar immediately after the usual stop of the section that
holds it, then moves on to the following section, wrapping as usual.
The panel is non-modal, so Shift+Tab from the command line or any other control outside it still moves
to the next section (or to that added bar stop).
A shell tab is the third exception: anywhere inside it, Shift+Tab moves focus between its terminal and
its command bar (see [[shell-tab]]) rather than to the next section. While that shell tab's question is
collapsed, Shift+Tab cycles among its terminal, command bar, and collapsed bar in that order and back
to the terminal, never to a bar belonging to another pane.
These exceptions use the same mechanism: `useSectionNav` stands down when the key lands on or inside an
element marked `data-claims-shift-tab`, except for the collapsed-bar legs of that shell cycle, which
move between the terminal, command bar, and bar ahead of the stand-down.

The nested harness strip inside a displayed harness body is a scoped exception of its own. Native
traversal reaches the parent button first, then each sibling's open button, then each child's open
and close controls in order, and the strip claims Shift+Tab through that same mechanism, so
Shift+Tab moves backward natively inside the strip instead of cycling sections. Enter and Space
activate the focused native button. Ctrl+Left and Ctrl+Right act ahead of the window reorder
shortcut only while focus is on a sibling or a child control in that strip: they move that sibling
or child one position among its own run's entries, are claimed with no move and no window reorder
on the parent control or past either end of a run, and keep focus on the moving entry. Once a
nested-strip drag has started, Escape cancels it and sends no change (see [[tabs]]).

A focused editor tab's text buffer captures only the keys it binds itself: printable characters, the
arrows and their Shift/Cmd forms, Home/End, PageUp/PageDown, Enter, Tab, Backspace/Delete, Escape,
its Emacs-style Ctrl subset (including Ctrl+A, Ctrl+E, Ctrl+P, and Ctrl+N), and its Cmd editing
chords — see [[editor-tab]]. Every other binding above reaches the window from the buffer as it
would from any tab, and an overlay opened there appears over the editor tab.

A focused terminal surface (harness tab, ssh tab, terminal card) gives every
key to its PTY, with two conditional exceptions: while a Shift+drag selection is held, **Escape**
pressed in that terminal is consumed by the selection layer — it clears the selection and does not
additionally reach the harness — and the terminal's copy
chord (see [[harness]]) copies instead of reaching it. Both apply only while something is selected,
so a selection-less terminal passes Escape, Ctrl+C, and everything else through unchanged. An Escape
pressed anywhere other than the terminal that holds the selection never touches it, except the
default menu while it is answering for that terminal's own selection: Escape there closes the menu
and clears the selection together (see [[context-menu]]).

### Overlay priority

The modal overlays that float above the command bar are mutually exclusive: only one is ever on
screen. When more than one could be open, one order decides which wins, and the same order decides
which one keystrokes go to:

1. syntax-theme picker
2. application-theme picker
3. Quick Open
4. tab navigator
5. command history picker
6. command queue popup
7. task picker
8. profile picker

A plugin-contributed overlay ranks below all eight, so a chord pressed while one of them is open never reaches it. Inside the plugin band the order plugins declared in decides, so two of them claiming the same moment resolve the same way every time. Only one overlay is ever on screen, and which surfaces render one is its own question: the clipboard-history popup ([[clipboard-history]]) renders on a shell tab, an editor tab, and a harness or ssh tab, and a markdown, image, pdf, page, video, sql, or conversations tab renders none at all — its chord is still answered there, and the overlay it opens claims the keyboard without anything to show.

A contributed overlay takes the command bar's keys while it is open, exactly as a built-in one does, and none of them disables the bar outright.

If a contributed overlay fails to render, Janissary closes that overlay, disables the plugin that supplied it, and reports the failure in the notifications feed. The window and other plugins continue to respond.

If a plugin host replaces an overlay registration under the same name, cleanup from the older host leaves the replacement available. A stale teardown does not remove the overlay that currently answers for that name.

The history, clipboard-history, queue, tab-navigation, Quick Open, application-theme, and syntax-theme popups render above the command bar and stay inside the tab's colored left edge. On plugin tabs, the host positions these overlays against the tab body: each popup starts immediately beside the colored edge without covering it, spans to the tab's right side, and sits directly on top of the command bar at whatever height the bar currently has, so a multi-line draft never leaves a gap or an overlap. This holds whether the popup belongs to the plugin or to the application, so the clipboard-history, queue, tab-navigation, Quick Open, and theme popups opened over a shell tab rest on the shell's command bar exactly as its own history and completions popups do. A plugin tab with no command bar has its popups sit at the bottom of the tab.

While an overlay is open it claims every keystroke: nothing underneath it scrolls the transcript,
switches tabs, or reorders them, and the shortcuts that open the other overlays do nothing until it
is dismissed. Quick Open holds its own text input and handles its own typing, arrows, Enter, and
Escape there.

The command queue popup is the one exception to an overlay taking the command bar's keys. Its
selected command is edited **in** the command bar — typing there rewrites the queued entry — so the
bar keeps working while it is open, with only Enter, the arrows, and Backspace/Delete on an empty
line reserved by the popup itself.
