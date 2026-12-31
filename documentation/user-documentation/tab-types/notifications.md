# Notifications

Use `notifications` to watch background activity and diagnostic messages from your tabs in one feed:

```
notifications         open the feed (or focus it if already open)
notifications left    open it docked in the left sidebar
notifications right   open it docked in the right sidebar
notifications clear   empty the queue, the record file, and any toasts on screen
```

There is only ever one notifications tab, and its label is always `notifications`, with no type or
status marker added to it. The feed has no command line, and an empty one shows nothing at all: not
the hint a shell tab shows when its transcript is empty, because there is nothing to type into.
Every notification of the current run is held in a queue (the most recent 200), independent of
whether the feed is open — closing it and reopening it loses nothing, since the reopened feed is
seeded from the queue.

<img class="agent-float" src="/agents/hamza-south-west.png" alt="" />

You don't have to open it first. A notification with no feed on screen appears as a **toast** in
the window's upper-right corner instead: the tab it came from's colored dot, that tab's name, and
the message, and nothing else. It is visible for about four seconds, then fading out over two,
without opening or rearranging anything. Hovering a toast holds its clock and brings a fading one
back to full visibility; moving away resumes it with the time that was left. Clicking a toast makes the feed visible — docked into the right
sidebar if it doesn't exist yet, brought onto screen without changing which tab you're working in.
Anything that brings the feed onto the screen empties that window's corner, so a click takes the
rest of the toasts with it. A window that reloads or reconnects comes back with an empty corner:
toasts are never re-sent, though the feed still holds everything.
The stack starts beneath the connection indicator, the tab's metadata row, and the floating status
panels in that corner, so a toast never hides `Cannot reach session` or covers the tab's working
directory and action buttons.
A toast itself is silent: it plays no sound and raises no desktop banner. Some notifications can
also produce a desktop banner or bell sound independently of the toast; see [Desktop banners and
bell sounds](#desktop-banners-and-bell-sounds). A toast is also the shortened form of the line: it
carries no timestamp and none of the clickable targets the feed entry has, and a long message is cut
off after two lines. It tells you something happened and nothing more, which is why clicking it is
the way through to the detail. A docked feed holds its toasts back on whichever window is actually
showing it, so a second window still toasts for a notification the first one has already recorded.

Three notifications inside a ten-second window escalate on their own, and a repeat the feed folds into one line still counts as an arrival: the feed is made visible —
docked right if it doesn't exist, docked (not focused) if it exists hidden, left exactly where it
is if already docked — and every toast on screen clears at once, since the feed now shows those
same lines. A notification that was detected earlier and only delivered now, such as a remote
harness's queued approval arriving when you reattach, counts toward that burst but never raises a
toast of its own; the feed is the only place you will see it.

## Desktop banners and bell sounds

Each notification type can show a desktop banner and play a selected sound. This is
separate from the in-app toast: the toast stays silent even when a banner or sound is enabled.
The five ambient types default to no banner and no sound, but you can opt them in. They still need to pass their feed toggle and focus suppression. `scheduleFire` covers tab-owned schedules. System schedule notices default to a banner and warning sound; Models refresh notices default to a banner and success sound. Both have their own default-on feed toggle and bypass focus suppression.

Each browser window handles its own banner and sound. It suppresses both only when Janissary's
window has focus and the notification's tab is visible there, including the selected tab in either
center pane. A background tab or an unselected docked tab can therefore alert while Janissary is in
front. A visible notifications feed does not silence a banner. Clicking a banner focuses the window
and selects the tab where it currently lives. Banners and bell sounds are one-shot too: reloading
or reconnecting a window does not replay them, though the feed still holds every line.

A banner is titled `Janissary`, and its body reads `<tab name>: <message>`. Clicking it focuses the window and takes you to the tab where it lives right now. A docked tab becomes the selected entry in its sidebar without being undocked. If the tab has closed since, nothing happens. When a window is hidden or replaced, the banners it still has open are closed, and clicking one afterwards does nothing.

Each window plays at most one bell per second, while every eligible banner still shows. A notification detected earlier and delivered later, such as a queued approval arriving when you reattach a remote harness, raises no banner and no bell, because an alert would imply it just happened. It still lands in the feed with its original time.

Janissary never asks for desktop-notification permission. A banner appears only if the browser has
already granted permission for the Janissary site; denying or withholding permission does not affect
the feed or bell. Browser autoplay rules can block sounds until you interact with the page.

Set the per-type alert channels in `.janissary/notifications.json` and the master switches and category volumes in `.janissary/config.json`. Hand edits to either file take effect on the next run:

| Setting | File | Default | What it controls |
|---|---|---:|---|
| `alerts` | `notifications.json` | Per-type defaults | Chooses each type's banner and sound (`success`, `warning`, `error`, or `none`). |
| `osNotifications` | `config.json` | `true` | Master switch for configured desktop banners when the browser has permission. |
| `terminalBell` | `config.json` | `true` | Allows each type's configured sound cue to play. |
| `terminalBellVolumeSuccess` | `config.json` | `0.8` | Success-sound volume, from `0` to `1`. |
| `terminalBellVolumeWarning` | `config.json` | `0.8` | Warning-sound volume, from `0` to `1`. |
| `terminalBellVolumeError` | `config.json` | `0.8` | Error-sound volume, from `0` to `1`. |
`osNotifications` and `terminalBell` are master switches for every type's configured banner and cue. Per-type settings can move a notification to a different bundled sound or silence its sound without disabling its banner. See [app configuration](/user-documentation/getting-started/configuration)
for how to edit and validate these settings.

The notifications file lists every notification type with its default. For example:

```json
{
  "alerts": {
    "question": { "desktop": true, "sound": "warning" },
    "file-operation": { "desktop": true, "sound": "error" },
    "state-change": { "desktop": false, "sound": "none" }
  }
}
```

A banner with `sound: "none"` plays no cue. A missing or invalid field uses that event's default.

Each cue plays one of three bundled MP3 files. `success.mp3` is the default for `manual`, `plugin-note`, `models-refresh`, `connection-closed`, and `workspace-ready`. `warning.mp3` covers `question`, `question-withdrawn`, `harness-idle`, `auto-approve`, `auto-approve-no-workspace`, `auto-resume`, `schedule-late`, `layout`, the two remote-session events, `system-schedule-fire`, `tab`, the three launch events, and `remote-refused`. The remaining explicit types use `error.mp3`, and the five ambient types have no cue. Janissary writes the default cue for every type into `notifications.json`, so you can check or change any one there. The MP3 files live in the app bundle's `sounds/` folder. To use your own sounds, replace the files and rebuild and reinstall the web bundle.

Every notification is also appended to `.janissary/logs/notifications.json`, one JSON line per
notification, as a durable trail that outlives the run. This record file is separate from the
`notifications.json` config file at the state root. `notifications clear` is what empties the
queue, that file, and any toasts on screen — it opens and moves nothing, so an already-open feed
just goes empty. `clear` is exclusive with a dock keyword: `notifications right clear` docks the
feed right and clears nothing, since the command reads a single keyword.

## Reading the record file

That file is yours to grep, and it is the only place a notification outlives `notifications clear`'s
reach in the sense that clearing empties it too — but nothing ever reads it back. The app never
loads it, never rotates it, and never caps its size; it grows one line per notification until you
clear it or delete it yourself. Each line carries `detectedAt` as a full timestamp, the `event` that
produced it, the `tab` it came from, and the `message` you saw, plus `openFile` and `openTab` entries
when the event carries somewhere to jump to. The tab's dot color is not in the file: it is a display
detail of the session that wrote the line, and the file outlives that session. A write that fails — a read-only checkout, a full disk —
is abandoned silently for the rest of the run. Delivery doesn't depend on it: the queue, the feed, toasts, banners, and bells all work as before. Nothing reports the failure, so a
file that has stopped growing has no symptom to explain it.

The record refuses symlinks at both the state directory and the record file, so recording and
clearing can't follow a link to change another file. On an upgrade from a version that kept the
trail at the state root, a recognizable record is moved into `.janissary/logs/` on the first
launch. A file that isn't a record, including a link, is left as it is.

## Read and scroll the feed

The newest notification appears at the top. Each entry starts with the originating tab's colored dot, a compact 12-hour time such as `8:32pm`, and the tab's name — the name its own tab strip shows, so a line the SQL browser reports leads with the database's name rather than `sql`. The message follows that header. A notification detected on an earlier calendar day than today — for example, one queued while a remote harness sat detached over a weekend — carries a short date ahead of the time, such as `Sep 20 8:32pm`, so it doesn't read as having just happened.

Some lines carry something you can click. A line with more detail than fits on it carries a file icon after the tab's name; click it to open that file in an editor tab. You'll see one on an [auto-approved permission prompt](/user-documentation/advanced-agents/harness), which links the screen that was approved, on a prompt auto-approval stood down on, which links the screen it couldn't clear, and on a [scheduled auto-resume](/user-documentation/advanced-agents/harness), which links the limit banner it read. You'll also see one on a browser that died, a git pull, commit, or save that failed, and a statement run in the [SQL database browser](/user-documentation/tab-types/sql-browser). A question an agent asks from another tab makes the tab's name itself a link, and clicking it takes you to the asking tab.

When the same tab reports the same message several times in a row, the feed shows it once with a count after the message, such as `Could not pull: network unreachable (3 times)`. That line shows the time of the latest repeat. Its file icons add up rather than replace each other: a run of seven auto-approved prompts shows seven icons, oldest first, and each opens its own capture. The icons wrap onto multiple rows when they exceed the pane width. Anything else arriving in between starts a fresh line. A folded run takes a single place in the 200-line queue, so a flood of one message doesn't push older lines out. Each repeat still toasts on its own and still gets its own line in the record file.

Click or move keyboard focus into the feed. While it has focus, `↑` and `↓` scroll by a line, and `Page Up` and `Page Down` scroll by a page. These keys scroll the content without selecting rows. A docked feed doesn't respond to arrows while another tab has focus. You can also use the mouse wheel. A docked feed that has more lines than fit scrolls inside its own area; the sidebar beside it and the app around it never grow or shift.

## What it reports

The five ambient event toggles default to `false`. The separate `systemScheduleFire` and `modelsRefresh` toggles both default to `true`. Edit `.janissary/notifications.json` to choose which background events you want and whether to silence system schedule or Models refresh notices; see [app configuration](/user-documentation/getting-started/configuration) for desktop banners and sound settings too:

```json
{
  "events": {
    "stateChange": true,
    "scheduleFire": true,
    "agentStart": true,
    "rateLimited": true,
    "commandDisabled": true,
    "systemScheduleFire": true,
    "modelsRefresh": true
  }
}
```

Each toggle controls one kind of event:

| Toggle | Notifies when |
|---|---|
| `stateChange` | An agent finishes (its turn ends or errors out) |
| `scheduleFire` | A tab-owned scheduled command fires in its tab |
| `agentStart` | An agent begins a turn |
| `rateLimited` | A model query is identified as rate limited |
| `commandDisabled` | A disabled command is refused, including a command-backed shortcut that is blocked |
| `systemScheduleFire` | A system schedule fires, is missed, names a missing runscript, or the system shell cannot start |
| `modelsRefresh` | A Models refresh finishes and reports provider results |

The five ambient events notify only for a **background** tab. Activity in the currently active tab is suppressed, so a refusal of a disabled command from the active tab is silent. A `commandDisabled` notice is attributed to the tab the command or shortcut came from. A blocked shortcut is reported once per key press; holding it down does not report it again on each auto-repeat. System schedule and Models refresh notices are explicit, use their own toggles, and are not suppressed when their tabs are active.

The five ambient events read like this in the feed:

| Toggle | Message |
|---|---|
| `stateChange` | `Agent '<tab>' finished` |
| `agentStart` | `Agent '<tab>' started` |
| `rateLimited` | `Agent '<tab>' is being rate limited` |
| `scheduleFire` | `Scheduled: <command> in <tab>` |
| `commandDisabled` | `Command is disabled: <command>.` |

`notifications.events.rateLimited` covers interactive `ask` queries, periodic monitor queries, and `monitor ask` queries. It recognizes rate limits from error text, and also from an interactive query's ordinary reply text. The feed says `Agent '<tab>' is being rate limited`; the original in-tab output stays available. Other failures don't produce this event.

A tab-owned scheduled command that fires more than five seconds late ignores the ambient toggles and posts regardless, even from the active tab. See [Sleep and resume](/user-documentation/getting-started/sleep-and-resume#overdue-scheduled-commands) for when that happens.

### System schedule notices

System schedules use a separate explicit notification, independent of `scheduleFire`. The `systemScheduleFire` toggle defaults to `true`, so you receive notices for a firing, a run missed while Janissary was closed, a missing runscript, or a system shell that could not start. These notices default to a banner and the warning cue and still appear when `system` is the active tab. Set `systemScheduleFire` to `false` to suppress the notice from the queue, feed, record file, toast, banner, and bell.

The feed shows the stored script invocation when a runscript is queued. For example, `System schedule nightly ran: script deploy` means the `deploy` runscript was enqueued; it does not mean every line has finished. Other outcomes read:

- `System schedule <name> missed its run at <time>; not run (app was closed).`
- `System schedule <name> could not run: script ".janissary/scripts/<runscript-name>.rs" is missing.`
- `System shell could not start: <reason>.`

The schedule name is the schedule's name. The missed time uses the same local date and time format shown in the schedules list. A startup failure's reason is shortened to its first line. Each notice is attributed to `system`, and its tab link focuses the system tab, revealing it if hidden. If the system tab has not been created yet, the notice is still held and recorded under `system`; clicking its link does nothing and does not create a placeholder tab. A missed run is reported only when it is detected at startup. Older entries in the record file are never replayed.

### Models refresh notices

A Models refresh posts one result line even when the Models tab is active. The line is attributed to the open Models tab, or to `models` when the tab is closed. The `modelsRefresh` toggle defaults to `true`; set it to `false` to suppress the line from the queue, feed, record file, toast, banner, and bell. The default desktop alert uses a banner and the success cue. See [Models](/user-documentation/tab-types/models#refresh-provider-lists) for the provider results in that line. The same event also posts `Model catalog sent to <host>.` once per distinct host when the local side sends a changed model catalog to a ready remote session. The catalog sent with a new session, and the catch-up send when a session becomes ready again, record no such line, even when the catalog changed while that session was provisioning or reattaching.

## A harness that finished and you weren't looking

A harness tab you can't see gets a flag badge the moment it stops working, so a run that finished
while you were somewhere else is never silent. Thirty seconds later, if that flag is still there,
the feed also says `Agent '<tab>' is waiting` — with a link that takes you to the tab. The same
happens for a harness stopped at a permission prompt, since a run blocked on you cannot continue
until you answer it.

This one has no toggle: it always fires. It also never interrupts a tab you are looking at. If you
get to the tab in the meantime, the badge goes away when you've been on it for a moment, and so
does the notification. A tab you only glanced at still gets told about, because the badge is what
says you haven't read it.

A harness that runs several short turns in a row is not announced once per turn — the thirty seconds
restart on each stop, so you get one notification, thirty seconds after it finally settles. If the
machine is asleep when the thirty seconds run out, the notification arrives when it wakes.

## Post your own line with `notify`

<img class="agent-float left" src="/agents/mahir-south.png" alt="" />

`notify <message>` posts your own line into the feed. For example, `notify deploy finished` adds `deploy finished` after the time and originating-tab header. It has no toggle and bypasses focus suppression, so it can report from the active tab too. It lands in the queue and, when no feed is on screen, appears as a toast, the same as any other notification. Bare `notify` prints `Usage: notify <message>.`

Typing either `notifications` or `notify` also writes one line into the transcript of the tab you typed it in: your command as the input, and nothing as the output. That echo confirms a `notify <message>` that prints nothing in that tab; the line it adds to the feed is the point of the command. Bare `notify` prints its usage line there instead of posting anything.

## Read diagnostic messages

`harness recording failed`, `ssh recording failed`, and `shell recording failed` mean that recording has stopped for that session, while the session itself keeps running. `no harness transcript found` means Janissary waited for a session transcript and could not find one. `could not read OpenCode session transcript: <reason>` means an OpenCode database error stopped collection. Screen-based monitoring and any transcript already collected remain available. Janissary reports each diagnostic once per affected tab. See [Recordings](/user-documentation/advanced-agents/harness#recordings) and [Opening a session transcript](/user-documentation/advanced-agents/harness#opening-a-session-transcript).

`shell transcript failed` means a shell tab's plain-text transcript could not be written, so it has stopped for the rest of that tab's life. It is reported once per open tab, however many times the transcript fails, and nothing is reported for a failure that shows up after the tab has closed. A later tab that reuses the label is reported afresh. The shell and its recording keep running, and the tab's **Open transcript** button still opens whatever was written.

`harness transcript failed` means Janissary stopped writing the harness tab's session transcript to disk. The feed reports it once per transcript. Live monitors keep receiving entries, and any text already saved remains available.

These diagnostics bypass the seven configured event toggles and focus suppression, and they land in the queue and toast the same way other notifications do.

`No opener for ".xyz" files.` means you opened a file type Janissary has no viewer for, whether you typed `open` or double-clicked a row in the [file navigator](/user-documentation/tab-types/file-navigator). It arrives here rather than in the tab you opened from, because a file navigator has no transcript of its own to print it in. See [Opening files and pages](/user-documentation/tab-types/opening-files).

A launch that never opened reports here too. `Cannot launch "<name>": …` means a harness or agent launch was refused because that name was already taken, because a leftover workspace of that name couldn't be removed, or because the host had no project root the launch could use. A shell tab never reports a used-up name pool: it takes a numbered `shell` label instead. `Removed leftover workspace "<name>" ($workspace/<name>) before launching.` says a leftover folder with nothing running in it was removed to clear the way, with ` on <host>` after the name when the folder was on a remote host. `Cloned <url> into $root on <host>.` says you accepted an offer to clone a missing project root onto a remote host. `Remote janus on <host> refused a request: <message>` means the host turned a request down after its workspace was ready, and the session is still alive. `All agent names are in use.` means the pool of launch names is exhausted, so there is no free name for a harness or agent launch. See [Tab names](/user-documentation/in-depth/tabs#tab-names), [Harness tabs](/user-documentation/advanced-agents/harness#labels), and [Remote agents](/user-documentation/advanced-agents/remote-agents#when-the-name-is-already-in-use) for the full set of lines.

When a workspace you launched finishes provisioning, the feed reports how long the clone took, on the tab that launched it. The line reads `Prepared workspace $workspace/<name> in <duration>.` A clone on another machine names that machine after the folder instead: `Prepared workspace $workspace/<name> on <host> in <duration>.` This is the workspace-ready event. It has no toggle and bypasses focus suppression, so it appears even when the launching tab is active. See [Lifecycle](/user-documentation/advanced-agents/workspaced-agent#lifecycle) for the timing format and what failed, cancelled, or abandoned clones report.

Every path on a feed line is shortened the way [paths are shown everywhere else](/user-documentation/in-depth/tabs#how-paths-are-shown-root): a workspace clone as `$workspace/<name>`, whatever host holds it, and anything else inside the project as `$root/…`. The one line that keeps a full path is a directory a remote host was asked to use as its project root and couldn't — a missing path, a folder with no `origin`, an occupied home-directory target — since `$root` would misname it and it's the one thing on that line you can go and fix.

These four bypass the seven configured event toggles and focus suppression, the way the recording diagnostics do. Each is attributed to the tab you typed the command in, except `Remote janus on <host> refused a request: <message>`, which is attributed to the first tab still holding the remote connection.

A harness launched with `-y` and no workspace raises this warning as soon as it starts: `auto-approve is on without a workspace: prompts are approved unattended against your real files, with no sandbox confining the harness`. It shows even when that tab is the active one. Nothing is written into the harness tab itself.

Two kinds of arranging command report failures here instead of in the tab. `layout` sends `Could not resize the window: <reason>.`, `Could not read the window size: <reason>.`, or `No layout to show.` The reason is the first line of the error with one period at the end. The [`layout` help page](/user-documentation/command-reference/layout) explains each case. The tab-arranging commands send `Cannot dock "<name>".`, `Cannot group "<name>".`, `Cannot move "<name>" to a pane.`, or `Cannot undock "<name>".`, where `<name>` is the target exactly as you typed it. Both kinds are attributed to the tab you typed the command in, have no toggle, and ignore focus suppression. Both default to a banner with the warning cue.

A local web search or web fetch that disables a provider reports `Web provider "<name>" disabled: <reason>.` in the feed, attributed to the tab that ran the command. The reason is the provider's own failure text. The line is not also written into that tab's transcript. See [Plugins](/user-documentation/command-bar/plugins) for how a plugin's failure reaches the feed.

Other messages are explained with the feature that produces them: [harness approvals and browser failures](/user-documentation/advanced-agents/harness), [agent questions](/user-documentation/advanced-agents/agent-questions), [editor persona queries](/user-documentation/tab-types/editor-persona-query), [file operations](/user-documentation/tab-types/file-navigator), [unplayable audio](/user-documentation/tab-types/audio-player), and [plugin failures](/user-documentation/command-bar/plugins).

## Docking to a sidebar

<img class="agent-float" src="/agents/orhan-south-west.png" alt="" />

The notifications feed can sit in the central tab strip or dock into the left or right sidebar, exactly like the [file navigator](/user-documentation/tab-types/file-navigator). `notifications left` and `notifications right` open or move it into that sidebar; bare `notifications` brings a docked feed back to center and focuses it.

The feed can share a sidebar with the [file navigator](/user-documentation/tab-types/file-navigator), [schedules](/user-documentation/automation/scheduling), and [conversation list](/user-documentation/tab-types/conversations). Docking the feed leaves those views in place. While docked, its header contains only the dock-cycle button, which moves it to the other side. Close the feed with the **×** beside its label in the sidebar's tab strip. See [Tabs in depth](/user-documentation/in-depth/tabs#docking-tabs-in-a-sidebar) for more on sidebars.

![Notifications and a file navigator sharing a sidebar, with close buttons beside their tab labels and a separate dock-cycle button below.](/screenshots/sidebar-shared.png)

The sidebar strip owns the close buttons; the feed's header below it owns the dock-cycle control.

You can also use `close notifications` from another tab. Bare `close` closes the active central tab, so it doesn't target a docked feed. The feed is not restored.
