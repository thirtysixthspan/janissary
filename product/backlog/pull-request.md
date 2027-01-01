<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* The dispatcher test fixture still stubs dozens of controller methods that no remaining case in its file exercises, left behind when the through-handle cases were deleted.
Severity: 2/10, Risk: 1/10
In `src/message/handler.test.ts`, `makeController` still defines `view`, `stateEvent`, the whole `managers` subtree, `dispatch`, `answerQuestion`, `updateQuestionDraft`, `launchShellFor`, `openDiffFor`, `setActiveTab`, `focusTab`, `moveTabToOtherPane`, `closeTab`, `renameTab`, the queued-command, move and reorder methods, `complete`, `resize`, the `pty*` methods, `saveFile`, `pluginIntent`, `pluginFailed`, `setDock`, the editor sync/resync/rename/commit methods, `openFileNavigatorFor`, `revealInFileNavigator`, `fileNavigatorRevealApplied`, `openTranscriptFileFor`, `openAcpTranscript`, `openConnectionRecord`, `reportLayout`, `reportBlockedCommand`, `projectFiles`, `projectFilesFallback`, `editorPersonas`, `editorSuggest` and `editorPluginFailed`, but the cases left in `describe('domain handler maps')` exercise only `remoteSession`, the four monitor methods, `closeScheduleLaunch` and a file-navigator subset through `sessionHandlers`, `monitorHandlers`, `scheduleHandlers` and `fileNavigatorHandlers`; the deleted through-`handle` cases were the last consumers of the rest, whose coverage already lives in the domain map test files. No remaining case references those stubs.
The dead fixture suggests this file covers core, editor and plugin routing that it no longer touches, and every future change to the controller surface invites edits to or hunts through stubs that assert nothing, burying the methods the file actually tests under more than twice as many it does not.


* Two launch-teardown cases now run the identical dispatch and assertion after their acknowledgement assertions were removed.
Severity: 1/10, Risk: 1/10
In `src/message/handler-launch-teardown.test.ts`, the case "closes the harness launch the client names nothing about" and the case "acknowledges a teardown even when the controller records nothing" now have identical bodies: both call `dispatchCall(controller, 'closeHarnessLaunch', {})` and expect `controller.closeHarnessLaunch` to have been called with no arguments. The second formerly differed by asserting the old `rpc-reply` ok reply through `handle`; with `dispatchCall` converted to a void joined-map call that distinction is gone, while its comment still describes an acknowledgement that neither case asserts. The schedule-launch and terminal-colour cases in the same file remain distinct.
The duplicate is harmless at runtime but presents two scenarios as covered where only one dispatch is checked, and the stale acknowledgement framing can send a reader looking for reply behaviour this file no longer contains.


* The socket test file's new frame helpers duplicate a local helper in one case and keep a dead legacy-frame branch whose path this change deletes.
Severity: 2/10, Risk: 1/10
In `src/index.test.ts` this change adds a top-level `frameWithId` helper, but the pre-existing "answers an unencodable JSON-RPC result and keeps the socket open" case still defines its own local `frameWithId` with the same find-by-id logic instead of using it; the same change adds `serverEventOf` with a pass-through branch for frames carrying a string `t`, commented "Legacy reply frames (until the legacy path is deleted) still carry their `t`", although this commit deletes that legacy path in `src/client/connection.ts` and removes `RpcReply` from `src/protocol/events.ts`, so at head the server sends only JSON-RPC frames and no updated case exercises the `t` branch. The converted cases cover notification normalisation through `collectFrames`/`events()` and id replies through the top-level helper; only the circular-result case uses the duplicate local copy.
A future fix to how frames are matched by id must be made twice or the circular-result case silently keeps the old logic, and the dead legacy branch invites a later case to feed an old-format frame believing it is still a supported input.


* Two JanusClient tests send the identical unknown-method frame and assert the identical throw, so one of them adds no coverage.
Severity: 2/10, Risk: 2/10
This misses *Each case adds something*. In `web/src/shared/ws/ws.test.ts`, "throws on a server event kind it does not recognize instead of dropping it" and "throws naming the kind on a method frame it does not recognize" both construct a JanusClient, deliver `{jsonrpc: '2.0', method: 'phantom-event', params: {}}` through the message handler, and assert `.toThrow('Unhandled server event: phantom-event')`. Both reach the same path — `onFrame` in `web/src/shared/ws/ws.ts` builds `{t: parsed.method, ...params}` and `dispatchServerEvent` in `web/src/shared/ws/server-event-dispatch.ts` throws from its default branch — so a change that breaks or fixes that throw fails or passes both together, and neither case covers a frame shape the other does not.
The duplicate doubles the maintenance of one assertion and obscures which case owns the unknown-kind throw, with no added chance of catching a regression.



