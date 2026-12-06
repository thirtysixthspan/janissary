# Commands

See which application commands are available, and decide which ones agents may use. The tab opens in the center.

```
commands
```

## The table

<img class="agent-float" src="/agents/fariz-south-west.png" alt="" />

A bar above the table has a Refresh icon, which re-reads the settings file, and the split-tab icon, as on the Models tab. At its left, a line names the file you are editing — `~/.janissary/commands.json`, or your project's own file when it has one. If no settings file can be read, it reads `No commands file in effect`, and a damaged file's problem appears beneath the bar. When you dock the tab with `tab dock`, that line moves into its own row above the bar. When your project's file is in effect and leaves enabled commands or agent access that your home file disabled, a note beneath the bar says how many home restrictions the project file lifts and names them, because a project file replaces your home file rather than adding to it.

Every row is an application command. **Enabled** controls whether the command can be dispatched at all. **Agent access** appears only for native ACP commands and controls whether agents may use them. The **Agent access** column header is present whenever the table has rows; commands without that checkbox are never offered to agents. A row is labeled by its canonical name when that name is one of its forms, or when its first fixed form is another row's name; otherwise it shows its first fixed form, so the builtin `question` row reads `question` while the native `question ask` row reads `question ask`. The `ask`/`ask reset`, `tell`/`tell reset`, and `search transcript` rows keep their distinct labels. Rows appear in canonical command-name order, regardless of the label shown. The table keeps its columns and scrolls sideways when the tab is narrow, including when you dock it with `tab dock`.

The checkboxes show what is saved, not whether the command can run right now. A command under a disabled parent keeps its saved value, is dimmed, shows `Disabled by parent command: <parent>.`, and cannot be changed until the parent is enabled. A native command whose parent denies agent access is not dimmed: it keeps its saved Agent access value, shows the same note, disables only the Agent access checkbox, and still lets you change Enabled. That holds even when its saved agent access is already off. A command you disabled on its own keeps an Enabled checkbox you can turn back on, but its Agent access stays unavailable until it is enabled.

<img class="agent-float left" src="/agents/malik-south-east.png" alt="" />

You can disable one native command without affecting the others. Eleven `file` commands each have their own **Enabled** and **Agent access** boxes under the `file` parent: `file read`, `file glob`, `file grep`, `file write`, `file edit`, `file patch`, `file list`, `file stat`, `file exists`, `file head`, and `file tail`. `file ls` is another spelling of `file list`, so the two share one setting. Turn off `file write` to refuse just the `file write` command, both typed in a command bar and used as an agent tool, while the other ten keep working. Turn off `file` to refuse all eleven. These rows appear in the Commands table and in the Roles command picker like any other row.

`web` has its own row with no parent, and `web search` and `web fetch` are both native children with their own **Enabled** and **Agent access** boxes. Turn off `web` to refuse every typed `web` line, including both children. Turn off `web search` or `web fetch` alone to refuse only that command, typed or as an agent tool. A typed `web search` or `web fetch` uses the same row as a typed `file write`, so the two follow the same rules.

`memory` has seven native rows under the `memory` parent: `memory record`, `memory search`, `memory export`, `memory get`, `memory update`, `memory remove`, and `memory list`. Each row has its own **Enabled** and **Agent access** boxes. Turn one off to refuse just that command, typed in a command bar or used as an agent tool, while the other six keep working. Turn off `memory export` alone and a typed export line is refused with `Command is disabled: memory export.` Turn off `memory` to refuse all seven. `memory open` is for people only and has no native row, so no role can grant it.

`subagent`, `notify`, and `tab` each have exactly one native row, with no parent and both boxes. Every form of `subagent` uses its row: a bare `subagent`, a flag-form line, and a JSON-form line. Turn it off and all three are refused, typed or from an agent, with `Command is disabled: subagent.` Turn off its agent access and an agent's line is refused the same way, while your own typed line still runs. `notify` is the same for a bare `notify` and a `notify <message>` line, refused with `Command is disabled: notify.` For `tab`, an agent's `tab` line is refused with `Command is disabled: tab.` when the row is off. The built-in `tab` forms (`tab focus`, `tab move`, `tab pane`, `tab split`, `tab color`, `tab group`, `tab dock`, and `tab undock`) keep their own rows under the `tab` parent beside the native row.

## Saving

Each click saves immediately. Every row that shares the same command setting is unavailable until the save finishes, and no other row is affected. The checkbox changes only after the save succeeds and the new settings reach the tab, so a failed save leaves the last successful value in place and shows the refusal above the table. The next click clears that refusal. Every open Commands tab updates after a successful save.

## Keyboard

`Space` toggles the focused checkbox. `Up` and `Down` move to the same checkbox in the previous or next row; when that checkbox is missing or unavailable, focus falls back to the row's Enabled checkbox, and rows where both are unavailable are skipped. Focus stops at the first and last rows. `Escape` and every other key keep their usual meaning.

## Change one setting from the command bar

`commands enable [agent|global] <command>` and `commands disable [agent|global] <command>` change one setting without opening the tab. Leave out the selector to change whether the command is enabled; use `agent` to change agent access.

```
commands disable global quit
commands disable agent browser goto
commands enable question ask
```

Names match canonical names first, then aliases, then fixed forms, ignoring case and repeated spaces. A canonical name wins over another command's fixed form, so `commands enable question ask` changes the native `question ask` row rather than the builtin `question` command.

A malformed form prints `Usage: commands [enable|disable [agent|global] <command>].`, an unknown name prints `Unknown application command: <command>.`, and agent access on a non-native command prints `Not a native ACP command: <canonical>.`

## The file

<img class="agent-float" src="/agents/tahir-south.png" alt="" />

`commands.json` is a plain JSON object keyed by command name. Each value may hold boolean `enabled` and `agentAccess` fields; a missing field means `true`. Names are trimmed, case-insensitive, and have repeated spaces collapsed, so `File Read` and `file read` name the same setting. If two keys reduce to the same name, the last one in the file supplies both values. A project's `.janissary/commands.json` replaces your home file when it is valid. Unknown names do not affect settings and are removed the next time the file is saved. See the [application commands](/user-documentation/command-bar/commands) page for the full settings behavior.

An entry that isn't an object, or that has an `enabled` or `agentAccess` value that isn't a boolean, leaves both settings on. The malformed entry stays visible beside valid ones, doesn't make the file unusable, and doesn't stop you editing. Saving a working file writes the saved settings and removes malformed entries.

A file you can't use is never overwritten. If your project's `commands.json` is damaged, the tab falls back to your home file and shows `commands.json <problem> at <path> — showing the home commands file.` beneath the bar. With no usable file, it shows `commands.json <problem> at <path> — showing default commands.`, where the problem is why the file was rejected, such as invalid JSON. That fallback stays after a successful edit while the damaged file is still there.

You can't change a setting while no usable file is available. The tab refuses the edit with `commands.json at <path> is unusable — fix the file before editing commands.` A save that fails shows `Could not write commands.json at <path>.` and keeps the value you saw before the click.

Reading the file never creates it. Settings are read when the app starts, again when the Commands tab opens, and again before every edit, so a hand edit you saved between changes is the starting point for the next one. Your first change writes `~/.janissary/commands.json`. When a valid project file is in effect, changes write that project file instead. Each save replaces the file all at once, and the new setting takes effect only after the write succeeds. Leaving a command out of the file leaves it enabled, with agent access on.

`commands` itself is an ordinary setting. It can disable itself, and you can turn it back on from its open tab. Once the tab is closed, a disabled `commands` is refused like any other command, so edit the effective `commands.json` by hand to restore it.
