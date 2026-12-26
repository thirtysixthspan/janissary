# Configure the app

<img class="agent-float" src="/agents/ekrem-south.png" alt="" />

Set app-wide preferences in `.janissary/config.json` in the directory you launch Janissary from. Notification toggles and per-type alerts live in a separate `.janissary/notifications.json` file (see [Notification settings](#notification-settings)); the app creates both with defaults on first launch. [`janus init`](/user-documentation/workflows/creating-a-new-project#scaffold-the-project) also installs a default `config.json`, and asks before it replaces one you already have. For example, turn off activity logs and recordings and keep more clipboard entries:

```json
{
  "logEnabled": false,
  "clipboardHistoryMaxEntries": 40
}
```

Keep only the settings you want to change. Any setting you leave out uses its default. Most changes take effect the next time you launch the app; `theme`, `syntaxTheme`, and plugin preferences can also be saved while it is running.

<img class="agent-float left" src="/agents/cavus-south-east.png" alt="" />

## Settings

| Setting | Default | What it controls |
|---|---:|---|
| `transcriptMaxLines` | `25000` | Maximum transcript entries kept per tab. The activity list in an [`agent` monitor tab](/user-documentation/advanced-agents/agent-command) uses the same cap. Older entries are dropped first. |
| `maxToolTurns` | `20` | The maximum number of command steps an agent may run for a single request, covering ask and tell prompts, agent runs, subagents, and remote sessions. The instructions sent to the agent name the same limit. It is written into your config with a default of `20` and added to older configs the next time they load. Like `clipboardHistoryMaxEntries`, it must be a whole number above zero; text, zero, negatives, and fractions reset it to `20`. |
| `tabNameMaxLength` | `16` | Display limit for inactive tab names, including the final ellipsis. Full names remain available for routing. |
| `activeTabNameMaxLength` | `50` | Display limit for the focused tab name, including the final ellipsis. |
| `clipboardHistoryMaxEntries` | `15` | Clipboard-history entries kept in the popup. It must be a whole number above zero and no larger than `9007199254740991`; anything else resets to `15`. The list never holds more than this many entries, and the oldest drop first. See [Clipboard history](/user-documentation/command-bar/clipboard). |
| `sandboxWorkspaces` | `true` | Confines workspaced shell and harness tabs to their workspace clone with the macOS sandbox. |
| `logEnabled` | `true` | Writes activity logs under `.janissary/logs/activity/`, shell and harness text transcripts, and harness, ssh, and shell recordings. With `false`, none are written and no activity log directory is created. Capture files and per-run server logs are still written and swept with `false`, and monitors keep receiving transcript entries either way. Shell recordings include characters echoed by the shell, so secrets typed on a command line can be recorded; turn this off to keep them off disk. See [Activity log](/user-documentation/getting-started/activity-log). |
| `logRetentionInDays` | `7` | Days of activity logs, transcripts, recordings, captures, server logs, and memory stores kept by the sweep at launch, which runs in the background and whether logging is on or off. With `0`, files from earlier launches are removed, except server logs from the last hour before launch. A memory store under `.janissary/memory/` is kept or removed as one unit, and only when the newest of its `.sqlite`, `-wal`, and `-shm` files was last modified before the cutoff. Removal takes the `-wal` file first, then the `-shm` file, then the `.sqlite` file. A failed removal stops that store's sweep, so a later launch retries what remains. The sweep considers only regular files directly inside each directory, and only the suffix for that directory: `.txt` files for harness and shell transcripts and for captures, `.cast` files for recordings, `.json` files for activity logs, and `.log` files for server logs. Each directory is swept on its own, so a failure in one directory does not stop the others. Negative, fractional, and non-number values fall back to `7`. The sweep reads the value at launch, so a change takes effect the next time you start the app. See [Activity log](/user-documentation/getting-started/activity-log). |
| `syntaxTheme` | `"github-dark"` | Syntax highlighting for every editor and diff tab. Set it with [`syntax theme`](/user-documentation/command-bar/commands#syntax-theme). |
| `theme` | `"dark"` | Colors for the app window. Pick one of six built-in themes; individual colors can't be changed. Set it with [`theme`](/user-documentation/command-bar/commands#theme). |
| `osNotifications` | `true` | Allows each type's configured desktop banner when the browser has permission. Janissary does not request permission, and a banner is not replayed after a reconnect. |
| `terminalBell` | `true` | Allows each type's configured sound cue. Browser autoplay restrictions can block playback before you interact with the page, and a cue is not replayed after a reconnect. |
| `terminalBellVolumeSuccess` | `0.8` | Volume from `0` to `1` for success cues. |
| `terminalBellVolumeWarning` | `0.8` | Volume from `0` to `1` for warning cues. |
| `terminalBellVolumeError` | `0.8` | Volume from `0` to `1` for error cues. |
| `syncPaths` | `["product/backlog/", "product/plans/"]` | Project paths eligible for automatic GitHub syncing. See [Git-synced files](/user-documentation/tab-types/editor-git-sync). |
| `externalViewers` | `{ "video": "QuickTime Player" }` | macOS application names used by external file viewers. An empty or missing entry uses the operating system's default. Setting this map replaces the defaults. See [Opening files and pages](/user-documentation/tab-types/opening-files#opening-outside-the-app-open-external). |
| `pluginSettings` | `{}` | Preferences saved by tab plugins. Each plugin owns its entry; the search tab stores its three search toggles here, as `{ "search": { "regex": false, "matchCase": false, "wholeWord": false } }`. It writes the entry when a search runs with a different combination from the one last saved, and leaves it alone when the toggles are unchanged. A failed write doesn't stop the toggles working for that session; the next change tries again. |
| `mcpPort` | *(absent)* | Port override for the local MCP server, set in `.janissary/config.json`. A whole number from 1 to 65535 takes precedence over the port saved in `.janissary/mcp.json` and is never saved itself; removing the key returns the server to its saved port. Zero, fractional, out-of-range, and non-number values are treated as absent, and the key is not added to your config automatically. See [MCP server](/user-documentation/advanced-agents/mcp-server). |

## Notification settings

The notification event toggles and per-type alerts are kept in `.janissary/notifications.json`, not in `config.json`:

| Setting | Default | What it controls |
|---|---:|---|
| `events.stateChange` | `false` | Adds background agent-finished events to the notifications feed. |
| `events.scheduleFire` | `false` | Adds tab-owned scheduled-command events to the feed. |
| `events.agentStart` | `false` | Adds background agent-start events to the feed. |
| `events.rateLimited` | `false` | Adds background model rate-limit events to the feed. |
| `events.commandDisabled` | `false` | Adds a notice when a disabled command is refused, including a blocked command-backed shortcut. It is attributed to the originating tab and suppressed while that tab is active. |
| `events.systemScheduleFire` | `true` | Adds system schedule firing, missed-run, missing-runscript, and shell-start failure notices. |
| `events.modelsRefresh` | `true` | Adds a notice when a Models refresh finishes. The notice is attributed to the open Models tab, or to `models` when it is closed. It bypasses focus suppression and defaults to a success banner and sound. |
| `alerts` | Per-type defaults | Chooses a desktop banner and sound (`success`, `warning`, `error`, or `none`) for each notification type. See [Notifications](/user-documentation/tab-types/notifications#desktop-banners-and-bell-sounds). |

The `osNotifications`, `terminalBell`, and cue-volume settings stay in `config.json` and act as master switches over the per-type alerts. Hand edits to `.janissary/notifications.json`, or to those notification settings in `.janissary/config.json`, take effect on the next run. On an upgrade, a `notifications` section left in `config.json` is used to create `notifications.json` when that file does not exist yet, and the section is removed from `config.json` on load. An invalid `desktop` or `sound` value falls back to that type's default while the other field still applies; an alert entry that isn't an object uses that type's defaults, and an alert for an unknown type is ignored. In `events`, unknown event names are dropped, a toggle that isn't a boolean falls back to its default, and an `events` value that isn't an object falls back to the default toggles. Janissary writes missing alert types into the file on startup. If the file isn't valid JSON, it prints `warning: .janissary/notifications.json is invalid JSON — using defaults (file left untouched)` and leaves the file alone. See [Notifications](/user-documentation/tab-types/notifications) for delivery behavior.

## Editing and validation

<img class="agent-float" src="/agents/yusuf-south-west.png" alt="" />

Edit `.janissary/config.json` as JSON. A setting with the wrong type falls back to its default while valid neighboring settings still apply. Numeric limits such as `transcriptMaxLines` and tab-name lengths accept any number. `clipboardHistoryMaxEntries` must be a whole number above zero and no larger than `9007199254740991`; text, zero, negatives, fractions, and larger numbers all reset it to `15`. `maxToolTurns` follows the same rule: it must be a whole number above zero, and text, zero, negatives, and fractions reset it to `20`. Bell volumes outside `0` through `1`, or values that are not numbers, use `0.8`. Removed `terminalBellMuteSuccess`, `terminalBellMuteWarning`, and `terminalBellMuteError` keys are ignored; set a notification type's `sound` to `none` in `notifications.json` to silence its cue instead. `logEnabled` must be a boolean; text and numbers fall back to `true`. `logRetentionInDays` accepts whole numbers including `0`; negatives, fractions, and text fall back to `7`.

Janissary fills in missing defaults when it starts. It adds missing `maxToolTurns`, `logEnabled`, and `logRetentionInDays` keys with their defaults of `20`, `true`, and `7`, and writes any missing alert types into `notifications.json` while leaving your other settings and existing alert entries as they are. A missing notification toggle uses its default for that session and is not written back into the file. A config file that already has all three keys is not rewritten unless it still carries a legacy `notifications` section, which Janissary removes on load. A notification file that already lists every alert type is not rewritten. The retired `recordShellTabs` key is ignored, and its presence alone does not cause a rewrite. A project that had set it to `false` while `logEnabled` was on records shell tabs again. Janissary drops it the next time it writes `config.json` for another reason, such as adding a missing key, removing a legacy `notifications` section, or saving a runtime setting. If a write fails, you see no warning and the defaults still apply for that session.

`syncPaths` must be an array of strings, and every value in `externalViewers` must be a string. If either whole value is malformed, its default is used. Invalid entries in `pluginSettings` are dropped individually; a plugin setting must be a JSON object. In the search entry, any toggle that isn't exactly `true` counts as off, so one bad value doesn't affect the other two.

If the file is not valid JSON, Janissary prints `warning: .janissary/config.json is invalid JSON — using defaults (file left untouched)`, uses defaults for that session, and leaves the file untouched so you can repair it. The same applies to `notifications.json`, with that filename in the warning. Runtime changes to `theme`, `syntaxTheme`, and plugin preferences save the config file while preserving its other settings. A theme change is applied only after the save succeeds; if saving fails, the previous theme stays active. A failed plugin preference save does not show a warning in the UI.

You can change `theme` and `syntaxTheme` with their commands. The `clipboardHistoryMaxEntries`, `sandboxWorkspaces`, `logEnabled`, `logRetentionInDays`, `syncPaths`, viewer, and plugin settings are edited in `config.json` directly; notification settings are edited in `notifications.json`.
