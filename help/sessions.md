### sessions

Open the remote sessions list, showing hosts you are connected to or parked on. The list can be docked on either side.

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
- Headings and rows share the same columns and `12px` horizontal padding, and the actions column keeps a fixed width so a row with more buttons doesn't shift the others. A docked row indents joined blocks by `16px` and wraps its second line between whole fields as the sidebar narrows. The action buttons stay light on the dark surface, muted at rest and brighter on hover; attach and detach carry plus and minus plug glyphs, terminate and close a circle with an ×, and diff the same plus-minus as a metadata row.
- A restored harness keeps the MCP and Memory decisions it was launched with: the **MCP** flag shows only for a launch with MCP config, and the **Memory** flag only for a launch with memory. Records made before those decisions were tracked attach with neither. If another tab holds the original label, the rebuilt tab gets a suffix but an MCP question can still reach it by the original label.
- Closing an `ssh` row kills that tab's session. Closing a row joined to another connection releases only its hold on that connection.
- A confirmation dialog takes focus when it opens: `y` confirms, `n` and `Escape` cancel, `←`/`→` move between the two buttons, and `Enter` takes the selected one, with Cancel selected first.
- A notification reading `<what> on <host> could not be terminated: <reason>` appears only when the terminate attempt fails outright. A failure reported on the connection leaves its reason on the row without that line.
