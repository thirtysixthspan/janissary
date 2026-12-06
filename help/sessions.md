### sessions

Open the remote sessions list, showing hosts you are connected to or parked on. The tab is titled `sessions`, and the list can be docked on either side. Docked, its Refresh and dock-switch controls share one metadata bar, and the layout holds in either sidebar, on an empty list, and when Sessions is the first plugin opened.

**Usage**

`sessions`

`sessions left`

`sessions right`

**Use cases**

- Review remote hosts and their connection state.
- Keep the sessions list docked while using another tab.

**Examples**

- `sessions` opens the remote sessions list.
- `sessions left` docks the list on the left.

**Notes**

When two accounts run Janissary against the same project directory, each keeps its own session record, named `remote-sessions.<account-hash>.json` in `.janissary/`, and the list merges them into one. Records named `remote-sessions.json` from before records were keyed per account are read the same way, so sessions parked before an upgrade still appear.

- The **Host** column shows the saved name a session was launched under, in place of the bare host. A session launched with a literal destination keeps the bare host even when a saved host points at the same place. The name stays with the row across detach and attach, and rows sharing the connection show the same name; editing or deleting the saved host later doesn't change them. The row's tooltip still names the original destination.
- Rows come from harness and shell processes. A parked record that names only agent processes has no row in the list and is never attached to at launch; Janissary leaves the record untouched.
- Headings and rows share the same columns and `12px` horizontal padding, and the actions column keeps a fixed width so a row with more buttons doesn't shift the others. A docked row indents joined blocks by `16px` and wraps its second line between whole fields as the sidebar narrows. The action buttons stay light on the dark surface, muted at rest and brighter on hover; attach carries a plus plug and detach a minus plug, terminate and close a circle with an ×, and diff the same plus-minus as a metadata row.
- One connection serves a parked session, so **Attach** on any of its rows brings back every process in it. The diff action is offered while the connection is reconnecting, because it only reads the workspace.
- A restored harness keeps the MCP, Memory, and offline mode it was launched with: the **MCP** flag shows only for a launch with MCP config, and the **Memory** flag only for a launch with memory. Records made before a decision was tracked attach with that flag off, and online. If another tab holds the original label, the rebuilt tab gets a suffix but an MCP question can still reach it by the original label. Restored shell history shows each command with its output, without the shell's internal sentinel lines.
- Closing an `ssh` row kills that tab's session. Closing a row joined to another connection releases only its hold on that connection. If the launching tab is gone while joined rows keep the connection, each surviving row carries the launching row's actions, including detach and terminate.
- A confirmation dialog takes focus when it opens: `y` confirms, `n` and `Escape` cancel, `←`/`→` move between the two buttons, and `Enter` takes the selected one, with Cancel selected first.
- A notification reading `<what> on <host> could not be terminated: <reason>` appears only when the terminate attempt fails outright. A failure reported on the connection leaves its reason on the row without that line.
