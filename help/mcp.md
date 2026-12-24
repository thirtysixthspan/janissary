### mcp

Print the local MCP server's state in the current transcript as a plain key/value block. The server's token is never shown.

When the server is running, the block has five lines:

```
status: running
url: http://127.0.0.1:<port>/mcp
port: <port>
tools: question, memory, web, tts, open, edit, harness
resources: models://catalog, models://catalog/{harness}, harness://runs/{runId}, roles://catalog, roles://catalog/{role}
```

When the server is not running, only two lines appear:

```
status: not running
reason: <reason>
```

The `question` tool puts a question to you in a tab, the `memory` tool lets agents in one harness session search and record shared notes, the `web` tool searches the public web or fetches a public page, and the `harness` tool lets a harness launch and manage a delegated child, report its progress, and hand in its result. The `tts` tool speaks text or a workspace text file into a WAV or MP3 file in the calling harness's workspace and answers with the file's path and duration. It never plays audio. A delegated child asks its caller a question with `question` and `audience` set to `caller`, which routes it to the harness that launched the child instead of opening a panel. The `open` and `edit` tools show a text file from the calling harness in a local editor tab, with `edit` also accepting a line number; edits save back to that harness. A file over 16 MiB is refused with `edit: <file> is <size> — too large to edit in-app (limit 16 MB).` `open`, `edit`, `tts`, and `harness` answer only to the calling harness's own scoped bearer.

A caller-routed question is typed into the caller's harness terminal as one structured prompt carrying the run ID, the question ID, the kind, the question text, and the option fields. It shares the caller's event queue, so a question and an event never arrive as one prompt. The caller answers with the `harness` tool's `answer` action, naming the pending `questionId`. A wrong ID, an already settled question, or a refused answer leaves the question pending; aborting the call releases it even during delivery. `caller` is the only accepted value of `audience`; any other value returns `audience must be "caller" when present.` A call with no delegated child session returns `audience caller needs a delegated child session.`, one with no child run returns `audience caller needs a delegated child tab.`, an ended run returns `The delegated run has ended.`, and a prompt that cannot be delivered returns `The delegated caller is not reachable.`

The server also offers a read-only `harness://runs/<runId>` resource, which gives the caller that owns a run the same snapshot the `harness` tool's `result` action returns. It also offers the read-only `models://catalog` resource and its per-harness form `models://catalog/<harness>`, which serve the host's effective model catalog as JSON, either the whole catalog or only that harness's records, to any bearer the server accepts. It also offers the read-only `roles://catalog` resource and its per-role form `roles://catalog/<role>`, which serve the roles in effect in the same shape `roles list` prints — either all of them or only the one role named — to any bearer the server accepts. The server also sends the harness startup instructions, which name all seven tools: ask with `question` using its own tab label, record reusable findings with the files in `refs`, show a file with `open` or `edit` using a literal `path` and an optional 1-based `line` for `edit`, delegate with `harness`, and speak text into a WAV or MP3 file with `tts`. They also tell the agent to read `models://catalog`, or `models://catalog/<harness>` for one harness, to choose a `model` for a `harness` `launch`, and that a record marked `disabled` is refused. They also tell the agent to pass `role` to `harness` `launch` for a role launch instead of reading `roles://catalog` to choose the `harness`, `model`, and `effort`.

A successful `open` or `edit` returns `Opened <name> in Janissary.`. An `edit` `line` is a 1-based whole number no larger than 9007199254740991, the largest safe integer. The `harness` tool takes `launch`, `list`, `status`, `result`, `send`, `answer`, `cancel`, `progress`, and `complete`. Its `timeoutMs` is at most 24 hours, and `result` accepts `waitMs` from 0 to 30,000. A `launch` also takes optional `keepAlive` and `keepAliveLimit`, each a whole number of minutes, 1 or more; a limit requires an interval and must be at least it. A bad interval is refused with `Invalid harness request. keepAlive must be a whole number of minutes, 1 or more.`, a bad limit with `Invalid harness request. keepAliveLimit must be a whole number of minutes, 1 or more.`, a limit with no interval with `Invalid harness request. keepAliveLimit requires keepAlive.`, and a shorter limit with `Invalid harness request. keepAliveLimit must be at least the keepAlive interval.`, each creating no run. Its refusals use `invalid_request`, `run_not_found`, `request_conflict`, and `invalid_state`, each with a fixed message. A modern client can subscribe to model catalog changes for `models://catalog` and the per-harness URIs. Roles reads send no change notifications. The `{role}` segment is percent-decoded and matched ignoring surrounding whitespace and case only against roles in the file in effect.

On a remote harness, `harness` and `tts` are answered on the remote host rather than relayed to the local side; like `web` there, `tts` accepts either bearer. A remote `tts` call reads and writes in the remote session's workspace directory, even for a delegated child working in its own run clone.

The server listens only on `127.0.0.1` at `/mcp`, over plain HTTP with no TLS certificate. Requests need a bearer token — the server-wide token, which `question`, `memory`, and `web` accept, or a harness's own scoped token, which `open`, `edit`, `tts`, and `harness` require — which this command never prints. Requests with a missing or wrong token, a rejected `Origin`, or a POST body that isn't JSON are refused; other paths return `404 Not Found`.

The port and token are saved in `.janissary/mcp.json` with mode `0600`. The server holds its port in the same reservation as browser guards while it listens, so a `-b` harness's guard is never handed it. A hand-edited `mcpPort` setting overrides the saved port. If the port is taken or the saved file is broken, Janissary keeps running and prints the reason here and in one notification. Delete `.janissary/mcp.json` and restart to replace a broken file. See [MCP server](/user-documentation/advanced-agents/mcp-server) for the tool, harness launch, and remote behavior.

When the caller uses `harness` to launch a child from a remote tab, the child runs on the remote host in its own leased run clone. It appears as a harness tab in the caller's group without taking the active tab or keyboard focus. Closing that tab settles the run as `cancelled` with `Child tab closed.`

**Usage**

`mcp`

**Use cases**

- See whether the local MCP server is running and at which URL.
- Find out why the server is not running, including a taken port or a broken saved state file.

**Examples**

- `mcp` prints the current server state without starting or stopping the server.
