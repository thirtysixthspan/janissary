# Tab plugins

Janissary's tab-plugin API is for trusted plugins bundled in this repository. A plugin may contribute file extensions, one command, and a persistent center-tab body. It cannot be installed at runtime and is not sandboxed.

The authoritative types are `src/plugins/api/index.ts`, `web/src/plugins/api/index.ts`, and `src/protocol.ts`. The current contract is API v3. The examples use `satisfies` and shared portions of the permanent `fixture-v1` implementation. Its manifest pins the live `TAB_PLUGIN_API_VERSION` constant, while the historical refusal test declares API version 1 explicitly. The frozen `fixture-v2` manifest declares version 2 explicitly. Host tests refuse both historical declarations and exercise the shared round trip under v3.

## Smallest working example

Start with the frozen fixture:

- `src/plugins/fixture-v1/manifest.ts`
- `src/plugins/fixture-v1/shared.ts`
- `src/plugins/fixture-v1/activate.ts`
- `web/src/plugins/fixture-v1/index.tsx`

Its manifest is pure data:

```ts
export const fixtureV1Manifest = {
  id: 'fixture-v1',
  version: '1.0.0',
  apiVersion: TAB_PLUGIN_API_VERSION,
  payloadSchemaVersion: FIXTURE_PAYLOAD_SCHEMA_VERSION,
  tabLabelPrefix: 'fixture',
  fileExtensions: { '.janissary-plugin-v1': 'text/plain; charset=utf-8' },
  command: 'fixture-v1',
  capabilities: ['note', 'openOrFocusTab', 'rejectRequest', 'reportFailure'],
} as const satisfies TabPluginDeclaration;
```

`src/plugins/documentation.test.ts` pins this block, and the capability list below, to the real
files — so neither can drift from what the repository ships.

The server activation opens one resource-backed payload and echoes one intent. The client entry exports a payload guard beside its component. Compatibility tests open the tab, validate the payload in both projects, round-trip the echo intent, release the file reference, and dispose the activation.

The fixture is deliberately absent from production catalogs. Copy its shape for a new plugin; do not add the fixture itself to a loader map.

## Files to add

For plugin `example`, add:

```text
src/plugins/example/manifest.ts
src/plugins/example/shared.ts
src/plugins/example/activate.ts
web/src/plugins/example/index.tsx
```

Keep additional server helpers under the first directory and React components/hooks under the second. `shared.ts` must import nothing. It defines the payload schema number, payload and intent types, and runtime guards used on both sides.

Then register three pure/lazy edges:

1. Import only the manifest from `src/plugins/catalog.ts`.
2. Add a literal `import('./example/activate.js')` to `src/plugins/loaders.ts`.
3. Add a literal `import('./example/index')` and schema pairing to `web/src/plugins/registry.tsx`.

Literal imports make the modules visible to TypeScript, Vite, Knip, and tests while preserving lazy execution. Do not add runtime discovery or a second client manifest.

## Declaration reference

| Field | Required | Meaning |
| --- | --- | --- |
| `id` | yes | Stable identity used by catalogs, loaders, configuration, wire envelopes, and errors |
| `version` | yes | Plugin semantic version |
| `apiVersion` | yes | Host tab-plugin API integer required by the plugin |
| `payloadSchemaVersion` | yes | Positive integer for this plugin's tab payload |
| `tabLabelPrefix` | yes | Prefix for host-allocated unique labels |
| `fileExtensions` | yes | Dot-prefixed extension to MIME type; use `undefined` for external-only formats |
| `webTargets` | no | Claims the `open` command's web branch: an `http`/`https` address, or any address preceded by the `page` keyword |
| `editsOwnFiles` | no | Claims `edit` for the file types this plugin claims and requires an `opener.edit` handler |
| `editGesture` | no | `open external` for a file-navigator edit activation |
| `command` | no | One case-insensitive first-token command |
| `commandAliases` | no | Additional case-insensitive first tokens routed to the same command handler |
| `agentNamedTabs` | no | Name each tab from the agent-name pool, as an unnamed shell tab is, and show that name as its title; `tabLabelPrefix` and your title are the fallback once every name is held |
| `playable` | no | Every extension in `fileExtensions` is something `play` may dispatch to your inline opener |
| `spawnTerminal` | no | Asks for the `spawnTerminal` resource — the right to start a process from a payload factory, in a directory inside the project root. Without it, calling that resource throws rather than quietly doing nothing. Pass `zshHooks: { nonce }` (minted with `createShellMarkerNonce`) to have the host start zsh with the shell tab's status hooks installed |
| `hostsCommandBar` | no | Your tabs host the application command bar and its shared task, theme, and navigator pickers. Queue support is independent: requesting both `queueLine` and `nextQueuedLine` enables the core queue, whose popup additionally needs a command bar for editing |
| `notifications` | no | Host topics to be told about; a declaration naming one must supply `notify` |
| `hostState` | no | Host state pushed into your payloads: `connections`, `schedule`, or both. A declaration naming any must supply a `hostState` handler |
| `agentMonitor` | no | Declares the dedicated local agent-run monitor contribution; the host binds each monitor tab to its owning run |
| `chords` | no | Canonical chord ids claimed while one of your tabs is the visible one |
| `capabilities` | yes | Requested names from the v3 server capability set; the host grants only these |

Core openers and commands have priority. Claims are unique. A built-in reserves a command name when it answers to the bare token. For example, the built-in `search transcript` still wins for its own form while a plugin can claim bare `search`. Host-reserved non-command names are also unavailable. The first accepted owner keeps a claim. A refused plugin contributes nothing and starts disabled with the recorded reason. The host continues discovery and starts normally. Server activation happens on demand, including when the host dispatches a claimed opener, command, or action.

## Server activation

Export `activate()` returning:

```ts
type TabPluginActivation = {
  opener: {
    inline(file, capabilities): void | Promise<void>;
    external(file, capabilities): void | Promise<void>;
  };
  command?(argument, capabilities): void | Promise<void>;
  intent(request, capabilities): unknown | Promise<unknown>;
  isPayload(value: unknown): boolean;
  dispose?(): void | Promise<void>;
};
```

The host supplies forty-nine capabilities:

- `note(text)` writes to the originating transcript.
- `notifyUser(text, options?)` reports one line to the notifications feed. Text plus, at most, one file to link — you say that something happened; the host chooses the event type, the attribution, and whether it toasts or is shown directly in an already-visible feed. A link is how you offer something too long to read in place, the way the `sql` plugin links the whole result of a query from a line that only says how many rows came back; it is an absolute path opened with the host's ordinary `edit`, not a `registerFile` reference, because a notification outlives the tab that produced it. The line is never lost even when the feed isn't on screen — it's held in the notification queue either way. A line is attributed to the tab you were invoked from, which a `notify` handler doesn't have, so pass `tab` with one of your own instance keys — `notifyUser(text, { tab: key })` — to have the line carry that tab's name and colour instead. A key you have no open tab for falls back to the invoking tab, so you can't attribute a line to a tab you don't own.
- `openOrFocusTab(instanceKey, factory)` focuses or creates a plugin tab. Called from an intent or from a selection action on one of your own tabs, the new tab is sourced from that answering tab — the tab `originTab()` reports — so it takes that tab's group and opens even when the tab that created the answering tab has since closed.
- `launchTab(instanceKey, request, factory, ready)` opens a new tab the host names and places, and never focuses an existing one. `request.name` is a typed name, held to the same clash and folder-name checks as `shell <name>`; without one the host draws a free agent-pool name, then your `tabLabelPrefix` with a numeric suffix. `request.workspace` asks for a fresh workspace clone under that name, with `offline` choosing the offline sandbox profile. The factory receives your resources plus the launch's start — the label, the directory to start in, and, while a clone is provisioning, its directory — and returns the first payload; while provisioning it should start nothing. When the clone lands the host runs `ready` with the clone directory, its shortened display form, and the sandbox notice when Seatbelt is not active; that is where you start the confined terminal with `updateTab`. A `rejectRequest` from `ready`, or a refused terminal spawn inside it, closes that one tab with `Failed to create workspace for "<label>": <reason>` in the notifications feed, as a failed clone does; any other throw disables the plugin. Without a repository or a readable `origin` the launch opens unconfined at the issuing tab's directory (or the checkout root) and answers the reason as `fallbackReason`. It answers the opened tab's label, or nothing when the name was refused — the refusal is already in the notifications feed. `launchTab` is available from commands, openers, intents, and selection or menu actions; calling it from a `notify` or `hostState` handler is a failure that disables the plugin, because those handlers have no later guarded call to run `ready` under.

For a remote launch, pass `remote: { address }` in the request instead of `workspace`. The host validates the address and opens a separate SSH channel and remote workspace. While it provisions, the factory's start includes `connectPtyId` for that channel's SSH terminal and `host` for the resolved host name; return a provisioning payload that can attach to that terminal and accept input. The ready handler receives the remote workspace path in `workspaceDir` and `displayDir`, plus `host` and any `sandboxNotice`. Use `updateTab` there to start the remote process in that workspace. These fields are optional and additive, so they add no new API version. A remote tab launch failure is reported as `Failed to start "<label>" on <host>: <reason>` and closes the placeholder after a short delay.

To open a sibling in the invoking tab's existing remote session, pass `remote: { join: true }` instead. Add a `label` to ride a different tab's channel — the route a command takes when the workspace it names belongs to a tab it was not typed in. The host accepts this only when the source is a remote tab with a ready workspace, allocates a normal tab name, and starts the factory with the source workspace path, contained working directory (or workspace root), host, and offline setting. A provisioning workspace is rejected with `The remote workspace is not ready yet.`; an unavailable session is reported through `notifyUser` as `The remote workspace is no longer available.` No address or workspace launch fields are combined with `join`.

An activation may provide `reattach(record, capabilities)` to rebuild a tab around a process the host has resumed. The record contains the tab label, remote PTY id, cwd, workspace, offline mode, host, and plugin-specific nonce. During this callback only, `launchTab` accepts `remote: { adopt: { ptyId, cwd, workspaceDir, offline, host } }`, and the PTY id must match the one in the record. The host opens the tab in the resumed channel and carries that id through its own scoped terminal resource, binding the existing PTY without making process ids selectable on ordinary terminal spawns. This additive hook leaves the API integer unchanged.
- `updateTab(instanceKey, factory)` replaces what one of your own tabs already shows.
- `setUnread(instanceKey, unread)` sets the unread badge on one of your own tabs. Raising it arms the standard 30-second waiting notification only when the tab is eligible for a badge; clearing it cancels the pending notification.
- `setBusy(instanceKey, busy)` lights or clears the tab strip's busy dot on one of your own tabs. It changes the dot alone: the host's own idea of whether the tab is running a command, which `send` and `queue` consult, is untouched. A key you have no open tab for is a no-op.
- `dockTab(instanceKey, dock)` docks one of your own tabs into `'left'` or `'right'`, or undocks it back to the centre strip with `null`.
- `snapshotTab(instanceKey, text)` caches the text currently visible in one of your own tabs, so a monitor watching it has something to feed on.
- `closeOwnTab(instanceKey)` closes one of your own tabs from the server, through the same path a user's close takes, releasing what it holds. A key you have no open tab for is a no-op, and so is a close that would quit the app because the tab is the last one keeping it open. You may call it from a `notify` handler.
- `ownTabKeys()` answers the instance keys of your own open tabs, in strip order, and an empty list while your plugin is disabled. A notification names them too, but one only reaches you while you still have a tab open, so a plugin that keeps state per tab asks here before reusing any of it and drops what it kept for a tab that has since closed.
- `openClaimedFiles(target)` runs the host's `open` pipeline for `target`, pinned to your opener.
- `projectFileList(root?)` reads the project's gitignore-aware file list — the same list Quick Open searches — as project-relative paths plus the directory they are relative to. It is how a plugin that scans the repository stays in step with the rest of the application rather than growing its own walker. Pass `root` to list a different directory, such as a local workspace clone, with paths relative to it. The root must be inside the project's launch directory (the launch directory itself counts), the same bound `openInEditor` applies; a root outside it answers `{ root: '', paths: [] }`.
- `workspaceTracked(dir)` answers whether `dir` is a local workspace clone the host still tracks. It answers `false` for a directory outside the launch directory and while your plugin is disabled. A plugin that holds a clone's path but rides no tab of it uses this to learn the clone has been removed.
- `harnessLaunchCatalog()` reads the harness launch vocabulary: every harness name mapped to its known model ids, plus the effort levels a surface may offer. The models are the same catalog the New harness dialog reads and `harness --model` validates against, with a project's `.janissary/known-models.json` override already applied, so a plugin that configures or offers a launch sees exactly the set a launch would accept. A plugin reaches no harness subsystem of its own — the plugin import boundary closes that route — so a plugin that needs these choices asks here rather than re-reading the catalog and growing a second loader.
- `openInEditor(absPath, line)` opens a file in an editor tab with the cursor on that line, through the ordinary `edit` pipeline: an already-open file is focused rather than duplicated, the line is centered, and the file is served by the authenticated `/open/<id>` allow-list like any other editor open. This is the route for a plugin that has to put a user on a specific line, which `openClaimedFiles` cannot express — it is pinned to your own claimed extensions and takes no line. **A path outside the project's launch directory is refused**, and the refusal is silent: this capability is the whole of a plugin's reach over the filesystem, so the boundary is enforced here rather than left to each plugin that asks.
- `topicData(topic)` reads what a topic you declared carries right now.
- `topicAction(action)` asks the host to perform one of the actions that topic defines.
- `tabActivity(tailLines?)` returns every tab the host has open, each as a `TabActivityEntry`: label, title when it has one, view kind, dock side, pane, busy, unread, whether it is holding a prompt or question, when it was last active, its working directory, its remote host when it has one, its last command line, and its transcript length. A finite positive `tailLines` is rounded down to whole entries; a value that rounds below one, zero, a negative number, NaN, or infinity attaches no transcript tail. Omit it and no entry carries any, so a plugin that only lists tabs reads no other tab's output at all. This is a pull where `topicData` on the `tabs` topic is a push: read it on your own schedule, and ask for the tails only when you are going to summarize them. Unlike a topic it is host-wide rather than one subsystem's slice, because the question it answers is "what is the application doing", which no single tab speaks for.
- `configuredViewer()` reads the viewer configured for this plugin id.
- `openExternally(path, application?)` asks the OS to open a file.
- `readSettings()` reads your plugin's own remembered settings from the `pluginSettings` map in `.janissary/config.json`, keyed by your plugin id, or `{}` when you have saved none. Treat every field as untrusted: the user can edit the file by hand, so check each value's type and fall back to a default rather than assuming the shape you last wrote.
- `isRecordingLive(absPath)` answers whether a tab the user can see is recording that exact file right now. A plugin reaches no tab list of its own, so this is the only way to tell a file that is still being written from one that is finished — which the file itself usually cannot: a recording ends when its tab closes just as surely as when its process exits, and only the tab that is still there knows. The asciicast plugin uses it to decide whether a recording it is about to play is a live session.
- `saveSettings(settings)` replaces your plugin's own entry in that map and answers whether the write succeeded. The file is replaced atomically and every other plugin's entry is left alone. A value that is not a plain JSON object is a bug in your plugin and disables it. The search tab uses the pair to remember its three toggles across restarts.
- `originTab(label?)` reports the tab a plugin command was invoked from: its label, working directory, project root, and workspace clone when it has one. A command handler is handed the argument and its capabilities and nothing else, so this is the only way one learns what the user was standing in when they asked for it. The host already resolves that tab for `note` and `openOrFocusTab`; this makes the same resolution readable rather than new. Pass a label to ask about another open tab instead — resolved by label or display alias, ignoring case, exactly as every command that addresses a tab by typed name resolves one — and a name no open tab holds answers `null`. A remote tab carries `remote: true` and reports its remote workspace directory and offline mode in `workspace`; `cwd` is that tab's remote working directory. For a remote tab that `workspace` is the directory on that host, not on this one. `view` is the tab's body kind and `plugin` the id of the plugin behind it when it is one, so a route written for a shell or a harness tab can tell one from a navigator's. `provisioning` is set, and only then, when the workspace that directory names has not landed: a local clone still running, or a remote tab whose far side has not answered. `workspace` also carries `label` (the workspace label, such as `claude-2`) and `display` (`$workspace/<label>`); for a remote workspace, `ride` is the label of an open tab riding its channel and `host` that tab's remote host. A remote tab whose far side has not answered has no `workspace`, but carries `workspaceLabel` beside `provisioning` so a caller can name it. Shell and harness tabs, and any tab carrying a local clone, answer their clone; a remote shell or harness tab answers its channel's workspace and rides itself. A plugin tab riding a channel (a joined search or diff tab) answers the channel's workspace while it lives, and `workspace.gone: true` once its session has ended or its channel entry has been released (then `dir` is `''` and `label` is the tab's own label); `gone` never comes with `provisioning`. An agent monitor answers its run's workspace, which outlives the run while the monitor is bound to it: a local clone answers the clone while the workspace manager still tracks it and `gone` once it does not, a local run outside the workspaces directory answers no workspace, and a remote run rides an open tab whose channel is on the run's host and directory, answering `gone` with the run's directory and `host` when no tab rides it (a released lease or a run-only connection); a monitor whose run is unknown answers `gone` with its own label. An editor tab answers by its file: a local file inside a clone follows the same clone rule, a cached remote file rides the tab that materialized it while that tab's channel lives, is `gone` (labelled by that channel's workspace or its root) once the channel is gone, and is `gone` with the editor's own label when the cached copy is orphaned. A file navigator rooted locally follows the clone rule on its unabbreviated root; a remote navigator rides its own channel, is provisioning while that channel has no directory, and is `gone` with its own label once the channel ends. Every other tab, and an editor file or navigator root outside every clone, answers no workspace.
- `readWorkspaceChangeSet(fullFiles)` reads the change set of the remote workspace the answering tab rides — the working tree's changes against `HEAD`, with the named files expanded to their whole contents — and answers it exactly as the far side sent it. Check it with your own guard before you use it: it crossed a channel, so it is a value from another process rather than one you produced. Answers `null` when the answering tab rides no remote workspace, which is a question about a directory that is not on another machine.
- `materializeRemoteFile(relPath)` reads one file of that remote workspace and answers the local path it has been materialized to, through the same cache a remote file navigator's row opens through. Open that path with `openInEditor` or your own dispatcher line, and a save from the editor writes back to the workspace for as long as your tab holds the channel. Answers `null` when the answering tab rides no remote workspace or the file could not be read.
- `remoteWorkspaceFileList(instanceKey)` lists the files of the remote workspace your own open tab rides, named by its instance key rather than by the tab a call came from, so a scan you started from a command keeps reaching the same workspace. Answers `{ root, paths }`: `root` is the workspace directory on the far side, and `paths` are forward-slash paths relative to it, gitignore-aware, the same list a remote file navigator's search uses. Answers `null` when no such tab is open, it rides no remote workspace, or its channel is not ready; a failed listing rejects.
- `readRemoteWorkspaceFile(instanceKey, relPath, maxBytes)` reads one file of that same workspace as UTF-8 text. It checks the file's size first and answers `null` for a file larger than `maxBytes`, a file that is missing or could not be read, or a tab riding no remote workspace.
- `remoteWorkspaceSearch(instanceKey, request)` searches the remote workspace on its host and returns only matching rows, using the same query modes and file filters as the search tab. It answers `null` when the plugin tab no longer rides an available remote workspace; a failed operation rejects.
- `joinRemoteWorkspace(instanceKey, sourceLabel)` joins the plugin's own open tab to the remote channel the tab named `sourceLabel` rides, in place: the tab keeps its label and strip position and holds the session like a remote diff tab until it releases the channel or closes. It answers `false` and changes nothing when either tab is missing, the source rides no ready channel or is reconnecting, or the own tab already rides one, so a caller releases before joining another.
- `releaseRemoteWorkspace(instanceKey)` lets the plugin's own open tab go of the channel it rides, so the session ends once nothing else holds it. A tab riding nothing, or an instance key with no open tab, is left alone.
- `dispatchLineWithOutput(line)` offers one line to the application's own command dispatcher and answers `{ dispatched, output, coreResponse?, result? }`: whether it ran, the text it added to the tab's transcript, whether it is a core response, and any structured result the command returned, so a terminal-backed plugin can display the reply in its own terminal. It uses the tab the line was answered from — the plugin tab itself when a client dispatched it, and the tab the plugin was invoked from when a command or selection action did. A line that resolves to nothing answers `dispatched: false` and is yours to handle. Deliberately one call rather than a resolve-then-decide pair: the command table is consulted once, in the one place that owns it, and is never copied into a plugin where a newly added command would be invisible. A line resolving to the reserved `shell` route answers `dispatched: false` too — that route is not a command. The output is every entry the command appended to that tab while it ran, joined by newlines — the same capture a messaged command's reply comes from. The wait does not count against your handler's deadline, and it ends after 30 seconds with whatever was said by then.
- `completeLine(line, cursor)` returns the completion the application's own command bar would show, in the same shape, so a plugin whose tab has a command line is not maintaining a second completion source.
- `completeLineAsync(line, cursor)` resolves to the same completion, except that in a remote tab the filesystem paths are listed in that tab's remote workspace instead of on this machine. A directory the remote side cannot list offers no paths. A local tab gets exactly `completeLine`'s answer. The wait for the remote listing does not count against your handler's deadline.
- `terminalRunning(ptyId)` answers whether a terminal you spawned is still running. A client that reconnects learns nothing about what happened while it was away — the exit event was broadcast to nobody — and a plugin tab is in-memory only, so the tab is still there holding the payload of a shell that finished minutes ago. This is how a tab learns that and closes rather than waiting for input that can never arrive.
- `queueLine(line)` adds a line to the back of the answering tab's core command queue. Request it together with `nextQueuedLine` to opt in. A terminal and command bar are optional; queue storage and delivery work without either.
- `nextQueuedLine()` removes and returns the front of the answering tab's command queue, or `null` when it is empty. The plugin decides when to drain, since only it knows when its process is ready for the next line.
- `nextQueuedCommand()` removes the front queue row and returns `{ line, receipt }`, or `null` when empty. The receipt is host-minted, opaque, and bound to this plugin, tab incarnation, and exact row; it cannot be used by another tab or plugin.
- `dispatchQueuedCommand(receipt, options?)` dispatches the host-stored row through ordinary application-or-shell routing, or discards it with `{ discard: true }`. A receipt is consumed before dispatch, so failure or replay cannot run it twice. At most 256 receipts may be outstanding per tab; reaching that limit rejects the dequeue without removing another row. Receipt misuse is a request rejection and does not disable the plugin. The legacy string queue methods remain unchanged and remove provenance when they dequeue a row.
- `startAcp(request?)` begins or reuses the answering tab's core ACP connection and returns `{ model }` or `{ error }`. No terminal is required. Pass `{ withoutTools: true }` for a session with no tool table at all: the primer tells the model it has no tools, no reply line is read as a command, and an emitted command has nothing that runs it. The request is recorded against the tab, so it holds for every prompt on that session and is forgotten only when the tab closes. Ask for it when your reply is only ever read — the launcher's summarizer does, so a summary prompt cannot reach a browser, a question, or the database.
- `promptAcp(prompt)` runs a prompt through the core ACP tool loop and resolves with the final answer. Core owns streaming, tool execution, busy state, records, and settlement. Provider latency does not count against the plugin handler deadline.
- `promptAcpResult(prompt)` runs the same prompt and resolves with an `AcpPromptResult` instead of a string: `{ answered: true, reply, session }`, or `{ answered: false, error }`. A refusal — a session that closed, a prompt already running, a model the catalog no longer lists — resolves with a line of prose, so a caller handed one string cannot tell an answer from a refusal without guessing at its text. Ask for the result when what you do next depends on the reply being a reply: the launcher's summarizer uses it so a refused prompt leaves its cursors alone and is retried. `session` names the session that answered and changes whenever the tab's session is replaced, which is how a caller that primed one session learns to prime its successor. Either variant may also carry an optional `recordId`, the id of the connection record that holds the prompt's final block: the answering model's record, or the last model's when every model failed. A prompt that reached no record, such as a refusal, carries none.
- `resetAcp()` closes that tab's core ACP connection and returns whether a session existed. In-flight calls settle and obsolete callbacks are ignored.
- `recordCwd(cwd)` records the answering tab's working directory — the directory `originTab` reports and the host's own actions on that tab start from. A plugin whose process changes directory on its own calls it, so a shell opened from that tab, its file navigator, and its completion all follow.
- `recordGlobalHistory(line)` adds a line submitted in the answering tab's own command line to the application's global command history, the one ghost text completes from in every tab, attributed to that tab. It does nothing for a tab that is not the plugin's own, or for a blank line.
- `rejectRequest(reason)` answers one bad request without disabling the plugin.
- `terminateAgentRun()` terminates only the local run bound to the answering monitor tab. The server resolves its identity from that tab's private binding; no client-selected run id is accepted.
- `reportFailure(reason)` exits through the guarded failure boundary and disables the plugin.

Your declaration decides which of them you actually get. A name it omits is still present on the capability object — the type is the whole contract — but calling it throws `used capability "<name>" without declaring it`, which crosses the failure boundary and disables the plugin. Declaring a capability you never call is harmless; calling one you never declared is a bug in your manifest, caught the first time that line runs. Keep the list to what you use.

## Agent monitoring

The bundled `agent-monitor` plugin is opened only for `agent in a tab ...`. Its lazy client entry renders the launch command, model and effort, current status, reported ACP activity, and final response. It has no terminal, command bar, or prompt input. `Terminate` calls the server capability for the run already bound to that monitor tab. Closing or disabling the monitor detaches it and leaves the run running. Activity updates carry a monotonically increasing revision and target only that monitor tab; a reconnect receives the current projection in its state snapshot.

The monitor requests only `terminateAgentRun` and `rejectRequest`. Its server projection is scoped to one run, and neither the plugin payload nor an intent can select another run.

## Using the core command queue

Request both `queueLine` and `nextQueuedLine` in your declaration to give your tabs a queue. This is independent of `spawnTerminal` and `hostsCommandBar`. The host publishes `hasCommandQueue` and the tab's queued rows; `queue <tab> <command>` accepts any opted-in tab. Shell and harness tabs have no queue.

Import `useCommandQueue` from `../api` in your client body. Supply transport adapters to your intents and a runner that returns `true` when it starts work requiring an idle signal, or `false` when the drain may continue immediately. For example:

```tsx
const { queue, submit } = useCommandQueue(
  transport, runLine, initiallyBusy, recordQueuedLine, appBar.queuedLines,
);
```

The transport implements `enqueue(line): Promise<void>` and `dequeue(): Promise<string | null>` by forwarding to the host's queue capabilities through your intents. Feed your work status into `queue.setBusy(running)` and send new submissions through `submit`. Core owns ordering, draining, wakeups when broadcast rows change, and mount/disposal behavior. You own routing and completion signals. For a framework-free consumer, import `CommandQueue` from the same API and pair `attach()` with `dispose()` yourself.

The core queue popup opens when the source has both a queue and `hostsCommandBar`. Its rows and editing callbacks arrive through `useAppCommandBar`, already scoped to that tab. A plugin with a queue but no command bar uses its own input and presentation without receiving the popup.

## Using core ACP

Request `startAcp`, `promptAcp`, and `resetAcp` in your manifest. They act only on your own answering tab; invoking a plugin command from a shell tab does not grant access to that shell’s ACP connection. A terminal is not required. Start lazily through an intent on the opened tab, or call `promptAcp(prompt)` and let core start its connection. If the tab the capability is bound to is unavailable or disabled, the request is rejected with `ACP tab is unavailable.`

Core keeps one connection per tab, selects the existing OpenCode model, runs the database/browser/question tool loop, streams live activity into the session's connection record, and handles reset, failure, and disposal. `promptAcp` resolves with the answer, and provider/tool latency is exempt from your handler budget. Supply no raw managers, process handles, sockets, or ACP implementation in a plugin.

Read `startAcp`'s `session` and compare it between flushes: a tab's session is replaced whenever the old one dies, and the successor arrives with nothing you primed into the previous one. When it has changed, send your priming again before you ask for anything. Use `promptAcpResult` for prompts whose reply you act on, so a refusal is a failure you can see rather than a line of prose you have to pattern-match.

A session your plugin only reads from — one whose prompt carries content you did not write — should be started `startAcp({ withoutTools: true })`. Core then builds no tool table for it, so a reply that emits a command cannot run one and is answered as prose. The request is per tab, not per prompt, and ordinary `acp` lines typed into the same tab are held to it too.

Do not render a response panel: API v3 removed `useAcpResponse` and the panel it returned. Live prompt activity, thought and tool entries, and the final answer are available in the session's connection tab, which the host owns. A prompt's settled result reaches your own tab through `promptAcp`, `promptAcpResult`, or the client's `onBackgroundReply` subscription. `onBackgroundReply` delivers only this tab's completed replies, with an optional `line` holding the exact command an ACP reply settles under and an optional `record` holding the `id` of the connection record that holds the prompt's final block and the `name` of its connection tab. Pass that `id` as a row's `recordId` to `openConnection` to open the tab. A refusal, a reset confirmation, and a monitor reply carry no `record`. The optional `onPendingAcpReplyName` subscription separately reports current connection-tab names for this tab's pending shell ACP prompts, allowing a running marker to update while the prompt is active. Application commands marked as core responses return `coreResponse: true`, which suppresses an immediate duplicate reply from the command dispatcher; it does not render a removed panel. Pending questions on a selected, active docked plugin tab are host-rendered independently of any response or plugin hook.

## Updating a tab you already opened

A tab's payload is produced once, by the factory `openOrFocusTab` runs. `updateTab` is how it changes afterwards: name the instance key the tab was opened with, and return the new payload — and a title, when the name in the tab strip should change with it.

```ts
capabilities.updateTab(file, (resources) => ({ title: basename(file), payload: { …next } }));
```

The tab keeps everything else: its label, position, group, focus, instance key, schema version, and the files it already serves. A factory that returns no title leaves the current title alone, so a plugin with nothing to say about naming never overwrites a name the user chose; a factory that returns one replaces whatever is there, including that rename.

An instance key you have no open tab for is a no-op, so you never have to track which of your tabs the user has since closed. The result is validated exactly as a created payload is — your own `isPayload` guard, JSON compatibility, and a nonempty title when one is supplied — and failing that check disables the plugin, because a payload your own contract rejects means the plugin is broken.

The factory receives the same `TabPluginResources` the `openOrFocusTab` one does, so an update may begin serving a file the tab did not hold before — the audio plugin's playlist gaining a track. Every reference it registers is recorded against the tab being updated, so closing that tab releases what an update served exactly as it releases what the open served.

You can change the instance key, but only when the key *is* what the tab shows and that has moved — an embedded page navigating to another address. Return the new key alongside the payload:

```ts
capabilities.updateTab(current.url, () => ({
  instanceKey: next.url, title: next.domain, payload: next,
}));
```

A key another of your open tabs already holds is refused, because two tabs answering to one key would make every capability that addresses one ambiguous; the payload and title still apply. If your tab's identity does not move — a file, a singleton list — leave the field alone and the key stays as it was.

## Docking into a sidebar

Your tab can be docked into either sidebar, by the `setDock` RPC behind the dock control the host renders for it. You write no code for this: the host owns the sidebar frame exactly as it owns the centre one, and your component renders the same either way. Three consequences are worth knowing:

- a docked tab leaves the tab strip, so it has no position, group, or focus there;
- every docked plugin tab stays mounted while another entry in the same sidebar is showing, and `active` becomes "am I the selected entry in this sidebar"; and
- a side displaces an existing occupant only when the same plugin owns it, so tabs from different plugins share a sidebar the way the file navigator and the notifications feed already do.

## Being told when host state changes

`updateTab` covers what you already know. When the thing your view shows belongs to the host and moves on its own, declare a notification topic instead and the host will tell you:

```ts
notifications: ['schedules'],
```

A declaration naming a topic must supply a `notify` handler, or the plugin is disabled the moment it activates. The handler receives the topic, the current data for it, and the instance keys of your own open tabs, and acts by calling `updateTab`:

```ts
notify: (event, capabilities) => {
  for (const key of event.tabs) capabilities.updateTab(key, () => ({ payload: { rows: event.data } }));
},
```

v3 defines nine topics: `schedules` (the aggregated scheduled-command rows), `conversations` (the conversation list, windows, and model pairs), `sessions` (the remote-session rows), `databases` (which SQLite databases exist, and the recent answers to the requests a plugin has issued against them), `tabs` (every tab the host has open, in strip order, as `TabActivityEntry` rows), `runscripts` (the project's runscripts as rows of name, system schedule count, and open flag, for the scripts tab), `connections` (live connections plus persisted ACP and agent records), `models` (visible model groups plus the `refreshing` flag), and `commands` (the command inventory with saved and effective availability plus the settings source and path). A topic is always a named signal rather than the raw state broadcast.

The `connections` slice is one flat, host-ordered list of live connections plus retained ACP and agent records. A tracked core ACP session appears once, as its record row, not again as a live catalog row. A record's prompt window is included only after a connection tab asks to load it. Changes from `connections:changed` and `state:dirty` coalesce into one latest-state delivery per shared 100 ms window. Rows are grouped by host, `Local` first and then other hosts alphabetically ignoring case. Within a host, open rows come before closed records, and each of those is ordered by descending activity: a live row uses its owning tab's activity, a SQLite row uses its most recently active attributed tab, and a record uses its update time.

The `models` slice is the visible catalog grouped by provider and its `refreshing` flag. Its actions are `reload` (re-read the catalog), `refresh` (start provider refresh and report the outcome through the topic and notification feed), and `delete` (disable and hide a visible enabled model). Delete is queued and returns a promise that resolves to a refusal string when the model is stale, hidden, or disabled; await it before calling `rejectRequest`. The manager reports write failures through `models-refresh` rather than treating them as a refusal.

The `commands` slice is the command settings source (`home`, `project`, or `default`), the file path, an optional problem, and one row per application command with its saved `enabled` and `agentAccess`, effective `effectiveEnabled` and `effectiveAgentAccess`, `parent`, and `nativeTool`. Its actions are `refresh` (re-read the effective file synchronously; it returns `undefined`) and `set` (change one toggle on one command). `set` names any command name, alias, or fixed form, one of `enabled` or `agentAccess`, and a boolean value. It always returns a promise: it resolves to `undefined` on success and to the refusal string when the command is unknown, the settings file is unusable, the write fails, or `agentAccess` is requested for a command that is not a native ACP command (`Not a native ACP command: <canonical>.`). Await it before calling `rejectRequest`. Reading the topic returns the snapshot the host already holds rather than re-reading the file, and a view opens by reading that snapshot.

`tabs` is the one topic whose data is the application's whole tab set, and its source coalesces raw state changes into one delivery with the latest rows per 100 ms window. A plugin that subscribes to it is subscribing to per-mutation traffic, so two things hold. Its rows carry last activity minute-rounded, because a tab's activity is its own transcript and a second-resolution stamp would make every transcript append a new row. And the handler is expected to drop a republish whose rows have not moved — keeping the last rows it wrote and comparing — which is what turns a per-mutation signal into a per-change broadcast rather than a per-mutation one. The launcher tab is the working example.

A notification tells you a topic changed, which leaves two gaps a view has to fill on its own. `topicData(topic)` closes the first: it reads what the topic carries right now, which is what you need when you are building a tab for the first time and no notification has fired yet. `topicAction(action)` closes the second: it is how you act on what you are showing. Existing actions return `undefined` when successful or without a current target and may return an immediate domain error. `models/delete` and `commands/set` return promises that resolve to their refusal string, if any; await them before calling `rejectRequest`. Each topic names its own actions — `schedules` defines `cancel` (drop one row), `clear` (drop them all), and `focusOwner` (focus the tab a row belongs to, refused for a tab that owns no row), and `tabs` defines `focus` (focus one of the host's open tabs by label, refused for a label with no open tab):

```ts
capabilities.topicAction({ topic: 'schedules', action: 'cancel', tab, id });
```

`runscripts` defines `execute`, `delete`, `clone`, `open`, `create`, and `ensureDirectory`, returns nothing, and sends each failure to the notifications feed. `connections` defines eleven actions: `load` and `loadOlder` request record windows, `list` returns legacy text synchronously, `open` and `close` act on a live row after checking its current row and owner, `closeCommand` preserves the command line's missing-target notifications, `cancel`, `closeSession`, `terminate`, and `delete` are fire-and-forget lifecycle requests whose later status is authoritative, and `focus` activates a record's owning tab, returning `The owning tab is no longer open.` when the record row carries no focus target. Stale targets are no-ops. All are scoped to topics your manifest declared. Reaching for one it did not name throws `used topic "<name>" without declaring it` and disables the plugin, exactly as an undeclared capability does — a plugin may act only on state the host already agreed to show it.

`models` defines `reload`, `refresh`, and `delete`. Reload returns synchronously; refresh is fire-and-forget and its outcome arrives through a later notification; delete awaits the manager's queued write and resolves to the refusal for a stale, hidden, or disabled model. Existing topic action return types remain unchanged.

The schedules topic tags project-owned rows with `owner: 'system'` and their immutable key; tab rows omit that owner or use `owner: 'tab'`. A system cancel or focus action carries both `tab: 'system'` and that key. The host checks the key against the current aggregate and project owner. A tab action remains `{ tab, id }`, including a tab timer targeted `in system`. System focus calls the managed-shell `ensure()` path and focuses the returned tab, which also handles first creation and recovery. Clear saves the system owner's empty snapshot before changing tab schedules. On save failure, the action returns the exact system schedule error and the schedules intent rejects the request; all other topic actions remain fire-and-forget with `undefined` results.

A topic whose action needs a round trip carries a **request id**, and the answer comes back on the next notification carrying the same one. `databases` is the example: it has no request result, so a plugin mints an id, records in its tab payload that it is waiting for that id, and folds the matching answer in when it arrives. Keep the id and the follow-up together in the payload — `pending: { id, followUp }` — so "what do I do once this lands" is part of the request rather than a guess made during the notification. Mint it with `randomUUID()` rather than a counter: the host echoes the id rather than issuing it, so two plugins on one topic cannot collide on `q1`. If an answer never arrives — evicted, or the delivery predates the request — re-issue rather than leave the tab waiting on a request nobody will answer.

The delivery rules are narrow on purpose:

- a notification never activates a plugin, and never reaches one with no open tab, so a plugin nobody has used costs nothing;
- handlers run guarded with a 1000 ms budget, tighter than the 5000 ms a user-initiated call gets, and fan out concurrently with no ordering guarantee between plugins;
- the return value is ignored: a notification reports that something happened and cannot influence any host outcome;
- `note` writes nowhere during one, since background work has no originating transcript; and
- a throw or a timeout disables that plugin alone, exactly as any other guarded call does.

## Contributing a command

A declaration that claims `command` must supply a `command` handler. It receives everything after the first token, so `video ~/clips/*.mp4` arrives as `~/clips/*.mp4`. A command that opens files should hand the whole argument to `openClaimedFiles` rather than parse it:

```ts
command: (argument, capabilities) => {
  if (!argument) return capabilities.rejectRequest('Usage: video <path>');
  capabilities.openClaimedFiles(argument);
},
```

That makes the command a second route into your own opener rather than a second behavior. Relative-path resolution, `~` expansion, wildcards, sorted processing, the ten-file limit, and missing-file errors are all the host's and stay identical to `open`. A file that resolves to somebody else's opener is refused, so `video notes.txt` reports a non-video file instead of opening the text editor. The refusal covers web targets too, which `open` resolves before it ever consults the opener registry: `video https://example.com` and `video page notes.txt` are both refused rather than opening a browser tab.

## Being played by `play`

A `command` claim covers a command you own the name of. It cannot cover `play`, which is a built-in, so a plugin cannot own that name for itself. A `playable` claim covers the case instead:

```ts
playable: true,
```

`play <file>` resolves its target the way `open` does, reads the extension, and asks the same opener registry which plugin owns it — handing your `opener.inline` the resolved path through the same guarded, budgeted, failure-isolated path the `open` pipeline uses. Nothing about path resolution, activation, or the deadline is restated in the command, and there is no handler to supply: the opener `play` needs is the one you already have.

It is a flag over the extensions you already claim rather than a list of its own, so the playable types cannot drift from the claimed ones, and it is the only way the host knows which claimed types are something to play. The asciicast plugin is the worked example: `.cast` reaches its tab through both `play <file>` and the plain `open <file>.cast`, with no second claim and no second code path. A plugin that claims an extension without the flag — an image viewer, say — is never a `play` target, so a file nothing plays is refused by name instead of opening whichever viewer can read it.

## Rejecting versus failing

`rejectRequest` and `reportFailure` look similar and are not interchangeable:

| | `rejectRequest(reason)` | `reportFailure(reason)` |
| --- | --- | --- |
| Means | this request was wrong | this plugin is broken |
| Plugin afterwards | still active | disabled until restart |
| Its tabs | untouched | all closed, resources released |
| Reason reaches | transcript, or the RPC caller | transcript and notifications, as the standard disabled message |

Everything a caller could get wrong — a malformed intent payload, an unknown intent name, a missing command argument — is a rejection. Reserve `reportFailure` for state only your own code controls. The video plugin rejects a bad `capture-frame` payload but reports a failure on an invalid tab payload, because the tab payload is the host's own record rather than client input.

Use `openOrFocusTab` like this:

```ts
capabilities.openOrFocusTab(file, (resources) => ({
  title: path.basename(file),
  payload: {
    name: path.basename(file),
    resource: resources.registerFile(file),
  },
}));
```

The host checks `instanceKey` before calling the factory. Register served files only inside it. The host validates a nonempty title, JSON-compatible guarded payload, and owns all returned references until the tab closes.

## Client entry and capabilities

The entry default-exports a component and named-exports the shared guard:

```tsx
export { ExampleTab as default } from './ExampleTab';
export { isExamplePayload as isPayload } from '@shared/plugins/example/shared';
```

Write the shared guard as a type predicate — `(value: unknown): value is ExamplePayload` — because the registry infers your payload type from it. Your component then declares `payload: ExamplePayload` and receives it already validated, rather than taking `unknown` and asserting its way back to a type the guard had already proven.

The component receives `payload` only after the registry wrapper has validated it, plus these client capabilities:

- **Tab context and placement:** `active` reports whether this tab is visible in its pane or selected in its sidebar; every plugin tab stays mounted while hidden, so global listeners gate on this value rather than reading the DOM. `claimedChords` lists accepted declaration claims, `dock` gives the sidebar or `null` for the centre strip, `dotColor` gives the host-selected tab color, `label` gives the tab's stable label, `remote` and `remoteSession` describe a remote tab when present, and `splitAction` carries a host-rendered control or `null`. Optional `tabState` is a small in-memory `get`/`set`/`delete` accessor scoped to this open tab; it survives placement remounts and is cleared when the tab closes. When available, `subscribe(listener)` reports a value being set or an existing value deleted; its listener ends when the tab closes or the subscriber unsubscribes.
- **Host communication and shared helpers:** `intent<Result>(name, payload)` sends a request bound to this tab; `resourceUrl(reference)` creates an authenticated `/open/` URL; `copyText(text)` writes through the application's shared clipboard helper; `openLink(href)` follows the application's transcript-link behavior; and `reportFailure(reason)` reports an unrecoverable client-contract failure. Only the first failure report per plugin is sent.
- **Tab actions and lifecycle:** `close()` closes this tab. A verified terminal exit may call `close({ terminalExited: ptyId })`, which the server revalidates; an ordinary `close()` remains a user close. `registerDirtyHandle(handle | null)` registers unsaved work, and `null` explicitly drops that registration even while the tab remains open. A placement change can unmount the view without closing its tab, so keep the registration when work should survive that move; the host removes it when the tab closes. `openAcpTranscript()`, `openFileNavigator()`, `openDiffHere()`, and `openScheduleLaunch()` provide host actions for this tab. `openConnection(row)` opens or focuses the connection tab behind a row that carries a durable record id or this tab's own tab-scoped ACP reference; the host binds the request to this tab's label, refuses monitor and editor scopes, and exposes no raw client or general RPC method. `onBackgroundReply(receive)` subscribes to this tab's completed background replies; optional `onPendingAcpReplyName(receive)` separately reports current names for its pending shell ACP prompts. `recording` and `transcript` are paths when present, paired with `openRecording()` and `openTranscript()` to open them.
- **Terminal integration:** optional `attachTerminal(ptyId, onData)` attaches only to a terminal this tab owns and flushes buffered output before it returns. Its handle provides `write`, `resize`, `onExit(handler)`, and `detach`; detach it on teardown. `reportTerminalColors(id, colors)` reports the terminal's resolved colors.

API v3 removed the client `launchShellHere()` compatibility capability. A plugin opens a sibling through its own `sibling` intent instead, as the shell plugin does. The member no longer exists, so a plugin that calls it is using an undeclared API surface rather than a deprecated one.

It never receives `JanusClient` or imports host UI internals. The host owns the `.tab-body`, focus border, visibility, split placement, loading fallback, and error boundary. Every plugin tab remains mounted while hidden.

## Intents and validation

`pluginIntent` sends `{ tab, intent, payload }`. The host looks up plugin identity and authoritative tab payload from the server's open-tab record, then calls the activated plugin. The request needs no schema field because the record already owns the versioned payload. Validate the intent payload and tab payload in the plugin before using either.

Return a JSON-compatible value. An intent result travels back to a waiting client, so unlike an opener or a command it may not simply fall off the end of the handler: `undefined` is not JSON, and the host treats it as a produced-invalid-result failure that disables the plugin. Return `null` when the intent has nothing to report — this is what the video plugin's `open-external` does.

`pluginFailed` sends `{ tab, reason }`. It is for load, schema, validation, timeout, and render failures that make the plugin unusable—not ordinary domain outcomes a component can render, such as an unsupported video codec.

Both generic RPC shapes are validated before host dispatch. Served files remain behind the session token, Host/Origin checks, and explicit allow-list.

## Lifecycle and diagnostics

The budgets are 1000 ms for server activation, 5000 ms per server opener, command, or intent, and 5000 ms total for a client chunk plus first mount. The handler budget covers your code only — files opened through `openClaimedFiles` run after the guarded call returns. Concurrent first server requests share one activation promise. `plugins` reports `declared`, `active` with activation milliseconds, or `disabled` with a reason, without activating anything.

An incompatible contract, a refused contribution claim, load or activation failure, invalid produced payload, guarded-call failure, client load/schema/validation/timeout failure, or render exception disables only that plugin until restart. The host reports `Tab plugin "<id>" disabled: <reason>.`, closes all of its tabs, releases their served files, and disposes it once. Other plugins and core continue.

## Reaching a plugin from a keyboard chord

A plugin whose command opens a singleton tab can be given a global chord. The chord belongs to the **host**, not the plugin: the client key handler issues the same command the user would type, so the plugin gains no new route and no way to be reached that its own declaration does not already describe. The search tab works this way — Cmd+Shift+F runs `search`, which opens or focuses the one search tab.

Two rules follow from the chord living in the host. A chord must not shadow an existing one, and where two chords share a key the more specific is matched first: the transcript search's Cmd+F tests only the key, so a plugin wanting Cmd+Shift+F has to be matched ahead of it or it will never fire. Pin both halves in a test — that the new chord does what it should, and that the old one still does.

## Testing a plugin

Add server tests for declaration claims, playable/external routes, payload validation, deduplication before factory work, command routing, intent round trips, rejection leaving the plugin active, failure, cleanup, and disposal. Add client tests for the entry guard, lazy load, rendering, actions/intents, persistent mounting, and contained failure. Run `./scripts/run.mjs check-diff`, then confirm the production web build emits the client entry and its shared contract as a separate chunk — inspect the build source maps rather than trusting the file list, since a stray runtime import in the registry moves modules into the entry without changing how many chunks appear.


The entries below record each version's changes. API v3 is current; the v2 and v1 entries are historical.

## API changelog

### v3

The current host requires API 3.

- Forty-nine server and twenty-nine client capabilities. The contract defines nine host topics; the seventh, `connections`, carries the flat live-connection and retained-record slice, the additive eighth, `models`, carries visible model groups and a refresh state, and the additive ninth, `commands`, carries the command inventory and its settings with a synchronous refresh and an awaited set. The models and commands topics and their awaited refusals do not bump API v3.
- Breaking: removed the client `useAcpResponse` hook, the `TabView.acpResponse` wire projection, and the deprecated `launchShellHere()` client capability, together with the shell's response panel and its Reset ACP control. There is no in-tab ACP response surface.
- Added the optional client `openConnection(row)` capability and an optional `line` on background replies. `openConnection` opens or focuses the connection tab behind a popup row carrying a durable record id or the calling tab's own tab-scoped ACP reference; the host binds it to the plugin tab's label, keeps monitor and editor rows snapshot-only, and exposes neither the client nor a general RPC method. Replies gain an optional `line` carrying the exact `acp <prompt>` command an ACP reply settles under; replies without one keep the monitor line.
- Added optional client `tabState`, a small in-memory accessor scoped to one open tab. Plugins can use it for view state that must survive a placement remount; the host clears its values and releases its subscribers when the tab closes. Its optional change subscription is additive, so API v3 remains current.
- Added optional client `onPendingAcpReplyName(receive)` and a separate `TabView.pendingAcpReplyNames` projection for current names of pending shell ACP prompts. This lets a running marker follow a fallback-created connection record while preserving `onBackgroundReply` as a completed-replies-only subscription. Both additions are optional and additive, so API v3 remains current.
- Added an optional `record` on background replies and an optional `recordId` on either variant of the `promptAcpResult` result. Both name the connection record that holds a prompt's final block, and `record` also carries the `name` of that record's connection tab beside its `id`. Both are absent when the prompt reached no record, as a refusal does. They are additive, so the API integer remains v3.
- Migration: use `promptAcp` or `promptAcpResult` for a prompt's result, open a retained session's live connection tab for its activity and final answer, and use `onBackgroundReply` for completed background replies, including the optional exact `line` an ACP reply settles under. `openConnection(row)` opens or focuses that connection tab from a popup row carrying a durable record id or the calling tab's own tab-scoped ACP reference. `openAcpTranscript` remains for a session transcript snapshot. `coreResponse: true` suppresses an immediate duplicate reply; it does not render a panel. Plugins open sibling tabs through their own sibling intent, and a selected active docked plugin tab receives host-rendered questions without any response object.
- API v1 and v2 declarations are refused before loading behavior. Both frozen fixture implementations stay outside production catalogs and loader maps, and the same representative opener, command, intent, rejection, failure, cleanup, and disposal behavior round-trips when declared at v3 in the host test harness. The core `launchShellFor` RPC remains available; only the client `launchShellHere()` compatibility member was removed.
- The `useAcpResponse` line in the v1 changelog records a historical introduction and is not part of the current contract.

### v2

API v2 removes agent-tab launch actions. The shell plugin opens a sibling through its own `sibling` intent, preserving the source tab's workspace and group. The deprecated `launchShellHere()` compatibility capability remained available in API v2 and warned once per client runtime when used. `onBackgroundReply(receive)` subscribes to completed background replies for this tab only; it replays retained replies on attachment and returns an unsubscribe function. Replies carry stable `id` and `output` fields. A renderer deduplicates across repeated snapshots and reconnects by `id`. The optional terminal-exit argument on `close` is additive in API v2. Host-side round-trip coverage at that version declared version 2; the current v3 host does so at version 3.

- Twenty-seven client capabilities. The client `launchShellHere()` compatibility member is deprecated but remains functional in API v2; use the plugin's own sibling intent instead. It warns once per client runtime when used and is scheduled for removal in API v3 after at least two host minor releases.
- Forty-eight server and fourteen client capabilities. `ownTabKeys()` lists the instance keys of a plugin's own open tabs, so a plugin that keeps state per tab can drop the copy for a tab that closed while no notification was coming. It is additive, so the API integer remains v2.
- Forty-seven server and fourteen client capabilities. `remoteWorkspaceSearch(instanceKey, request)` runs a plugin search on the remote host and returns matching rows instead of transferring candidate files. It is additive, so the API integer remains v2.

- The `originTab` record grew additively: `workspace` gained `label`, `display`, `ride`, `host` and `gone`, and the record gained `workspaceLabel`, all resolved by one host module so every plugin gets the same answer. The API integer is unchanged at v2.

- Forty-five server and fourteen client capabilities. `joinRemoteWorkspace(instanceKey, sourceLabel)` joins a plugin's own open tab to another tab's remote channel in place, and `releaseRemoteWorkspace(instanceKey)` lets it go again, so a tab scoped to a remote workspace holds its session only while it needs it. Both are additive, so the API integer is unchanged.
- Forty-six server and fourteen client capabilities. `closeOwnTab(instanceKey)` closes a plugin's own tab from the server, so a tab can close itself even while no browser is connected, which the client's `close()` cannot do. It never quits the app: a close of the last tab keeping it open does nothing. It is additive, so the API integer is unchanged.
- Forty-three server and fourteen client capabilities. `remoteWorkspaceFileList(instanceKey)` lists the files of the remote workspace a plugin's own open tab rides, and `readRemoteWorkspaceFile(instanceKey, relPath, maxBytes)` reads one of them as text after a size check. Both are addressed by instance key, so a scan reaches its own tab's workspace whichever tab started it, and both answer `null` for a tab riding no channel. Both are additive, so the API integer is unchanged.
- Forty-one server and fourteen client capabilities. `projectFileList` takes an optional `root` that lists a directory inside the launch directory, such as a local workspace clone, and answers an empty list for one outside it. `workspaceTracked(dir)` answers whether a local clone is still tracked. Both are additive, so the API integer is unchanged.
- The client `close` callback accepts the optional `{ terminalExited: ptyId }` argument for verified process exits. This additive argument leaves `TAB_PLUGIN_API_VERSION` unchanged; `close()` with no argument remains the normal user-close path.

- The scoped agent monitor adds `terminateAgentRun()` as the thirty-eighth server capability. It terminates only the local run bound to the answering agent-monitor tab; it accepts no run selector and adds no remote-run control. The contract now has thirty-eight server and fourteen client capabilities.
- `nextQueuedCommand()` and `dispatchQueuedCommand()` add receipt-based queue access for host-owned structured rows. Receipts are bounded per tab, scoped to their issuing plugin and tab incarnation, consumed before dispatch, and released on plugin teardown. `dispatchQueuedCommand()` carries system-schedule provenance into command invocation context; ordinary commands and legacy queue access remain without provenance. Both are additive optional capabilities, so the API integer stays v2. The contract now has forty server and fourteen client capabilities.
- `topicAction()` now returns `string | undefined` so a topic can report a synchronous domain error; existing callers may ignore it. Schedules uses the result for keyed cancellation and atomic clear persistence failures, which its intent converts to `rejectRequest`. The schedules plugin payload schema advances to v2 for owner/key identity; the plugin API remains v2 and the frozen v1 fixture is unchanged.
- The `runscripts` host topic and its actions (`execute`, `delete`, `clone`, `open`, `create`, and `ensureDirectory`) serve the bundled scripts tab. The topic is additive and adds no capability, so `TAB_PLUGIN_API_VERSION` stays at 2.

- Removed agent-tab launch actions and conversation launch-agent intents; the shell plugin opens sibling shells through its `sibling` intent and the guarded `openSibling` hook.
- Added tab-scoped onBackgroundReply delivery with stable reply IDs for inline monitor output. Retained replies replay on subscription; shell renderers deduplicate repeated snapshots and reconnects.
- Thirty-seven server and fourteen client capabilities. `terminateAgentRun()` terminates only the local run bound to the answering agent-monitor tab; it accepts no run selector and adds no remote-run control. The `tabs` topic and the `tabActivity` capability were added for a launcher-style view that lists the host's open tabs: `tabActivity` is a pull returning every open tab as a `TabActivityEntry` — label, view kind, dock, pane, busy, unread, needs-input, last activity, cwd, remote host, last command line, transcript length, and an optional capped transcript tail the caller asks for by passing how many entries it wants. The `tabs` topic is its push counterpart, delivering those same rows on the state broadcast; it is the one topic that rides the raw signal, because every display-relevant tab fact ends there and nowhere else, so it pays with minute-rounded last activity and a handler that drops an unchanged republish. `tabs` also defines a `focus` action, refused for a label with no open tab, which is how a plugin client reaches a tab it does not own. `promptAcpResult` answers the same prompt as `promptAcp` with a result rather than a string, and `startAcp` reports the identity of the session it began or reused beside the model, so a plugin can tell a refusal from a reply and can see that the session it primed has been replaced. `readWorkspaceChangeSet` and `materializeRemoteFile` open a remote workspace to a plugin: the first answers the change set of the workspace the answering tab rides, read on the far side and handed back as it arrived, and the second answers the local path one of that workspace's files has been materialized to, through the same cache a remote file navigator's row opens through. Both answer `null` for a tab riding no channel. `originTab` gained an optional label, answering the same record for another open tab, and `launchTab`'s `join` form gained an optional `label` naming the tab whose channel to ride — which is how a command opens a diff tab on a workspace belonging to a tab it was not typed in. The record also carries `view` and `plugin` for the tab it names, and `provisioning` for a workspace that has not landed. All additions are compatible, so the API integer remains v2.
- Removed agent-tab launch actions and conversation launch-agent intents; the shell plugin opens sibling shells through its `sibling` intent and the guarded `openSibling` hook.
- API v1 declarations are refused. The frozen fixture implementation remains unchanged; host tests cover v1 refusal and v2 round trips.
- API v1 declarations are refused. The frozen fixture implementation remains unchanged; host tests cover v1 refusal and v2 round trips.

### v1

- Thirty-two server and fourteen client capabilities. `startAcp`, `promptAcp`, and `resetAcp` add scoped access to the core ACP service. The client API publishes `useAcpResponse` for the host-rendered streaming surface. These additions keep the v1 contract compatible.

- Initial bundled-only tab-view contract.
- Static opener, web-target, command, and notification contributions, with `command` and `notify` handlers on the activation.
- Thirty-seven server and fourteen client capabilities. `harnessLaunchCatalog` was added within v2 for the roles tab, which offers the harness model catalog and the effort levels without reaching the harness subsystem the import boundary closes to it. `projectFileList` and `openInEditor` were added within v1, for the search tab: a plugin that scans the repository reads the same gitignore-aware list Quick Open searches, and one that has to put a user on a specific line opens an editor tab through the ordinary `edit` pipeline rather than growing a second open path. `readSettings` and `saveSettings` followed, so the search tab can remember its toggles in `.janissary/config.json` without a plugin reaching the config itself. `isRecordingLive` and the client-side `copyText` followed for the asciicast tab, which has to tell a live recording from a finished one and has its own terminal to copy out of. `setUnread` lets the shell tab raise a background waiting badge with the same delayed notification as a harness tab, and `setBusy` lets it blink its own tab-strip dot while zsh runs a command without the core reading the shell's payload. `dispatchLineWithOutput` lets the shell display application-command replies locally, and `queueLine` and `nextQueuedLine` let it hold command-bar lines in its own tab's command queue while zsh is busy. `recordCwd` keeps a shell tab's recorded directory on the directory zsh is in, so a shell opened from it starts there, and `recordGlobalHistory` puts a line submitted in a shell tab's command bar into the global history ghost text completes from, as a line submitted in an agent tab is. All are additive optional capabilities, so the API integer is unchanged.
- Versioned generic tab payload plus `pluginIntent` and `pluginFailed` RPCs.
- Two-level failure model: `rejectRequest` answers one bad request, `reportFailure` disables.
- `notifyUser` takes an optional `tab` instance key, attributing the line to one of the plugin's own tabs. Additive, so still v1.
- `spawnTerminal` joins `TabPluginResources` rather than the capability set: a tab's label is allocated only after its payload factory returns, so the window `registerFile` is already scoped to is the only scope in which a terminal has a tab to belong to. The host owns the session from the moment it is spawned — released on tab close, on plugin dispose, and on plugin disable — so a plugin never holds a process handle. It is asked for with the `spawnTerminal` declaration field rather than arriving with every plugin, because starting a process in any directory is the most powerful thing a plugin can ask for and belongs in the manifest a reader reviews. A local terminal's `cwd` must be inside the project root, measured against `launchDir` by the same `isInsideRoot` that `openInEditor` measures a plugin's file path against. A matching `workspace` confines it through Seatbelt exactly as that tab's own shell is confined; without one it runs where the plugin said. When a factory runs with a known remote tab label, a `workspace` naming that tab's remote workspace starts the terminal over its SSH channel instead; remote paths are not retained as local workspace clones. `openOrFocusTab` has no preset label, so it cannot route a remote workspace. `args` default to none, and an optional `env` adds variables to a local terminal's environment. These fields are optional and leave the API integer unchanged.
- `originTab`, `dispatchLineWithOutput` and `completeLine` were added for the shell tab, which has a command line in a tab that is not an agent tab and therefore no route to the dispatcher, the completion RPC, or the tab a command was typed in. `dispatchLineWithOutput` hands back the command's reply as well as whether it ran, so that terminal can display text replies locally. `originTab` later gained an optional `remote: true`, omitted for a local tab, and remote workspace details, so shell commands can join an existing remote session. `completeLineAsync` was added later so a remote shell completes paths from its remote workspace; the shell uses it in place of `completeLine`. All of it is additive and leaves the API integer unchanged.
- `hostState` pushes the tab's own connection and schedule rows into a plugin's payload when they differ from what was last pushed, so a plugin that renders the host's own status windows is not maintaining a second computation of either list or polling for changes. Delivered like a notification: only to a plugin that is active and owns a tab, guarded, concurrent, return value ignored.
- `chords` lets a declaration claim a chord while one of its tabs is the visible one, which is the inverse of the overlay-plugin rule that a core chord always wins. A claimed chord runs the handler the mounted body registers; a claim no body answers falls through to the application unchanged. The handler is passed the id of the chord that fired, so a body claiming several (the shell claims `ctrl+r` for its history and `meta+t` for a sibling shell) answers them through one registration; a handler that ignores the argument behaves as before, so this is additive.
- `hostsCommandBar` lets a declaration say its tabs host the application command bar. The host carries it on the tab's view beside `chords`, and the client's shared pickers, queue popup, and task insertion key on it rather than on the shell plugin's id, so a second plugin with a command bar gets the same behavior by declaring it. A declaration carrying it without `queueLine` and `nextQueuedLine` is refused at activation. An optional field, so still v1.
- `launchTab` lets a plugin open a tab with a fresh workspace clone of its own while the host keeps owning name resolution, leftover cleanup, the clone's lifecycle, and the no-repository fallback, so the the shell command provisions a workspace the way `agent` does. `profileCommand` names the line a profile entry reissues when it should not be the bare `command`. The published client icons gain `syncIcon` for a provisioning flag. All additive, so still v1.
- `launchTab` accepts an optional `remote.address`. A remote launch supplies `connectPtyId` and `host` to its provisioning factory and supplies `host` with the remote workspace path to its ready handler. These optional fields add remote provisioning without changing the v1 API integer.
- `launchTab` accepts `remote: { join: true }` to open a sibling in the invoking tab's ready remote workspace and channel. The start carries its workspace, contained cwd, host, and offline setting; provisioning and unavailable sessions are rejected or reported without a new SSH launch. Additive, so still v1.
- `reattach` lets a plugin rebuild a tab around a resumed remote process. `remote.adopt` is restricted to that callback and binds the recorded PTY id without starting a replacement process. Additive, so still v1.
- A tab `openOrFocusTab` opens from an intent or a selection action on one of the plugin's own tabs is now sourced from that answering tab rather than from the tab that created it, so it takes the answering tab's group and still opens after the creator has closed. No signature changes and no payload changes; only which open tab the new one is placed beside, which a plugin could not observe through the contract, so the API integer is unchanged.
- The host now confines a plugin terminal only when `spawnTerminal`'s `workspace` names the source tab's own clone or the opened tab's own clone, refuses any other directory as a rejection, and runs the terminal unconfined when `workspace` is omitted. That is what this contract always said ("without one it runs where the plugin said"); the host used to force every plugin terminal into its source tab's clone regardless, and now agrees with the documented contract, so the API integer is unchanged.
- `spawnTerminal` takes an optional `zshHooks: { nonce }`, and `createShellMarkerNonce` is published from the plugin API to mint that nonce. With it, the host starts zsh with the shell tab's status hooks installed by zsh's own startup files, every marker signed with the nonce: the host owns those files and their temporary `ZDOTDIR`, creates it with the first such terminal, removes it when it shuts down, and merges the startup environment over the plugin's `env`. A nonce that is not 32 lowercase hex characters is refused as a rejection. The shell tab used to build that `ZDOTDIR` itself through `env`; moving it to the host lets the environment be built on whichever machine runs zsh. Additive, so still v1.
- A plugin terminal can use the known opening tab's remote workspace and channel when its `workspace.dir` matches that workspace. Remote plugin tabs carry their `{ address, host }` target, and `originTab()` reports their remote workspace and cwd. A remote workspace without a known label is refused; remote paths are never stored as local workspace clones. Additive, so still v1.
- `attachTerminal`, `openFileNavigator` and `launchAgentHere` on the client capability object, along with `label` and `claimedChords`, and the published `StatusPanels`, `useStatusWindows`, terminal selection registration and `workspacedIcon`, so a plugin whose tab is a terminal is not maintaining a second copy of any of them.
- `remote` and `remoteSession` on the client capability object, and the published `RemoteChip` and `RemoteSessionButton`, so a plugin tab can show the host and act on its existing remote session with the same controls as a built-in tab. Additive, so still v1.

Additive optional fields, capabilities, and hooks remain v1-compatible. Removals, renames, tighter types, changed payload meaning, or observable ordering changes require a new API integer and are major changes. Introduce a replacement and deprecation window before removal. Keep the v1 fixture until v1 is formally removed; future deprecations and removals belong in this section.
