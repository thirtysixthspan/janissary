# MCP server

Give a harness a way to ask you something in a Janissary tab and wait for your answer. Janissary runs a local-only MCP server for this, and `mcp` shows whether it is ready:

```
mcp
```

```
status: running
url: http://127.0.0.1:<port>/mcp
port: <port>
tools: question
```

The address is loopback only. The server offers one tool, `question`, and `mcp` never prints its token. When the server isn't running, `mcp` prints `status: not running` and a `reason` line instead.

<img class="agent-float" src="/agents/dogan-south-east.png" alt="" />

## Ask a question from a harness

A harness calls `question` with the tab it wants to ask, the kind of answer it needs, and the question text. There are three kinds: `ask` for a typed answer, `approve` for one click on a plain option, and `choose` for one selection from described options.

```
{
  "tab": "build",
  "kind": "choose",
  "question": "Which release should ship?",
  "options": [
    { "label": "stable", "description": "The tested release" },
    { "label": "beta" }
  ],
  "defaultOption": "stable"
}
```

`tab` is any open tab's label or alias. For `approve`, `options` is a list of strings. For `choose`, `options` is a list of objects with a `label` and an optional `description`, and `defaultOption` names one of those labels exactly. The tool returns the selected label or the text the person typed. **Cancel** in the panel returns `Question cancelled.`

The panel behaves just like the one an agent opens with the [question command](/user-documentation/advanced-agents/agent-questions). If the asking tab isn't focused, it gets an unread badge and the notifications feed records `Question from <tab>`.

## When a call is refused

Validation runs before a panel opens. A refused call returns one of these texts to the harness and opens no panel:

- `No tab named "<tab>".` when no open tab has that name.
- `kind must be "ask", "approve", or "choose".` for an unknown kind.
- `question must not be empty.` for an empty question.
- `approve needs at least one option.` for an `approve` with no options.
- `options must be a list of strings.` for an `approve` whose options hold a non-string.
- `Invalid choice question.` for a `choose` with a blank question, options that aren't objects with string labels, or a `defaultOption` that isn't one of those labels.

`tab`, `kind`, and `question` are declared as strings, so a non-string value for one of them is refused before these checks and also opens no panel.

## What the server accepts

The server answers only the `/mcp` path, with or without a query string, over plain HTTP on `127.0.0.1`. It has no TLS certificate. Other paths return `404 Not Found`. Every request carries a bearer token that is separate from the app's own session token. A request with a missing or wrong token, a rejected `Origin`, or a POST body that isn't JSON is refused.

<img class="agent-float left" src="/agents/tahir-south-west.png" alt="" />

## Saved port and token

On a first start the server picks a free loopback port from the range harnesses can reach and saves it with its token in `.janissary/mcp.json`. Later starts reuse both. Only you can read or write that file, which Janissary keeps at mode `0600`.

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

The harness lists the server as `janissary` and receives `JANISSARY_TAB` with its own tab label, `JANISSARY_MCP_URL` with the server URL, and `JANISSARY_MCP_TOKEN` with the bearer token. The token comes from the environment, never from the command line, so it stays out of the process list. The question tool gets a week to wait, which keeps a call in the foreground while you answer.

In the **New harness** dialog, **MCP server** is checked by default and turns unavailable when **Offline** is checked.

A harness tab with MCP configured shows a flag in its [metadata row](/user-documentation/getting-started/tabs#the-tab-metadata-row). It reads `MCP server` until the harness first calls the server, then turns green with the tooltip `MCP server in use`.

## Withdrawal and cancellation

An MCP cancellation withdraws a pending question. So does closing the HTTP connection from a local harness. If the tab has another question waiting, it comes up and its own caller still gets the answer on its own connection. Janissary records `Question from <tab> withdrawn` in the notifications feed. Once you answer or press **Cancel**, the result is final and a later cancellation doesn't change it.

## Remote harnesses

A [remote harness](/user-documentation/advanced-agents/remote-agents) gets its own MCP endpoint on the remote host, inside that session's `janus remote-serve`. You don't name a remote port or set up an SSH forward. The remote host mints its own token; the local one never leaves your machine. Calls travel over the session's existing connection, and the question is put to you locally.

The local side checks relayed calls again. A call naming anything other than `question` returns `Unknown MCP tool "<tool>".` A remote session with no eligible harness returns `MCP is not enabled for this remote session.`

A call holds through a lost link for a 60-second grace window that starts when the link drops. If the link comes back inside the window, waiting calls are re-sent with their original identifiers and can still be answered. If the window ends with no link, waiting calls fail with `Janissary is not connected.` and the local question is withdrawn. A call made afterwards fails at once with the same text.
