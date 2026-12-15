# MCP server

Give a harness a way to ask you something in a Janissary tab and wait for your answer. Janissary runs a local-only MCP server for this, and `mcp` shows whether it is ready:

```
mcp
```

```
status: running
url: http://127.0.0.1:<port>/mcp
port: <port>
tools: question, memory, web, open, edit, harness
resources: models://catalog, models://catalog/{harness}, harness://runs/{runId}, roles://catalog, roles://catalog/{role}
```

The address is loopback only. The server offers six tools, `question`, `memory`, `web`, `open`, `edit`, and `harness`, and `mcp` never prints its token. Its `resources:` line lists the model catalog, a per-harness catalog, a delegated-run snapshot, and the roles catalog with its per-role form. The `memory` tool lets the agents in one harness session search and record shared notes. See [Agent memory](/user-documentation/advanced-agents/agent-memory) for its actions, search language, and refusals. The `open` and `edit` tools show a text file from the calling harness in a local editor tab, with `edit` also taking an optional line number, and edits save back to that harness. Only the calling harness's own scoped bearer can use `open`, `edit`, or `harness`. A call with only the server-wide token is refused, and a successful `open` or `edit` returns `Opened <name> in Janissary.` An `edit` line is a 1-based whole number no larger than 9007199254740991, the largest safe integer. A file over 16 MiB is refused with `edit: <file> is <size> — too large to edit in-app (limit 16 MB).` When the server isn't running, `mcp` prints `status: not running` and a `reason` line instead.

<img class="agent-float" src="/agents/dogan-south-east.png" alt="" />

## Ask a question from a harness

A harness calls `question` with the tab it wants to ask, the kind of answer it needs, and the question text. There are four kinds: `ask` for a typed answer, `approve` for one click on a plain option, `choose` for one selection from described options, and `pick` for several selections from described options. The tool advertises the four kinds as an enum, describes every field, and carries one worked call per kind:

```json
{"tab":"opencode","kind":"ask","question":"What should the plan focus on?","options":["Performance","Simplicity"]}
{"tab":"opencode","kind":"approve","question":"Which implementation approach should we use?","options":["Incremental rollout","Full rewrite","Extend existing code","Spike first"]}
{"tab":"opencode","kind":"choose","question":"Which approach should we take?","options":[{"label":"Incremental rollout","description":"Ship in small steps"},{"label":"Full rewrite","description":"Replace in one pass"}],"defaultOption":"Incremental rollout"}
{"tab":"opencode","kind":"pick","question":"Which sections should the plan cover?","options":[{"label":"Intro"},{"label":"Conclusion"},{"label":"Tests"}],"defaultOptions":["Intro"],"max":2}
```

For `ask`, `options` is an optional list of strings and the answer is the text the person typed. For `approve`, `options` is a list of strings and the answer is the chosen label. For `choose`, `options` is a list of objects with a `label` and an optional `description`, `defaultOption` names one of those labels exactly, and the answer is the chosen label or typed text. For `pick`, `options` uses the same objects, `defaultOptions` lists labels to preselect, and `max` is a whole number of at least 1 that caps how many labels can be checked; checked labels come back as compact JSON such as `["Intro","Conclusion"]`, an empty submission comes back as `[]`, and a typed alternative comes back as plain trimmed text. A blank typed alternative under a checked **Type your own answer** yields `[]` too.

`tab` is your own harness tab label from the `JANISSARY_TAB` environment variable, so the question opens on your tab on the first call. Another open tab's label or alias works too. The tool blocks until the answer arrives; **Cancel** in the panel returns `Question cancelled.`

For each `question` you send, include the question and the context the reader needs to answer. Leave out directions for using the panel. For example, a `choose` or `pick` panel already shows **Type your own answer**, so do not supply your own `Other` or `Type your own answer` option.

To ask several questions in one panel, supply `questions` instead of `kind` and `question`. Each item is flat and carries `id`, `kind`, `question`, and that kind's fields:

```json
{"tab":"opencode","questions":[{"id":"release","kind":"choose","question":"Release?","options":[{"label":"stable"},{"label":"beta"}],"defaultOption":"stable"},{"id":"notes","kind":"ask","question":"Notes?"}]}
```

An id must be non-blank and unique in the batch. An `ask` item's `defaultOption` prefills its step. An `approve` or `pick` item that carries a `defaultOption` is refused. The panel steps through the items one at a time under a `Question <n> of <total>` title, and the result is one compact JSON object keyed by the ids, such as `{"release":"stable","notes":"ship it"}`. Ids are exact keys, so an id such as `__proto__` works like any other. A `pick` value in that object is an array of checked labels, or plain text when a typed alternative is the answer, and every other kind is a string. A batch of one question uses the same id-keyed object form, never a bare value.

The panel behaves just like the one an agent opens with the [question command](/user-documentation/advanced-agents/agent-questions). If the asking tab isn't focused, it gets an unread badge and the notifications feed records `Question from <tab>`.

An agent falls back to its harness's own way of asking only when the MCP server is not connected, when the `question` tool is not available, or when the tool cannot do what the question needs. A cancelled question counts as your answer rather than a reason to fall back, so **Cancel** returning `Question cancelled.` ends that question instead of moving it elsewhere. The fallback never permits asking where the task in front of the agent forbids questions.

## Ask the harness that launched you

A delegated child can put a question to the harness that launched it instead of opening a panel. Supply `audience` with the value `caller`:

```json
{"tab":"opencode","kind":"ask","question":"Which port should the test server use?","options":["4100","4200"],"audience":"caller"}
```

`tab` stays your own harness tab label from `JANISSARY_TAB`, but caller routing uses your harness's own session rather than `tab`. A `tab` that names no open tab is not refused, and it is your harness's own `MCP server` flag that turns green while the question waits. Leave `audience` out to open the usual panel, including on a delegated child's own tab. Batch questions can be routed the same way.

No panel opens for a caller-routed question. The caller's harness terminal receives one structured prompt naming the run ID, the question ID, the kind, the question text, and the option fields. That prompt is typed through the same queue as the caller's run events, so a question and an event never arrive as one prompt. It shows the caller how to answer with the `harness` tool's `answer` action:

```json
{"action":"answer","runId":"<runId>","questionId":"<questionId>","answer":"<your answer>"}
```

Your call waits until the caller answers. The answer must name the pending question's ID and pass the same check a panel answer does. A wrong ID, a question that has already settled, or an answer the check refuses leaves the question pending. Aborting your call releases it even while its prompt is being delivered, and a later answer is refused. A nested child reaches its own immediate caller, not the top-level one.

`caller` is the only accepted value for `audience`. Any other value returns `audience must be "caller" when present.` and opens no panel. Argument, batch, and answer validation are otherwise the same as for a panel question, described in [Ask a question from a harness](#ask-a-question-from-a-harness). A call with no delegated child session returns `audience caller needs a delegated child session.` A tab with no child run to route to returns `audience caller needs a delegated child tab.` A run that has already ended returns `The delegated run has ended.` A prompt that cannot be delivered returns `The delegated caller is not reachable.`

## Record and search shared notes

Give the agents in one harness session a shared place to record what they learn, with the `memory` tool. Every call carries `memory`, the store id from `JANISSARY_MEMORY`, and an `action`:

```json
{"memory":"0b9d3f5e-6a1c-4c2e-8f7a-5d2e9b1c3a47","action":"record","title":"Question validation","content":"validateQuestionArgs is the single check for every question call.","refs":["src/mcp/question-tool.ts"]}
{"memory":"0b9d3f5e-6a1c-4c2e-8f7a-5d2e9b1c3a47","action":"search","query":"question validation","limit":5}
{"memory":"0b9d3f5e-6a1c-4c2e-8f7a-5d2e9b1c3a47","action":"export","query":"build-memory"}
```

The six actions are `record`, `search`, `get`, `update`, `remove`, and `export`. `record` needs `content` and takes optional `title` and `refs`; `search` takes optional `query` and `limit`; `get`, `update`, and `remove` take `id`; and `export` takes an optional `query`, so `"query":"build-memory"` exports only the matching records. A delegated task uses the store id its caller supplies instead of `JANISSARY_MEMORY`. An agent with a store id follows the explicit lookup order of a trusted task when it defines one, and otherwise searches the selected store before exploring the repository. The tool takes no `tab`, because it addresses a store rather than a panel on a tab. See [Agent memory](/user-documentation/advanced-agents/agent-memory) for every field, the search language, and the refusal texts.

## Search and fetch web pages

Let a harness look something up or read a page with the `web` tool. It takes an `action` of `search` or `fetch`, with one worked call for each:

```json
{"action":"search","query":"IANA example domains","results":3}
{"action":"fetch","url":"https://example.com/","provider":"local"}
```

A search takes `query` with optional `results`, `depth`, `maxChars`, and `provider`. `results` is a whole number from 1 to 20 and defaults to 10. `maxChars` is a whole number from 200 to 100000 and defaults to 10000. `depth` is lowercase `basic` or `advanced` and defaults to `basic`. `provider` defaults to `auto`. The query is sent with each run of whitespace collapsed to one space, and quotes and `site:` or `-site:` operators stay as typed. A missing or blank `query` returns the `web search` usage line.

The schema is strict. An unknown field, a fetch-only field (`url`, `format`, `timeout`, or `offset`) on a search, a value of the wrong JSON type, a value outside the allowed choices, or a number outside its range is refused with an error beginning `Input validation error:` and sends nothing. A fetch takes `url` with optional `format`, `timeout`, `offset`, `maxChars`, and `provider`, and fields belonging to the other action are refused the same way. An unknown `provider` name on a search is refused later with the same line a typed search prints. On a fetch it returns `Web fetch: unknown provider "<name>" (available: auto, tavily, tinyfish, local).` A search returns the same Markdown list or failure line as a typed `web search`, as tool result text, and a fetch returns the page as a typed `web fetch` does. See the [web command reference](/user-documentation/command-reference/web) for providers and output.

Cancelling a search call returns `Web call cancelled.` and disables no provider, whatever stage the abort lands at, whether before a provider is resolved, between attempts, after a provider has answered, or before the final failure lines would print. An attempt already under way that sees the abort counts as a cancellation, not a provider failure, so it disables no provider and reports nothing, even when the provider has no search or answers with something other than a list. Cancelling a fetch call returns the same line and disables no provider.

On a remote harness, the far side answers a search on its own endpoint with that workspace's merged provider tokens rather than relaying it, so it keeps working through a link outage. A remote harness launched with `--offline` gets no MCP endpoint and therefore no `web` tool.

A fetch through this tool runs with the same providers, output, and failure lines as a typed `web fetch`, and an explicit `provider` runs the same checks in the same order. It differs in one way a harness needs to know. A non-public destination is refused with `Web fetch: only public HTTP(S) URLs are allowed.`

## Delegate a child with the harness tool

Let a harness launch and manage a delegated child with the `harness` tool. It takes one `action`: `launch`, `list`, `status`, `result`, `send`, `answer`, `cancel`, `progress`, or `complete`. Only a caller with a scoped bearer can use it.

```json
{"action":"launch","harness":"claude","command":"Review the pull request and report anything broken."}
{"action":"result","runId":"<runId>","waitMs":30000}
```

`launch` takes `harness`, `command`, and optional `context`, `model`, `effort`, `memoryId`, `timeoutMs`, `requestId`, and `events`. `timeoutMs` is the deadline in milliseconds and is at most 24 hours. `launch` answers with a receipt naming the `runId` and the initial status, and the child's provisioning starts after that receipt. The child tab is labeled `<harness>-<last-12-hex>`, using the last 12 hexadecimal characters of the run ID. A live run can be `provisioning`, `running`, `waiting_for_input`, or `waiting_for_usage_limit`, and a settled run can be `completed`, `failed`, `cancelled`, or `timed_out`. `list` takes no other field and returns only the caller's own runs. Every other action takes `runId`. `send` and `progress` also take `message`, `answer` takes `questionId` and `answer`, and `complete` takes `answer`. `result` also takes an optional `waitMs` from 0 to 30,000 milliseconds. A `waitMs` on any other action is ignored. Pass `events` as `false` when you will read the outcome with `result` or `status` and do not want started, blocked, resumed, progress, and terminal event prompts in your terminal.

Every refusal carries one code with a fixed message: `invalid_request` (`Invalid harness request.`), `run_not_found` (`Harness run not found.`), `request_conflict` (`Harness launch request conflicts with an earlier request.`), or `invalid_state` (`Harness action is unavailable in the current state.`). A short reason can follow the message. A malformed call is `invalid_request`. An unknown run and a run you may not reach are both `run_not_found`. Changed arguments under the same `requestId` are `request_conflict`. An action that cannot apply now is `invalid_state`.

## Read the catalog resources

Read the model and roles catalogs without a caller identity. Any bearer the endpoint accepts can read `models://catalog`, `models://catalog/{harness}`, `roles://catalog`, and `roles://catalog/{role}`. A harness catalog names only that harness's records, and an unknown harness name returns the resource-not-found error. A roles read returns the same shape `roles list` prints at that moment. The `{role}` segment is percent-decoded and matched ignoring surrounding whitespace and case, but only against role names in the file in effect. A built-in role that is absent from that file does not match there.

On a remote host, the endpoint serves a copy of the local effective model catalog instead of a catalog of its own. The copy arrives when the session starts, refreshes when the session becomes ready, and updates again when the local catalog changes while the session is ready and attached. A changed-catalog send posts `Model catalog sent to <host>.` Delegated launches on the far host are admitted against that same copy.

A modern client can subscribe to catalog changes. When the effective model catalog changes, the server sends an update for `models://catalog` first, then for each harness URI whose records changed or whose key appeared or disappeared. Adding or removing a harness key also sends a list-change notice. An unchanged catalog sends nothing, and only the model catalog URIs send updates. A subscription to a `harness://runs/{runId}` link is accepted but receives no update when the run changes. Wait for a run with the `harness` tool's `status` or `result` action instead. Roles reads send no change notifications, so read them again for the current roles.

## When a call is refused

Validation runs before a panel opens. A value outside the advertised shapes, such as a non-string `tab`, a `defaultOption` that isn't a string, or a fractional `max`, is refused by the MCP layer with an error beginning `Input validation error:`. The relay path has no schema check, so an ill-typed top-level `options`, `defaultOption`, `defaultOptions`, or `max` on a batch call returns `Invalid question batch.`. On the local MCP path, the same value gets the `Input validation error:` prefix instead. A `memory` or `web` call whose fields have the wrong JSON type gets the same prefix before any store is opened or any request is sent. A call that fits the shapes but fails validation returns one of these texts to the harness and opens no panel:

- `No tab named "<tab>".` when no open tab has that name.
- `kind must be "ask", "approve", "choose", or "pick".` for a call with no kind, or a kind outside the four values, whatever its type.
- `question must not be empty.` for a blank, missing, or non-string question on `ask` or `approve`, unless the call also carries `defaultOptions` or `max`, which return `Invalid pick question.` instead.
- `approve needs at least one option.` for an `approve` with no options.
- `options must be a list of strings.` for an `approve` whose options hold a non-string.
- `Invalid choice question.` for a `choose` whose question is blank, missing, or not a string, whose options aren't objects with string labels, or whose `defaultOption` isn't one of those labels.
- `Invalid pick question.` for a `pick` whose question is blank, missing, or not a string, whose options aren't objects with string labels, whose `defaultOptions` hold an undeclared or repeated label, or whose default labels exceed `max`.
- `Invalid question batch.` for a malformed batch, such as a `questions` value that isn't a list, a batch that also gives a top-level `kind` or `question`, or one that gives a top-level `options`, `defaultOption`, `defaultOptions`, or `max` with a value the advertised schema accepts.

## What the server accepts

The server answers only the `/mcp` path, with or without a query string, over plain HTTP on `127.0.0.1`. It has no TLS certificate. Other paths return `404 Not Found`. Every request carries a bearer token that is separate from the app's own session token. One server-wide bearer authenticates every harness, and each harness launched with MCP also gets its own scoped bearer, which carries that harness's launch identity and exists only while the harness runs. A revoked or never-registered scoped bearer is refused with `401 Unauthorized`, while the other harnesses' bearers and the server-wide token keep working. A request with a missing or wrong token, a rejected `Origin`, or a POST body that isn't JSON is refused.

<img class="agent-float left" src="/agents/tahir-south-west.png" alt="" />

## Saved port and token

On a first start the server picks a free loopback port from the range harnesses can reach and saves it with its token in `.janissary/mcp.json`. Later starts reuse both. The server holds that port in the same reservation as browser guards for as long as it listens, so a `-b` harness's guard is never handed the port the server is using, and the port returns to the pool when the server stops or fails to start. Only you can read or write that file, which Janissary keeps at mode `0600`.

A hand-edited `mcpPort` in your [app configuration](/user-documentation/getting-started/configuration) overrides the saved port. Use a whole number from 1 to 65535. Zero, fractional values, out-of-range values, and non-numbers are treated as absent. The override is never saved. If the first start uses an override, the file holds only the token; the first start without the override then picks a port and saves it beside that token.

## When the server can't start

A taken port or a broken saved file stops the server while Janissary itself keeps running. You get one notification reading `MCP server failed to start: <reason>`, and `mcp` prints the same reason. When the saved file isn't a JSON object, has no non-empty token, or holds a port that isn't a whole number from 1 to 65535, the reason is:

```
invalid MCP state file <path>; delete it and restart Janissary to replace it
```

A file you can't read gives:

```
unreadable MCP state file <path> (<error>); delete it and restart Janissary to replace it
```

A valid file whose permissions can't be secured gives:

```
could not secure MCP state file <path> (<error>); delete it and restart Janissary to replace it
```

Both messages include the filesystem error verbatim. Delete `.janissary/mcp.json` and restart Janissary for any of these. The next start behaves like a first start and writes a fresh file.

<img class="agent-float" src="/agents/yusuf-south.png" alt="" />

## Launch a harness with the server

MCP injection is on by default, so a harness launched with the server running gets the connection. `--no-mcp` leaves it out, and so do `--offline`, a launch while the server isn't running, and a harness whose MCP is otherwise off.

The harness lists the server as `janissary` and receives `JANISSARY_TAB` with its own tab label, `JANISSARY_MCP_URL` with the server URL, and `JANISSARY_MCP_TOKEN` with its own scoped bearer. The token comes from the environment, never from the command line, so it stays out of the process list. Claude also receives `CLAUDE_CODE_MCP_AUTO_BACKGROUND_MS=0` and `CLAUDE_CODE_MCP_TOOL_IDLE_TIMEOUT=0`, so a call waiting on you stays in the foreground and isn't abandoned after five idle minutes. The question tool gets a week to wait, which keeps a call in the foreground while you answer.

A harness launched with memory on also receives `JANISSARY_MEMORY` with its run's store id, and its agents call the `memory` tool against that store. `--no-memory` leaves the server on and sends no store id. See [Agent memory](/user-documentation/advanced-agents/agent-memory).

In a Codex harness, run `printenv JANISSARY_TAB` through the shell tool to get the label. If an older project configuration filters out that variable, run `janus init` to refresh the shipped configuration, then start a new Codex harness.

In the **New harness** dialog, **MCP server** is checked by default and turns unavailable when **Offline** is checked.

![The New harness dialog with the MCP server checkbox checked and the Offline checkbox empty.](/screenshots/harness-launch-dialog.png)

A harness tab with MCP configured shows a flag in its [metadata row](/user-documentation/getting-started/tabs#the-tab-metadata-row). It reads `MCP server` until the harness first asks a question, then turns green with the tooltip `MCP server in use`. A `memory` or `web` call leaves the flag plain.

## Withdrawal and cancellation

An MCP cancellation withdraws a pending question. So does closing the HTTP connection from a local harness. If the tab has another question waiting, it comes up and its own caller still gets the answer on its own connection. Janissary records `Question from <tab> withdrawn` in the notifications feed. Once you answer or press **Cancel**, the result is final and a later cancellation doesn't change it.

## Remote harnesses

A [remote harness](/user-documentation/advanced-agents/remote-agents) gets its own MCP endpoint on the remote host, inside that session's `janus remote-serve`. You don't name a remote port or set up an SSH forward. The far side keeps one endpoint token for the session and gives each harness it spawns its own scoped bearer; the local server's token never leaves your machine. The endpoint's loopback port comes from the same harness-reachable range and the same reservation as the remote host's browser guards, and stays reserved until the endpoint is released, so a remote `-b` harness's guard is never handed the port the endpoint listens on. If the endpoint can't bind its port, the harness is refused with exit code 1 after its tab shows `MCP endpoint could not bind to 127.0.0.1:<port>: <reason>`. The remote session and its other tabs keep running, and every later harness that asks for MCP on that session gets the same reason and the same refusal. Calls travel over the session's existing connection, and the question is put to you locally. A remote harness's `memory` calls never reach the local side at all, because the remote host answers them itself, even while the link is down. Its `web` calls are answered on the remote host too, using that host's network and the workspace's provider tokens, so search and fetch keep working after the link drops, including after the grace window below ends. That endpoint keeps its own fetch cache for its calls, separate from the cache in the remote host's serving process. See [Agent memory](/user-documentation/advanced-agents/agent-memory#remote-harnesses).

The local side checks relayed calls again. The relay serves `question` and, when a call carries the harness's verified launch identity, the `open` and `edit` file tools; `memory`, `web`, and `harness` are answered on the remote host rather than relayed. A call naming any other tool returns `Unknown MCP tool "<tool>".` The relay sees calls without the local MCP layer's type check, so it answers type mismatches with the shared validator's texts: a non-string `tab` is looked up as the empty name and returns `No tab named "".`, and a non-string question on `ask` or `approve` returns `question must not be empty.` A refused call leaves its call id unused, so a later valid call with the same id is put to you normally. A remote session with no eligible harness returns `MCP is not enabled for this remote session.` Attach uses the saved launch decision, so a waiting question can be replayed while its harness tab is rebuilt. After you Attach a session, a restored harness can still name its own tab with the original `JANISSARY_TAB` value, even when Attach adds a suffix to the rebuilt tab's label. If that tab has closed while another harness remains eligible, the original name returns `No tab named "<tab>".` A cancellation still reaches a question that was accepted before the last eligible harness stopped.

A call holds through a lost link for a 60-second grace window that starts when the link drops. An intentional Detach follows the same rule. A call made during an outage gets only the time remaining in that outage's window. If the link comes back inside the window, waiting calls are re-sent with their original identifiers, and a re-sent call reuses its existing question, so it can still be answered. If the window ends with no link, waiting calls fail with `Janissary is not connected.` and the local question is withdrawn. A call made afterwards fails at once with the same text. Reconnecting ends the outage even if no call is waiting, and the next loss starts a fresh window.
