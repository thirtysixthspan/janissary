### connections

Open the app-wide connections tab, list or close live connections, or open a live connection or retained ACP/agent session. `connection` is the singular alias.

**Usage**

`connections`

`connections list`

`connections close <connection>`

`connections <text>`

`connections left`

`connections right`

**Use cases**

- See and manage the app-wide list of live connections and retained sessions.
- Close one live SQLite, shell, role-specific ACP, browser, SSH, or terminal connection.
- Open a retained ACP or agent session by its UUID or complete title.
- Dock the connections list into a sidebar.

**Examples**

- `connections` opens or focuses the connections tab.
- `connections list` lists open connections.
- `connections close shell:bash` closes the matching shell connection.
- `connections close acp:tell:claude-haiku-4-5` closes only that tell session.
- `connections acp:ask:opencode-go/deepseek-v4.1-flash` opens the invoking shell's ask session when it matches.
- `connections acp:tell:claude-haiku-4-5` opens the invoking shell's tell session when it matches.
- `connections ACP: explain this test` opens the retained ACP session whose complete title matches.
- `connection ACP: explain this test` opens the same record through the singular alias.
- `connections acp: explain this test` matches the same title ignoring letter case.
- `connections acp:shell-1` opens the newest record listed under that name, unless the invoking tab's own session or a live `acp:shell-1` connection matches first.
- `connections left` docks the list in the left sidebar; running bare `connections` again returns it to the centre.

**Notes**

- `connection` runs the same command, including bare, `list`, `close`, and `<text>` forms. Only `connections left` and `connections right` dock; `connection left` and `connection right` are lookup text.
- Lookup tries the text first as a retained record's exact UUID, then the invoking tab's own role-qualified `acp:<role>:<provider/model>` session, then a live `<kind>:<id>` connection by focusing its owning tab, then a retained record's complete title, and finally a retained record's list name, such as `acp:<role>:<tab name>`, choosing the most recently updated match at each step. When several tabs hold the same live connection, the invoking tab's own row wins, otherwise the first match. A title or name also matches a retained record that has closed or belongs to another tab. A legacy `acp:<model>` lookup selects ask, and a role-less retained record keeps its old `acp:<tab name>` name.
- Title matching ignores letter case but compares the whole title, including its generated `ACP:`, `Agent:`, or `Subagent:` prefix and every interior space. It is not a prefix, substring, fuzzy, or whitespace-normalized match. Quotation marks are ordinary text, not syntax. A real multiword title is written without them, such as `connections ACP: explain this test`.
- A failed lookup reports exactly `No connection matching "<text>".`
- Each live connection is `<kind>:<id>`, and `<kind>` is `sqlite`, `shell`, `acp`, `browser`, `ssh`, or `terminal`. Core ACP names include their role, for example `acp:ask:<provider/model>` and `acp:tell:<provider/model>`. `connections list` prints exactly the names `connections close` accepts.
- `connections close` with no target prints `Usage: connections close <kind>:<id>`. A malformed target reports `Invalid connection "<text>". Expected <kind>:<id>, e.g. sqlite:mydb.`, `Unknown connection kind "<kind>". Expected one of: sqlite, shell, acp, browser, ssh, terminal.`, or `Missing id in "<text>".`
- `connections close` reports its result as a notification: `Closed connection <kind>:<id>.` when it closes the connection, and an error notification reading `No open connection <kind>:<id>.` when nothing matches, or `Could not close connection <kind>:<id>: <reason>.` when closing it fails. `acp:tell` and `acp:tell:<model>` select tell; `acp:ask`, `acp:ask:<model>`, and legacy or unmatched ACP ids select ask.
- Only `connections close` completes its target against open connection strings. Singular `connection close` accepts the same targets but offers no completion.
- The connections tab is a table with Host, Tab, ID, Name, State, and Last activity columns. Rows are grouped by host, `Local` first, with open rows before closed ones and the most recent activity first within each grouping, ordering rows with equal activity by kind and then id. A blank row of spacing separates open and closed connections when both groups are present, including in a docked list; a closed-only list has no leading gap, and the spacing is not a selectable row. Rows run the full width with `12px` horizontal padding shared with the heading row and `12px` text. In a docked list, the second line wraps between whole fields as the sidebar narrows, a too-wide field is cut short with an ellipsis, and the name gives way so its actions stay visible. Up and Down move one row at a time without wrapping; Home and End jump to the ends. Enter on a row's **Close** or **Delete** control, or on a confirmation dialog button, acts only on that control and never opens the row. A retained ACP record's Name is `acp:<role>:<tab name>` when it has role metadata, or the legacy `acp:<tab name>` when it does not; an agent record uses `agent:<tab name>` and a subagent run uses `subagent:<role>`, such as `subagent:research`. A connection tab takes the same name. The record's own `ACP:`, `Agent:`, or `Subagent:` title is in the row's tooltip. Lookup matches either one.
- State reads `Open`, `Idle`, `Running`, `Closed`, `Completed`, `Failed`, `Partial`, or `Terminated`. An idle ACP session is highlighted; a row in `Closed`, `Completed`, `Failed`, `Partial`, or `Terminated` is dimmed. A subagent run stopped at its tool-loop limit ends as `Partial` with its final answer unchanged.
- If a retained record can't be saved or read, Janissary writes `warning: ACP record "<id>" <operation> failed: <reason>` to the app's stderr. `<operation>` is `read`, `scan`, `write`, or `delete`, and `<reason>` is the first line of the underlying error with its ending punctuation removed. The record stays available and the write is retried at the next save point.
- In the connections tab, a live SQLite row's Name is `sqlite:<name>` and its Tab column reads exactly `global`. Opening it focuses the first tab in strip order that has the database attributed, or does nothing when none does. Its close control closes the database app-wide.
- The shell id is the name of your shell program, taken from the `SHELL` environment variable. It is `bash` when that variable is not set.
- A closed ACP record can be deleted from the list after `Delete "<title>"?`. A row's **Close** and **Delete** controls name their verb and the row's title as their accessible label, and the confirmation's button reads `Delete`. An agent record has no list control; its connection tab carries Terminate. The `system` tab's shell and terminal rows have no close control.
- A connection tab's **Focus tab** icon brings forward the tab the record began in, while that tab is still open. The request is refused with `The owning tab is no longer open.` once that tab has closed, and with `invalid focus payload` when it carries anything but a record id. Neither refusal focuses a tab or changes the record.
- In a connection tab, a core ACP record offers Cancel while its session is `Running` and Close session while it is `Running` or `Idle`; an agent run offers Terminate instead. A refused control shows its error in the tab and leaves the record unchanged: Cancel reports `Only a running record can be cancelled.`, Close session `Only an open record can be closed.`, Terminate `The run is no longer live.`, and any of them `The owning tab no longer holds this record.` when the owning tab no longer holds the record in the matching role slot. A `Partial` agent record is terminal: its tab shows no **Terminate**, keeps **Focus tab** while the owning tab exists, and clears a pending termination when `Partial` arrives. Cancel and Close session resolve the record's stored role, with a legacy record using `ask`, so acting on one role leaves another role's session alone.
- **Open record JSON** is refused with `The record no longer exists.` when the record is gone and `The record file could not be opened.` when its file can't be read. Deleting a record that is still open is refused with `An open record cannot be deleted.`, and one whose record is gone with `The record no longer exists.`
- In the center, the connections list header holds **Refresh** and **Split** at its right edge, where **Split** moves the list into the other pane. A docked list pairs **Refresh** with the dock-switch control and has no **Split**. Refresh rereads the current connections and redraws the list, leaving the selection where it was. It is refused with `invalid refresh payload` when sent with arguments, and with `refresh applies only to the connections list` when sent from a connection tab.
- Each row carries its owning tab, so two rows with the same kind and id stay distinct. A row action aimed at a row whose owner has since changed is refused and changes nothing, and a pending `Delete "<title>"?` confirmation is discarded when its row is replaced or removed. A live row whose connection has already gone is a no-op instead: opening or closing it does nothing, with no refusal.
- In a connection tab, thought and tool entries start collapsed; toggling one survives later streamed updates. A tool's command and its reply share one collapsible section with the two parts labelled `command` and `reply`; a tool still running shows only its command part until the reply arrives. When one reply carries several commands, each command is paired with its own result by its recorded phase and the originating command text, not by adjacency, even when results arrive out of order. Entries recorded without a phase still pair with the next `tool` entry. An entry whose whole text is JSON reads as indented, multi-line JSON. A `message` entry reads exactly as recorded rather than rendering as Markdown, except when it is JSON or carries tool calls, which keep their special presentation. XML entities in a tool call's parameter values are decoded. Its `janissary` command fences stay visible as written, so you can see which parts of the reply were commands. The preamble reads exactly as recorded too, so its `janissary` command fences stay visible as written. No section in a connection tab renders as Markdown, and web links written in a preamble or activity entry stay as text rather than opening a tab.
- A popup row with a durable record id still opens its record tab after the session, run, or calling tab has ended; only a missing or expired record is refused. Open a popup row by clicking it or by focusing it and pressing Enter or Space. A run appears only under the tab whose identity matches the one that started it, not a later tab that reuses its name, and opening a row whose tab or live session has gone does nothing.
- A running subagent appears in a tab's connections window as an ACP-kind row titled `Subagent: <task filename>`, named from the task selected at launch, and keeps that title after the task resolves. It carries the run's durable record id, opens that run's connection tab, and has no snapshot button. A running agent run appears the same way, as an ACP-kind `Agent: <task filename>` row whose title follows the resolved task path.
- With nothing open, `connections list` prints `No open connections.`
- An editor persona query has no session of its own. It runs on the owning tab's core session under the persona's role, so the exchange is retained in that role's core record and JSON file. In the connections tab, that core role row opens the record like any other core row, and its snapshot gives the session's shared transcript, not the persona's exchange alone. A monitor row has no retained record of its own and leaves the connections list when the monitor closes.
- The connections list carries only a summary of each connection. Opening a record tab or loading older blocks in it does not add that history to the list or change the list's rows. Blocks you load stay loaded while that record tab stays open, even while it is docked or hidden; closing the tab releases the loaded blocks, and reopening it starts again with the newest 20 blocks. Older blocks also load after a resize while the history fits, and a request when none remain keeps the current blocks.
- A core record begins only after its session handshake succeeds, including a session a tab plugin starts for its own tab and the launcher summarizer, which runs on the launcher tab's core session. A session that is still connecting has no record yet.
- Owner label, owner name, and remote host are copied into a record when it begins. Renaming or closing the starting tab does not change them.
- The first prompt fixes a core record's title, capped at 60 characters including the `ACP:` prefix, and later prompts do not retitle it. An `Agent:` or `Subagent:` record title has no cap and does not change when the task is resolved later or the caller tab is renamed.
- An agent record begins when its run is created, before execution. A run created but ended before execution leaves a closed record with no prompt block.
- The first close fixes a record's outcome and closing time. Closing with a prompt unanswered keeps its activity so far. Adjacent `message` chunks fold into one stored entry, as do adjacent `thought` chunks.
- A record file at `.janissary/connections/<id>.json` starts with `schemaVersion: 1`, a `source` object (`kind`, `model`, `ownerLabel`, `ownerName`, optional `host`, plus `role` for `acp` or `runId` and `taskPath` for `agent`, with `subagentRole` on a subagent run), `title`, `startedAt`, `updatedAt`, and `blocks`.
- Each block holds `prompt`, optional `preamble`, `startedAt`, and `entries`; a settled block also holds `answer`, `endedAt`, and any `replies` in arrival order. Timestamps are finite, nonnegative epoch milliseconds, and `replies` are untimestamped strings. Settlement seeds `replies` from the final answer when no reply was captured. A tool `reply` entry's `toolCommand` holds the command text it answers.
- A crash loses the prompt block that was running, with its streamed activity and replies. The recovered record keeps its header and title and its completed blocks, and a session that never completed a prompt still recovers as a header with no blocks.
- A record file that fails validation at startup, such as malformed JSON or an `id` that does not match its filename, is left out of the connections list and left on disk untouched. Startup reports it once with `warning: ACP record "<id>" read failed: Invalid or unsupported record`. Only regular `.json` files named with a record UUID are read; folders, links, and other names in `.janissary/connections/` are ignored.
