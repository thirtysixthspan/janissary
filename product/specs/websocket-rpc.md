# WebSocket RPC

### State snapshots

Each state update supplies the displayed tabs and selections, tab-name limits, command history,
themes, task and profile lists, launch dialogs, project title information, and the application
commands whose effective setting is disabled. The active tab's name limit is applied independently
of the inactive-tab limit. An absent secondary selection clears the secondary tab. Missing or null
launch dialogs are treated as closed.

When transcript activity sends an update for a single tab, that tab carries the same display data
it would have in a full snapshot taken at the same time.

An agent run update reaches each state subscriber once when it supplies the first or a newer
revision for the run bound to the named monitor. If the tab is missing, belongs to another plugin,
has an invalid monitor payload or watches a different run, the client keeps the current snapshot
and sends no state notification. The same applies to duplicate and older revisions.

The disabled-command list holds only the normalized name, aliases, and fixed forms of each command
whose effective setting is off, with parent effects already folded in; agent-only restrictions are
not part of this list. It is replaced with every snapshot, so a settings edit or a Commands-tab
refresh reaches every connected client through the existing state broadcast.

The most recent snapshot is kept by the client, so the app shows the session's current state as
soon as it is ready to display it, even when the snapshot answering `init` arrived first. A launch
never sits on `Connecting…` while the session is up just because that one reply came early.

### Server events

Every kind of server event has a client handler. The server sends each event as a JSON-RPC
notification whose method is the event kind and whose params carry the event's other fields —
empty params for an event with no fields, such as the shutdown notification. The client handles
each event the server sends, from state snapshots and partial tab updates through terminal
output, layout, and notifications. An event kind the client has no handler for is an error naming
the kind, never a silent drop, so a new event cannot look wired while doing nothing on every
client. The method names the kind even when `params` carries a `t` field of its own; that field
never overrides it. A frame carrying only the old `t` discriminant is not dispatched as an event.

### Reconnection and browser history restoration

When the browser restores the app from its back/forward cache, the previously released WebSocket client is replaced with a new connection and sends the normal `init` request. The server keeps the session available for one second after its last client disconnects, and cancels that pending shutdown when the replacement connection arrives during that window. A reload or reopen whose page is still loading from this server gets the same protection for longer: while the shutdown countdown is pending, each page-load request the server answers restarts it at a thirty-second window, so a slow cold load finishes and connects instead of the server exiting mid-load. If no client connects within that window after the last page-load request, shutdown proceeds. Page-load requests never start a countdown on their own; only a disconnect does.

An unexpected disconnect also reconnects automatically and requests a fresh state snapshot. Existing state, layout, and terminal subscriptions survive that reconnect. Retries continue indefinitely with a five-second maximum delay; becoming visible or coming online prompts an immediate attempt, or, if the connection still reports itself open, a brief liveness check that replaces it if nothing answers. The window shows `Reconnecting…`, then `Cannot reach session` after six unsuccessful retries, and briefly `Reconnected` after success. Time spent asleep does not consume the server's disconnect grace period. Outstanding requests fail when the connection ends and are never resent; input during the gap is not queued, and missed terminal output is not replayed.

### PTY output attachments

The latest attachment for a PTY receives its live output. Releasing an earlier attachment after it has been replaced does not interrupt output to the newer attachment.

### Accepted envelopes

When a WebSocket frame arrives in small chunks, the server reassembles it in time proportional to the data received. It checks the RPC envelope only after the complete message arrives.

Client requests and notifications are JSON-RPC 2.0 objects with `jsonrpc: "2.0"`, a string `method`, and `params`. A request also carries an `id` — the browser numbers its requests from 1, and the server accepts a string or finite-number `id` and carries it unchanged in the answer; a notification carries no `id` and is never answered. Methods with no arguments still send `params: {}`. Accepted requests and notifications are dispatched once, and a request's answer — a result or an error — carries the request's `id`. Every request is answered exactly once; nothing the server accepts as a request is left unread.

If a request on an open socket cannot be encoded as JSON, the client rejects it with the original error before sending anything. For example, a circular plugin payload rejects with a TypeError. The client waits for no reply and starts no deadline for that request.

Every field a method's `params` declares is checked at the boundary, before the request is dispatched, and every method is checked — not a chosen few. A field must be of the type the method declares for it: a number where a number is declared, a string where a string is, and one of the listed values where the method accepts a fixed set. Optional fields may be omitted but not sent at the wrong type. Extra keys the method does not declare are ignored rather than refused, so a client running ahead of the server still talks to it. Methods that take no arguments accept any object.

### Reply contracts

A method that returns a value replies with the value its action produces after the action runs — when the action is deferred, when its promise or callback settles. That value is checked before it is sent: a value that passes its declared shape is sent as produced, fields beyond the declared shape included, and a value that fails is answered with code `-32603` and the message `Invalid <method> result`, never sending the refused value. A method with no declared reply value answers `null`, whatever its action produces, and an action that produces nothing also answers `null`.

An action that throws or a deferred action that rejects replies with the request id and the error message. A method may deliberately replace a failure with a documented fallback result, as project-file and file-navigator searches do.

### Requests outstanding when the connection ends

A request still waiting for its reply when the connection ends is answered as a connection failure rather than left waiting. A closed socket delivers nothing further, and work built on a reply — a save the user is watching, a plugin action holding a busy indicator — has to be able to finish. Whatever a caller shows for an unavailable answer is what it shows here.

Editor save and draft-sync requests also have request-specific deadlines while the socket remains open. When a deadline expires, the request resolves with `request timed out` and is removed from the pending requests. This deadline is not applied to unrelated RPC methods.

Nothing is resent. A lost reply does not establish that the server never carried the request out, so replaying a mutating call could apply it twice. A reply that arrives after a connection has been given up on is ignored, exactly as a reply for an unrecognized request id is.

The same rule applies after a request deadline: late replies are ignored and the client never replays the request. In particular, a timed-out save has an unknown outcome because the server may have written the file before its reply was lost.

An unavailable answer is also what a caller gets when the socket was never open, and when the server replies with an error the reply's result cannot carry. The three are indistinguishable to the caller and are handled the same way, each surface deciding for itself:

- A file-navigator move, paste, or undo/redo replay leaves the tree as it stands and raises no overwrite dialog. Nothing moved, and there is no per-path report to act on.
- The file-search pop-up and the quick-open palette stop loading and show an empty result, rather than staying on a loading state that no reply will ever clear.
- Tab completion leaves the line exactly as it was typed, since there is nothing to complete against.

### Invalid frames

The server silently drops malformed JSON, JSON values that are not objects, and frames with no usable `id` that are not valid requests. Dropped frames are neither dispatched nor answered, and they do not close the WebSocket; a later valid request on the same connection is handled normally.

A frame with a usable `id` that is not a valid JSON-RPC request — a wrong or missing `jsonrpc` version, a missing or non-string `method`, or the old `{"t":"rpc",...}` envelope — is answered with code `-32600` and message `Invalid Request`, carrying that `id`, and is not dispatched.

A recognized method whose `params` fail the field checks above is answered rather than dropped: the error carries code `-32602`, the request's `id`, and `Invalid <method> params`, and the request is not dispatched. The two are deliberately different — a client sending a frame the server cannot even read as a request has nothing to be told beyond the invalid-request answer, while a client sending a known request with a bad field is waiting for an answer, and a method that replies only when its work settles would otherwise leave that caller waiting for a reply that never comes.

### Dispatch errors

If dispatching an accepted request fails, the server sends a JSON-RPC error response carrying the request's `id`, code `-32603`, and the error message. This applies to synchronous failures and rejected work alike. A notification whose dispatch fails is not answered.

If an editor's file has changed since its buffer last matched the file, a save replies with error
code `1001`, data `{ kind: 'save-conflict' }`, and the message
`This file changed on disk since it was loaded`. This check also applies to remote files. A refusal
leaves the remote content, local cached copy, and editor draft unchanged while the editor waits for
overwrite confirmation, which the client opens on that code `1001` whatever the message text; the
same text under any other code is an ordinary save error. Confirming overwrite allows the save to
replace the changed content.

A method with no handler behind it is answered with code `-32601` and message `Method not found`, carrying the request's `id`, rather than being answered as a success for an action that never ran. A client is never told a request succeeded unless it did.

### Blocked-command reports

`reportBlockedCommand` reports a keyboard shortcut, or a command-bar `quit` or `close` line, that the
client blocked because its command appeared disabled in the client's last state snapshot. The
disabled quit/close handling is described in [[application-commands]]:

```json
{"jsonrpc":"2.0","id":43,"method":"reportBlockedCommand","params":{"text":"hist","tab":"shell1"}}
```

Both fields must be strings. The server ignores a `tab` that names no open tab. Otherwise it
re-resolves `text` against its current settings and, when the command is disabled, emits the ordinary
`command-disabled` notification for that tab. The request answers `null` and never dispatches the
command, so a stale client cannot use it to run anything.

### Tab-plugin methods

`pluginIntent` sends a client action to the plugin that owns an open tab:

```json
{"jsonrpc":"2.0","id":41,"method":"pluginIntent","params":{"tab":"video","intent":"capture-frame","payload":{"dataUrl":"data:image/png;base64,..."}}}
```

`tab` and `intent` must be strings and `payload` must be present (it may be any JSON value). The server uses `tab` only to find its own open-tab record; plugin identity, schema, authoritative tab payload, served-file references, and filesystem paths are never supplied by the client. A successful intent replies with its JSON result. Unknown or closed tabs, disabled plugins, invalid plugin payloads, handler failures, and timeouts reply with an RPC error.

A plugin that refuses a request it considers malformed — an unrecognized intent name, a payload that fails its own validation — also replies with an RPC error, but stays enabled and keeps its tabs. Only the plugin itself breaking disables it. A client cannot disable a plugin by sending it wrong intents.

The existing `closeTab` request may include optional `terminalExited` with its required `label`. It
identifies the PTY generation whose process exited and does not add another RPC. The server accepts it
only for the current shell-plugin payload with the matching PTY id, a PTY that is no longer live, and a
tab that is not already closing; stale or invalid reports are no-ops. The shell's `terminal-status` intent
takes `{ ptyId }` and returns `{ ptyId, running }`, echoing the current payload id (or an empty id while
provisioning), so the client acts only on a response for its captured attachment generation. A valid
system-shell report calls `SystemShellManager.handlePtyExit`, also used by the server PTY-exit event.

`pluginFailed` reports a client loading or rendering failure:

```json
{"jsonrpc":"2.0","id":42,"method":"pluginFailed","params":{"tab":"video","reason":"chunk rejected"}}
```

Both fields must be strings. A valid report answers `null`; the server disables the plugin found through its own tab record and performs normal plugin teardown. Malformed fields receive `Invalid pluginIntent params` or `Invalid pluginFailed params` — the same answer every method now gives for params that fail its field checks — and do not reach or disable a plugin.

`reorderTabTo` also has a sibling form for moving a nested child among its siblings:

```json
{"jsonrpc":"2.0","id":44,"method":"reorderTabTo","params":{"parentIdentity":"<parent-identity>","sourceIdentity":"<source-identity>","destinationIdentity":"<destination-identity>"}}
```

The three fields name the parent, the source child, and the destination sibling by their stable public tab identities. The numeric `from` and `to` form is unchanged; the main strip uses it with root-slot indices mapped to full tab indices. A request that carries both forms, omits an identity, or sends a non-string identity is malformed: it is refused at the boundary with `Invalid reorderTabTo params` and is not dispatched. A well-formed request that is stale, mismatched, cross-parent, or otherwise unresolvable answers `null` and changes no order. A valid request that passes the ordinary reorder guards moves the source child into the destination sibling's prior position and retains the current selection by identity. A request that fails those guards leaves the order unchanged.

There is no video-specific frame-capture RPC. Video capture and external-open actions use `pluginIntent`.
