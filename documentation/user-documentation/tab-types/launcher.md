# Launcher

<img class="agent-float" src="/agents/idris-south-east.png" alt="" />

Open the launcher to run common commands and jump to a tab from a sidebar.

```
launcher
```

`launcher` opens or focuses the launcher in the left sidebar. Use `launcher left` or `launcher right` to choose a sidebar. A second bare `launcher` focuses the one already open. The launcher is a single tab, so opening it again never creates a duplicate: opening it in the other sidebar docks that same tab there instead of leaving one behind in the center. Another argument shows `Usage: launcher [left|right]`.

## Run a command

The command rail shows a label and icon for each configured command. The launcher has no text command bar, so the rail is how you run commands. Click a row once to select it, then click it again or press `Enter` to run it. You can also use `↑` and `↓` to choose a row and press `Enter`. Hover a row to see the command it will run. A click also gives keyboard focus to the list, so the arrow keys keep working after you click. The reply appears below the tab list. A long rail scrolls within its own area, so the tab list stays available.

The built-in rail includes Shell, Harness, File navigator, SQL, Notifications, Schedules, Sessions, Connections, Conversations, Roles, and Search. It does not include Tasks or History. Each entry opens its own view: Shell opens a shell tab, [File navigator](/user-documentation/tab-types/file-navigator) opens docked in the left sidebar at your project root, [SQL](/user-documentation/tab-types/sql-browser) opens the database browser, [Notifications](/user-documentation/tab-types/notifications), [Schedules](/user-documentation/command-bar/scheduling), and [Sessions](/user-documentation/tab-types/sessions) open docked on the right, [Conversations](/user-documentation/tab-types/conversations) and [Roles](/user-documentation/tab-types/roles) open in the center strip, and [Search](/user-documentation/command-bar/project-search) opens project search. Choosing Harness runs the bare `harness` command and opens the [New harness dialog](/user-documentation/advanced-agents/harness#new-harness-dialog). If a configured command is not recognized, the launcher reports that below the tab list.

In the center strip, **Connections** opens or focuses the [app-wide connections tab](/user-documentation/command-bar/connections).

## Configure the command rail

The project file `.janissary/launcher.json` holds a JSON array of command entries. Each entry has an `icon`, a `label`, and a `command`:

```json
[
  { "icon": "faTerminal", "label": "Shell", "command": "shell" },
  { "icon": "faBell", "label": "Notifications", "command": "notifications right" }
]
```

The gear button, titled **Open launcher.json**, opens the file the launcher currently uses. If it does not exist, the button creates it with the built-in commands first. It leaves an existing file as it is, even when the file cannot be read as valid configuration. `janus init` also creates `.janissary/launcher.json` with those commands and leaves an existing file alone. A file at `~/.janissary/launcher.json` replaces the project file. Treat a project's committed `.janissary/launcher.json` as commands the application will run, so only open projects whose rail you trust.

If the effective file is missing or holds an empty list, the launcher uses its built-in list without reporting a problem. If the file is unreadable, is invalid JSON, or has no usable entries, it also uses the built-in list and reports what went wrong once in [Notifications](/user-documentation/tab-types/notifications). If some entries are invalid, it keeps the usable ones and reports how many it dropped. An unknown icon gets a fallback glyph and the command still runs; the launcher reports the icon name in [Notifications](/user-documentation/tab-types/notifications). If that report fails, it tries again the next time the launcher opens or the command list changes.

You can change the labels, icons, and commands in the JSON file. If two entries use the same `id`, the first stays and later entries with that `id` are dropped. The launcher reports the duplicate in [Notifications](/user-documentation/tab-types/notifications). An entry without an `id` gets one automatically. If the obvious generated id is already used by an explicit one, the unnamed entry keeps a different free id with a number added to it.

The launcher re-reads its active file each time you run `launcher`, and refreshes the rail when the file changes. The gear button opens the active file in an editor tab. The launcher has no ACP reply area of its own. The **Open ACP transcript** button opens the launcher's transcript in an editor tab. It is a plain-text snapshot, so any web links in it are not clickable.

<img class="agent-float left" src="/agents/hamza-south.png" alt="" />

## Find an open tab

The lower list shows tabs from the center strip, arranged by tab group and then by status: **needs you**, **unread**, **active**, **working**, and **idle**. A tab that needs your answer appears first. Tabs keep their strip order within a status group, and empty status groups are hidden. Docked tabs and the launcher itself do not appear in this list.

Use `↑` and `↓` to move through the rows, then press `Enter` to focus the selected tab. You can also click a row, which gives keyboard focus to the tab list. If a tab closes between your click and the launcher's reply, the click does nothing. Hovering a tab row highlights it without opening an information popup. Press `Tab` or `Shift+Tab` to move keyboard focus between the command rail and tab list; `Ctrl+Tab` is left to the application.

Each row shows a color dot in the tab's own color, its name, its unread flag when needed, and how long ago it was last active. Names and labels are shown as text, without interpreting their spelling. Other tab types also show their type; shell, harness, and SSH rows show a status summary instead, and a row with no summary yet shows no summary line. The row's left border and the status header's left border use the tab group's color. The time stays blank until a tab has been active, then grows from minutes to hours to days. It updates while the launcher is visible and pauses while it is hidden. Groups follow their first appearance in the center strip. Within each group, rows keep their strip order inside the **needs you**, **unread**, **active**, **working**, and **idle** tiers. Empty tiers are hidden, and the group name is not shown. A row click focuses that tab and starts the same three-second unread dwell as the tab strip.

<img class="agent-float" src="/agents/fariz-south.png" alt="" />

The **needs you** group contains a pending agent question or a harness permission prompt the application cannot answer for you. A batch of pending questions counts as one entry here, whatever step you last left it on. A permission prompt the application is handling, or a tab waiting for an already-scheduled resume, does not appear in this group.

The summarizer uses the project's `ai/personas/launcher/summarizer.md` when present, or Janissary's built-in persona otherwise. It reads changed center tabs about every 30 seconds, but only while the launcher tab is active, so a hidden launcher makes no requests. It uses up to eight recent transcript entries; it doesn't summarize docked tabs, other tab types, or the launcher itself. Its session has no tools, and each summary is limited to 400 characters. A summary appears only after one arrives, stays until replaced by new activity or the tab closes, and is cleared when you close the launcher. It is clamped to three lines, with up to eight lines shown while you hover. With a keyboard-selected row, press `→` to expand its summary and `←` to collapse it; moving selection collapses the previous row. If the summarizer's prompt cannot be answered, the launcher reports the problem in [Notifications](/user-documentation/tab-types/notifications) and leaves those rows without a summary, so the next check asks again.
