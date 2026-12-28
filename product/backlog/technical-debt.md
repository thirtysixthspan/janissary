# technical-debt

<!-- Accepts Change Items. Format: ai/guidelines/backlog.md -->

## ready

* Group remote server execution by moving `src/remote/serve-*` into `src/remote/serve/`.
Complexity: 7/10, Risk: 6/10
Move 48 prefixed sources from `src/remote/` into `src/remote/serve/` and drop `serve-` from their names. The files are `serve-acp-frames.ts`, `serve-acp-loop.ts`, `serve-acp-shutdown.ts`, `serve-acp.ts`, `serve-adopt.ts`, `serve-agent-resolution.ts`, `serve-delegation-attach.ts`, `serve-delegation-launch.ts`, `serve-delegation-role-token.ts`, `serve-delegation-role-walk.ts`, `serve-delegation-roles.ts`, `serve-delegation-terminal.ts`, `serve-delegation.ts`, `serve-detach-capture.ts`, `serve-detach-query.ts`, `serve-detach-terminate.ts`, `serve-detach.ts`, `serve-file-navigator.ts`, `serve-harness-env.ts`, `serve-mcp-executor.ts`, `serve-mcp.ts`, `serve-notice.ts`, `serve-pending-questions.ts`, `serve-pending-spawns.ts`, `serve-pipe-process.ts`, `serve-processes-cwd.ts`, `serve-processes-delegating.ts`, `serve-processes-detect.ts`, `serve-processes-dispose.ts`, `serve-processes-reads.ts`, `serve-processes-store.ts`, `serve-processes-types.ts`, `serve-processes-writes.ts`, `serve-processes.ts`, `serve-provision.ts`, `serve-root-lock.ts`, `serve-root-offer.ts`, `serve-root-settle.ts`, `serve-root.ts`, `serve-run-clones.ts`, `serve-shutdown.ts`, `serve-sql-artifacts.ts`, `serve-sql-authorizer.ts`, `serve-sql.ts`, `serve-start.ts`, `serve-store-ready.ts`, `serve-transcript.ts`, `serve-write.ts`. Rename the bare entry `serve.ts` to `index.ts`. Move 23 colocated tests with them, renaming `serve.test.ts` to `index.test.ts`. The tests are `serve-acp-frames.test.ts`, `serve-acp-loop.test.ts`, `serve-acp.test.ts`, `serve-agent-resolution.test.ts`, `serve-delegation-roles.test.ts`, `serve-detach-query.test.ts`, `serve-file-navigator.test.ts`, `serve-mcp.test.ts`, `serve-notice.test.ts`, `serve-processes-browser-lazy.test.ts`, `serve-processes-browser.test.ts`, `serve-processes.test.ts`, `serve-provision.test.ts`, `serve-root-lock.test.ts`, `serve-root-offer.test.ts`, `serve-root-settle.test.ts`, `serve-root.test.ts`, `serve-run-clones.test.ts`, `serve-sql-artifacts.test.ts`, `serve-sql.test.ts`, `serve-start.test.ts`, `serve-transcript.test.ts`, `serve.test.ts`. The target directory does not exist yet. Update imports in about 14 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/remote/serve-*` prefix.
The server handles frame dispatch, process lifetimes, workspace setup, delegation and shutdown on the far side. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A missed startup import could prevent remote sessions from connecting. First decouple `src/remote/serve-start.test.ts` from `../../.nvmrc` and update the generated module URLs in `src/remote/serve.test.ts` for `serve.ts`, `serve-start.ts`, the workspace modules and config. Coordinate `src/remote/serve-file-navigator.ts` and `src/remote/serve-file-navigator.test.ts` with the shared file-operations proposal, which changes the result import and expects the test at its current path.

* Preserve split UTF-8 characters across polls of Claude and Codex transcripts.
Complexity: 2/10, Risk: 2/10
Give each `JsonlTail` in `src/harness/transcript/jsonl-tail.ts` its own Node `StringDecoder` for UTF-8. Feed it only the bytes returned by `readFrom`, and reset it with the offset and pending line when `read` sees a smaller file. Replace the comment that treats split characters as harmless. Extend `src/harness/transcript/jsonl-tail.test.ts` with a record split inside a multibyte character and a truncation with an incomplete character buffered. The existing partial-line, shrink and retry cases cover record boundaries. Keep the polling cases in `src/harness/transcript/claude.test.ts` and `src/harness/transcript/codex.test.ts` for the tails created by `ClaudeTranscriptSource.resolve`, `discoverSubagents` and `CodexTranscriptSource.resolve`.
The reader carries an unfinished JSON line across polls but decodes each byte range independently. A poll inside a character can replace it with replacement characters before the line is complete. The resulting JSON still parses, so a filename or tool argument can reach the transcript with its original spelling lost.
A decoder shared between files or retained after truncation could mix bytes from different records. The size check still misses a replacement file that has already grown to the old offset.


* Skip WebSocket state notifications when an agent run update changes no tab.
Complexity: 2/10, Risk: 2/10
In `web/src/shared/ws/agent-run-merge.ts`, have `mergeAgentRunRevision` return `undefined` when no tab passes the existing label, plugin, payload, run ID and revision checks. Find the eligible tab before copying the array and replace only that entry. This uses the existing no-change result of `mergePartialState` in `web/src/shared/ws/tab-view-merge.ts` and the guard in `JanusClient.publishMerged` in `web/src/shared/ws/ws.ts`. Extend the newer-run and invalid-payload cases in `web/src/shared/ws/ws.test.ts` to count calls to the state listener after stale, duplicate, mismatched and invalid updates. Those cases currently check only the last value. Keep the missing-tab and identity checks in `web/src/shared/ws/tab-view-merge.test.ts`.
The two partial update paths disagree on how to report an ignored event. Even when every tab fails the checks, the run merge creates a fresh array and snapshot, so every subscriber receives an update. That invalidates work keyed on the tab array, including the sidebar entry calculation in `web/src/useSidebarSelection.ts`.
An overly broad early return could leave a monitor showing an older revision. Accepted updates still copy the tab array and notify all state subscribers.


* Serialize WebSocket requests before reserving a reply callback or deadline.
Complexity: 2/10, Risk: 2/10
In `web/src/shared/ws/rpc-exchange.ts`, build the JSON payload in `RpcExchange.request` after the open-socket check and before inserting the pending entry or starting its timer. Pass the serialized string to `dispatch` after registration so a synchronous reply can still settle the request. Keep the existing promise rejection for serialization errors. Add a circular plugin payload case to `web/src/shared/ws/ws.test.ts` through `JanusClient.request` in `web/src/shared/ws/ws.ts`. Check that the promise rejects, nothing is sent and no timer remains. The existing send-throw, deadline, late-reply and disconnect cases cover failures after registration. `web/src/plugins/api.test.ts` covers successful and refused calls through `createPluginClientCapabilities` in `web/src/plugins/plugin-client-capabilities.ts`.
The exchange registers work before it knows whether the call can be encoded. Plugin intents accept an unknown payload, so a circular value can make `JSON.stringify` throw outside the send error handler. The promise rejects but the map keeps a callback for a reply that can never arrive. An intent without a deadline retains it until disconnect.
Moving registration past the send would lose an immediate reply. A payload that serializes successfully but loses a required field can still produce an unanswered request without a deadline.


* Share worker entry resolution and loader setup between search matching and file grep.
Complexity: 4/10, Risk: 3/10
Extract `workerExecArgv` from `src/search/matching-worker.ts` into `src/search/worker-launch.ts` and put the common source-versus-compiled URL rule there. Take the caller's module URL and entry stem so `defaultWorker` in `src/search/matching-worker.ts` selects `matcher-worker-entry` and `startFilterWorker` in `src/file-grep/filter-worker.ts` selects `filter-worker-entry` beside its own module. Replace `workerEntry` and `grepFilterWorkerEntry` with direct calls to the shared resolver. Update the imports and URL assertions in `src/search/matching-worker.test.ts` and `src/file-grep/filter-worker.test.ts`. Both suites cover source and compiled paths, TypeScript startup and a working directory with a different loader. Keep the grep worker identification in `src/file-grep/grep.test.ts`.
Grep imports its loader from the matcher implementation but repeats the extension choice locally. A change to how workers start in a source checkout now requires coordinating two URL builders and a helper owned by one consumer. A mismatch can leave one command looking for a compiled file while the other runs from source.
Resolving relative to the helper would break grep, and a loader mistake could prevent both workers from starting. The tests check compiled URLs without launching the compiled entries, so verify both commands in a built checkout.


* Group command settings notifications by moving `src/plugins/commands-*` into `src/plugins/commands/`.
Complexity: 4/10, Risk: 3/10
Move the single prefixed source from `src/plugins/` into `src/plugins/commands/` and drop `commands-` from its name. The source is `commands-topic.ts`. There is no bare entry. There are no colocated tests. The target directory already exists. It contains the commands tab's activation, payload and manifest. The adapter supplies its settings data. Update imports in about 2 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/plugins/commands-*` prefix.
The topic adapter reads the settings and delivers updates to the commands tab. Keeping the adapter outside the directory makes it harder to find the full feature and gives new helpers two possible homes.
A broken subscription could leave the commands list stale. The host adapter imports `../managers.js` and `../bus.js` in `src/plugins/commands-topic.ts`. First allow the host topic under `src/plugins/commands/` in `eslint.plugin-boundaries.mjs` and permit `src/plugins/topics.ts` to import it without exposing plugin activation.


* Group connection notifications by moving `src/plugins/connections-*` into `src/plugins/connections/`.
Complexity: 4/10, Risk: 4/10
Move 3 prefixed sources from `src/plugins/` into `src/plugins/connections/` and drop `connections-` from their names. The files are `connections-topic-actions.ts`, `connections-topic-rows.ts`, `connections-topic.ts`. There is no bare entry. Move 2 colocated tests with them. The tests are `connections-topic-rows.test.ts`, `connections-topic.test.ts`. The target directory already exists. It contains the connections tab, its payload and its lookup handlers. The adapter supplies the rows and actions they use. Update imports in one other file. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/plugins/connections-*` prefix.
The topic builds connection rows, handles actions and sends updates to the connections tab. Keeping the adapter outside the directory makes it harder to find the full feature and gives new helpers two possible homes.
A missed adapter import could prevent connection updates. The rules in `eslint.plugin-boundaries.mjs` would forbid `src/plugins/topics.ts` from importing `./connections/topic.js` and block the adapter's access to managers and `src/connection/catalog.ts`. First allow these host modules under `src/plugins/connections/` while keeping activation lazy.

* Group ACP reply commands by moving `src/acp/command-*` into `src/acp/command/`.
Complexity: 5/10, Risk: 3/10
Move 4 prefixed sources from `src/acp/` into `src/acp/command/` and drop `command-` from their names. The files are `command-block.ts`, `command-example.ts`, `command-line.ts`, `command-protocol.ts`. There is no bare entry. Move 4 colocated tests with them. The tests are `command-block.test.ts`, `command-example.test.ts`, `command-line.test.ts`, `command-protocol.test.ts`. Keep `command-path.ts` and `command-path.test.ts` in `src/acp/` for executable lookup. The target directory does not exist yet. Update imports in about 22 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/acp/command-*` prefix.
The primer and examples explain the syntax that the block and line readers accept. The flat list mixes reply handling with executable lookup and makes each new reply helper repeat the prefix.
The loop could miss a fenced command if its extractor import is stale.

* Group browser sessions for end-to-end testing by moving `src/browser/e2e-*` into `src/browser/e2e/`.
Complexity: 6/10, Risk: 6/10
Move 14 prefixed sources from `src/browser/` into `src/browser/e2e/` and drop `e2e-` from their names. The files are `e2e-child-command.ts`, `e2e-child.ts`, `e2e-exit.ts`, `e2e-frame-filter.ts`, `e2e-guard.ts`, `e2e-loopback.ts`, `e2e-ports.ts`, `e2e-ready.ts`, `e2e-refusal.ts`, `e2e-scratch.ts`, `e2e-server-test-fixture.ts`, `e2e-server.ts`, `e2e-session.ts`, `e2e-spawn.ts`. There is no bare entry. Move 11 colocated tests with them. The tests are `e2e-child-command.test.ts`, `e2e-child.test.ts`, `e2e-exit.test.ts`, `e2e-frame-filter.test.ts`, `e2e-guard.test.ts`, `e2e-ports.test.ts`, `e2e-ready.test.ts`, `e2e-scratch.test.ts`, `e2e-server-launch.test.ts`, `e2e-server-lazy.test.ts`, `e2e-server-lifecycle.test.ts`. The target directory does not exist yet. Update imports in about 11 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/browser/e2e-*` prefix.
Child launch, port allocation, frame filtering and session cleanup all serve the same browser endpoint. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
The child could start from the wrong installation or fail to find the entry point. First make `src/browser/e2e-child-command.ts` locate `main.ts` or `main.js` independently of the caller's depth. `src/browser/e2e-spawn.ts` also walks up twice to find the installation. Adapt that lookup and the path fixtures in `src/browser/e2e-child-command.test.ts` before moving.

* Group grep worker filtering by moving `src/file-grep/filter-*` into `src/file-grep/filter/`.
Complexity: 4/10, Risk: 4/10
Move 3 prefixed sources from `src/file-grep/` into `src/file-grep/filter/` and drop `filter-` from their names. The files are `filter-worker-entry.ts`, `filter-worker-protocol.ts`, `filter-worker.ts`. There is no bare entry. Move the single colocated test, `filter-worker.test.ts`. The target directory does not exist yet. Update imports in one other file. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/file-grep/filter-*` prefix.
The worker client, entry point and message types implement one path filter. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
The worker could fail to load in either the source or compiled tree. First make `src/file-grep/filter-worker.ts` resolve the renamed `worker-entry.ts` and `worker-entry.js` URLs. Update the old paths in `src/file-grep/filter-worker.test.ts` and `src/file-grep/grep.test.ts` before moving.

* Group SSH config exchange by moving `src/plugins/hosts/ssh-*` into `src/plugins/hosts/ssh/`.
Complexity: 4/10, Risk: 3/10
Move 3 prefixed sources from `src/plugins/hosts/` into `src/plugins/hosts/ssh/` and drop `ssh-` from their names. The files are `ssh-config-file.ts`, `ssh-config-target.ts`, `ssh-intents.ts`. There is no bare entry. Move 2 colocated tests with them. The tests are `ssh-config-file.test.ts`, `ssh-config-target.test.ts`. The target directory does not exist yet. Update imports in about 4 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/plugins/hosts/ssh-*` prefix.
The intents resolve a config target and read or write it during host import and export. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A stale target import could prevent SSH config exchange. First extend `eslint.plugin-boundaries.mjs` for `src/plugins/hosts/ssh/` to reach its plugin's catalog helpers and the host's `src/plugins/files.ts` and `src/plugins/api.ts`.


* Group plugin tab launches by moving `src/plugins/launch-*` into `src/plugins/launch/`.
Complexity: 4/10, Risk: 3/10
Move 4 prefixed sources from `src/plugins/` into `src/plugins/launch/` and drop `launch-` from their names. The files are `launch-tab-label.ts`, `launch-tab-remote-reuse.ts`, `launch-tab-remote.ts`, `launch-tab.ts`. There is no bare entry. Move 3 colocated tests with them. The tests are `launch-origin.test.ts`, `launch-tab-remote.test.ts`, `launch-tab.test.ts`. The target directory does not exist yet. Update imports in about 2 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/plugins/launch-*` prefix.
The launch capability, label chooser and remote reuse helpers coordinate one tab launch. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A missed reuse import could prevent a remote tab from joining its workspace. First change `eslint.plugin-boundaries.mjs` to allow `src/plugins/context.ts` to import the launch helpers and preserve their host access to `src/harness/remote-launch.ts` and `src/workspace/manager.ts`.

* Group plugin origin workspaces by moving `src/plugins/origin-*` into `src/plugins/origin/`.
Complexity: 4/10, Risk: 3/10
Move 3 prefixed sources from `src/plugins/` into `src/plugins/origin/` and drop `origin-` from their names. The files are `origin-workspace-kinds.ts`, `origin-workspace-records.ts`, `origin-workspace.ts`. There is no bare entry. Move the single colocated test, `origin-workspace.test.ts`. The target directory does not exist yet. Update imports in about 3 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/plugins/origin-*` prefix.
The resolver chooses a workspace from tab kinds and local or remote records. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A stale resolver import could prevent a plugin from finding its origin workspace. First adapt `eslint.plugin-boundaries.mjs` for `src/plugins/origin/` and its host callers. The rules would reject the import from `src/plugins/line-capabilities.ts` and the resolver's access to `src/tab/types.ts`.

* Group remote plugin resources by moving `src/plugins/remote-*` into `src/plugins/remote/`.
Complexity: 4/10, Risk: 3/10
Move 3 prefixed sources from `src/plugins/` into `src/plugins/remote/` and drop `remote-` from their names. The files are `remote-capabilities.ts`, `remote-join-capabilities.ts`, `remote-resources.ts`. There is no bare entry. Move 2 colocated tests with them. The tests are `remote-capabilities.test.ts`, `remote-join-capabilities.test.ts`. The target directory does not exist yet. Update imports in about 5 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/plugins/remote-*` prefix.
The capability and join handlers share the resource owner for remote workspaces. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A stale resource import could prevent remote file access. First adapt `eslint.plugin-boundaries.mjs` for `src/plugins/remote/` so `src/plugins/host.ts` can import the resource owner and it can reach `src/remote/channel/index.ts`.


* Group search scope by moving `src/plugins/search/scope-*` into `src/plugins/search/scope/`.
Complexity: 4/10, Risk: 3/10
Move 3 prefixed sources from `src/plugins/search/` into `src/plugins/search/scope/` and drop `scope-` from their names. The files are `scope-files.ts`, `scope-gone.ts`, `scope-ride.ts`. Rename the bare entry `scope.ts` to `index.ts`. Move 3 colocated tests with them, renaming `scope.test.ts` to `index.test.ts`. The tests are `scope-gone.test.ts`, `scope-ride.test.ts`, `scope.test.ts`. The target directory does not exist yet. Update imports in one other file. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/plugins/search/scope-*` prefix.
The scope decision controls file access, workspace selection and refusal when the origin disappears. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A missed scope import could prevent a search from starting. First adjust `eslint.plugin-boundaries.mjs` for `src/plugins/search/scope/` to allow access to `src/plugins/api.ts`, `src/plugins/search/scan.ts` and `src/search/types.ts` from the deeper directory.


## development

## deferred

## declined
