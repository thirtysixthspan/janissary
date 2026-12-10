# technical-debt

## ready



* Route web search and web fetch commands through the shared workspace command runner so local subagents can execute their granted web tools alongside remote sessions.

Existing Debt: The ACP tool table classifies `web search` and `web fetch` as workspace-routed tools, yet the shared workspace command runner handles only `file` subcommands and leaves web dispatch to separate private branches in the core prompt runner and the remote ACP loop, omitting the local subagent host entirely. Severity: 6/10

Existing Risk: 6/10 - A local subagent whose role grants `web search` or `web fetch` emits a valid command block that is routed to the workspace runner, falls through to the `file read` parser, and fails with `file read` usage text instead of performing the search or fetch.

Proposal Risk: 2/10 - All workspace-routed commands share one dispatcher across local subagents and remote ACP loops, though local and remote callers still supply different project-token and disabled-provider notification dependencies that must be passed through the options bag.

Proposal: In `src/acp/workspace-runner.ts`, extend `runWorkspaceCommandIn` with an optional options parameter carrying `tokens?: ProjectTokens`, `fetch?: typeof fetch`, and `reportDisabled?: (name: string, reason: string) => void`, and add an `isWebCommandLine(normalized)` branch before the `file` branches that dispatches `webSubcommand(normalized)` to `parseWebFetch` plus `webFetch` (from `src/web/fetch/command.ts` and `src/web/fetch/fetch.ts`) or `parseWebSearch` plus `webSearch` (from `src/web/search/command.ts` and `src/web/search/search.ts`), falling back to `WEB_USAGE` from `src/web/command-line.js` and defaulting `tokens` to `getProjectTokens()` from `src/project/tokens.js` and `fetch` to `globalThis.fetch`. In `src/remote/serve-acp-loop.ts`, delete the private `webWorkspaceCommand` helper and the `isWebCommandLine` pre-check in `startRemoteLoop`'s `host.runWorkspace`, delegating all workspace commands directly to `runWorkspaceCommandIn(workspaceDir, normalized, controller.signal, { tokens })`. In `src/subagent/attempt-host.ts`, pass `{ reportDisabled: reportProviderDisabled(managers, run.caller.label) }` (imported from `src/web/disabled-notice.js`) as the fourth argument to `runWorkspaceCommandIn` inside `createSubagentAttemptHost`. Add unit cases in `src/acp/workspace-runner.test.ts` and `src/subagent/attempt-host.test.ts` verifying that `web search` and `web fetch` route to the web runners with the abort signal rather than falling through to `FILE_READ_USAGE`, while keeping `src/remote/serve-acp-loop.test.ts` green.


* Unify remote file-navigator opening, readiness re-rooting, and port plumbing across the folder-button and command-line open paths.

Existing Debt: Opening a file navigator through the metadata-row folder button and opening one through the `files` command duplicate the remote channel attachment, state registration, and `ready.then` re-rooting sequence, while the command path bypasses `OpenPort` and takes nine positional arguments including four callbacks of matching types. Severity: 6/10

Existing Risk: 5/10 - Retargeting a navigator from one pending remote tab to another through the folder button lets the first tab's `ready.then` callback overwrite `state.remoteRoot` and re-root the tree to the wrong host because only the command path checks state identity on resolution, and a failed `remote.attach` on either path leaves an orphaned empty `files` tab in the tab strip with no backing `FilesTabState`.

Proposal Risk: 2/10 - Both entry points go through `OpenPort` and one remote registration helper that checks state identity before re-rooting, with the remaining risk limited to preserving the difference between the folder button's default `'left'` dock and the command's optional `dock` argument.

Proposal: In `src/file-navigator/open.ts` and `src/file-navigator/manager/ports.ts`, add `pollForCreation(label: string, absDir: string): void` to `OpenPort` and `makeOpenPort`, and update `FileNavigatorManager.open` in `src/file-navigator/manager.ts` and `openFilesCommand` in `src/file-navigator/open-command.ts` to take `port: OpenPort` instead of separate `managers`, `tabs`, `watchDir`, `refreshGit`, `pollForCreation`, and `rebuild` positional arguments. Extract a shared remote-navigator registration helper in `src/file-navigator/open.ts` used by both `openRemote` and `openRemoteTree` (`src/file-navigator/open-command.ts`) that verifies `port.managers.remote.entryOf(sourceLabel)` is usable before opening the tab (or closes the freshly opened tab if `port.managers.remote.attach(label, sourceLabel)` returns `false`), seeds `state.remoteRoot = port.managers.remote.workspaceOf(sourceLabel)` synchronously, and in `ready.then` checks `port.states.get(label) === state` before updating `remoteRoot` and calling `reRootTree`. Keep `src/file-navigator/manager.test.ts` and `src/file-navigator/reveal-editor.test.ts` passing and add a test covering a retargeted remote navigator whose earlier `ready` promise resolves late.


* Move per-tab plugin remote filesystem resources out of a module-level map and into the plugin host's tab-release lifecycle.

Existing Debt: Per-tab `RemoteFileSystemPort` instances for plugin tabs are stored in a module-level `Map` in `src/plugins/remote-capabilities.ts` and cleaned up through a special-case call in `src/tab/cleanup.ts` and `src/plugins/host-dispose.ts`, bypassing `TabPluginHost` and the compile-time-checked `MANAGER_TAB_RELEASE` registry in `src/managers.ts`. Severity: 5/10

Existing Risk: 4/10 - Multiple controller or plugin-host instances in the same process share one global label-keyed map for remote filesystem ports, and per-tab plugin host state such as `disabledTabPlugins` has no `closeTab` hook in `MANAGER_TAB_RELEASE` to release entries when a tab closes.

Proposal Risk: 2/10 - Remote capability ports and disabled-tab records are scoped to one `TabPluginHost` instance and released through `MANAGER_TAB_RELEASE`, though `'plugins'` must sit before `'remote'` in `MANAGER_TAB_RELEASE` so a plugin tab's remote filesystem port sends its session-close frame before `RemoteManager.closeTab` tears down the channel.

Proposal: Replace the module-level `resources` map in `src/plugins/remote-capabilities.ts` with a `PluginRemoteResources` class (or per-host map) owned by `TabPluginHost` in `src/plugins/host.ts` and threaded through `invokePlugin` (`src/plugins/invoke.ts`) and `createPluginContext` (`src/plugins/context.ts`) into `remoteCapabilities` (`src/plugins/remote-capabilities.ts`) and `remoteJoinCapabilities` (`src/plugins/remote-join-capabilities.ts`). Add `closeTab(label: string): void` to `TabPluginHost` in `src/plugins/host.ts` that releases the label's remote capability resource and deletes its `disabledTabPlugins` entry, call `this.remoteResources.releaseAll()` from `disposePluginHost` in `src/plugins/host-dispose.ts`, add `'plugins'` to `MANAGER_TAB_RELEASE` in `src/managers.ts` ahead of `'remote'`, and remove the standalone `releasePluginRemoteResource(label)` call from `src/tab/cleanup.ts`. Update `src/plugins/remote-capabilities.test.ts`, `src/plugins/remote-join-capabilities.test.ts`, `src/plugins/context.test.ts`, and `src/managers.test.ts` to exercise instance-scoped release.


* Delegate editor metadata-row file renames to the tab manager's rename operation instead of re-wiring editor rename callbacks by hand.

Existing Debt: `renameEditorFile` in `src/editor/rename.ts` calls `renameEditorTab` directly and duplicates the four callback arguments, the refusal notification, and the state broadcast from `src/tab/operations.ts` instead of delegating to `TabManager.renameTab`, bypassing the reserved-label check in `src/tab/rename.ts`. Severity: 5/10

Existing Risk: 4/10 - Renaming an editor file to `"system"` from the editor metadata row bypasses `isReservedTabLabel` in `renameTabOp` and renames the file on disk and sets the tab title to the reserved system-shell label, whereas the same rename from the tab strip is refused.

Proposal Risk: 1/10 - Both rename RPCs execute the exact same `TabManager.renameTab` path; if a test constructs a partial `Managers` fixture without `renameTab`, `src/editor/rename.test.ts` and `src/editor/rename-remote.test.ts` already use a real `TabManager` instance and will catch any missing wiring.

Proposal: In `src/editor/rename.ts`, look up the tab with `const tab = managers.tab.editorTabByUrl(url)`, find its index via `const index = tab ? managers.tab.findIndex(tab.label) : -1`, and if `index !== -1` call `managers.tab.renameTab(index, name)`, deleting the direct `renameEditorTab`, `retargetRemoteFile`, `notify`, and `messageBus.emit` calls from `src/editor/rename.ts`. In `src/tab/rename.ts`, ensure a refused reserved-label rename on an editor tab still returns `RESERVED_SYSTEM_LABEL_REFUSAL` so `renameTab` in `src/tab/operations.ts` posts the `file-operation` notification and emits `state:dirty` consistently. Keep `src/editor/rename.test.ts`, `src/editor/rename-remote.test.ts`, and `src/tab/rename-editor.test.ts` green, and add a case in `src/editor/rename.test.ts` asserting that renaming an editor file to `"system"` via `renameEditorFile` is refused without touching the file on disk.


* Share the commit notification formatters and key the editor commit flash timer by tab label instead of a mutable file URL.

Existing Debt: `src/editor/commit.ts` re-declares the four commit report strings already defined in `src/file-navigator/commit-report.ts` and drives its three-second status reset with an untracked `setTimeout` that re-queries the tab by its `/open/<id>` URL rather than by tab label or a tracked timer handle. Severity: 5/10

Existing Risk: 5/10 - If the user renames the file in the editor while `commitRoot` is running, `renameEditorTab` replaces `editor.url` with a new `/open/<id>` reference, causing `managers.tab.editorTabByUrl(url)` in `settled` to return `undefined` and leaving the editor's commit button permanently stuck in the `'committing'` spinner state.

Proposal Risk: 2/10 - The editor and file navigator share one set of commit notification formatters and the editor resolves its tab by immutable `tab.label` with a tracked per-tab timer, leaving only the three-second visual hold window itself as timing state.

Proposal: In `src/editor/commit.ts`, import `commitSuccessText`, `commitFailureText`, `commitFailureLeavesStagedText`, and `NOTHING_TO_COMMIT_TEXT` from `../file-navigator/commit-report.js` and delete the local duplicate constants. Capture `const label = tab.label` and `const filePath = editor.path` at the start of `commitEditorFile`, and in `settled` resolve the live tab via `managers.tab.editorTab(label)` instead of `managers.tab.editorTabByUrl(url)` so a mid-commit rename does not orphan the status update. Track the per-tab reset timer (on `tabRuntime(tab)` or a `Map<string, ReturnType<typeof setTimeout>>` cleared on re-entry) so starting a new commit clears any previous flash timer, skip arming the timer when `state === undefined` (the `Nothing to commit` path), and update `current.editor` rather than the outer `tab.editor` reference when the timer fires. Keep `src/editor/commit.test.ts` passing and add a test where the editor file is renamed while `commitRoot` is in flight.


* Consolidate the duplicated local ACP session activity guard and native caller-result mapper across the core prompt, subagent, and agent runners.

Existing Debt: `src/acp/run-prompt.ts`, `src/subagent/attempt.ts`, and `src/agent/execute.ts` each define their own `guardedSession` wrapper around `AcpSession.prompt` beside their shared import of `guardAcpHandlers` from `src/acp/guard-handlers.ts`, while `src/acp/run-prompt.ts` and `src/subagent/attempt-host.ts` duplicate the five-branch conversion from a `dispatchNativeLine` result to a tool output string. Severity: 4/10

Existing Risk: 4/10 - Changing how `AcpSession.prompt` callbacks are gated on cancellation or how `dispatchNativeLine` results (`coreResponse`, string `result`, JSON-serialized objects, and undispatched errors) are formatted requires coordinated edits across three runners, and a missed copy lets late chunks or malformed tool outputs leak through one execution path.

Proposal Risk: 1/10 - The session wrapper and result formatter are pure functions with existing unit tests in `src/acp/guard-handlers.test.ts` and `src/subagent/attempt-host.test.ts` that pin every branch.

Proposal: In `src/acp/guard-handlers.ts`, export `guardAcpSession(session: AcpSession, active: () => boolean): AcpLoopSession` that gates `prompt`, `onChunk`, `onEnd`, and `onError` on `active()`, and replace the local `guardedSession` functions in `src/acp/run-prompt.ts` and `src/subagent/attempt.ts` as well as the inline `loopSession` object in `src/agent/execute.ts` with calls to `guardAcpSession`. Also export `mapNativeToolResult(result: { dispatched: boolean; output: string; coreResponse?: boolean; result?: unknown }, command: string): string` (in `src/acp/guard-handlers.ts` or `src/command/invocation.ts`) and call it from both `dispatchNative` in `src/acp/run-prompt.ts` and `createSubagentAttemptHost` in `src/subagent/attempt-host.ts`, deleting `mapCallerResult`. Add unit tests for `guardAcpSession` and `mapNativeToolResult` in `src/acp/guard-handlers.test.ts` and keep `src/subagent/attempt-host.test.ts`, `src/subagent/attempt.test.ts`, and `src/acp/run-prompt.test.ts` green.


* Share one mounted tab-body frame across the harness, editor, and plugin view layers on the web client.

Existing Debt: `web/src/MountedViewLayers.tsx`, `web/src/harness/HarnessTabLayer.tsx`, and `web/src/plugins/PluginTabLayer.tsx` each hand-roll the persistent `<div className="tab-body">` container with slightly different visibility checks, inline styles, and split-action gating. Severity: 4/10

Existing Risk: 4/10 - `PluginTabLayer` omits `position: 'relative'` on its `.tab-body` wrapper even though it renders `{isActive && overlay}` inside that container, and `TabBodyDiv` in `MountedViewLayers.tsx` omits the `!tab.hidden && !tab.dock` checks and does not gate `EditorTab`'s `onSplit` prop on visibility the way `HarnessTabLayer` and `PluginTabLayer` do.

Proposal Risk: 1/10 - All three persistent view layers render through one frame component with identical DOM attributes (`className="tab-body"`, `data-tab-label`, `data-pane-index`, `inert`) and inline styles, which `web/src/MountedViewLayers.test.tsx` and `web/src/MountedViewLayers.split-dirty.test.tsx` already assert against.

Proposal: Create `web/src/shared/tab/MountedTabBody.tsx` exporting a `MountedTabBody` component that accepts `tab: TabView`, `index: number`, `current?: TabView`, `visible: boolean`, `overlay?: React.ReactNode`, and `children: React.ReactNode` (or a render prop receiving `{ isVisible, isActive }`), computes `const isVisible = visible && !tab.hidden && !tab.dock` and `const isActive = isVisible && tab.label === current?.label`, and renders `<div className="tab-body" data-tab-label={tab.label} data-pane-index={index} inert={!isVisible} style={{ borderLeft: tabBodyBorder(tab.dotColor, isActive), position: 'relative', display: isVisible ? 'flex' : 'none', gridColumn: tab.pane === 'right' ? 2 : 1, gridRow: 2 }}>{children}{isActive && overlay}</div>`. Replace `TabBodyDiv` in `web/src/MountedViewLayers.tsx` (gating `EditorTab`'s `onSplit` on `isVisible` to match the other two layers) and the outer `<div className="tab-body">` wrappers in `web/src/harness/HarnessTabLayer.tsx` and `web/src/plugins/PluginTabLayer.tsx` with `MountedTabBody`. Keep `web/src/MountedViewLayers.test.tsx`, `web/src/MountedViewLayers.split-dirty.test.tsx`, and `web/src/MountedViewLayers.video-playback.test.tsx` passing.


* Give the server's fire-and-forget dispatches one settle-and-report path instead of dropping their rejections.

Existing Debt: More than a dozen server call sites discard a returned promise with a bare `void` and no rejection handler, while the ones that do catch use an anonymous `.catch(() => {})` that throws the reason away, so there is no shared answer to what happens when background work fails. Severity: 4/10

Existing Risk: 6/10 - One rejected background dispatch becomes an unhandled rejection, which terminates the server process and every open tab with it; the plugin close capability is the sharpest path, since it drops the promise from the tab manager's close, whose resource walk deliberately rejects with an `AggregateError` when any manager's release fails.

Proposal Risk: 2/10 - Every retained promise gets an explicit failure owner, but a deliberately silent drop must still be written as one, or the next reader cannot tell it from a forgotten `void`.

Proposal: Add `src/background.ts` exporting `settleInBackground(task: Promise<unknown>, onError: (error: unknown) => void = reportToStderr): void`, which attaches `task.catch(onError)` and defaults to the one-line stderr report `defaultListenerError` in `src/bus.ts` already uses. Adopt it at the uncaught sites: `closeOwnTab` in `src/plugins/own-tab-capabilities.ts` (reporting through `notify` with the tab's label), `launchShell` in `src/conversations/manager.ts`, `src/controller/plugin-adapter.ts`, `src/controller/file/navigator-adapter.ts`, `src/file-navigator/manager/files.ts`, `src/file-navigator/filesystem-port.ts`, `src/plugins/diff/activate.ts`, `src/plugins/video/activate.ts`, `src/plugins/topics.ts`, and `dispatch` in `src/plugins/host-state.ts`. Rewrite the existing silent drops in `src/launch-sweeps.ts`, `src/plugins/activate.ts`, `src/agent/manager.ts`, `src/agent/launch.ts`, `src/agent/run.ts`, `src/acp/subagent-delivery.ts`, `src/subagent/execute-session.ts`, `src/subagent/launch.ts`, `src/remote/entry-factory.ts`, `src/remote/serve-mcp.ts`, and `src/remote/acp-session.ts` through the same helper with a one-line comment saying why the failure is intentionally quiet, so a new silent drop is a visible decision rather than the default. Add `src/background.test.ts` proving a rejected task reaches the handler and leaves no unhandled rejection, and keep `src/tab/close.test.ts` and the own-tab capability suites green.


* Drive the agent-side ACP command gate from the same file-command predicates the tool table lists, instead of a second hand-copied denylist.

Existing Debt: `gateAgentCommand` in `src/acp/tool-table.ts` refuses workspace commands by naming eight file predicates plus the web one one by one, while `createAcpToolTable` builds the file tool's `isCommandLine` from those same eight predicates in a separate expression and `nativeCommandTool` decides tool ownership from a third, prefix-based chain. Severity: 5/10

Existing Risk: 5/10 - A file subcommand added to the tool table and to `NATIVE_ACP_COMMANDS` but not to the gate is not refused: it falls through to the caller side, so a subagent granted a workspace runs it against the caller's machine and can read or mutate files the workspace was supposed to confine it to.

Proposal Risk: 2/10 - One predicate list now drives both the tool's ownership test and the gate's refusal, but the gate must keep allowing plain non-file lines on the caller side, so its default stays permissive for everything no predicate claims.

Proposal: In `src/acp/tool-table.ts`, declare `const WORKSPACE_FILE_PREDICATES: ReadonlyArray<(line: string) => boolean> = [isFileReadCommandLine, isFileGlobCommandLine, isFileGrepCommandLine, isFileMutationCommandLine, isFileListCommandLine, isFileStatCommandLine, isFileExistsCommandLine, isFileHeadTailCommandLine]` with a `workspaceFileCommand(line)` helper, use it for the file tool's `isCommandLine`, and rewrite `gateAgentCommand` to refuse any line it claims unless it is `isFileReadCommandLine`, keeping the existing `file` grant check and workspace routing for the read; leave the web pair as its own two predicates (`isWebCommandLine` for the gate, `isWebSearchReplyLine`/`isWebFetchReplyLine` for the tool) because the command and reply grammars differ there. In `src/acp/tool-table.test.ts`, add cases that every entry in `WORKSPACE_FILE_PREDICATES` is refused for an agent snapshot with a representative line, that `file read` still routes to the workspace with a `file` grant and is refused without one, and that an ordinary line no predicate claims still runs on the caller.


* Derive the conversation harness set from one declared tuple instead of restating the same two names across the protocol, guards, views, and pickers.

Existing Debt: `ConversationHarness` in `src/protocol.ts`, `ConversationModelPair` in `src/plugins/conversations/shared.ts` and `src/plugins/api-topics.ts`, `isModelPair` in `src/value-guards.ts`, `availableConversationModels` in `src/conversations/view.ts`, `modelGroups` in `web/src/plugins/conversations/model-pairs.ts`, and `PersonaHarness` in `src/acp/launch.ts` each spell out the same two-harness subset by hand, while the application knows three harnesses and `acpLaunchFor` treats anything that is not opencode as Claude. Severity: 4/10

Existing Risk: 4/10 - Widening the list in one module leaves the others behind: a picker can offer a pair a payload guard rejects, and a pair that reaches the launch helper runs the Claude adapter against another harness's model with no error, which surfaces as a broken conversation rather than a refused one.

Proposal Risk: 1/10 - One tuple feeds the host type, both guards, the picker grouping, and the launch decision, but the plugin's shared contract must stay import-free, so its copy is pinned by a parity test rather than imported.

Proposal: Add the tuple to the plugin contract `src/plugins/conversations/shared.ts` (`export const CONVERSATION_HARNESSES = ['claude', 'opencode'] as const`) and derive `ConversationModelPair['harness']` and `isModelPair` from it, so the client plugin can read it through `@shared/plugins/conversations/shared` in `web/src/plugins/conversations/model-pairs.ts`. Add `src/shared/conversation-harnesses.ts` as an import-free host leaf exporting the same tuple plus its type, and import it in `src/protocol.ts` for `ConversationHarness`, `src/value-guards.ts` for `isModelPair`, `src/conversations/view.ts` for `availableConversationModels`, `src/plugins/api-topics.ts`, and `src/acp/launch.ts` for `PersonaHarness`. Change `acpLaunchFor` to return `AcpLaunch | undefined` for a harness with no adapter instead of falling back to Claude, and have `ConversationSessions.session` in `src/conversations/sessions.ts` refuse a pair it cannot launch through the existing `onError` path. Add a parity assertion in `src/plugins/conversations/shared.test.ts` that the contract tuple equals the host tuple, and a case (there or in `src/conversations/sessions.test.ts`) that a codex pair is refused rather than handed to Claude; `src/conversations/manager.test.ts`, `src/conversations/responder.test.ts`, and `web/src/plugins/conversations/ConversationComposer.test.tsx` stay green.


* Route the Claude configuration trust writes through the shared atomic-write helper instead of a private copy.

Existing Debt: `writeJsonAtomically` in `src/workspace/index.ts` reimplements the temp-file-plus-rename sequence that `src/atomic-write.ts` already owns, with its own permission handling and cleanup, so the codebase has two atomic JSON writers whose guarantees can drift apart. Severity: 3/10

Existing Risk: 3/10 - A fix to the shared writer's crash cleanup or its preservation of an existing file's mode does not reach the Claude configuration path, and the local copy's unconditional owner-only mode is stated nowhere the other private writes state theirs.

Proposal Risk: 1/10 - The private shared writer is exactly the behavior this path wants, and the existing trust and untrust suites already cover the round trip.

Proposal: In `src/workspace/index.ts`, delete the local `writeJsonAtomically` and replace its two call sites (the trust write in `trustWorkspace` and the untrust write in `untrustWorkspace`) with `atomicWritePrivateFile(claudeJson, `${JSON.stringify(data, null, 2)}\n`)` imported from `src/atomic-write.ts`, keeping the read-modify-write and the parse and shape errors exactly as they are. `src/workspace/index.test.ts`'s `trustWorkspace` and `untrustWorkspace` suites pin the behavior; add an assertion that the written file is owner-only and that a failed rename leaves no temporary sibling behind.


* Make the web client's server-event dispatch exhaustive so a new wire event cannot be silently ignored.

Existing Debt: `JanusClient.onEvent` in `web/src/shared/ws/ws.ts` switches over the server event union with a `// No default` tail and no `never` guard, while two of the codebase's other wire dispatchers end in one (`unhandledClientMethod` in `src/client-message.ts` and `unhandledRemoteFrame` in `src/remote/frame/decode.ts`). Severity: 3/10

Existing Risk: 3/10 - A new event added to `src/protocol/events.ts` compiles everywhere, is sent by the server, and is dropped by every client with no runtime symptom, so the feature looks wired but never fires.

Proposal Risk: 1/10 - The guard turns that omission into a build error, but it cannot decide what a client should do with the new event, so its handler still has to be written deliberately.

Proposal: Because `src/shared/ws/ws.ts` sits at the file-size limit, move `onEvent` into a new `web/src/shared/ws/server-event-dispatch.ts` exporting `dispatchServerEvent(client, event: ServerEvent): void` with the existing switch and a `default: { return unhandledServerEvent(event); }` branch, where `unhandledServerEvent(event: never): never` throws `Unhandled server event: ...` as the runtime backstop; `JanusClient` keeps a private one-line `onEvent` that delegates. Add cases to `web/src/shared/ws/ws.test.ts` that a phantom event cast to the union throws, and that each real event kind still reaches its listener, following the phantom-method shape `src/message/handler-exhaustive.test.ts` uses on the server side.


* Route the remaining plugin record lists through the published list-selection rule and hook instead of hand-rolled copies.

Existing Debt: `nextListSelection` and `useListSelection` are published from `web/src/shared/list-selection.ts` and used by the launcher, hosts, sessions, conversations, and diff tabs, but `web/src/plugins/sql/sql-keys.ts` reimplements the rule as `nextRowSelection` with a comment claiming a plugin cannot import it, `web/src/plugins/schedules/SchedulesTab.tsx` hand-rolls the scroll-into-view and clamp effects the hook already owns, and `web/src/plugins/scripts/ScriptsTab.tsx` hand-rolls name-keyed selection. Severity: 3/10

Existing Risk: 3/10 - The copies have already diverged: with nothing selected, ArrowDown steps to the second row through the shared rule but stays on the first in the SQL grid, so the same key starts a selection differently depending on the focused tab, and a later fix to the shared rule reaches five lists and not these three.

Proposal Risk: 1/10 - The shared rule and hook are already tested, and each list keeps only its own row-identity mapping.

Proposal: In `web/src/plugins/sql/sql-keys.ts`, delete `nextRowSelection` and have `web/src/plugins/sql/selection.tsx` import `nextListSelection` from `../api` (it already imports `tryCopyText` from there); keep `GRID_NAVIGATION_KEYS` local because it is the set the grid answers. Decide the null-start behavior once in `web/src/shared/list-selection.ts` (the SQL copy's "start on the first row" is the intended one), update `web/src/plugins/schedules/schedules-keys.test.ts` and any other pinned expectation, and replace `SchedulesTab`'s `useState`, scroll effect, and clamp effect with `useListSelection(entries.length)`. For `ScriptsTab`, keep name identity but express it as a projection over `useListSelection` (its `rowIndexOf` already maps name to index) rather than a second clamp rule. `web/src/plugins/sql/Selection.test.tsx`, `web/src/plugins/schedules/SchedulesTab.test.tsx`, and `web/src/plugins/scripts/ScriptsTab.test.tsx` stay green, and a case pins ArrowDown from no selection in both the shared rule and the grid.


* Cover the tab-strip drag's slot math and stale-strip guard with unit tests before the next change touches it.

Existing Debt: `web/src/useTabReorder.ts` holds the drag gesture's geometry and guards (`measuredTabs`, `allowedRange`, `nearestSlot`, `previewOrder`, `dragMatchesStrip`) in one untested hook, while the sibling file-navigator drag has `web/src/file-navigator/useFileNavigatorDrag.test.ts` and nothing else verifies the rectangles the strip's preview reads. Severity: 3/10

Existing Risk: 4/10 - A change to the slot math or to the guard is verified only by dragging a tab by hand, and the guard exists because indexing frozen rectangles with a slot from a changed live list reads past their end and blanks the window with a render throw.

Proposal Risk: 1/10 - The helpers move out unchanged and are pinned directly; the hook keeps its behavior and its existing integration coverage.

Proposal: Extract the pure helpers and their `Point`/`Rect`/`Drag` types from `web/src/useTabReorder.ts` into `web/src/tab-reorder.ts`, exporting `measuredTabs`, `allowedRange`, `nearestSlot`, `previewOrder`, and `dragMatchesStrip`, and have the hook import them. Add `web/src/tab-reorder.test.ts` covering: `nearestSlot` picks the closest center inside the allowed range and never leaves it, `allowedRange` spans the whole strip for a docked or group-0 tab and only the tab's group run otherwise, `previewOrder` is a permutation that moves one entry from `from` to `to`, and `dragMatchesStrip` rejects a shorter or longer list and a list whose entry at `from` carries another label. Keep `web/src/TabStrip.test.tsx` green and leave the hook's behavior unchanged.


## development




## deferred

* Retire the ambiguous `promptAcp` capability and make the ACP command gate use `promptAcpResult`. — deferred: complexity 6/10, retires a published v3 capability and needs a deprecation-window and backward-compatibility decision across the contract union and table, two manifests, the ACP gate, and six pinned test suites.

Existing Debt: `promptAcp` and `promptAcpResult` both live in `src/plugins/api.ts`, `src/plugins/api-capabilities.ts`, and the launcher and shell manifests, but no production plugin calls `promptAcp` — the launcher summarizer uses `promptAcpResult` — while `src/acp/availability.ts` still decides whether `ask`, `tell`, and `subagent` are available by looking for the old capability name. Severity: 5/10

Existing Risk: 5/10 - A plugin that declares only the newer result-returning capability has a working ACP session yet its tab is reported as unable to run `ask` or `tell`, and a plugin that follows the older capability cannot distinguish a refusal line from a real answer because `promptAcp` returns them both as one string.

Proposal Risk: 2/10 - A single capability gates availability and a single method returns refusals distinctly, but the capability list is part of the versioned plugin contract, so old manifests naming `promptAcp` still need a deliberate acceptance or refusal path rather than vanishing silently.

Proposal: Make `promptAcpResult` the capability that `src/acp/availability.ts` checks, update the declarations in `src/plugins/launcher/manifest.ts` and `src/plugins/shell/manifest.ts` so every plugin that runs ACP prompts declares it, and remove `promptAcp` from the `TabPluginServerCapabilities` type and implementation in `src/plugins/api.ts` and `src/plugins/acp-capabilities.ts`, from the union and table in `src/plugins/api-capabilities.ts`, and from the manifests — following the deprecation-window guidance in `ai/guidelines/plugins.md` if the capability is treated as published rather than internal. Keep the exact refusal text in `src/acp/plugin-session.test.ts` and the `available` checks exercised by `src/commands/ask.test.ts`, `src/commands/tell.test.ts`, and `src/commands/subagent.test.ts`; `src/plugins/declaration-validation.test.ts` pins which capability names a declaration may claim and is the place to assert the old name is rejected or tolerated. Note that the shell plugin declares `promptAcp` without calling it, so dropping the name from its manifest changes what `acpAvailable` reports unless `promptAcpResult` is added in the same change.


* Hold the server snapshot in one client state object instead of fanning it into a dozen setters and a thirty-field props list. — deferred: complexity 7/10, collapses a dozen setters and a thirty-field props list into one snapshot object across the app, its main view, and children, with a stale-state risk.

Existing Debt: `src/protocol/events.ts` defines `StateEvent` as one named record, but `web/src/useServerState.ts` unpacks it into twelve setters, `web/src/App.tsx` backs them with separate `useState` calls, and `web/src/AppMain.tsx` forwards most of them through an `AppMainProps` of over thirty fields, so a new wire field needs coordinated edits in four places with nothing tying them together. Severity: 5/10

Existing Risk: 4/10 - A field added to `StateEvent` can be omitted from the destructure, the setter call, or the effect's dependency array without a compile error, leaving the UI permanently showing a stale value for that field while every existing test of the older fields still passes.

Proposal Risk: 2/10 - A new snapshot field arrives with the whole record and needs no new setter, but derived view state such as the project title and the per-tab dirty handles still have their own hooks, so the boundary between server state and local UI state must stay explicit or it will drift back.

Proposal: In `web/src/useServerState.ts`, replace the `Setters` bag with one `onSnapshot: (snapshot: StateEvent) => void` and have the subscriber pass the whole snapshot through; keep `useAppSettings` and `useProjectTitle` as they are, but let `App` own a single `serverState` object and derive the title from its `projectDir` and `version` fields. In `web/src/App.tsx`, collapse the separate `useState` calls for tabs, active/secondary tab, launch dialogs, global history, themes, tasks, profiles, and disabled commands into that one object while leaving genuinely local state (dirty plugin tabs, picker source, key-handle refs, layout) alone; then replace the corresponding `AppMainProps` fields in `web/src/AppMain.tsx` with one `serverState` prop and update the children that only forward them. `web/src/useServerState.test.ts` currently asserts each setter individually, so add a case there that builds a `StateEvent` fixture, derives its keys, and fails if any key is not represented in the snapshot stored by `App`; keep `web/src/App.test.tsx` green through the prop change. This is the first increment — the wire event still carries the whole world, which is a separate concern.




* Replace the inert import-cycle lint rule with a tested import-graph check that fails on real runtime cycles. — deferred: complexity 8/10, requires a new static-analysis tool with a parser, resolver and graph traversal plus breaking four real runtime cycles across the command, agent and remote registries.

Existing Debt: `eslint.config.mjs` sets `'import-x/no-cycle': 'error'` while its own note says the rule's graph traversal does not fire in this setup and recommends a manual `npx madge --circular --extensions ts,tsx src` instead, and no script, test, or CI step runs that command, so the configured guard is documentation rather than enforcement. Severity: 5/10

Existing Risk: 5/10 - An import cycle can land with every check green and surface only as an undefined binding at module evaluation, a plugin activation that never runs, or a client entry chunk that pulls host code in, all of which look like unrelated bugs at the call site.

Proposal Risk: 2/10 - The graph check fails on real runtime cycles; the residual risk is a cycle formed through syntax the scanner does not parse, which the check should report as unanalysed rather than silently skip.

Proposal: Add `scripts/import-cycles.mjs`, run through `$janissary/scripts/run.mjs` and wired into the `check` script in `package.json` and the `check-diff` orchestrator in `scripts/check-diff.mjs` when `src/` or `web/src/` changed, that walks `src/**/*.ts` and `web/src/**/*.{ts,tsx}`, parses static `import`/`export ... from` specifiers, records whether each statement is type-only, resolves relative `.js`/extensionless specifiers to files, and reports every cycle containing at least one runtime edge. Add `scripts/import-cycles.test.mjs` with synthetic trees covering a two-file runtime cycle (fails), an all-`import type` cycle (passes, because TypeScript erases it), a cycle through `export ... from` (fails), and a self-import (fails), following the fixture style in `scripts/help-doc-changes.test.mjs`. Run the check against the current tree before enabling the gate; if it finds a pre-existing runtime cycle, fix it in the same change rather than adding a silent allowlist. The completed `product/plans/complete/split-types-by-domain.md` records that a manual madge run reported many type-only edges, which is why the runtime-only rule matters. Remove the `import-x/no-cycle` entry and its note from `eslint.config.mjs`; `src/eslint-plugin-boundaries.test.ts` and `src/eslint-feature-boundaries.test.ts` stay as they are because they test rules that do fire.

* Move the file-safety policy, refusal vocabulary, and remote-tab helpers out of the read and navigator features into one shared file-operations module. — deferred: complexity 8/10, a very large mechanical move spanning roughly 50 import sites across many features.

Existing Debt: Workspace containment, secret-path, protected-path, and size policy live in `src/file-read/policy.ts`, the shared result type and reason vocabulary live in `src/file-navigator/file-operation-result.ts`, and the remote-tab bridge and its typed-output helpers live in `src/file-read/remote-tab-port.ts` and `src/file-read/tab-read.ts`, so write, patch, glob, grep, web-search, ACP, and controller modules all import across a feature boundary for rules none of those features owns. Severity: 6/10

Existing Risk: 6/10 - A new file command that copies one containment check but omits the real-path, secret, or protected-path check ships a traversal or secret read, and a change made under the read feature silently alters write, patch, glob, and grep behavior without those owners seeing it.

Proposal Risk: 2/10 - The work is a mechanical move plus import rewrites, with policy and refusal behavior pinned by existing unit and contract tests; the residual risk is a missed import site, which the typechecker catches.

Proposal: Create `src/file-operations/` and move the four shared substrates into it: `src/file-read/policy.ts`, `src/file-navigator/file-operation-result.ts`, `src/file-read/remote-tab-port.ts`, and the `localReadRoot`, `asTyped`, and `rejectionLine` helpers from `src/file-read/tab-read.ts` (into a new `tab-command.ts`, leaving `readFileInTab` alone in `tab-read.ts`). Update every relative import: the 24 `policy.js` sites across `src/file-grep`, `src/file-glob`, `src/file-write`, `src/file-patch`, and `src/file-navigator`, including their tests; the 26 `file-operation-result.js` sites across `src/file-write`, `src/file-patch`, `src/file-read`, `src/file-grep`, `src/tab`, `src/remote`, and `src/commands`, including their tests; the `remote-tab-port.js` sites in `src/file-glob/tab-glob.ts`, `src/file-grep/tab-grep.ts`, `src/web/search/tab-search.ts`, `src/web/fetch/tab-fetch.ts`, `src/file-write/tab-write.ts`, and `src/file-write/outcome.ts`; and the `tab-read.js` helper sites in `src/file-grep/tab-grep.ts`, `src/file-glob/tab-glob.ts`, `src/file-write/tab-write.ts`, `src/web/search/tab-search.ts`, `src/web/fetch/tab-fetch.ts`, and `src/controller/completion.ts`. Move the colocated tests (`policy.test.ts`, `file-operation-result.test.ts`, `remote-tab-port.test.ts`, `tab-read.test.ts`) with their modules and keep exports, error strings, and refusal sentences byte-for-byte so `src/remote/serve-file-navigator.test.ts`, `src/remote/file-navigator-refusal-contract.test.ts`, and the file-grep, file-glob, file-write, and file-patch suites keep passing unchanged. Relative server imports keep the `.js` suffix; the moved modules are leaves, so the move creates no cycle. If the diff is too large for one pass, land `policy.ts` and `file-operation-result.ts` first, since they carry the security checks, and the tab helpers second.


* Define each file and web command's flags once, and generate its parser, completion candidates, and usage text from that definition. — deferred: complexity 8/10, introduces a new CommandSpec architecture rewritten across five command parsers and three completion modules.

Existing Debt: The flag grammar for `file read`, `file glob`, `file grep`, and `web search` is written out three times — a hand-rolled scanner in each command module, a second flag list and argument state machine in `src/completion/file-read.ts`, `src/completion/file-grep.ts`, and `src/completion/web.ts`, and a third copy in each usage constant and primer — with four different scanner idioms and different flag/positional ordering rules. Severity: 6/10

Existing Risk: 4/10 - A flag added to a parser but not to the completion lists is silently uncompletable, and the ordering rules already differ enough that a caller cannot rely on one command behaving like another: `file glob` accepts flags after the pattern, `file grep` requires them before and supports `--`, and `web search` requires the query first.

Proposal Risk: 2/10 - Parser and completion are driven from the same spec, so drift becomes a type error or a failing completion test; the residual risk is an acceptance change in one command, which its existing parser suite should catch.

Proposal: Add `src/command-line/spec.ts` with a `CommandSpec` that names the command path, positional shape (including "rest of the line"), and each flag's kind (switch or value), value validator, completion source, and usage fragment, plus `parseArgs(spec, tokens)` returning either values or a usage failure. Express the current rules as spec options rather than changing them: `file grep` keeps flags-before-pattern, `--`, and duplicate-flag rejection; `file glob` keeps its any-order flags and no terminator; `file read` keeps its trailing flags; `web search` keeps the query first and its flag section second. Replace `scanArguments` in `src/file-read/command.ts`, `src/file-glob/command.ts`, and `src/file-grep/command.ts` with calls to the shared parser, and extend the same to the web commands `src/web/search/command.ts` and `src/web/fetch/command.ts` (`parseWebFetch`, `WEB_FETCH_USAGE`), whose scan loop is already the shared `scanFlagArguments` in `src/web/flag-scan.ts` rather than a local `scanArguments`; keep `parseFileRead`, `parseFileGlob`, `parseFileGrep`, `parseWebSearch`, and `parseWebFetch` signatures and error strings so `src/file-read/command.test.ts`, `src/file-glob/command.test.ts`, `src/file-grep/command.test.ts`, `src/web/search/command.test.ts`, and `src/web/fetch/command.test.ts` are unchanged. Generate `FILE_READ_USAGE`, `FILE_GLOB_USAGE`, `FILE_GREP_USAGE`, `WEB_SEARCH_USAGE`, `WEB_FETCH_USAGE`, and the primer lines from the specs, and have `src/completion/file-read.ts`, `src/completion/file-grep.ts`, and `src/completion/web.ts` read candidates from the specs, deleting `FILE_READ_FLAGS`, `FILE_GLOB_FLAGS`, `FILE_GREP_FLAGS`, `FILE_GREP_SWITCHES`, `FILE_GREP_VALUE_FLAGS`, `grepArgumentState`, `SEARCH_FLAGS`, `FETCH_FLAGS`, `FORMAT_VALUES`, and `DEPTH_VALUES`; their suites (`src/completion/file-read.test.ts`, `file-grep.test.ts`, `web.test.ts`) pin the candidate lists. Leave `file write`, `file edit`, and `file patch` out of this pass because their one-line JSON payload grammar is a different shape.

## declined
