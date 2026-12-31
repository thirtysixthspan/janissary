# Sessions

See every remote session this project is running or has parked, and bring one back without retyping the launch command.

```
sessions
```

## Open the list

<img class="agent-float" src="/agents/cavus-south-east.png" alt="" />

`sessions` opens the list, or focuses it if it's already open — there's only ever one. The tab is titled **sessions**. `sessions left` and `sessions right` dock it into that sidebar; a bare `sessions` on a docked list returns it to the center. A docked list stacks each session onto two lines so it reads in a narrow sidebar. Any other argument shows `Usage: sessions [left|right]`. See [Tabs in depth](/user-documentation/in-depth/tabs#docking-tabs-in-a-sidebar) for more on docking.

The list brings its own header bar. In the center it holds **Refresh** and **Split** together at the right edge, where **Split** moves the list into the other pane; docked, it pairs **Refresh** with the control that moves the list to the other sidebar and has no **Split** of its own. The bar reads the same in either sidebar, on an empty list, and when Sessions is the first plugin you open.

![A sessions list with an otherwise empty header bar, Refresh and Split controls together at its right edge, and the words No remote sessions below.](/screenshots/sessions-list.png)

## What's in the list

A row appears for every remote harness, remote shell, `ssh` tab, and remote file navigator this project has open. For a host you've detached from, the list keeps the launching tab's row, plus a row for each joined shell still running there; the launching tab's child tabs get no row while the session is parked, and come back as indented rows under it once you attach again. There's no row for a connection by itself — tabs sharing one connection are grouped under the row that launched it, indented beneath it, so one glance shows what a single detach would take with it. Rows sort by most recent activity, newest first. A tab that reuses a closed tab's label gets its activity from when the list first sees the new tab, not from the tab that held the label before it.

An older record that names only agent processes gets no row at all. Janissary leaves that record untouched and never attaches to those processes at launch, so there is nothing in the list to bring back from it.

An empty list reads `No remote sessions`, and the column headings go with the rows — an empty list is just that line, with no header row above it.

## Row columns

Each row shows:

- **Host** — the saved name the session was launched under when one was used, otherwise the bare hostname
- **Type** — `harness`, `shell`, `ssh`, or `navigator`
- **Tab** — the tab's own name: a harness or shell label, `ssh` for a plain `ssh` tab, and `files` followed by the root for a navigator
- **State** — see below
- **Last activity** — how long ago the row last changed

Hover a row to see its full destination, its remote workspace path, and the reason a previous attempt on it failed, if there was one. The tooltip always names the original destination exactly as it was launched, not the saved name, so the display name never hides where the connection goes.

The name belongs to the launch rather than to the saved host entry. A session opened with a literal destination keeps the bare host, even when a saved host points at the same place. Every tab sharing that connection shows the same name, and a parked row keeps it while it's detached and again after you attach it. A row still on screen after the session ends keeps it too. Editing or removing the saved host later doesn't change any of these rows.

Headings and rows line up on the same columns, including rows indented under their launching row. The actions column keeps the same width in every row, so a row with more buttons never shifts the headings or the values. Headings and rows both use `12px` horizontal padding.

A docked row carries the same information on two lines: the tab's name with its actions above, then the plug and state word, the host, and how long ago the row last changed. Joined rows indent the whole block by `16px`, with a hairline between blocks. The second line wraps between whole fields as the sidebar narrows, keeping the plug with its state word. When a field is too wide for the line it is cut short with an ellipsis and the tooltip still shows the whole value, and the tab's name is the field that gives way first so its actions stay reachable. A docked row hides the type, which stays in the tooltip; the columns come back on their own when the list returns to the center, however narrow that center pane is.

## States

<img class="agent-float left" src="/agents/dogan-south.png" alt="" />

The **State** column shows a plug icon ahead of the state's name, colored the same way every other surface in the app marks a connection: green while it's up, blue while it's parked on its host, red once it's over. A row that hasn't settled yet — one still `provisioning` or still `reconnecting` — has no color of its own, so its plug sits muted and the state word is what tells those two apart.

- `provisioning` — a remote tab whose workspace clone hasn't landed yet
- `active` — connected and running
- `reconnecting` — the tab is open, the transport dropped, and Janissary is already retrying
- `detached` — parked on its host, waiting to be attached
- `terminated` — the session is over

When a session's connection ends for good, its record is removed and the row disappears. Closing a harness therefore reads as one termination: you don't also see a `detached` row for a peer that already shut down. Only a session parked while its peer stays alive keeps a row.

## Actions

Every row shows only the actions it can actually do. The buttons stay light on the dark surface, muted at rest and brighter when you hover them, whichever verb they carry. **Attach** and **Detach** use plug glyphs, a plus to attach and a minus to detach, **Terminate** and **Close** use a circle with an ×, and **Show diff in the workspace** uses the same plus-minus as a metadata row.

- **Attach** brings a parked session back, opening a tab for every process still running on it. Press it on any row of that session: one connection serves them all, so every process comes back together. On a reconnecting row it skips the retry wait and tries now. It works from a machine that holds no copy of the remote workspace at all: the restored tabs come back on the host's own workspace, so you can pick a session up from somewhere other than the machine that launched it. If the remote host's Janissary was upgraded while the session was parked, **Attach** can't bring it back. The attempt reports a failure, an automatic reconnect keeps trying, and the row stays `detached`. **Terminate** still works on it.
- **Detach** gives up the local tabs for a live session while leaving it running on its host. It asks you to confirm first with `Detach <tab name> on <host>?`; closing the local tabs never stops the remote processes, and attaching later restores the same running process rather than starting a new one. A harness's screen recording is per attachment, so detaching closes the current file and the later Attach starts a fresh one — see [Recordings](/user-documentation/advanced-agents/harness#recordings). The control lives on the row that launched the connection, since a detach has to take every tab riding it. If you close that launching tab while its joined tabs keep the connection alive, the surviving rows carry the launching row's actions instead, **Detach** and **Terminate** included, so the connection is never left without a way to give it up or end it.
- **Terminate** stops a parked session for good. It asks first with `Terminate <tab name> on <host>?`. Once you confirm, Janissary reconnects long enough to tell the peer to stop its processes and remove its remote workspace. On a live session, **Terminate** sits on the launching row once its workspace has landed, and confirming it stops the peer and closes every tab sharing it. Joined rows offer **Close** instead. While the attempt runs, the row stays on screen and keeps reading `detached`, but its **Terminate** and **Attach** controls can't be pressed. Reaching a slow or unreachable host can take minutes, and a row that vanished for the duration would read as a terminate that had already worked. A host that never answers leaves the row parked with the failure reported beside it and **Attach** still there. If the attempt fails outright, a notification reads `<what> on <host> could not be terminated: <reason>`; when the connection reports a failure instead, the reason stays on the row without that notification.
- **Forget** removes Janissary's own record without touching anything on the far side. It only appears once an attach or a terminate has already failed to reach that host, or on a row that's already terminated.
- **Close** appears on an `ssh` row, a navigator row, or any row joined onto another row's connection. On an `ssh` row it kills that tab's session. On a joined row it only releases that tab's hold on the shared connection, leaving the launching row and the rest of the group alone.
- **Show diff in the workspace** opens a [diff tab](/user-documentation/tab-types/diff) on that session's remote workspace, reading its changes over the connection that's already open. It appears on every row of a live connection — the rows of one connection share a workspace, so they share one diff tab — and it stays unpressable until that workspace has landed rather than appearing later. It asks nothing of the connection, so it is still offered while the transport is reconnecting. It's absent on an `ssh` row and on a detached or terminated one. Holding the diff tab open keeps the connection alive, the way an open remote file navigator does, and closing the tab lets it go.

Attach brings back shell tabs and harness tabs. A remote shell reopens the same running shell in its saved working folder with its saved offline setting, and the temporary `ssh` prompt tab that carried the connection closes once the shell takes over. Remote file navigators aren't restored, so open one again yourself. Detaching and attaching a shell again returns the same shell tab each time. If an exit report from an earlier connection arrives after a harness is restored, it doesn't close the tab or remove its row.

A restored harness keeps the MCP, Memory, offline mode, and recorded auto-approve setting it was launched with; a record from before Janissary saved that setting restores with auto-approve off. It shows the **MCP** flag only when that launch had MCP config, whether or not the local MCP server is running when you attach, and the **Memory** flag only when the far harness was launched with memory. A session recorded before Janissary tracked a decision attaches with that flag off, and online. If another tab has taken the harness's original label, the rebuilt tab gets a suffix, but the harness can still direct an MCP question to its own tab by the label it had at launch.

A record that names only agent processes is left out of the list and never attached to at launch. Janissary leaves that record untouched.

Attach also restores history already retained by each running process. A harness tab brings back its terminal output and transcript history, even if the harness hasn't sent another response. A shell tab shows each retained command with its output, in order, without the shell's internal sentinel lines. Older shell history can be trimmed, and repeated reconnects don't duplicate it.

Detach and Terminate both ask first, and the dialog behaves like every other confirmation in the app: `y` confirms, `n` and `Escape` cancel, `←`/`→` move between the two buttons, and `Enter` takes whichever is selected — with Cancel selected to begin with, so a reflexive `Enter` is safe. Focus lands inside the dialog as soon as it opens. While a confirmation is open the list's own `↑`/`↓` don't move the row selection, so a stray arrow can't change what you're about to agree to.

## Open a row

Click a row once to select it, click again — or press `Enter` — to open it. `↑` and `↓` move the selection without wrapping; `Home` and `End` jump to the ends. Opening an active, reconnecting, `ssh`, or navigator row focuses its tab. Opening a detached row attaches it. Opening a terminated row does nothing.

## Keeping the list current

<img class="agent-float" src="/agents/ekrem-south-west.png" alt="" />

The list updates itself as sessions launch, join, detach, or lose their connection, whether or not this tab is open. Opening an `ssh` tab from another tab adds its row straight away, and closing that tab removes the row — which is what a docked list relies on, since it never leaves and returns to focus. The header's refresh button re-reads the list rather than waiting for something to change, and so does returning to this tab from another one. When docked, Refresh shares one metadata bar with the control that moves the list to the other sidebar. Refreshing never opens a connection on its own — reachability is only learned by pressing **Attach** or **Terminate**, so a parked row can go stale: a peer that expired while Janissary was closed still reads `detached` until something tries it.

## How long a parked session lasts

A detached session waits on its host for up to seven days. Attaching cancels the wait. If nobody attaches in time, the host stops the session's processes and removes its remote workspace. Anything queued while it was parked, such as notifications and captures, goes with it. Terminating a session ends it the same way, straight away. The list can't tell the difference until you try: the row reads `detached` until **Attach** or **Terminate** reaches the host and learns the session is gone.

`harness capture <name>` still works on a detached harness. It asks the host for a fresh capture over a separate SSH connection and gives up after 15 seconds with `Detached capture query failed: Detached capture query timed out.`. On a live connection the same wait ends with `Remote capture query timed out.`. Either way the capture request fails without touching the session or its seven-day wait.

## What a failed attach leaves behind

Not every failed attach means the same thing, and the row tells you which kind you got.

- **The session is over.** A host that refuses the attach, or a peer process that turns out to be gone, settles the question for good: the row becomes `terminated`, and a notification names what ended. A **Forget** button appears once the host could not be reached, so you can clear the record.
- **Nothing was learned.** A timeout or a failed connection settles nothing. The row stays parked, **Attach** is still there to try again, and the trash button appears beside it. The host may be asleep or merely slow, so the session is exactly where you left it. This is the case that carries the reason, on the row itself.

Either way a notification names the session, the host, and the reason, and it stays in the feed after the temporary connection tab it was raised in has closed.

A host that accepts the attach but then reports no processes, or never answers at all once it has, is shut down and its record dropped rather than left holding a remote workspace with nothing in it. When an attempt ends, anything it prepared for its tabs is released too, so a shell tab you later open under the same name starts its own shell rather than binding to a process left over from a different session.

## Reporting

Each action posts one line to [Notifications](/user-documentation/tab-types/notifications): `<what> on <host> detached.`, `<what> on <host> attached.`, `<what> on <host> terminated.`, and `<what> on <host> forgotten — its record was removed.` A refused action posts its own line explaining why, so it's never silent. A detach that can't run reads `<what> on <host> cannot be detached yet — its workspace is still being prepared.`, `<what> on <host> cannot be detached — the host never named the session.`, or `<what> on <host> cannot be detached — nothing is running in its workspace to come back to.` The **Detach** button can't be pressed while a row is still provisioning. An attach pressed on a remote tab whose connection is already gone reads `<label> cannot be attached — its remote connection is gone.` A failed attach reads `<what> on <host> could not be attached: <reason>`. The line is attributed to this tab when the list is open, and to whichever tab is active otherwise, so the feed's header names the surface the change belongs to even when you raised it from a remote tab's metadata row.

A remote session that ends on its own is reported by the tabs on it, in their own words: `Remote janus on <host> terminated.`, `Remote harness '<label>' on <host> terminated.`, or `Remote shell on <host> terminated.` [Sleep and resume](/user-documentation/getting-started/sleep-and-resume#remote-sessions) covers when that happens.

**Forget** is the exception, and only on a row that has already ended. Pressing it on a `terminated` row clears the row without a line, because the record it would have named was already dropped when the session ended. The row goes and the feed says nothing.

## The control on a remote tab

Every remote tab's metadata row leads with the connection's plug, ahead of the host chip, so the row reads how it's connected and where at a glance. At the other end of the row, right-aligned among the other buttons, sits the same **Detach**/**Attach** control the sessions list uses, light on the dark surface like the list's buttons. You don't have to switch tabs to park or restore a session. The control is disabled while the tab is provisioning and shows a spinner while an action is in flight; the spinner stops as soon as the host answers, and it stops just as surely when the answer is a refusal, or when nothing answers at all. A harness tab that has a parent keeps its plug and host chip but has no such control — it appears only on a harness tab with no parent, since it acts on the whole shared connection.

Two things about that control are worth knowing. **Detach** acts on the whole shared connection, not on the one tab you pressed it from: after one confirmation, `Detach this session on <host>?`, every tab and navigator riding that connection goes, exactly as it does from a list row. And a remote [file navigator](/user-documentation/tab-types/file-navigator) deliberately has no such control — it keeps its host chip in the header instead — so detach a navigator's session from the agent or harness tab that launched it.

## Scope

The list is specific to the project you have open — launching a remote session from a different project shows only that project's sessions. It's also separate from the connections surface: `connections list` and the [connections](/user-documentation/command-bar/connections) panel describe connections that are open right now, so a parked session shows up in neither. See [Remote agents and harnesses](/user-documentation/advanced-agents/remote-agents) for how a remote session is created in the first place.

Sessions are also kept apart by account. If two accounts run Janissary against the same project directory, each writes its own record, named `remote-sessions.<account-hash>.json` in `.janissary/`. Loading the list merges every account's record into the one list you see here, so a shared directory still shows all of its sessions. Records from before Janissary keyed them per account are named `remote-sessions.json` and are read the same way, so a session parked before an upgrade still turns up.
