# Application commands

<img class="agent-float" src="/agents/mahir-south-west.png" alt="" />

These commands manage the app itself — the current tab's transcript and name, the syntax theme, and quitting. For creating tabs see [Tabs in depth](/user-documentation/in-depth/tabs#creating-shell-tabs); for opening files and pages see [Opening files and pages](/user-documentation/tab-types/opening-files).

| Command | What it does |
|---|---|
| `agent [launch options] execute <task> [parameters...]` | Run a task autonomously in a new local ACP session; see [Autonomous task execution](/user-documentation/advanced-agents/agent-command) |
| `help [<command>]` | List available commands, or show one command's usage, use cases, and examples |
| `help keys` | List every key binding |
| `layout` | `layout window <width> <height>`, `layout sidebar left\|right <width>`, `layout split <percent>`, or `layout reporting <percent>` sets a size; `layout show` prints the current ones |
| `diff [path]` | Open the [diff tab](/user-documentation/tab-types/diff-tab) on the project's changes, optionally scoped to a directory |
| `open [external] [page] <target>` | Open a file, a web page, or an external application; see [Opening files and pages](/user-documentation/tab-types/opening-files) |
| `edit <file>[:line]` | Open a file for editing; a bare existing runscript name opens that script when no exact file exists; see [Opening files](/user-documentation/tab-types/opening-files#opening-a-file-to-change-it-edit) |
| `execute <name>` | Run an existing project runscript immediately in the system shell; see [Scheduling](/user-documentation/automation/scheduling#run-a-runscript-now) |
| `create script <name>` | Make an empty runscript and open it in an editor; see [Runscripts](#edit-and-execute-runscripts) |
| `scripts` | Open a list of the project's runscripts. Use a row's buttons to run, duplicate, or delete one, or **+** to create one. |
| `clear` | Empty the current tab's transcript; other tabs are unaffected. In a shell tab, `clear` clears the terminal, even when `clear` is disabled; use `/clear` to empty the transcript |
| `rename [newname]` | Set (or, bare, clear) the tab's display alias, or rename the file in an editor tab — see [Tabs in depth](/user-documentation/in-depth/tabs#renaming-a-tab) |
| `tab` | `focus <name>`, `move <tab> <position>`, `pane <tab> left\|right`, `split <tab>`, `color <tab> <#rrggbb>`, `group <tab> <id\|name>`, `dock <tab> left\|right`, `undock <tab>` arrange tabs |
| `theme [name]` | Switch the application color theme; bare form opens a picker |
| `syntax theme [name]` | Switch the editor and diff syntax theme; bare form opens a picker |
| `notifications [left\|right]` | Open the [notifications](/user-documentation/tab-types/notifications) feed, optionally docked in a sidebar |
| `notifications clear` | Empty the notifications queue, record file, and any toasts on screen |
| `notify <message>` | Push a custom line into the [notifications](/user-documentation/tab-types/notifications) feed |
| `plugins` | List the [bundled tab plugins](/user-documentation/command-bar/plugins) with their version and state |
| `conversation [<title>]` | Open the [conversation list](/user-documentation/tab-types/conversations), or open a saved conversation by title, or start a new conversation and send `<title>` as the first query |
| `conversations [left\|right\|<title>]` | Open or dock the [conversation list](/user-documentation/tab-types/conversations), or reopen a saved conversation by its title |
| `models [left\|right]` | Open the [Models tab](/user-documentation/tab-types/models), or dock it in a sidebar |
| `commands` | Open the [Commands tab](/user-documentation/tab-types/commands) to enable or disable application commands and control native agent access; `commands enable\|disable [agent\|global] <command>` changes one setting |
| `shell [name] [-w\|--workspace\|--no-workspace] [--offline]` | Open a separate [shell tab](/user-documentation/command-bar/shell#open-a-shell-tab), in a fresh sandboxed workspace clone unless `--no-workspace` is given |
| `quit` / `/quit` | Exit the application, after confirmation |

## `edit` and `execute` runscripts

Create a runscript with `create script <name>`, add commands to it, then run it immediately with `execute <name>`:

```
create script deploy
execute deploy
```

`create script deploy` writes an empty `.janissary/scripts/deploy.rs` and opens it in an editor tab. It makes `.janissary/` and `.janissary/scripts/` first if they're missing. If the runscript already exists, Janissary prints `Runscript "deploy" already exists.` and opens it as it is. It never overwrites one. The command words ignore case, so `CREATE script deploy` works, and a word such as `created` does not match. The name stays lowercase-validated. Three replies mean nothing was created: `Usage: create script <name>`, `Invalid runscript name "<name>". Use lowercase words separated by single hyphens.`, and `Could not create runscript "<name>".` That last reply also covers unsafe paths: a symlinked or non-directory `.janissary` or `.janissary/scripts`, or a symlinked or non-regular target file.

A runscript holds one command per line. Janissary skips only blank lines and lines that start with `#`. A `#` partway through a line stays as an inline shell comment in the command that runs. When you create or read a runscript in a Git project, Janissary checks whether Git already ignores `.janissary/scripts/`. If needed, it tries to add the folder to your clone's `.git/info/exclude` to keep new runscripts out of your commits. Janissary never edits `.gitignore`. If you want to share a runscript, [profiles](/user-documentation/automation/profiles) live in a committed `profiles/` folder instead. [Scheduling](/user-documentation/automation/scheduling#project-system-schedules) covers a folder that Git already tracks.

The commands in `execute <name>` run in the project shell, including when you type `execute` from a workspaced shell. The runscript name uses lowercase letters and digits, with single hyphens between words. A successful run prints nothing.

Three replies mean nothing ran: `Usage: execute <name>` for a missing or invalid name, `No runscript named "<name>".` when the script doesn't exist, and `Could not read runscript "<name>".` when it exists but can't be read. [Scheduling](/user-documentation/automation/scheduling#run-a-runscript-now) has the details.

Use `edit <name>` to open an existing runscript. If a file with that exact name already exists at the path your working directory resolves to, Janissary opens that file instead. Other paths such as `edit notes/new-idea.md` keep the usual editor behavior.

Type `scripts` to open the **scripts** tab, where each row has **Run**, **Duplicate**, and **Delete** buttons, and a double-click opens that runscript in an editor tab. See [Scripts](/user-documentation/tab-types/scripts) for the keys, the delete dialog, and what each failure message means.

## `help`

`help` lists every command with a one-line description. Type `help <command>` for that command's usage, use cases, and examples, or `help keys` to list the keyboard shortcuts.

For example, `help profile` shows profile commands and `help /quit` shows the quit command page. Press `Tab` after `help ` to complete a page name. Bare `help` lists commands only. The key bindings appear only in `help keys`.

Names are lowercased, and extra spaces around and between words are ignored. One leading slash is dropped, so `help   /Quit` shows the `quit` page. Only an exact page name works. A name without a help page gets `No help for "<name>". Type "help" for available commands.` with `<name>` in its cleaned-up form. So `help //quit` replies `No help for "/quit". Type "help" for available commands.`, and `help tab focus` reports a missing page instead of showing `tab`. `helper` is not `help`, so it stays an unknown command.

If the help files can't be read, `help` falls back to a single summary line naming the built-in commands and reminding you that `!` runs something in the shell, `/` runs a built-in, and `Ctrl+R` or `hist` opens command history.

If `help` is disabled in the [Commands tab](/user-documentation/tab-types/commands), it stops answering with help text. Bare `help` and `help <command>` both return `Command is disabled: help.` instead of a list, a page, or an unknown-command reply.

Every command's page is also on this site, under **Command Reference** in the sidebar.

## `commands`

`commands` opens the [Commands tab](/user-documentation/tab-types/commands) in the center, where every application command has an **Enabled** checkbox and every native ACP command also has an **Agent access** checkbox. The Agent access column header is present whenever the table has rows. The `ask`/`ask reset`, `tell`/`tell reset`, and `search transcript` rows keep their distinct labels. The tab re-reads the effective `commands.json` file each time it opens. Changes save as you make them, and a failed save shows the refusal above the table while the previous value stays checked.

A disabled command is refused wherever it is dispatched. Its picker, theme dialog, quit confirmation, or save guard does not open from a command bar, and a command-backed shortcut for it does nothing. An ordinary command-bar line is offered to the server and refused there with `Command is disabled: <command>.`; a disabled `quit` or `close` line is consumed instead and reported to the server, whose existing `command-disabled` notification is its only feedback when the ambient toggle and focus rules allow it. Closing the last tab from `Cmd+W`/`Ctrl+W` or the tab strip still opens the quit confirmation first; confirming dispatches `quit`, which the server refuses when `quit` is disabled.

A setting is checked when a line runs, not when you queue or schedule it. A command queued or scheduled while it was enabled is refused if you disable it before its turn. A command already running isn't interrupted.

Joining a command name to the rest of the line with punctuation does not sneak past the setting. When a registered command accepts a joined spelling such as `ask:hello`, `ask-hello`, or `db.sqlite`, a disabled `ask` or `db` refuses it as that command's own row, with the usual `Command is disabled: <command>.` The exception is a line that matches no command at all: with `quit` disabled, `quit now` is not refused as `quit`. It keeps the ordinary unknown-command reply.

An `ask` or `tell` prompt captures your settings when the prompt starts. The prompt's command list, its allowed-commands line, and its checks all read that captured copy until the prompt ends, on a local run and on a remote one. Turn a command off or on while a prompt is running and the change applies from your next prompt. A command that is off, or off for agents, comes back to the agent as a normal tool result reading `Command is disabled: <command>.`, and that refusal comes before any role-grant refusal. Your own command-bar lines are never restricted by agent access.

Commands that run through the ordinary dispatcher on your tab still check the current setting when the agent calls them, so a browser, database, or question command you turn off mid-prompt is refused on its next call with the same `Command is disabled: <command>.` result. Workspace tools such as `file read` do not pass through that dispatcher, so the settings captured at the start govern them for the rest of the prompt. Changing agent access mid-prompt has no live check like that.

`commands enable [agent|global] <command>` and `commands disable [agent|global] <command>` change one setting without opening the tab. If the Commands tab is already open, the change does not bring it forward: focus stays where you are. Leave out the selector to change whether the command is enabled; use `agent` to change whether agents may use a native command. Names match canonical names, aliases, and fixed forms exactly, ignoring case and repeated spaces, so trailing words are not ignored. A canonical name wins over another command's fixed form: `commands enable question ask` changes the native `question ask` command rather than the builtin `question` command. A malformed form prints `Usage: commands [enable|disable [agent|global] <command>].`; an unknown name prints `Unknown application command: <command>.`, keeping the name in the case you typed it; and agent access on a command that is not native prints `Not a native ACP command: <canonical>.` A successful change prints nothing, even when it sets a value that was already saved.

The selector is read only when a command name follows it. `commands disable agent` disables the `agent` command, but `commands disable agent agent` is read as an agent-access change for `agent` and is refused with `Not a native ACP command: agent.` Trailing words are never ignored, so a name with extra text prints `Unknown application command: <command>.` and changes nothing.

These commands write to the same `commands.json` the tab edits. If no usable file is available, they're refused with `commands.json at <path> is unusable — fix the file before editing commands.` A write that fails replies `Could not write commands.json at <path>.` and leaves the setting as it was. [The file](/user-documentation/tab-types/commands#the-file) explains what happens when a file is damaged.

The tab never docks itself, but `tab dock` can dock it like any bundled plugin tab. `commands` is an ordinary setting, so it can disable itself and be re-enabled from its open tab. Once that tab is closed, a disabled `commands` is refused like any other command until you edit the effective `commands.json` by hand.

## `tab`

Every `tab` form finds the first tab whose label or display alias matches, ignoring case. Quote a name that contains spaces. Successful arrangement commands print nothing and leave focus unchanged, except docking the active tab, which moves focus to a center tab:

```
tab focus bilal
tab focus "review notes"
tab move "review notes" 2
tab pane janus right
tab split "review notes"
tab color "review notes" #FF8800
tab group "review notes" scratch
tab dock "review notes" left
tab undock "review notes"
```

`tab move` uses a 1-based position. A center tab moves among center tabs in its group and pane. A visible docked tab moves among every tab on its sidebar, regardless of group, while a hidden docked tab keeps its center group-and-pane order. Reporting tabs move among other reporting tabs. A position past the end moves the tab to the last place.

`tab group` joins or creates a group and inserts the tab after its last member. `tab color` changes the dot, not the group's band. `tab dock` docks file navigators, notifications, or bundled-plugin tabs; docking the active tab moves focus to a center tab. `tab undock` returns a docked tab without taking focus. `tab focus` reveals a hidden managed system tab. The exact alias `system` is reserved; trying to use it prints `Cannot use "system": that name is reserved for the system tab.`

If no tab matches, the app prints `No tab named "<name>".` An unsupported dock, a monitor group request, a pane move for an ineligible tab, or undocking a hidden tab sends one notification and leaves the transcript alone:

```
Cannot dock "<name>".
Cannot group "<name>".
Cannot move "<name>" to a pane.
Cannot undock "<name>".
```

Malformed forms print the matching usage line: `Usage: tab focus <name>.`, `Usage: tab move <tab> <position>.`, `Usage: tab pane <tab> left|right.`, `Usage: tab split <tab>.`, `Usage: tab color <tab> <#rrggbb>.`, `Usage: tab group <tab> <id|name>.`, `Usage: tab dock <tab> left|right.`, or `Usage: tab undock <tab>.` Bare `tab` and unknown subcommands print `Usage: tab focus|move|pane|split|color|group|dock|undock <tab> [argument].`

Angle-bracket arguments in these replies display as literal text in the transcript and shell terminal.

A hidden tab, such as a hidden `system` tab, still answers to `tab move`, `tab color`, and `tab group`, and none of them reveals it. `tab dock` works too when the tab's kind can dock. A hidden tab can't be sent to a pane, split, or undocked, so those commands send the matching `Cannot ...` notice. `tab pane` and `tab split` also refuse a docked tab, a notifications tab, and a monitor reporting tab. When the move works, the moved tab becomes the visible one in its new pane unless that pane holds the active tab. A split that loses its last tab collapses.

## `layout`

`layout window 1440 900` resizes the application window, and `layout show` prints the current sizes as commands you can run again. The command works the same from a command bar, a runscript, or a schedule.

```
layout window <width> <height>
layout sidebar left|right <width>
layout split <percent>
layout reporting <percent>
layout show
```

Widths and heights are positive whole pixels. Percentages are whole numbers: `split` takes 1 to 99 as the left pane's share, and `reporting` takes 0 to 100 as the lower area's share. The subcommands and sidebar side ignore case. Repeated spaces between words are accepted, and a number may have leading zeros, so `layout sidebar left 0400` sets the same width as `layout sidebar left 400`. Anything else prints `Usage: layout window <width> <height> | sidebar left|right <width> | split <percent> | reporting <percent> | show.`

Sizes apply exactly as you give them, with none of the limits the drag handles enforce and no check against your screen. `layout split` prints `No split is showing.` when the center area isn't split. Other successful forms print nothing. A failed resize shows `Could not resize the window: <reason>.` in notifications. `layout show` prints its split line only when a split is showing and a client has reported a layout. The [`layout` help page](/user-documentation/command-reference/layout) lists every reply, including what `layout show` leaves out. `Tab` completes the subcommands and the sidebar side.

## `theme`

`theme <name>` sets the application's color theme — the tab strip, transcript colors, connections/schedule panel backgrounds, borders, pickers, dialogs, and editor chrome — and applies it immediately, with no restart. It persists to the `theme` key in [app configuration](/user-documentation/getting-started/configuration), so it survives a restart. Names match case-insensitively. There are six built-in themes: `dark` (the default, matching the application's original appearance), `light`, `solarized-dark`, `solarized-light`, `nord`, and `dracula`. Each is a finished palette picked by name. You can't edit its individual colors, and there are no custom themes.

An unrecognized name shows an error that lists all six, with the active theme marked by `*`:

```
Unknown theme "solar". Available themes:
* dark
  light
  solarized-dark
  solarized-light
  nord
  dracula
```

Bare `theme` opens a picker overlay listing every theme. Each row shows a swatch of that theme's own background, foreground, and accent colors next to its name, with the active theme marked by a check icon. The interaction mirrors the `syntax theme` picker. There is no keyboard shortcut to open it. `↑`/`↓` move the selection, `Return` applies it, `Escape` closes, and a row can be clicked.

`theme sync` sets the syntax-highlighting theme to the app theme's name, when a syntax theme with exactly that name exists — otherwise it reports that no matching syntax theme exists and leaves the syntax theme unchanged. The application theme and the syntax theme are independent settings. Nothing keeps them in sync automatically, so `theme sync` is the only bridge between them. Any combination is valid. For example, you can use a `dark` application theme with a `github` syntax theme. Today only `nord` exists in both name sets, so sync usually reports no match.

Both `theme <name>` and `syntax theme <name>` have to write the choice into `.janissary/config.json` before they apply it. A write that fails leaves the setting exactly as it was, and the reply says so:

```
Could not save theme "light" to .janissary/config.json — theme unchanged.
```

`syntax theme <name>` and `theme sync` answer the same way for the syntax theme. Check that the file and its `.janissary` folder are writable, then run the command again.

The theme applies to the whole window — there is no per-tab or per-workspace theming. Rendered Markdown documents follow the active theme too. Embedded web pages and ANSI-colored shell output are deliberately outside the theme — a web page keeps its own paper-white background whatever you pick, and shell output keeps the standard 16 terminal colors — and so are tab dot colors, which are assigned per tab to tell tabs apart rather than drawn from the theme; status indicators such as the running-command highlight, editor saved/error notices, and search-hit highlighting are theme-driven.

**Harness and ssh terminals are the other thing that stays outside it.** A [harness](/user-documentation/advanced-agents/harness) tab and an [ssh](/user-documentation/advanced-agents/harness#ssh-sessions) session keep the same dark background and light text in all six themes, because a terminal's own palette is the terminal's. Pick `light` and open a harness and the pane stays dark; that is the boundary working, not the theme failing. The one part that does follow the theme is the highlight over text you have selected in a harness terminal, so it stays visible against the terminal's own colors.

A [shell](/user-documentation/command-bar/shell) tab works the other way. Its terminal takes the theme's background, text, cursor, and selection colors, so `light` gives you a light shell, and switching themes repaints it at once. Only the 16 ANSI colors that programs print stay at the standard terminal values.

## `syntax theme`

<img class="agent-float left" src="/agents/orhan-south-east.png" alt="" />

`syntax theme <name>` sets the syntax-highlighting theme used by every open [editor tab](/user-documentation/tab-types/editor) and diff tab, and persists it so it survives a restart. Names match case-insensitively. An unrecognized name shows an error listing the available themes — which is also a quick way to see what's on offer. Bare `syntax theme` opens a picker overlay instead: arrows move, `Return` picks, `Escape` closes, and clicking a row picks it directly. The active theme is marked with a checkmark. Any other `syntax` subcommand prints `Usage: syntax theme [name]`. See [app configuration](/user-documentation/getting-started/configuration) for the setting and its default.

A picker needs a screen, so a command that arrives from somewhere without one answers with the list instead of opening anything. Another agent running `syntax theme`, or a [schedule](/user-documentation/automation/scheduling) firing it, gets the available themes printed with the active one marked `*`. The same is true of bare `theme`.

## `quit` and the confirmation dialog

<img class="agent-float" src="/agents/selim-south.png" alt="" />

Typed by you, `quit` (or `/quit`) is the only command that exits the whole app, and it always asks first: a dialog reading "Are you sure you want to quit?" with **Quit (y)** and **Cancel (n)** buttons. That holds in the command bar of every tab type, so `quit` in a shell tab, a harness tab, or any other tab asks the same question. **Cancel** is selected by default, so a stray `Enter` is safe. Press `y` to confirm or `n` / `Escape` to cancel, or click either button; `←`/`→` move the selection, and `Enter` runs whichever button is currently selected. While the dialog is open it traps all other input — clicks outside it and other keys do nothing. Confirming closes every tab's shell, agent, browser, and terminal connections, then closes the server and the app window. When a tab holds unsaved work, `quit` asks about that work instead (see [Quitting with unsaved work](#quitting-with-unsaved-work)).

Cancelling closes the dialog, changes nothing, and puts the cursor back in the command line.

A `quit` nobody typed is not asked about. A [schedule](/user-documentation/automation/scheduling) that fires a `quit`, or another tab telling this one to `quit`, exits the app outright, with no dialog and no unsaved-changes guard.

Don't reach for `exit` to leave the app: `exit` is an alias of `close` and closes the current *tab*. The one overlap is the last tab — closing it exits the app, so `close`, `exit`, the tab strip's × and `Cmd+W`/`Ctrl+W` all show the same confirmation dialog there (see [Closing tabs](/user-documentation/in-depth/tabs#closing-tabs)). Docked sidebar tabs and the `system` shell tab, hidden or revealed, don't count as remaining tabs.

### Quitting with unsaved work

When any tab has unsaved changes, the app asks about each such tab one at a time, in tab-strip order, with the same **Save (y)**, **Don't Save (n)**, and **Cancel (Esc)** dialog used when closing one tab. The order runs left to right whatever tab is current, and tabs in the other half of a split center or docked in a sidebar are asked in that same order. The dialog title is `Do you want to save changes to <name>?`. The `<name>` is the tab's name in the tab strip: an editor's file name, otherwise the tab's title, otherwise its label. If the tab disappears while the dialog is open, the title uses its label. The tab is brought on screen behind the dialog, and a docked tab is shown in its sidebar. A hidden tab is not shown, but its name still appears in the title.

Choosing another entry in a sidebar does not drop a docked tab with unsaved work from the walk. When the walk reaches one, that tab is selected in its sidebar before the dialog opens. **Save** writes the file before the walk moves on. **Don't Save** moves on and leaves the edits in place until the app exits. **Save** is selected first, and that selection carries to the next tab. `←`/`→` move the selection between the three buttons, and `Enter` runs the selected one. You can also click any button, though **Save** is disabled while a save is running. While a save is running, repeated `y`, `Enter` on **Save**, and clicks on **Save** do nothing. **Don't Save** and **Cancel** remain available. `y` acts as **Save** and `n` as **Don't Save** wherever the selection sits, and neither key moves it. Modal trapping continues through every prompt in the walk, with no gap between one tab's answer and the next tab's dialog. `Cmd+W` and `Ctrl+W` do nothing for the whole walk, including while a save is running. If a save is still running when you choose **Don't Save** or **Cancel**, the walk moves on or stops at once. A write that finishes later does nothing more: it does not advance the walk again or move focus. A tab that disappears before its turn is skipped. If the tab being asked about disappears while the dialog is open, any button moves the walk on to the next tab with unsaved work, or exits if none remain.

Cancel or a failed save stops the quit, dismisses the dialog, and leaves the app open with the tab being asked about focused; after a failed save, that tab's error or overwrite prompt is visible. Files saved earlier stay saved. There is no progress line, no **Save All**, and no **Don't Save All**. After the last tab is answered, the app exits without another confirmation. If you quit again after cancelling or a failed save, the app starts over with every tab that still has unsaved work. If the center tab being asked about has not become current yet when Cancel or a failed save ends the walk, focus can return to the command line once the tab change finishes.

Unsaved work means an [editor tab](/user-documentation/tab-types/editor) holding a buffer you haven't written, or an [image tab](/user-documentation/tab-types/image-viewer) holding edits you haven't saved. Both kinds of tab are asked about. Closing one tab while others remain shows the same dialog for that tab alone and closes it after the answer. The quit walk never closes a tab: each answer leaves that tab in place, and the app tears down tabs only when it exits.

Closing the browser window or reloading the page while work is unsaved gets you the browser's own "leave site?" prompt, which is the one close path the app can't put a dialog in front of.

## `notifications` and `notify`


`notifications` opens a single feed tab for background activity: an agent finishing, a message arriving, a scheduled command firing, an agent starting a turn, a model query being rate limited, or a disabled command being refused. It also reports explicit results from Models refreshes and system schedules. The five ambient event toggles in `.janissary/notifications.json` default off; the system-schedule and Models-refresh toggles default on. Rate-limit reports use `notifications.events.rateLimited`. `notifications left` or `notifications right` docks the feed into a sidebar, and `notifications clear` empties the queue, the record file, and any toasts on screen. `notify <message>` and diagnostic messages bypass event toggles and focus suppression. A notification with no feed on screen appears as a toast instead. When three arrive within ten seconds, the feed is made visible (docked on the right if it didn't exist yet) and the toasts clear. See [Notifications](/user-documentation/tab-types/notifications) for delivery details and [app configuration](/user-documentation/getting-started/configuration) for the settings.

## Command comments

Anything between `##` markers is stripped from a command before it runs or is saved to history:

```
git status ## check before the demo ##
## just cleaning up ## clear
```

Both run normally with the comment removed, and the gap a comment leaves behind closes up to a single space, so `clear ## note` and `## note ## clear` both run exactly `clear`. A `##` with no closing marker comments out the rest of the line. Spaces at the start and end of what's left are trimmed too, so `  clear ## note` runs `clear`, and so does `  clear  ` with no comment at all. What is saved to your history is the command with the comments gone, so recalling it later gives you the bare version.

An empty command does nothing at all. A line holding only a comment, and any line holding only spaces, is discarded: nothing is added to the transcript and nothing is added to your history, so pressing `Enter` on a blank command bar is simply ignored rather than logged as an empty entry.
