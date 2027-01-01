# Notifications

Holding a notification and showing one are separate things. Every notification the user is given is
held in a **notification queue** for the length of the run, whether or not anything is on screen to
display it. Two surfaces render that queue: the **notifications tab**, a feed of every notification
held, and a **toast** in the window's upper-right corner, which shows a single notification when no
feed is visible. Neither surface owns the notification, so closing the feed discards nothing and a
toast expiring loses nothing.

The **notifications tab** is a singleton, view-only feed that renders the queue as lines in its own
scrollable transcript. It is a non-agent **view tab** (`view: 'notifications'`): it renders the
standard transcript body fed by its own log, but has no command bar and takes no typed input. Like
the file navigator tab (see `file-navigator-tab.md`) it is a **live, in-memory view** — never
persisted, never restored. When the feed is empty it shows no content at all —
unlike a tab with a transcript, it does not show the "Type `help` for available commands"
hint, since there is no command bar to type into.

There is only ever **one** notifications tab. The user opens it with the `notifications` command,
which chooses where it goes; a burst of notifications opens it too, docked into the right sidebar,
when nothing on screen is showing them (see "Toasts and escalation" below). Opening it again reuses
the existing one. Its label is always `notifications`; per [[tab-label-no-markers]] no type or
status marker is appended.

### The notification queue

The queue holds every notification of the current run, oldest dropped first past **200**. It
survives the notifications tab being closed and reopened — a feed opened at any moment renders
whatever the queue still holds, including notifications raised long before it existed. It is held
in memory only: it is not persisted and not restored, which keeps the feed a live
view rather than a restored one.

Because the feed renders the queue, 200 is also the most the feed can show, whether it is already
open or opened later. A session that produces more than that loses the same oldest lines from both
the queue and feed; the notification record below is the durable trail for reading further back.

### Repeated notifications

A notification that repeats the one recorded just before it folds into that one instead of adding a
line. A repeat is the same originating tab with the same message; the time is not part of it, so the
same failure reported minutes apart still folds as long as nothing else was recorded in between.
The feed shows a single line for the run of repeats, with ` (N times)` after the message, for
example `● 8:34pm janus: Could not pull: network unreachable (3 times)`. The line carries the time
and tab link of the latest repeat. File links are not replaced but gathered: the line carries one
file link for every repeat that had one, oldest first, so a run of seven auto-approved permission
prompts shows seven capture icons and each opens its own capture. The icons sit side by side as one
group, with no space between them, wrapping onto multiple rows when needed to fit the pane; the group keeps its usual spacing from the tab link before it
and the message after it. A different notification in
between starts a new line, so only sequential repeats fold.

A folded run takes one place in the queue, so a flood of one message does not push the rest of the
200 out of the feed. Folding is a feed matter only: each repeat still counts toward the burst window,
still raises its own toast when no feed is on screen, and is still written to the record file as
its own line.

### The notification record

Every notification is also appended to **`.janissary/logs/notifications.json`**, one JSON object per
line, as it is recorded. The file persists across runs and is never read back by the application —
it is a durable trail to grep, not a source the queue is restored from. On an upgrade from a version
that kept the trail at the state root, a recognizable record is moved into the logs directory on the
first launch.

Each line carries the notification's full ISO detection time (unambiguous across days, unlike the
feed's `8:32pm`), the event type, the originating tab, the message, and the link targets when the
event has them. The dot color is not recorded — it is a rendering detail of a session the file
outlives.

The file only grows; there is no rotation and no size cap. `notifications clear` is what empties it.
Writing it is best-effort and silent: a write that fails (no permission, a full disk, a read-only
checkout) is swallowed, further writes are abandoned for the rest of the run, and the queue, the
feed, and toasts are unaffected. The failure is deliberately not itself reported as a notification.
The record refuses symlinks at the state-directory and record-file paths, so recording and clearing
cannot follow those links to modify another file.

### `notifications [left|right|clear]`

`notifications` opens the notifications tab — or, if it is already open, focuses it (undocking it
back to the center strip and making it active when it was docked, since focusing must make the feed
visible). A leading `left` or `right` keyword docks it into that sidebar instead of the center
strip, mirroring `files [left|right]` (see `file-navigator-tab.md` and `sidebars.md`). When the target
sidebar already holds another dockable tab (the file navigator or an existing notifications tab),
that tab is displaced back to the center strip — nothing is closed as a side effect.
A docked command selects the notifications body in that sidebar on each client, so its contents are
visible and any pending toasts clear.

`notifications clear` empties everything a notification is held in: the queue, the record file, and
any toasts on screen. It opens and moves nothing — an open feed empties immediately and stays in
its current placement, and a closed one stays closed. When the feed becomes visible, pending toasts
clear on that client; toasts remain while another center or sidebar view hides the feed.
`clear` is exclusive with a dock keyword: the command reads a single
keyword, so `notifications right clear` docks the feed right and clears nothing.

Running the command records a transcript entry for it in the issuing tab (the command text as
input, empty output) before the tab opens, the same as `files`.

### Docking

The notifications tab is dockable on the same terms as the file navigator: at most one docked
notifications tab per sidebar (docking a second one displaces the first), a docked tab is never
the active tab, and neither dock placement nor sidebar width is persisted (see `sidebars.md`).
The notifications tab and the file navigator can share one sidebar side at the same time — docking
one into a side already holding the other does not displace it, and the sidebar shows a
tab-switcher to flip between them (see `sidebars.md`'s "Sharing a sidebar").

When docked, a feed longer than the sidebar can render scrolls within the notifications tab's own
content area — the sidebar and the rest of the app never grow to accommodate it — matching how the
file navigator's own row list scrolls in place.

The tab's own header carries a dock-cycle button (toggling left↔right) — shown **only while
docked**, matching the file navigator tab, and styled the same way as the file navigator tab's metadata
header. Center placement is reached via the bare `notifications` command, not the dock-cycle
button. The header carries no close button of its own; a docked notifications tab is closed from
the sidebar's own strip (see `sidebars.md`).

### Events that notify

A feed line that names a filesystem path abbreviates it the way the rest of the interface does: a
workspace clone as `$workspace/<name>` (and a path inside one as `$workspace/<name>/<rest>`), on a
local launch and a remote one alike, and anything else under the project root as `$root/…` (see
[[root-path]]). The line's own text is never shortened — only the paths the application put there.

- **`schedule-late`** — a scheduled command is delivered more than five seconds late: `<command> ran <duration> late (system was asleep)` if it was already overdue when the machine last resumed, or `<command> ran <duration> late` otherwise.
- **`remote-session-terminated`** — a remote peer, harness, or shell is confirmed to have terminated: `<what> on <host> terminated.` The line states the ending and nothing more, and is the wording the sessions tab's own termination line uses; the two remain distinct events, this one reporting a session that ended on its own. The affected tab stays open; no replacement session starts automatically.
- **`remote-session`** — a remote session was detached, attached, terminated, or forgotten from the sessions tab or a tab's metadata row: `<what> on <host> detached — attach it from the sessions tab.`, `<what> on <host> attached.`, `<what> on <host> terminated.`, or `<what> on <host> forgotten — its record was removed.` `<what>` is the name the session's row shows. Distinct from `remote-session-terminated`, which reports a session terminating on its own rather than a decision the user made; each line is plain text carrying no click target, and is recorded so the change survives the tabs it happened to.

These event types can produce a notification line:

- **`state-change`** — a core ACP consumer tab's busy flag clears (busy → idle), e.g. an ACP turn finishes or
  errors.
- **`harness-idle`** — a hidden harness tab's working→idle transition was badged and has stayed
  badged for thirty seconds (see `harness.md` § The idle escalation). The line reads
  `Agent '<tab>' is waiting` — one wording for both causes, a finished run and a prompt nothing is
  going to answer, since for a harness the badge means it is waiting either way. The tab label on
  this line is a link that focuses the waiting tab, the same as a `question` line's. Like
  `state-change` it is the idle half of a busy flag clearing, but where that one reports the
  transition and this one reports the tab having been left unread, it is **explicit**: it has no
  configuration toggle and always fires.
- **`schedule-fire`** — a tab-owned scheduled command fires in a tab (see `scheduling.md`).
- **`system-schedule-fire`** — a project-owned system schedule fires, is detected as missed, or names a runscript that is missing. A system shell startup failure uses the same event and toggle.
- **`models-refresh`** — a Models tab refresh finishes and reports its provider results in one line. The same event also carries one `Model catalog sent to <host>.` line per distinct host when the local side sends a changed model catalog to a ready remote session, where `<host>` is the remote address's host; the catalog sent with a new session and the catch-up send when a session becomes ready again record no such line, even when the catalog changed while that session was provisioning or reattaching. Both lines are attributed to the open Models tab, or to `models` when the tab is closed; the event bypasses focus suppression and has its own default-on toggle.
- **`agent-start`** — an ACP session begins its first turn (busy false → true).
- **`rate-limited`** — an ACP query fails because the underlying provider is rate limiting
  requests, detected by a best-effort match against the failure's text. This covers every ACP query
  path: a shell or supported plugin tab's core `ask <prompt>` operation, a monitor persona's periodic background
  query, and a direct `monitor ask <persona> <question>`. Detection matches both a thrown ACP error
  and — for the interactive `ask <prompt>` command — a rate limit the agent surfaces as its ordinary
  reply text rather than an error, so a query that is rate limited but resolves normally is not
  missed. The notification is additive — it appears alongside the existing in-tab output, which is
  unchanged. A non-rate-limit ACP outcome produces no `rate-limited` notification.
- **`manual`** — an explicit `notify <message>` (see below).
- **`auto-approve`** — a harness launched with `-y` auto-approves one of its own
  permission prompts, or stands down on one it could not clear; either line links a capture of the
  prompt's screen (see `harness.md`).
- **`auto-approve-no-workspace`** — a harness tab launched with `-y` and no workspace: the warning
  reads `auto-approve is on without a workspace: prompts are approved unattended against your real
  files, with no sandbox confining the harness` (see `harness.md`). Attributed to the tab that just
  launched, and explicit: that tab is very often the active one. Nothing is written into the tab's
  terminal or its recording, since a harness tab renders its PTY rather than a transcript.
- **`auto-resume`** — a harness hit a subscription limit and the app scheduled a resume for the
  moment the limit resets, named as `Hit a usage limit; resuming at <time>` (see `harness.md`).
- **`editor-suggest`** — an in-editor persona-suggestion request fails or comes back empty (see
  `editor-tab.md`).
- **`question`** — an ACP agent issues a question command while its owning tab is not focused
  (see [[agent-questions]]). The tab label on this line is a link that focuses the asking tab.
- **`question-withdrawn`** — the caller of a pending MCP question, local or relayed from a remote
  harness, abandons it before it is answered, on whichever tab it was asked (see [[mcp-server]]).
  The line reads `Question from <tab> withdrawn`, naming
  the tab the question came from. A question that has already been answered or cancelled produces
  no withdrawal line, even if the request signal is aborted afterwards. Like `question` it is
  explicit and has no config toggle, so it is recorded even while that tab is active. It defaults to
  a desktop banner with the `warning` cue.
- **`mcp-failed`** — the local MCP server could not start. The line reads
  `MCP server failed to start: <reason>`, carrying the failure reason verbatim, and one notification
  is recorded for the failure. It is explicit, has no config toggle, and is recorded even when its
  tab is active. It is also recorded when the failure comes before the launch shell has opened any
  tab, such as a broken state file at startup. It defaults to a desktop banner with the `error` cue.
- **`transcript-unavailable`** — the tab could not find a session transcript by its deadline or
  OpenCode's database returned an unrecoverable read error (see [[harness-recording]]). The deadline
  reports `no harness transcript found`. A fatal read reports
  `could not read OpenCode session transcript: <reason>` immediately. Either report appears once
  under the affected tab. Screen snapshots and any earlier transcript remain available.
- **`harness-transcript-failed`** appears as `harness transcript failed` once when a harness tab's transcript file stops accepting writes. It is explicit and appears even while the harness tab is active. It defaults to a desktop banner with the `error` cue. The harness and its live monitor continue running.
- **`ssh-recording-failed`** — an ssh tab's session recording could not be written, so the session is
  no longer being recorded (see [[harness-recording]]). The line reads `ssh recording failed` and is
  recorded once per tab, never repeated. Like the explicit events, it fires even while the ssh tab is
  the active one — the tab whose recording just failed is very often the one being watched. The ssh
  session itself is unaffected.
- **`harness-recording-failed`** — the same event for a harness tab, on the same terms: the line
  reads `harness recording failed`, is recorded once per tab and never repeated, fires even while
  that tab is the active one, and leaves the harness session itself unaffected.
- **`shell-recording-failed`** — and again for a shell tab: the line reads `shell recording failed`,
  is recorded once per tab and never repeated, fires even while that tab is the active one, and leaves
  the shell running. The shell tab's recording flag stays and still opens whatever was written, so a
  failed recording is a shorter file rather than a lost one (see [[shell-tab]]).
- **`shell-transcript-failed`** — a shell tab's plain-text transcript could not be written, so it has
  stopped for the rest of the session: the line reads `shell transcript failed`. It is recorded at most
  once per open tab however many times that tab's transcript fails, nothing is recorded for a failure
  that surfaces only after the tab has closed, and a later tab reusing the label is reported afresh.
  Like the explicit events it fires even while that tab is the active one, and it leaves the shell and
  its recording running. The tab's **Open transcript** button, when drawn, still opens what was
  written (see [[shell-tab]] § Text transcript).
- **`e2e-browser-gone`** — a `-b` tab's browser is no longer there: a launch that failed, a browser
  that exited, or a guard that died (see `harness.md`). The line names the tab it belonged to and
  carries the browser's own last words beneath the message. When the browser said anything at all,
  the line also carries a link that opens the full account in an editor tab — the message is held to
  a readable tail, and a crash trace is longer than that tail. Like the explicit events it fires even
  while that tab is the active one, since the agent that was driving the browser is working in it.
- **`file-operation`** — a file navigator copy, cut/paste, move, delete, or undo/redo replay fails
  for one or more of the items it acted on (see `file-navigator-tab.md`). The line reads
  `Could not <verb> <failed> of <total> items: <names>`, naming the failing items in selection
  order and truncating past three names with `… and N more`. A shared cause and recovery action is
  appended once. If the named items failed for different reasons, the suffix reads `Reasons:
  <name>: <reason> | <name>: <reason>` instead. A file navigator pull reports through this same event
  and reports `Pulled from origin: <git summary>` when it succeeds or `Could not pull: <git error>`
  when it fails. A file navigator commit reports `Committed to origin: <git summary>` when it lands,
  `Could not commit: <git error>` on failure, or `Nothing to commit` when there are no staged changes.
  A synced-file save that creates and pushes a commit uses the same success message and credits the
  originating editor while it is open (see [[editor-tab]]). An error notification for any of these
  actions or an explicit editor commit shows the first line of Git's error. For a longer error, the
  notification links to a file with the full output that opens in an editor tab.
- **`open-unsupported`** — `open <file>` found no opener registered for the file's extension (see
  [[open]]). The line is the same `No opener for "<ext>" files.` the dispatcher has always
  produced, attributed to the tab the command was issued from. It is reported here rather than in
  that tab's transcript because a file navigator activation produces it too, and a file navigator
  renders rows rather than a transcript — the message would be written where nobody reads it. It is
  the only one of the dispatcher's errors that moves: a missing file, a malformed invocation, an
  unviewable web address, and a plugin command's refusal are all still reported where the command
  was typed.
- **`layout`** — a window resize or bounds read failed, or `layout show` had no size to print. The
  exact messages are `Could not resize the window: <reason>.`,
  `Could not read the window size: <reason>.`, and `No layout to show.` The reason is the first line
  of the error with terminal punctuation removed and one period added. These notices are attributed
  to the tab that ran `layout`, appear only in notifications, and have no config toggle. The event
  defaults to a desktop banner with the `warning` cue.
- **`connection-closed`** — `connections close` closed the named connection. The line is the
  close result, such as `Closed connection sqlite:mydb.`, attributed to the tab that ran the
  command; the transcript receives no line. The event defaults to a desktop banner with the
  `success` cue.
- **`connection-close-failed`** — `connections close` found nothing to close
  (`No open connection <kind>:<id>.`) or failed while closing
  (`Could not close connection <kind>:<id>: <reason>.`). Attributed like `connection-closed`. The
  event defaults to a desktop banner with the `error` cue.
- **`workspace-ready`** — a workspace clone finished provisioning (the clone and its follow-up
  setup), on this machine or on a remote launch's host. The line reports how long that took, timed
  from the moment the clone started: `Prepared workspace $workspace/<name> in <duration>.`, or
  `Prepared workspace $workspace/<name> on <host> in <duration>.` for a remote clone, where the
  duration reads in tenths of a second under a minute (`4.2s`) and in minutes and seconds from a
  minute on (`1m 05s`). A remote clone is timed on its host, so the time leaves out the SSH
  connection and any root clone offer answered before it. Attributed to the tab that owns the
  workspace. A clone that fails, is cancelled, or whose tab closed before it finished reports
  nothing, and neither does a remote host running a janus too old to send the time. The event defaults to a desktop banner with the
  `success` cue.
- **`tab`** — an arranging command cannot carry out a well-formed request. The exact messages are
  `Cannot dock "<name>".` for an undockable kind or the last visible center tab,
  `Cannot group "<name>".` for a monitor reporting tab,
  `Cannot move "<name>" to a pane.` for an ineligible tab or an unsplit strip with fewer than two
  eligible tabs, and `Cannot undock "<name>".` for a hidden tab. The name is the unquoted target as
  typed. The notification is attributed to the tab where the command ran; the command transcript
  receives no refusal line. The event has no toggle and bypasses focus suppression.
- **`plugin-failure`** — a tab plugin is disabled after a fatal failure (see [[tab-plugins]]). The
  line is `Tab plugin "<id>" disabled: <reason>.`, attributed to the tab that invoked it when one
  exists. A local `web search` or `web fetch` that disables a provider also reports through this event
  as `Web provider "<name>" disabled: <reason>.`, attributed to the tab the command ran in (see
  [[web-search]]). A local `tts` that disables a provider reports through it the same way, as
  `TTS provider "<name>" disabled: <reason>.`, attributed to the tab the command ran in (see
  [[tts]]); a remote `tts` posts none. It is queued and delivered through the ordinary feed, toast,
  and burst-escalation rules.
- **`plugin-note`** — a tab plugin reports one line of its own, through the narrow capability the
  host grants for it (see [[tab-plugins]]). The line is the plugin's own text; the plugin chooses
  neither the event type, nor any tab to jump to, and it may attribute the line to no tab but one of
  its own open ones. It may add one link to a file, which is how a plugin offers something too long to
  read in place — the `sql` tab links every console statement's result this way (see
  [[sql-database]]). A line with no file has no link on it. The bundled
  audio plugin uses it to name a track it had to drop from a playlist because the browser could not
  decode it (see [[audio-tab]]).
- **`launch-refused`** — a harness or agent launch was refused because its name is already in use:
  by an open tab, by a live row in the sessions tab, or by something running on the target host, or
  because a leftover workspace under that name could not be removed, or because a remote host had no
  project root the launch could use, such as a missing clone that was declined. Pool exhaustion
  (`All agent names are in use.`) is reported the same way. The line is the refusal itself, such as
  `Cannot launch "foo": a tab named "foo" is already open.`, attributed to the tab the command was
  typed in; nothing is written to that tab's transcript. See
  `agents.md`, `harness.md`, and `remote-server.md` for the full set of lines.
- **`launch-workspace-cleaned`** — a leftover workspace folder with nothing running in it was removed
  so a launch could go ahead: `Removed leftover workspace "<name>" ($workspace/<name>) before
  launching.`, or with ` on <host>` after the name when the folder was on a remote host. Attributed
  like `launch-refused`.
- **`launch-root-cloned`** — a remote launch found no clone of the project on its host, the user
  accepted the offer to clone one, and the workspace is now ready: `Cloned <url> into $root on
  <host>.` — the clone landed in that host's own project root, which `on <host>` identifies. Attributed
  like `launch-refused` (see `remote-server.md`).
- **`remote-refused`** — a remote host refused a request after its workspace was ready: `Remote
  janus on <host> refused a request: <message>`, where the message is the host's own. The session is
  still alive and the tab stays open, so this line is the only sign of the refusal. Attributed to the
  first tab still holding the remote connection (see `remote-server.md`).
- **`client-call-failed`** — a client call that needs no reply failed. The server's RPC adapter
  middleware produces it when a notification's params are refused or its handler throws or rejects.
  The line reads `Could not complete <method>: <first line of the error>` and carries no link. It
  is credited to the open tab named by the call's `tab` field, then by its `label` field, taking
  the first that names an open tab other than the notifications tab; when neither qualifies it is
  credited to `janus`. Only the first failure of a method is shown: later failures of that method
  stay quiet until one of its notifications succeeds, and the next failure after that success is
  shown again. A failed request never raises this line, and request outcomes neither suppress nor
  clear a report; a notification naming an unknown method is ignored. It is explicit, with no
  config toggle, and is recorded even while the tab it is credited to is active. It defaults to no
  desktop banner and no sound.

### System schedule notices

Every system schedule notice uses the `system-schedule-fire` event, originates from the `system` tab label, and carries `openTab: system`. The four exact message bodies are:

- A firing reads `System schedule <name> ran: script <runscript-name>`. It shows the stored `script <runscript-name>` invocation and reports that the runscript was enqueued, not that its lines completed.
- A missed run reads `System schedule <name> missed its run at <time>; not run (app was closed).` `<time>` is the missed entry's next-run time in the schedule display format. Every newly detected missed run enters the live notification pipeline as a new event; record entries from earlier runs are never replayed.
- A missing runscript reads `System schedule <name> could not run: script ".janissary/scripts/<runscript-name>.rs" is missing.`
- A system shell startup failure reads `System shell could not start: <reason>.` The reason is its first line with terminal punctuation removed, followed by one period.

The explicit-event toggles are `notifications.events.systemScheduleFire` and `notifications.events.modelsRefresh`; both default to `true`. Turning either off suppresses its event before it reaches the queue, record, feed, toast, desktop alert, or bell. Both bypass focus suppression. System schedule notices default to the warning cue; model refresh notices default to the success cue.

The five ambient events (`state-change`, `schedule-fire`, `agent-start`,
`rate-limited`, `command-disabled`) are each **independently togglable and default off** — opt in by editing
`.janissary/notifications.json` (see `application-config.md`). The `harness-idle`, `manual`, `auto-approve`, `auto-approve-no-workspace`, `auto-resume`,
`editor-suggest`, `question`, `question-withdrawn`, `transcript-unavailable`, `e2e-browser-gone`, `file-operation`,
`open-unsupported`, `layout`, `connection-closed`, `connection-close-failed`, `workspace-ready`, `tab`, `plugin-failure`, `plugin-note`, `mcp-failed`, `schedule-late`, `remote-session-terminated`, `remote-session`,
`launch-refused`, `launch-workspace-cleaned`, `launch-root-cloned`, `remote-refused`, and `client-call-failed` events have no toggle, and like the other explicit
events they are shown even when the tab they are attributed to is the active one. `system-schedule-fire` and `models-refresh` are the explicit events with toggles. A `question` event fires only for a
background tab.

`command-disabled` carries the exact refusal `Command is disabled: <command>.` from the originating tab. It is default-off, suppressed while that tab is active, and uses the default-muted alert (`desktop: false`, `sound: "none"`).

A keyboard shortcut the client blocks because its command appears disabled is reported to the server, which re-checks its current settings and records the same `command-disabled` event against the focused tab or the active tab. The report adds no event type, notification path, or config field: the event's default-off toggle and active-tab focus suppression still apply, so a blocked shortcut from the active tab is silent. A held key is reported once per key press, not once per auto-repeat.

### Focus suppression

An ambient event on the **currently active** tab never produces a notification — only background
tabs feed the notifications tab. Before the launch shell opens the first tab, no tab is active, so
focus suppresses nothing. The notifications tab itself is a view tab that produces no such
events, so it never notifies about itself. The `harness-idle`, `manual`, `auto-approve`, `auto-approve-no-workspace`,
`auto-resume`, `editor-suggest`, `system-schedule-fire`, `models-refresh`,
`transcript-unavailable`, `e2e-browser-gone`, `file-operation`, `open-unsupported`, `layout`, `connection-closed`, `connection-close-failed`, `workspace-ready`, `tab`,
`plugin-failure`, `plugin-note`, `mcp-failed`, `question-withdrawn`, `schedule-late`, `remote-session-terminated`, `remote-session`, `remote-refused`, and `client-call-failed` events **bypass focus suppression**: they still
record a line even when their tab is active, because they report an explicit, user-armed action, a
system schedule outcome, a capability degrading, or a plugin's own deliberate report, rather than
ambient background activity.
For `plugin-note` this is the case that matters most: a plugin reporting on the very tab the user is
watching — a playlist shedding a track — is exactly the line that must not be discarded. A `question` is also an
explicit event with no configuration toggle, but it is emitted only when its owning tab is in the
background. `harness-idle` is bypassed by the same rule and, in practice, can only ever arise for a
background tab: it is armed on a badge, a badge is never raised on the active tab, and the tab is
re-checked before the line is written, so a tab that has become active or become the visible
selection in the other pane by then records nothing yet — the escalation waits until the user has
either read the tab or left it (see `harness.md` § The idle escalation).

### Toasts and escalation

A notification raised while the feed is not on screen appears as a **toast** in the upper-right
corner of the window. A centre-strip feed suppresses the toast when it is active. A docked feed
suppresses it only in clients currently showing the notifications body; when another docked view is
selected, the feed is off screen and the client shows a toast. A toast never opens or moves a tab —
the layout the user arranged is left alone.

A toast reads `● <tab>: <message>`: the same colored dot and tab name the feed line
carries, and the same message body, with **no timestamp** — a toast is by definition happening now.
Link targets are not rendered on it; they are preserved in the queue and the record, so the link is
still there in the feed. A long message is clamped to two lines.

It is visible for **4 seconds** and then fades out over **2 seconds**. Hovering a toast holds its
clock, and returns a fading one to fully visible; moving away restarts it with the time that was
left. **Clicking** a toast makes the feed visible and clears every toast on screen at once. The
stack begins beneath the connection indicator, the visible tab's metadata row, and the floating
status panels that already occupy that corner, so a toast never hides "Cannot reach session" and
never covers a tab's working directory or its row of actions — on a shell tab as on a harness tab.

**A burst escalates to the feed.** On the third notification inside a ten-second window the
notifications tab is made visible and every toast is removed at once — sustained activity is more
than a corner can carry, and the feed now shows those same lines. It is made visible **docked, not
focused**: a feed that does not exist opens docked into the right sidebar, one already docked stays
where it is and is selected in that sidebar on each client, and one hidden in the centre strip is
docked right rather than made active. The active centre tab is left exactly where it was. Docking into a sidebar that already holds a file navigator does
not displace that navigator; the two share the side (see `sidebars.md`). The feed renders the
queue, so the burst's earlier notifications are already in it when it appears.

A **replayed** notification — one whose caller reports a time it detected earlier, such as an
`auto-approve` or `auto-resume` queued by a detached remote harness and delivered on reattach (see
[[remote-server]])
— reaches the queue, the record, and the feed, but never a toast: a toast carries no time and could
not honestly represent something that happened hours or days ago. Replays still count toward the
burst window, so a reattach delivering several of them docks the feed open: silence in the corner,
history in the feed.

Whether an event is recorded at all is still decided first, by the per-event toggles and focus
suppression above. An event those rules discard is held nowhere, recorded nowhere, and shown
nowhere — the ambient toggles remain the control over how much reaches the user.

Closing the notifications tab is purely a display action: it discards nothing, and the next
`notifications` reopens the feed rendering whatever the queue still holds. `notifications clear` is
the only thing that empties it.

### `notify <message>`

`notify <message>` pushes a custom line into the feed, attributed to the issuing tab (e.g.
`build-agent: deploy finished`). It is the deliberate counterpart to the five ambient events: an
explicit signal that bypasses focus suppression and the per-event toggles, and — like every other
recorded event — lands in the queue and, when no feed is on screen, appears as a toast.
It is available from any tab with a command bar, including shell and harness tabs (each dispatches it like
any other command). It records a confirmation entry in the issuing tab. `notify` with no message is
a usage error (`Usage: notify <message>.`) and records nothing in the feed. `notify` is also a native
ACP command: a core `ask` or `tell` agent whose role grants it puts exactly one `notify <message>` command
inside a final fenced block whose info string is exactly `janissary` to push the same manual event,
attributed to its tab. A bare final line outside the block is prose that ends the turn; a malformed
command in the block returns the same usage error as a tool result. The built-in `ask` and `tell` roles grant it by default; saved roles are not migrated.
See [[acp]] and [[roles]].

### Delivery model

Feed lines are ordinary transcript entries appended to the notifications tab through the same
`append` path every tab write uses, and reach the client on the existing per-tab transcript
broadcast (`bufferLines`) — a docked notifications tab renders its feed even though it is never the
active tab. A feed opened after the fact is filled from the queue directly rather than by replaying
those appends.

A toast has no tab to ride, so it travels on its own server→client push: one event carrying the
originating tab, the message, and the dot color, and a second event that clears the corner. Both
are one-shot rather than state — nothing about a toast survives a reconnect, and a client that
reloads simply has an empty corner. Native alerts and sounds are also one-shot and are not replayed
on reconnect.

### Desktop alerts and bell sounds

A live notification can also ask each connected browser window to show a desktop alert or
play a short sound, according to its per-type `alerts` entry in `.janissary/notifications.json`. This includes `question`, `question-withdrawn`, `harness-idle`, `manual`, `auto-approve`, `auto-approve-no-workspace`, `auto-resume`,
`editor-suggest`, `transcript-unavailable`, the three recording-failed events, `harness-transcript-failed`, `shell-transcript-failed`,
`e2e-browser-gone`, `file-operation`, `open-unsupported`, `layout`, `tab`, `plugin-note`, `plugin-failure`,
`mcp-failed`, `schedule-late`, `system-schedule-fire`, `models-refresh`, the two remote-session events, the three launch events, and `remote-refused`.
Every event type is configured independently in `.janissary/notifications.json` under `alerts`, using the event's hyphenated name. Each entry selects whether to show a desktop banner and one of the `success`, `warning`, or `error` cues, or `none`. The five ambient events (`state-change`, `schedule-fire`, `agent-start`, `rate-limited`, `command-disabled`) default to no banner and no sound, as does `client-call-failed`, the one explicit exception. An opted-in ambient event still must pass its `notifications.events` toggle and focus suppression before it can alert.
A report detected earlier and replayed later does not raise either: its detection time belongs in
the feed, not in an alert implying it happened just now. A visible notifications feed does not
suppress a desktop alert.

Each client suppresses both channels only when its window has focus **and** the originating tab is
visible in that window: either selected center-pane tab, or — for a tab docked in a sidebar — the
selected entry of its sidebar. A tab selected when Janissary is behind another app still alerts, as
does a background tab or an unselected docked entry while Janissary is in front. Feed and toast rules do
not change. The desktop alert reads `Janissary` with body `<tab name>: <message>`. Clicking it
focuses the window and goes to the tab where it lives at the moment of the click: a centre tab gets
the existing focus request, and a docked tab becomes the selected entry of its sidebar without being
undocked. If the tab closed in the meantime there is nothing to focus. When a window's connection is
torn down, such as when the page is hidden or replaced, the desktop alerts that window still has
open are closed and clicking one afterwards does nothing; alerts the window already dismissed, or
that the OS dismissed, are simply forgotten.

The browser never requests notification permission. It shows a desktop alert only when the browser
has already been granted permission for the Janissary origin; if permission is denied or not yet
granted, it leaves the feed and bell unaffected. Browser autoplay rules can also block a sound until
the page has received user interaction. A browser or OS can prevent window activation on click.
These failures do not interrupt the notification queue or feed.

The default cue uses bundled MP3 files: `success.mp3` for `manual`, `plugin-note`, and `models-refresh`; `warning.mp3` for
`question`, `question-withdrawn`, `harness-idle`, `auto-approve`, `auto-approve-no-workspace`, `auto-resume`, `schedule-late`, `layout`,
the two remote-session events, `system-schedule-fire`, `tab`, the three launch events, and `remote-refused`; and `error.mp3` for the remaining explicit
events. A type's cue can be changed or silenced independently. A banner-only alert carries no cue name. Each client plays at most one bell per second, while every eligible desktop banner may still
show. The `osNotifications` and `terminalBell` config switches are independent master switches for every type's configured banner and cue, and default on.
The three volume settings range from 0 to 1 (default 0.8) and apply to the selected cue. The volumes stay in `.janissary/config.json`; the per-type alert settings load from `.janissary/notifications.json`. A change to either file takes
effect on the next run. The default MP3 assets live in the web bundle's `sounds/` folder; changing
them requires rebuilding and replacing the installed bundle.

Every notification line carries a colored dot, matching the sending tab's own tab-strip dot
color — the shared tab-colored attribution treatment.
The sending tab is the background tab whose activity produced the event (or, for `notify`, the
issuing tab).

### Keyboard scrolling

The feed can be scrolled from the keyboard once it has focus. Focus it by clicking it (mouse) or by
tabbing to it (keyboard); while it holds focus, **Arrow Up/Down** scroll it a line at a time and
**Page Up/Page Down** scroll it a page at a time. The mouse wheel scrolls it as before. These keys
only act while the feed itself is focused — a notifications feed docked in a sidebar never scrolls in
response to arrows while a different tab is focused. The keys scroll the transcript; they do not move
a per-row selection.

### Ordering and timestamps

The feed displays **newest first**: the most recently recorded notification appears at the top,
with earlier ones below it. Each line reads `● <time> <tab>: <message>` — the colored dot, then a
compact 12-hour local time (for example `8:32pm`), the name of the tab the event happened to, and the
message. A tab's name is what its own tab strip shows: its label, unless the tab has a title of its
own — a renamed tab, or a plugin tab named for what it is about — so a line the `sql` tab reports
leads with the database's name, not the `sql` its label is derived from. The same name is used inside
the message wherever an event text names its tab, such as `Question from <tab>`. The label is still
the tab's identity: the record file, the folding of repeats, and the dot's colour go by it. The name appears **once**, in this header: a `notify <message>`
shows the message on its own without repeating the name ahead of it. A notification whose actual
detection time falls on an earlier calendar day than today — a queued report replayed after a
multi-day detachment — carries a short date ahead of the time (for example `Sep 20 8:32pm`) rather
than the bare time alone, so it does not read as having happened today; the comparison is calendar
day, not elapsed hours, so an event from late the previous night is still dated even a few hours
later.
