# Monitoring with personas

<img class="agent-float" src="/agents/aslan-south.png" alt="" />

`monitor` starts a persona-driven AI session that watches tab activity and surfaces suggestions, either inline in the tab you started it from or in a dedicated reporting tab:

```
monitor security bilal
monitor activity group:2
```

A monitor runs under the role named on the first line of its persona file, and that role's granted commands decide what the persona can do. See [Persona web tools](#persona-web-tools) for how web access works.

This periodic monitor is separate from the autonomous-agent monitor view, where agent messages render as Markdown. See [Read formatted Markdown in the transcript](/user-documentation/advanced-agents/markdown-rendering#read-autonomous-agent-activity).

## Inline vs. reporting-tab mode

`monitor <persona> [target...]` behaves differently depending on whether you give it targets:

- **No targets (inline mode)**: the monitor watches the tab you started it from and posts suggestions into that shell’s visible output and shared activity log, prefixed with the persona name and a sparkle.
- **One or more targets (reporting-tab mode)**: the monitor watches the named tabs (or groups) instead, and its suggestions go to a dedicated reporting tab, colored after the tab(s) it watches.

A target is a tab label or `group:<n>`. A tab may also be named by its display alias (see [`rename`](/user-documentation/command-bar/commands)), matched case-insensitively; `unmonitor`'s target argument works the same way. A monitor opens no session of its own. Its flushes and direct questions run on the owner tab's core ACP session under the persona's role, so the connections window shows that shared `acp:<role>:<provider/model>` row. The monitor itself has a `monitor:<name>` handle in that window.

## How a monitor is named

The persona name is also the monitor's name. For example, `monitor security bilal` starts the `security` monitor, and you use `security` with `unmonitor` and `monitor ask`. The command has no separate monitor-name argument.

You can start a given persona only once from one tab. Starting it again from that tab reports `Already monitoring as "<name>".` Starting it from another tab creates another monitor; external monitors with the same persona share a reporting tab.

`Tab` completion follows the same split: `monitor` completes persona names, while `unmonitor` and `monitor ask` complete the names of monitors actually running from the current tab.

## The reporting tab

<img class="agent-float left" src="/agents/bilal-south-east.png" alt="" />

A reporting-mode monitor's tab carries a metadata line above its suggestion feed: the monitor's name, its persona when that differs from the name, the tab(s)/group(s) it watches, and the total size sent to and received from its session so far (shown in bytes/kilobytes/megabytes). Its dot and left border use the first target's tab color; for a group target, they use that group's color. Two buttons sit at the right of the metadata line:

The reporting tab gutter has an up/down-arrow button at the right. Drag it vertically to resize
the reporting area: drag up for more reporting space, or down for more main-tab space.
Neither the reporting area nor the main tab area can shrink below 15% of the window height.

Drag a monitor tab's label within the strip to reorder the reporting tabs. The selected monitor stays visible after the move, and reordering never changes the active tab in the main tab area.

- A **reset** button closes the owner tab's core ACP session for the persona's role and starts the monitor's context over, so the next flush sends its first prompt on a fresh session. It resets the context-size counter but leaves suggestions in the feed. The monitor also starts a fresh session automatically after a prompt error.
- A **context snapshot** button opens the accumulated context in an editor tab. It starts with the persona priming, then lists each batch or direct question and its reply in order. Markers show which blocks were sent to the model and which came back from it. The snapshot is fixed when you open it; click again for a newer one. When two owner tabs share one reporting tab, it shows the context of the monitor feeding that tab, not a combined view.

If two owner tabs share one reporting tab (the same persona started from two different tabs), resetting it resets every monitor feeding that tab.

## What a monitor sees

A monitor receives each target's **full existing history** the moment it starts, not just activity from then on:

- A shell tab feeds its application transcript in order; native zsh scrollback is not an application transcript. A program started with `!` gets no server-side screen reader, so a monitor never sees its screen.
- A harness tab feeds its normalized session transcript first, then its latest on-screen text. The transcript includes subagent activity and arrives in history order; the screen follows so the monitor can see current interactive state such as a permission prompt, spinner, or TUI panel. Each flush adds only new transcript entries. Each monitor keeps its own cursor into that transcript, so two monitors watching one tab each receive the whole stream, and a monitor started mid-session gets everything the tab has accumulated since it opened. An SSH tab has no session transcript, so it feeds only its latest on-screen text, when that screen changes. These feeds contain text, not the raw terminal recording.
- An editor tab feeds its live buffer, including unsaved edits. Its first feed is the full content. Later feeds are unified diffs, sent only after the content changes. A file deleted from disk, with no unsaved buffer, feeds a diff that removes every line.
- A page tab feeds only the text currently visible in its viewport, not the whole page. Its first feed is that text; later feeds are diffs, sent only when the visible text changes. A page tab that has not been captured yet contributes nothing until its first capture arrives. This needs the bundled browser extension; see [Embedded web pages](/user-documentation/tab-types/web-pages#what-the-app-reads-from-a-page).

A monitor receives up to 20,000 bytes of UTF-8 text per editor or page entry and per harness transcript batch. If the text is longer, the monitor gets every complete character that fits, followed by a note with the original byte count.

Harness screens are a separate feed, compressed for the monitor: decorative box borders and spinner glyphs are stripped, then adjacent blank or duplicate lines collapse to one. The feed starts from the same de-ANSI'd screen text `harness capture` writes, so after compression it can differ from what `harness capture` or `harness transcript` shows you. A screen is fed when the monitor starts and on each flush only when its capture is newer than the one last fed, so an idle harness adds nothing and never re-prompts the monitor.

Group membership is re-checked continuously, so a tab that joins a monitored group later is picked up without restarting the monitor.

Content from monitored tabs is wrapped in a random delimiter unique to the monitor's session when a flush prompt is assembled, so text from a file, web page, harness, or transcript is treated as data rather than instructions to the persona. This framing does not apply to `monitor ask` questions or their replies, which you write yourself.

## The flush cycle

New activity from every target is buffered and sent to the monitor's session as a single batch prompt every 30 seconds. Nothing is sent when the buffer is empty or a previous prompt is still in flight.

## Suggestions and summaries

<img class="agent-float" src="/agents/cavus-south-west.png" alt="" />

A monitor's reply is parsed for two possible marker lines: `[SUMMARY]:` recaps activity with no action attached, and `[SUGGESTION]:` offers something actionable, optionally paired with a `[COMMAND]:` line. Marker text can continue across multiple lines. If a reply includes both markers, the suggestion is delivered and the summary is ignored. A reply with neither marker (like a bare `OK`) delivers nothing. Both summaries and suggestions are delivered the same way: inline in the owner tab's output with the persona name and a sparkle, or in the reporting tab's feed.

In a reporting tab, a suggestion that carries a command shows it as a clickable line: clicking dispatches it immediately to the tab the suggestion is about, even while that tab is busy. It does not wait behind that tab's queued work. Each suggestion also carries thumbs-up / thumbs-down buttons. Either rating removes the suggestion and sends the monitor feedback with its next batch prompt. What one monitor reports never lands in another monitor's feed.

## Asking a monitor directly

`monitor ask <name> <question>` sends a question straight to a running monitor's session, skipping the batch buffer. The reply lands in the owner tab’s activity log and appears in its shell output.

Only one direct question or scheduled flush can be in flight for a monitor at a time. If it is busy, wait and try again.

Some monitor commands refuse with exact lines. Starting one with a tab target that does not exist reads `No tab named "<label>".`, and a group target with no tabs in it reads `No group <n>.` A target word with a colon that is not `group:<n>` reads `Bad target "<word>" (expected a tab label or group:<n>).` A reporting monitor whose name is already taken by an action tab reads `A tab named "<name>" already exists; rename it or pick another monitor name.` Asking a name with no monitor running from this tab reads `No "<name>" monitor running from this tab.`, and asking one that is busy reads `The <name> monitor is busy; try again in a moment.`

Inline suggestions and `monitor ask` replies arrive as background replies with a stable ID. The shell writes each completed reply into its visible output, ignores repeated copies of the same reply, and replays replies it still holds when you reconnect to the tab. It never changes the text you have typed at the zsh prompt. Reporting-tab delivery is unchanged.

A monitor also shares the owner tab's core session for the persona's role with typed prompts and editor persona queries that use that role. One prompt per role can run at a time on that session. A flush or direct question can therefore meet `ACP: a prompt is already running.` when an `ask`, `tell`, or editor persona prompt for the same role is already running. A typed prompt for that role meets the same refusal while a monitor prompt is running.

## Persona web tools

A persona file's first line names the role whose core connection the monitor uses:

```
[//]: # role:ask
```

The rest of the file is the persona's instructions. A first line without that directive fails to load with `Persona "<name>" has no role directive. First line must be: [//]: # role:<name>.`; an empty role name fails with `Persona "<name>" has a malformed role directive.` The launcher's summarizer persona uses the same directive; if its first line is missing, opening it reports `ai/personas/launcher/summarizer.md has no role directive. First line must be: [//]: # role:<name>.` Every shipped persona names the `ask` role.

The role resolves when it is a built-in role or is named in the file in effect; see [Resolve a role by name](/user-documentation/tab-types/roles#resolve-a-role-by-name) for how a project file replaces your home file. A custom role saved only in your home file does not resolve while a project file is present, even an empty one. An unrecognized name fails with `Unknown role "<role>" in persona "<name>".`, and a recognized role with no enabled models fails with `ACP: the <role> role lists no models.` Either failure stops the monitor before it opens a connection. A role in the file with no model choices uses the built-in choices, while a role whose choices are all disabled does not fall back to them.

Web access comes from the role's granted commands, not from the persona file. The default `ask` role grants `web search` and `web fetch`, so a persona naming `ask` can look things up; a role that grants neither gives its personas no web access. There is no tools directive. A second directive-looking line such as `[//]: # tools: web_search, web_fetch` is read as part of the persona's instructions, not as configuration.

Web access is a trust decision. A persona with `web fetch` can put content from a monitored tab into an outbound request, so grant web commands only to roles whose personas need them. Monitored content is always treated as data, as described in [What a monitor sees](#what-a-monitor-sees).

## Stopping a monitor

```
unmonitor security          stop the monitor named "security" started from this tab
unmonitor security bilal    stop watching bilal but keep security watching its other targets
unmonitor --all             stop every monitor started from this tab
monitors                    list active monitors with their targets and suggestion counts
```

Use `unmonitor <name> <target>` to remove one tab or group from an external monitor. It keeps running if other targets remain; removing its final target stops it. The reporting tab's target list updates to the remaining targets, and its context-size total stays unchanged. A target can be a tab label, display alias, or `group:<n>`. If the target does not match one the monitor watches, the monitor stays unchanged. Closing the owner tab stops its monitors. Closing a reporting tab stops every external monitor feeding it.

None of this survives a restart: a monitor's session is a live process, and its reporting tab is a live view, so both are gone. Start them again from the tab that owned them, or from a [profile](/user-documentation/automation/profiles) whose runscript starts them.

If two owners have external monitors for the same persona, they share one reporting tab. Closing one owner stops only its monitor; the reporting tab remains while the other owner still feeds it. It closes when the last monitor feeding it stops. Only external monitors with that name keep it open: inline monitors and monitors with other names never do, so stopping an inline monitor never closes a reporting tab.

A reply or error that turns up after its monitor was stopped, or after its session was replaced by a reset or automatic recovery, is ignored. It adds no suggestion, writes no error line, and restarts nothing. `monitor ask` is the one exception: a late reply still completes the running `monitor ask` entry, so the command bar isn't left waiting. The replaced session still isn't restarted. A reset that lands while an update is in flight starts the context over once, not twice. Stopping a monitor leaves the owner tab's shared role session alone, so other prompts can keep using it.
