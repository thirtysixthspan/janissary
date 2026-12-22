### Commands

| Command | Description |
| ------- | ----------- |
| `agent` | Run task: [on <host>] [in a tab] [in group <name\|id>] [in workspace <label>] [with skill <name>] [using model <id>] [with effort <level>] execute <task> [parameters...] (effort: medium) |
| `ask` | Query a core ACP connection using enabled models and native command grants from the `ask` role; the settled Markdown answer appears in shell output |
| `ask reset` | Start a fresh `ask` session, dropping the earlier exchange |
| `audio` | `audio <path>` queues audio into the single audio tab through the bundled audio plugin; accepts the same paths and wildcards as `open` |
| `browser` | Drive a headless/headed web browser in a tab; bare `browser` prints its usage |
| `browser content` | Print the current browser page's text content |
| `browser eval` | Run JavaScript in the current browser page and print the result |
| `browser goto` | Navigate the current browser window to a URL |
| `browser open` | Open a new browser window in this tab; the optional name has no effect, so use `browser goto <url>` to navigate |
| `browser shot` | Save a screenshot of the current browser page |
| `clear` | Clear the tab's output log; in a shell tab, bare `clear` is sent to zsh so it clears the terminal instead (use `/clear` to clear the output log) |
| `clipboard` | Show session clipboard history with `clip`, Ctrl+Shift+V, or Cmd+Shift+V. Selecting an entry pastes it at the cursor; typing `clipboard` itself does nothing (`help clipboard` explains it) |
| `close` | Close the current tab (exits if last); `close <tabname>` closes a tab by label or display alias, and Cancel on its dirty prompt activates that tab. `/close` and `/exit` are equivalent |
| `commands` | Open the Commands tab to enable or disable application commands and control native agent access |
| `commands disable` | `commands disable [agent\|global] <command>` turns off a command or its agent access |
| `commands enable` | `commands enable [agent\|global] <command>` turns on a command or its agent access |
| `connection` | Open the connections tab; `connection <text>` opens a live connection or retained session by UUID or full title |
| `connection close <connection>` | Close a live connection by name or id |
| `connection list` | List open connections |
| `connections` | Open the connections tab; `connections <text>` looks up a live connection or retained session by UUID or title |
| `connections close <connection>` | Close a live connection by name or id |
| `connections left` | Dock the connections tab in the left sidebar |
| `connections list` | List open connections |
| `connections right` | Dock the connections tab in the right sidebar |
| `conversation` | Bare `conversation` opens the conversation list; `conversation <title>` opens a saved conversation by title, ignoring case, or creates one and sends `<title>` as its first query |
| `conversations` | Open the conversation list; `conversations <title>` opens a saved conversation by title, ignoring case |
| `conversations left` | Dock the conversation list in the left sidebar |
| `conversations right` | Dock the conversation list in the right sidebar |
| `create script <name>` | Make an empty runscript at `.janissary/scripts/<name>.rs` and open it in an editor; an existing runscript opens as it is |
| `db` | Runs SQLite database commands in the current tab's transcript; bare `db` prints its usage. To browse a database in a tab, use `sql database <name>` or `sql file <path>` |
| `db sqlite create` | `db sqlite create <name>` creates a new SQLite database |
| `db sqlite delete` | `db sqlite delete <name>` deletes a SQLite database |
| `db sqlite list` | `db sqlite list` lists the available SQLite databases |
| `db sqlite query` | `db sqlite query <name> <sql>` runs SQL against a SQLite database |
| `diff` | `diff` opens the diff tab on the project's changes versus HEAD; `diff <path>` scopes it to that directory's changes; `diff on <tab name>` opens that tab's workspace diff |
| `edit` | Open a file for editing by type (`edit <file>[:line]`). SQLite files open in the SQL tab. A bare runscript name opens the existing script when no exact file exists |
| `execute` | Run an existing project runscript immediately in the managed system shell (`execute <name>`) |
| `file` | Use a `file` subcommand to read, search, write, and patch project files, or to inspect a path with `list`/`ls`, `stat`, `exists`, `head`/`tail [-n]`; bare `file` prints its usage |
| `file edit` | `file edit <JSON>` applies a single-file edit |
| `file glob` | `file glob <pattern>` lists paths matching a glob |
| `file grep` | `file grep <pattern>` searches file contents |
| `file patch` | `file patch <JSON>` applies a multi-file patch |
| `file read` | `file read <path>` prints a file's lines with line numbers |
| `file write` | `file write <JSON>` writes a file |
| `files` | `files [path]` opens a tree; `files <path> in <label>` targets another tab (quote labels with spaces or quotes). `with <name\|size\|modified\|permissions>` sets details; remote paths use the host. |
| `files anchor` | `files anchor <path>` restores the tree's anchor |
| `files collapse` | `files collapse <path>` collapses a directory |
| `files cursor` | `files cursor <path>` restores the cursor |
| `files expand` | `files expand <path>` expands a directory |
| `files select` | `files select <path>` restores the selection |
| `harness` | Open an AI coding harness with a disposable workspace and browser. Use `--no-workspace`, `--no-browser`, `--no-auto-approve`, `--no-mcp`, `--no-memory`, or `--no-auto-resume` to opt out |
| `harness capture` | `harness capture <name>` saves a screen capture |
| `harness transcript` | `harness transcript <name>` opens a harness tab's saved session transcript, which can be partial after a write failure |
| `help` | `help` lists the commands; use a help subcommand for a page or the key bindings |
| `help <command>` | Show one command's usage, use cases, and examples |
| `help commands` | Print the alphabetical commands table |
| `help keys` | List the key bindings |
| `hist` | Open command history picker |
| `hosts` | Open or focus the Hosts tab of saved hosts |
| `hosts add` | `hosts add <name> <[user@]host[:port]> [path]` saves a host |
| `hosts export` | `hosts export [file]` writes the saved hosts into an ssh config's managed section |
| `hosts import` | `hosts import [file]` reads the usable aliases of an ssh config into the catalog |
| `hosts list` | `hosts list` prints the saved hosts as JSON |
| `hosts remove` | `hosts remove <name>` removes a saved host |
| `image` | `image <path>` opens an image through the bundled image tab plugin; accepts the same paths and wildcards as `open` |
| `launcher` | Open or focus the launcher and run commands such as Connections by clicking a selected row again |
| `launcher left` | Dock the launcher in the left sidebar |
| `launcher right` | Dock the launcher in the right sidebar |
| `layout` | Set the application window, sidebar, split, or reporting size; see the layout rows below |
| `layout reporting` | `layout reporting <percent>` sets the reporting area's share of the window |
| `layout show` | Print the current sizes as re-runnable commands |
| `layout sidebar` | `layout sidebar left\|right <width>` sets a sidebar's width |
| `layout split` | `layout split <percent>` sets the left pane's share of the center area |
| `layout window` | `layout window <width> <height>` sets the application window size |
| `mcp` | Print the local MCP server's state, tools, and resources as a key/value block, never the token |
| `memory` | Run a memory store action: `memory <record\|search\|export\|get\|update\|remove\|list\|open>`; a bare `memory` prints the usage |
| `memory export` | `memory export <memory-id> [[--] "<query>"]` prints complete records as compact JSON |
| `memory get` | `memory get <memory-id> <n>` prints one record as JSON |
| `memory list` | Print the local memory stores, newest first, as `<created date and time>  <uuid>` |
| `memory open` | `memory open <memory-id>` opens a store file in the SQL browser |
| `memory record` | `memory record <memory-id> [--title <title>] [--ref <ref>]... [--] "<content>"` adds a record and prints its id |
| `memory remove` | `memory remove <memory-id> <n>` deletes one record |
| `memory search` | `memory search <memory-id> [--limit <n>] [--] "<query>"` prints matching records |
| `memory update` | `memory update <memory-id> <n>` changes a record's title, content, or refs |
| `models` | Open the model catalog |
| `models left` | Dock the model catalog in the left sidebar |
| `models right` | Dock the model catalog in the right sidebar |
| `monitor` | Start a persona-driven AI monitor — inline on the current tab, or watching other tabs/groups into a reporting tab |
| `monitors` | List active monitors with their targets and suggestion counts |
| `nav` | Open the fuzzy tab navigator (Ctrl+G); `nav <query>` pre-fills the search |
| `next` | Switch to the next tab |
| `notifications` | Open the notifications feed; per-type settings control desktop banners and sounds in `.janissary/notifications.json` |
| `notifications clear` | Empty the notification queue, record file, and on-screen toasts |
| `notifications left` | Dock the notifications tab in the left sidebar |
| `notifications right` | Dock the notifications tab in the right sidebar |
| `notify` | `notify <message>` pushes a custom line into the notifications feed |
| `open` | Open a file in its viewer, including SQLite files in the SQL tab and terminal recordings in the recording player, or show a web page in an embedded tab. Sites that refuse framing still render |
| `open external` | Open a file or URL in the OS viewer or browser |
| `open page` | Open a web page, or a local HTML file, in an embedded tab |
| `pdf` | `pdf <path>` opens a PDF through the bundled PDF tab plugin; accepts the same paths and wildcards as `open` |
| `play` | Play a file in the tab for its type: `play devbox`, a video, or an audio file |
| `plugins` | Print bundled tab plugin statuses in the transcript, including API version, state, activation time, or disabled reason |
| `profile` | Manage launch profiles |
| `profile launch` | `profile launch <name>` launches a profile, or bare `profile launch` picks one |
| `profile list` | `profile list` lists the available profiles |
| `question` | Ask the user a question through an answer panel |
| `question approve` | `question approve "<question>" <option> …` opens an option-button panel |
| `question ask` | `question ask "<question>"` opens a free-text answer panel |
| `question batch` | `question batch --id <id> <kind> "<question>" ... [--id <id> ...]` opens a step-by-step panel for several questions and returns one JSON object keyed by id |
| `question choose` | `question choose "<question>" [--default <label>] <option> [--description <text>] ...` opens a single-select panel with optional descriptions and a default |
| `question pick` | `question pick "<question>" [--max <n>] [--default <label>]... <option> [--description <text>] ...` opens a multi-select checkbox panel with optional descriptions, defaults, and a cap |
| `queue` | Queue a command for a shell or another tab supporting queues (`queue <tab> <command>`); bare `queue` opens the interactive queue picker (Ctrl+E) |
| `quit` | Exit the application (asks for confirmation); Cancel returns focus to the command bar that submitted it. `/quit` is equivalent |
| `rename` | Rename the current tab's display name (`rename <name>`); bare `rename` clears the alias; in an editor tab, renames the file |
| `roles` | Open the roles tab, where named roles map to harness/model/effort choices and native ACP command grants in `roles.json`; bare `roles` only |
| `roles list` | Print every role's enabled model choices and native command grants as pretty-printed JSON |
| `schedule` | Schedule a tab command to run later |
| `schedule cancel` | Cancel a scheduled tab command |
| `schedule clear` | Clear the scheduled commands for a tab |
| `schedule list` | List the scheduled commands for a tab |
| `schedule system` | Manage project schedules that run persistent runscripts with `schedule system <name> <form> script <name>` |
| `schedules` | Open the aggregated tab listing every scheduled command across all tabs, through the bundled schedules tab plugin. Its **+** button opens the New schedule dialog |
| `schedules left` | Dock the schedules tab in the left sidebar |
| `schedules right` | Dock the schedules tab in the right sidebar |
| `scripts` | Open the project's runscripts in `.janissary/scripts/`, which survive launch cleanup. Run, duplicate, or delete one from its row, or create one with **+**. |
| `search` | `search` opens project search; `search <phrase>` searches for a phrase from the project or workspaced tab |
| `search transcript` | `search transcript <pattern>` searches the current transcript |
| `send` | Deliver a line to a harness, or submit it through a shell tab's command bar — application commands run in the app and unclaimed lines go to zsh |
| `serve web` | Serve a directory over HTTP from a shell tab in a web server tab (`serve web [<path>] [--port <number>]`); closing the tab stops the server |
| `sessions` | Open the remote sessions list — every host you're connected to or parked on |
| `sessions left` | Dock the sessions list in the left sidebar |
| `sessions right` | Dock the sessions list in the right sidebar |
| `shell` | `shell [name] [-w\|--workspace\|--no-workspace] [--offline] [on <address>]` opens a shell with a fresh workspace; `on <address>` opens a remote shell |
| `sql` | `sql file <path>` opens a database by path, `sql database <name>` by name; bare `sql` reopens the last one; no form docks |
| `ssh` | Open an SSH session to a remote host in a full-tab terminal; a bare saved host name uses its stored destination, port and path |
| `subagent` | `subagent --role <role> [--task <file.md>] [--context <text>]` runs a background agent; omit task when context carries the assignment; an ACP caller uses `subagent <json>` with no immediate output |
| `syntax` | Manage the syntax-highlighting theme used by editors and diff tabs |
| `syntax theme` | `syntax theme <name>` sets the syntax theme; bare `syntax theme` opens a theme-picker modal |
| `tab` | Arrange tabs; bare `tab` and unknown forms print the available subcommands |
| `tab color` | `tab color <tab> <#rrggbb>` sets the tab's dot color |
| `tab dock` | `tab dock <tab> left\|right` docks a tab into a sidebar |
| `tab focus` | `tab focus <name>` focuses a tab by label or display alias |
| `tab group` | `tab group <tab> <id\|name>` moves a tab into a group |
| `tab move` | `tab move <tab> <position>` moves a tab among its strip mates, or a nested child among its direct siblings |
| `tab pane` | `tab pane <tab> left\|right` moves a tab into a pane |
| `tab split` | `tab split <tab>` moves a tab to the other pane |
| `tab undock` | `tab undock <tab>` returns a docked tab to the focused pane |
| `tasks` | Open the task picker listing executable `ai/tasks/*.md` files from the project and Janissary (Ctrl+A) |
| `tell` | Instruct a core ACP connection using enabled models and native command grants from the `tell` role; the settled Markdown reply appears in shell output |
| `tell reset` | Start a fresh `tell` session, dropping the earlier exchange |
| `theme` | Set the application UI theme; bare `theme` opens a theme-picker modal |
| `theme sync` | `theme sync` sets the syntax theme to match the app theme name |
| `tts` | Speak text or a text file into a WAV or MP3 clip through a configured provider; see `help tts` |
| `tts file` | `tts file <path>` speaks a UTF-8 text file from the workspace |
| `tts text` | `tts text <text>` speaks the given text and prints the written file's path and duration |
| `unmonitor` | Stop a monitor by name or remove one target (`unmonitor <name> <target>`) |
| `unmonitor --all` | Stop all monitors started from this tab |
| `video` | `video <path>` opens a video tab, with the same paths and wildcards as `open` |
| `video snapshot` | `video snapshot <video> at <time> <file>` saves one frame as an image |
| `web` | Search the web or read a page through a configured provider; see `help web` |
| `web fetch` | `web fetch <url>` reads one page by its URL |
| `web search` | `web search <query>` prints a Markdown list of results from a configured provider (Tavily or TinyFish) |

Both `shell` and `harness` launches accept `in group <name\|id>` to join an existing group by its case-insensitive name or numeric ID. An unknown name creates a group; an unknown positive ID creates that numbered group. Without the clause, the new tab joins the issuing tab's group.

A command disabled in the Commands tab is refused wherever it runs. Its picker, command-backed shortcut, or command-bar confirmation does not open or run. An ordinary command-bar line is offered to the server and refused there with `Command is disabled: <command>.`; a disabled `quit` or `close` line is consumed instead and reported to the server, whose existing `command-disabled` notification is its only feedback when the ambient toggle and focus rules allow it. Closing the last tab from `Cmd+W`/`Ctrl+W` or the tab strip still opens the quit confirmation first; confirming dispatches `quit`, which the server refuses when `quit` is disabled.

A line that joins a registered command to the rest with punctuation, such as `ask:hello`, `ask-hello`, or `db.sqlite`, is refused as that command when it is disabled. A line matching no command keeps the ordinary unknown-command reply even when it begins with a disabled command's name, so `quit now` is not refused as `quit`.

A setting is checked when a line runs, not when it was queued or scheduled, so a command disabled before its turn is refused then; one already running is not interrupted.

An `ask` or `tell` prompt captures the effective settings when it starts and reads that copy for the whole prompt, locally and remotely; a change applies from the next prompt. A disabled or agent-off command returns `Command is disabled: <command>.` to the agent as a tool result, before any role-grant refusal. Commands that run through the ordinary dispatcher on your tab, such as browser, database, and question commands, still check the current setting on the next call after a mid-prompt disable; workspace tools such as `file read` follow the captured settings for the rest of the prompt, and an agent-access change has no live check mid-prompt.

### commands

Bare `commands` opens the Commands tab in the center, or focuses it when already open, and re-reads the settings file first. The tab lists every application command with an Enabled checkbox and, for native ACP commands, an Agent access checkbox. The Agent access column header is present whenever the table has rows. Changes save immediately; a failed save shows its refusal in the tab and leaves the previous value checked. A command whose parent is disabled shows `Disabled by parent command: <parent>.` and cannot be changed until the parent is enabled; a native command whose parent denies agent access can still be enabled but cannot grant agent access. A row is labeled by its canonical name when that name is one of its forms, or when its first fixed form is another row's name; otherwise it shows its first fixed form, so the builtin `question` row reads `question` while the native `question ask` row reads `question ask`. The `ask`/`ask reset`, `tell`/`tell reset`, and `search transcript` rows keep their distinct labels. Rows appear in canonical command-name order.

`commands enable [agent|global] <command>` and `commands disable [agent|global] <command>` change one setting without opening or focusing the tab: an already-open Commands tab is not brought forward. The selector defaults to `global`; `agent` changes agent access. Names match canonical names, aliases, and fixed forms exactly, ignoring case and repeated whitespace; trailing words are not ignored. Malformed forms reply `Usage: commands [enable|disable [agent|global] <command>].`, an unknown name replies `Unknown application command: <command>.`, and agent access on a non-native command replies `Not a native ACP command: <canonical>.`

The selector is read only when a name follows it: `commands disable agent` disables the `agent` command, while `commands disable agent agent` is an agent-access change and is refused with `Not a native ACP command: agent.` A change writes to the effective `commands.json`; with no usable file it is refused with `commands.json at <path> is unusable — fix the file before editing commands.`, and a failed write replies `Could not write commands.json at <path>.` without changing the setting. Settings are re-read when the app starts, when the Commands tab opens, and before every edit; reading defaults creates no file, the first edit writes the home file, and edits under a valid project file write that project file.

The table has a row for each native file command (`file read`, `file glob`, `file grep`, `file write`, `file edit`, `file patch`, `file list`, `file stat`, `file exists`, `file head`, `file tail`), all under the `file` parent; `file ls` is an alias of `file list` and has no row of its own. It also has rows for `web search` and `web fetch` under the parentless `web`, and rows for `tts text` and `tts file` under the parentless `tts`. Disabling one of these rows refuses just that command, typed or as an agent tool, while disabling the parent refuses all of its children. The table also has rows for the seven native memory commands (`memory record`, `memory search`, `memory export`, `memory get`, `memory update`, `memory remove`, `memory list`) under the `memory` parent, each with its own Enabled and Agent access settings; disabling `memory` disables all seven, and `memory open` has no native row. `subagent`, `notify`, and `tab` each have one native row with both settings and no parent; disabling `subagent` refuses its bare, flag-form, and JSON-form lines with `Command is disabled: subagent.`, disabling `notify` refuses with `Command is disabled: notify.`, and the built-in `tab` forms keep their own rows under the `tab` parent beside the native `tab` row.

The tab never docks itself; `tab dock` can dock it. The `commands` command can disable itself, and can be re-enabled from its open tab. Once the tab is closed, a disabled `commands` is refused like any other command until the effective `commands.json` file is edited by hand.
