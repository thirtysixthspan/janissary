# technical-debt

<!-- Accepts Change Items. Format: ai/guidelines/backlog.md -->

## ready

* Group navigator selection by moving `src/file-navigator/selection-*` into `src/file-navigator/selection/`.
Complexity: 4/10, Risk: 2/10
Move 3 prefixed sources from `src/file-navigator/` into `src/file-navigator/selection/` and drop `selection-` from their names. The files are `selection-action.ts`, `selection-fallback.ts`, `selection-request.ts`. There is no bare entry. Move 3 colocated tests with them. The tests are `selection-action.test.ts`, `selection-fallback.test.ts`, `selection-request.test.ts`. The target directory does not exist yet. Update imports in about 7 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/file-navigator/selection-*` prefix.
The request, action and fallback helpers resolve what a tree command should act on. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A missed fallback import could break selection after collapse.


* Group automatic harness approval and resumption by moving `src/harness/auto-*` into `src/harness/auto/`.
Complexity: 5/10, Risk: 3/10
Move 6 prefixed sources from `src/harness/` into `src/harness/auto/` and drop `auto-` from their names. The files are `auto-approve-wire.ts`, `auto-approve.ts`, `auto-approved.ts`, `auto-resume-state.ts`, `auto-resume-wire.ts`, `auto-resume.ts`. There is no bare entry. Move 7 colocated tests with them. The tests are `auto-approve-queue.test.ts`, `auto-approve-repeat.test.ts`, `auto-approve-wire.test.ts`, `auto-approve.test.ts`, `auto-approved.test.ts`, `auto-resume-wire.test.ts`, `auto-resume.test.ts`. The target directory does not exist yet. Update imports in about 28 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/harness/auto-*` prefix.
The gate and limit observers, their wiring and status reports automate unattended turns. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A missed observer import could leave a harness waiting at a prompt.


* Group harness busy state by moving `src/harness/busy-*` into `src/harness/busy/`.
Complexity: 3/10, Risk: 2/10
Move 3 prefixed sources from `src/harness/` into `src/harness/busy/` and drop `busy-` from their names. The files are `busy-classify.ts`, `busy-delegation.ts`, `busy-status.ts`. There is no bare entry. Move the single colocated test, `busy-status.test.ts`. The target directory does not exist yet. Update imports in about 6 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/harness/busy-*` prefix.
The classifier interprets captures, the tracker applies transitions and delegation events trigger fresh checks. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A missed subscription import could leave a tab marked busy.


* Group local harness delegation by moving `src/harness/delegation/local-*` into `src/harness/delegation/local/`.
Complexity: 4/10, Risk: 2/10
Move 3 prefixed sources from `src/harness/delegation/` into `src/harness/delegation/local/` and drop `local-` from their names. The files are `local-delivery.ts`, `local-launch.ts`, `local-service.ts`. There is no bare entry. Move the single colocated test, `local-service.test.ts`. The target directory does not exist yet. Update imports in about 11 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/harness/delegation/local-*` prefix.
The local service starts child runs and delivers their events back to the caller. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A missed delivery import could prevent a caller from receiving a result.


* Group delegated run lifecycle by moving `src/harness/delegation/run-*` into `src/harness/delegation/run/`.
Complexity: 6/10, Risk: 3/10
Move 17 prefixed sources from `src/harness/delegation/` into `src/harness/delegation/run/` and drop `run-` from their names. The files are `run-action.ts`, `run-advance.ts`, `run-launch-outcome.ts`, `run-lifecycle.ts`, `run-link.ts`, `run-opencode-selection.ts`, `run-outstanding.ts`, `run-ownership.ts`, `run-pause.ts`, `run-record.ts`, `run-registry.ts`, `run-retry.ts`, `run-service.ts`, `run-settlement.ts`, `run-start.ts`, `run-status.ts`, `run-wait.ts`. There is no bare entry. Move 3 colocated tests with them. The tests are `run-advance.test.ts`, `run-outstanding.test.ts`, `run.test.ts`. Keep the group suite's name `run.test.ts`. The target directory does not exist yet. Update imports in about 31 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/harness/delegation/run-*` prefix.
The registry, service, state transitions, delivery controls and result views track a run from admission through settlement. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A stale import could prevent a run from completing or a caller from reading its result.


* Group harness keep-alive by moving `src/harness/keep-*` into `src/harness/keep/`.
Complexity: 6/10, Risk: 3/10
Move 5 prefixed sources from `src/harness/` into `src/harness/keep/` and drop `keep-` from their names. The files are `keep-alive-keys.ts`, `keep-alive-setting.ts`, `keep-alive-state.ts`, `keep-alive-unobserved.ts`, `keep-alive.ts`. There is no bare entry. Move 3 colocated tests with them. The tests are `keep-alive-setting.test.ts`, `keep-alive-state.test.ts`, `keep-alive.test.ts`. The target directory does not exist yet. Update imports in about 32 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/harness/keep-*` prefix.
The setting, key tracking, idle detection and state reporter implement one keep-alive timer. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A missed setting import could prevent scheduled prompts from running.


* Group role-based harness tabs by moving `src/harness/role-*` into `src/harness/role/`.
Complexity: 3/10, Risk: 2/10
Move 3 prefixed sources from `src/harness/` into `src/harness/role/` and drop `role-` from their names. The files are `role-tab-attempt.ts`, `role-tab-capture.ts`, `role-tab-walk.ts`. There is no bare entry. Move the single colocated test, `role-tab-attempt.test.ts`. The target directory does not exist yet. Update imports in one other file. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/harness/role-*` prefix.
The walk driver launches attempts and reads their captures to choose the next role entry. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A stale capture import could interrupt role fallback.


* Group harness transcript storage by moving `src/harness/transcript-*` into `src/harness/transcript/`.
Complexity: 3/10, Risk: 2/10
Move the single prefixed source from `src/harness/` into `src/harness/transcript/` and drop `transcript-` from its name. The source is `transcript-file.ts`. There is no bare entry. Move the single colocated test, `transcript-file.test.ts`. The target directory already exists. It contains source readers and the tailer that uses the transcript paths. Update imports in about 6 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/harness/transcript-*` prefix.
The directory and retention helpers provide the paths used by the transcript tailer. The split makes readers search two directories and leaves future helpers to follow a filename convention.
A stale file import could prevent transcript startup.


* Group OpenCode transcript polling by moving `src/harness/transcript/opencode-*` into `src/harness/transcript/opencode/`.
Complexity: 4/10, Risk: 2/10
Move 3 prefixed sources from `src/harness/transcript/` into `src/harness/transcript/opencode/` and drop `opencode-` from their names. The files are `opencode-db.ts`, `opencode-poll.ts`, `opencode-v2.ts`. Rename the bare entry `opencode.ts` to `index.ts`. Move 1 colocated test with them, renaming `opencode.test.ts` to `index.test.ts`. The tests are `opencode.test.ts`. The target directory does not exist yet. Update imports in one other file. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/harness/transcript/opencode-*` prefix.
The source uses database helpers, layout detection and polling to follow OpenCode sessions. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A missed layout import could prevent a transcript from loading.


* Group MCP file tools by moving `src/mcp/file-*` into `src/mcp/file/`.
Complexity: 4/10, Risk: 2/10
Move 3 prefixed sources from `src/mcp/` into `src/mcp/file/` and drop `file-` from their names. The files are `file-executor.ts`, `file-target.ts`, `file-tools.ts`. There is no bare entry. Move 2 colocated tests with them. The tests are `file-target.test.ts`, `file-tools.test.ts`. The target directory does not exist yet. Update imports in about 13 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/mcp/file-*` prefix.
The schemas, target resolver and executor implement open and edit requests. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A stale resolver import could prevent a file tool from running.


* Group remote child tabs by moving `src/remote/child-*` into `src/remote/child/`.
Complexity: 3/10, Risk: 2/10
Move 3 prefixed sources from `src/remote/` into `src/remote/child/` and drop `child-` from their names. The files are `child-parentage.ts`, `child-tab-options.ts`, `child-tabs.ts`. There is no bare entry. There are no colocated tests. The target directory does not exist yet. Update imports in one other file. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/remote/child-*` prefix.
The parentage tracker and option builder supply the projected child tabs. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A stale parentage import could prevent a child from appearing.


* Group remote web operations by moving `src/remote/filesystem/web-*` into `src/remote/filesystem/web/`.
Complexity: 3/10, Risk: 2/10
Move 3 prefixed sources from `src/remote/filesystem/` into `src/remote/filesystem/web/` and drop `web-` from their names. The files are `web-fetch-operation.ts`, `web-operations.ts`, `web-search-operation.ts`. There is no bare entry. There are no colocated tests. The target directory does not exist yet. Update imports in one other file. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/remote/filesystem/web-*` prefix.
The operation table registers search and fetch for the remote filesystem channel. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A missed registration import could prevent remote web requests.


* Group remote frame validation by moving `src/remote/frame-*` into `src/remote/frame/`.
Complexity: 3/10, Risk: 2/10
Move the single prefixed source from `src/remote/` into `src/remote/frame/` and drop `frame-` from its name. The source is `frame-type-tables.ts`. There is no bare entry. There are no colocated tests. The target directory already exists. It contains the frame decoders and line reader. The tables identify the frame types they handle. Update imports in about 2 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/remote/frame-*` prefix.
The type tables enumerate the frames the decoder accepts. The split makes readers search two directories and leaves future helpers to follow a filename convention.
A stale table import could prevent the protocol from decoding frames.


* Group remote frame decoding by moving `src/remote/frame/decode-*` into `src/remote/frame/decode/`.
Complexity: 5/10, Risk: 2/10
Move 13 prefixed sources from `src/remote/frame/` into `src/remote/frame/decode/` and drop `decode-` from their names. The files are `decode-acp-run.ts`, `decode-acp.ts`, `decode-agent.ts`, `decode-child.ts`, `decode-detect.ts`, `decode-filesystem.ts`, `decode-history.ts`, `decode-lifecycle.ts`, `decode-provision.ts`, `decode-root.ts`, `decode-sessions.ts`, `decode-shared.ts`, `decode-sql.ts`. Rename the bare entry `decode.ts` to `index.ts`. Move the single colocated test, `decode-acp-run.test.ts`. The target directory does not exist yet. Update imports in about 10 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/remote/frame/decode-*` prefix.
The dispatcher and family decoders use shared field checks to validate incoming frames. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A missed decoder import could prevent a remote session from connecting.


* Group scheduled runscript management by moving `src/schedule/system/runscript-*` into `src/schedule/system/runscript/`.
Complexity: 5/10, Risk: 3/10
Move 3 prefixed sources from `src/schedule/system/` into `src/schedule/system/runscript/` and drop `runscript-` from their names. The files are `runscript-files.ts`, `runscript-refresh.ts`, `runscript-rows.ts`. Rename the bare entry `runscript.ts` to `index.ts`. Move 4 colocated tests with them, renaming `runscript.test.ts` to `index.test.ts`. The tests are `runscript-files.test.ts`, `runscript-refresh.test.ts`, `runscript-rows.test.ts`, `runscript.test.ts`. The target directory does not exist yet. Update imports in about 16 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/schedule/system/runscript-*` prefix.
The parser, file operations, row builder and refresh subscription maintain the same runscript catalog. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A stale refresh import could leave the schedule view out of date.


* Group shared question handling by moving `src/shared/question-*` into `src/shared/question/`.
Complexity: 5/10, Risk: 3/10
Move 3 prefixed sources from `src/shared/` into `src/shared/question/` and drop `question-` from their names. The files are `question-batch.ts`, `question-choice.ts`, `question-single.ts`. There is no bare entry. Move 3 colocated tests with them. The tests are `question-batch.test.ts`, `question-choice.test.ts`, `question-single.test.ts`. The target directory does not exist yet. Update imports in about 23 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/shared/question-*` prefix.
The single, choice and batch modules validate prompts and answers for the same question flow. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A missed answer validator import could prevent a response from being submitted.


* Group remote tab support by moving `src/tab/remote-*` into `src/tab/remote/`.
Complexity: 4/10, Risk: 2/10
Move 4 prefixed sources from `src/tab/` into `src/tab/remote/` and drop `remote-` from their names. The files are `remote-file-navigator-root.ts`, `remote-file-navigator-view.ts`, `remote-plugin-terminal.ts`, `remote-workspace.ts`. There is no bare entry. Move the single colocated test, `remote-plugin-terminal.test.ts`. The target directory does not exist yet. Update imports in about 3 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/tab/remote-*` prefix.
The workspace resolver, navigator display helpers and plugin terminal all use a tab's remote context. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A stale workspace import could prevent a terminal from opening in the intended directory.


* Group tab view construction by moving `src/tab/view-*` into `src/tab/view/`.
Complexity: 4/10, Risk: 2/10
Move 5 prefixed sources from `src/tab/` into `src/tab/view/` and drop `view-` from their names. The files are `view-facts.ts`, `view-flags.ts`, `view-guards.ts`, `view-operations.ts`, `view-union.ts`. Rename the bare entry `view.ts` to `index.ts`. Move 2 colocated tests with them, renaming `view.test.ts` to `index.test.ts`. The tests are `view-guards.test.ts`, `view.test.ts`. The target directory does not exist yet. Update imports in about 12 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/tab/view-*` prefix.
The view builder uses the guards, flags, facts, union and manager operations to produce tab snapshots. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A missed view import could prevent state updates from reaching clients.


* Group public web fetches by moving `src/web/fetch/public-*` into `src/web/fetch/public/`.
Complexity: 4/10, Risk: 2/10
Move 4 prefixed sources from `src/web/fetch/` into `src/web/fetch/public/` and drop `public-` from their names. The files are `public-addresses.ts`, `public-destination.ts`, `public-registry.ts`, `public-transport.ts`. There is no bare entry. Move 4 colocated tests with them. The tests are `public-addresses.test.ts`, `public-destination.test.ts`, `public-registry.test.ts`, `public-transport.test.ts`. The target directory does not exist yet. Update imports in about 2 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/web/fetch/public-*` prefix.
The address rules, destination checks, registry and transport implement public URL fetching. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A missed destination import could prevent fetches from reaching the transport.


* Group tab web commands by moving `src/web/tab-*` into `src/web/tab/`.
Complexity: 4/10, Risk: 2/10
Move 3 prefixed sources from `src/web/` into `src/web/tab/` and drop `tab-` from their names. The files are `tab-route.ts`, `tab-run.ts`, `tab-web.ts`. There is no bare entry. Move 3 colocated tests with them. The tests are `tab-route.test.ts`, `tab-run.test.ts`, `tab-web.test.ts`. The target directory does not exist yet. Update imports in about 8 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/web/tab-*` prefix.
The command dispatcher, route selector and runner send search and fetch requests to the chosen workspace. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A stale route import could prevent a tab from running a web command.


* Resolve the nine remaining `filler-phrase` warnings in agent instructions.
Complexity: 4/10, Risk: 2/10
Revise the five examples in `ai/guidelines/human-writing-guidelines.md` and the two in `ai/tasks/documentation/update-documentation.md` so readers can still identify the phrases to avoid. Rephrase the monitor’s duty to summarize recent activity in `ai/personas/monitor/activity.md` and the optionality example in `ai/tasks/planning/improve-plan-with-minimalism.md`. Check each passage against its original meaning and verify the rule with `npm run lint:agents`.
The seven quoted examples and two grammatical uses carry information that a simple deletion would lose.
Changing the examples could weaken the writing guidance. An imprecise rewrite could change the monitor’s role or leave optional work in a plan.


* Resolve the `generic-instruction` warning in the plan review checklist.
Complexity: 1/10, Risk: 1/10
In `ai/tasks/planning/improve-plan.md`, replace the quoted “handle errors” example under Ambiguity with an example that still illustrates missing error behavior. Verify with `npm run lint:agents` and check that the reviewer still has to identify unspecified outcomes.
The checklist quotes a vague instruction to help reviewers recognize it in plans.
An example that specifies the outcome could obscure the ambiguity the reviewer needs to catch.


* Shorten the four passages flagged by `overlong-instruction` in agent tasks.
Complexity: 3/10, Risk: 3/10
In `ai/tasks/feature/build-a-complex-feature.md`, split the 295-word review request and the 407-word backlog triage item into steps of at most 200 words. Update the numbered references throughout the review loop. In `ai/tasks/fix-agent-linter-warnings.md`, divide the 121- and 133-word sentences under Fix automatically into sentences of at most 100 words. Preserve the alternatives and their conditions. Trace the review loop and rerun `npm run lint:agents`.
The review steps combine several decisions in each item. The lint task packs multiple exceptions into each sentence.
A stale step reference could skip a review or repair. A misplaced condition could authorize an edit that changes the original meaning.

## development

* Share one strip-drag gesture hook between the main tab strips and the nested harness strip, so a fix to dragging reaches both.
Complexity: 5/10, Risk: 4/10
Create `web/src/shared/tab/useStripDrag.ts` and move into it the gesture that `web/src/useTabReorder.ts` and `web/src/harness/useNestedStripReorder.ts` each implement: the drag ref and state, the `DRAG_THRESHOLD_PX` check, measuring through `measuredTabs`, the Escape listener and its unmount cleanup, slot tracking through `nearestSlot`, and the preview transforms built from `previewOrder`. The shared hook takes what differs as options: the strip ref and item selector, a snapshot of the dragged items, a check that the snapshot still matches the live list, the allowed slot range, and callbacks for the end of a drag (with the mouse event) and for cancellation. Keep the feature rules in the callers. `useTabReorder.ts` keeps the group range from `allowedRange`, `dragMatchesStrip` and the cross-strip drop. `useNestedStripReorder.ts` keeps the identity check, the parent, source and destination intent, click suppression and the Ctrl+Arrow keys. Put no strip-specific flag in the shared hook. Both hooks keep their current signatures, so `web/src/TabStrip.tsx`, `web/src/TabItem.tsx` and `web/src/harness/NestedHarnessStrip.tsx` do not change. The drag cases in `web/src/TabStrip.test.tsx` and `web/src/harness/NestedHarnessStrip.test.tsx` pin the behavior through the rendered strips and must pass unedited. Add a colocated `useStripDrag.test.ts` for the threshold, Escape and list-change rules.
This violates §2 (promote to shared on the second consumer) and §6 (extract a hook when logic repeats). The geometry is already shared in `web/src/shared/tab/tab-reorder.ts`, but the stateful half is written twice, with nearly identical `cancel`, Escape, `begin` and `transformFor` code. The copies have already drifted: the nested version returns no transform when a measured rectangle is missing, while the tab version indexes the rectangles directly and relies on its earlier length check. A correction to the gesture has to be made and tested twice, and a third strip would copy it again.
Each strip checks for a changed list at slightly different moments, so a merged version could commit a reorder against a stale list or swallow a click after a drag. The shared hook also ties the two strips together, so a later change for one can break dragging in the other.


* Move the single-tab save, discard and cancel flow out of the close guard component into a hook beside the quit walk's hook.
Complexity: 3/10, Risk: 4/10
Extract from `web/src/unsaved-work/CloseSaveGuard.tsx` into a new `web/src/unsaved-work/useCloseSave.ts`. Move the pending focus ref and the effect that focuses the tab once it is active, `targetHandle`, `closeTarget`, `revealAndFocusCloseTarget`, and the bodies of the inline `onSave`, `onDiscard` and `onCancel` handlers. The hook takes the tabs, active tab, handle map, client and `revealDocked`, plus the `labelRef`, `startSave`, `isCurrentAttempt` and `dismiss` values from `useSaveConfirm`, and returns `save`, `discard` and `cancel`, the same shape `web/src/unsaved-work/useQuitWalk.ts` returns. Call it before the component's early return. The component keeps the two hook calls, the effects that publish `guardRef` and `quitWalkRef`, and the two dialog renders. Its props do not change, so its one production importer, `web/src/AppMain.tsx`, is unaffected. `CloseSaveGuard.test.tsx`, `CloseSaveGuard.named-close.test.tsx` and `CloseSaveGuard.quit-walk.test.tsx` in the same directory cover stale saves, repeated saves, rejected saves and tabs that move during a save, and must pass unedited. Resolve by running the `ai/tasks/hygiene/improve-modularity.md` task against `web/src/unsaved-work/CloseSaveGuard.tsx`.
This violates §5 (components render; they do not decide). The component's JSX holds an async save with attempt checks and failure recovery, and its body sends `closeTab` and `focusTab` directly. The quit half of the same feature already lives in `useQuitWalk.ts`, so the two halves of one unsaved-work rule sit in different layers. A change to what happens when a save fails has to be found once in a hook and once inside a dialog's props, and the close half can only be tested by rendering the dialog.
This code decides whether unsaved work is kept. Reordering the attempt check, `dismiss` and `closeTab` could close a tab whose save failed or was cancelled. The existing tests cover those orders, but the flow stays asynchronous and sensitive to timing after the move.


* Move nested harness navigation and its focus recovery out of the mounted tab layers into a hook.
Complexity: 3/10, Risk: 3/10
Extract from `web/src/MountedViewLayers.tsx` into a new `web/src/useNestedHarnessTabs.ts`. Move `nestedView`, `openNested`, the `nestedCloseFocus` ref, the effect that restores focus after a nested tab closes, and `closeNested`. The hook takes the tabs, current tab, client, `closeTab`, harness handles, question panel ref and the name length limit, and returns the three functions the harness layer uses. Keep it at the app root because it uses `web/src/tab-label.ts` and coordinates harness tabs with the shared question panel. Keep the focus effect without a dependency list, because it must run after the render that removes the closed tab. `MountedViewLayers.tsx` keeps its props, so `web/src/AppCenterActionArea.tsx`, its one production importer, does not change. The `App nested harness strip` cases in `web/src/App.test.tsx` cover opening, truncation and focus after a close, including the pending question and split pane cases, and `web/src/MountedViewLayers.test.tsx` covers the mounted layers. Both must pass unedited. Resolve by running the `ai/tasks/hygiene/improve-modularity.md` task against `web/src/MountedViewLayers.tsx`.
This violates §5 (components render; they do not decide) and §6 (extract a hook when an effect obscures the component). A component whose job is keeping harness, editor and plugin bodies mounted also decides where focus goes after a nested close, sends `focusTab`, and shapes the strip's entries. The focus rule has five conditions and can only be exercised through the whole app or this component. Anyone changing how tabs mount has to read past it, and the next nested-strip behavior will be added to the same file.
The focus rule depends on running after every render and on `document.activeElement` still being the body. Adding a dependency list during the move would lose focus only after closing a focused nested tab. The rule itself stays as intricate as it is now.


* Move the saved-host requests and delete lifecycle out of the host list into a controller hook, as the connections list already does.
Complexity: 2/10, Risk: 2/10
Extract from `web/src/plugins/hosts/HostList.tsx` into a new `web/src/plugins/hosts/useHostsController.ts`. Move `settleDelete`, the `refresh`, `importHosts`, `exportHosts` and `open` requests, the `pendingDelete` and `deleting` state, and `confirmDelete` and `cancelDelete`. The hook takes the plugin's `intent` capability and returns those actions with the pending row and deleting flag. The component keeps selection, keyboard handling, the edit form state, focus after a save and the markup, and its effect that refreshes when the tab becomes active calls the hook's `refresh`. Make `refresh` stable with `useCallback` so that effect does not rerun. `web/src/plugins/connections/useConnectionsController.ts` shows the pattern to follow, but do not import it. The component's props do not change, so `web/src/plugins/hosts/index.tsx` is unaffected. `web/src/plugins/hosts/HostList.test.tsx` covers the requests, refresh on focus, repeated confirmation and failed deletes, and must pass unedited. Resolve by running the `ai/tasks/hygiene/improve-modularity.md` task against `web/src/plugins/hosts/HostList.tsx`.
This violates §5 (components render; they do not decide), which puts protocol calls in hooks or plain modules. The list component names five plugin requests and manages an async delete that must refuse a second confirmation, next to its selection, keyboard and row markup. Failed deletes are swallowed inside the view, so showing that error to the user would mean adding still more request state there.
If `refresh` changes identity on each render, the activation effect can rerun and move focus back to the list. The move also keeps the current silent handling of a failed delete, so that weakness remains.


* Move zoom, wheel and drag-to-pan handling out of the image viewer into a hook, so the component only renders the stage.
Complexity: 2/10, Risk: 2/10
Extract from `web/src/plugins/image/ImageViewer.tsx` into a new `web/src/plugins/image/useImageStage.ts`. Move the `zoom` state, `stageRef`, the `dragStart` ref and the whole effect that resets the view and attaches the keyboard, wheel and mouse listeners. The hook takes `active` and returns `stageRef` and `zoom`. The component keeps the orientation state, the image style, the zoom badge and the markup. Leave `web/src/plugins/image/image-handlers.ts` as it is, because changing a second source file would block the playbook. The wheel handler's zoom clamp duplicates the one there, and sharing it can follow once the hook exists. The props do not change, so `web/src/plugins/image/ImageTab.tsx`, the only importer, is unaffected. `web/src/plugins/image/ImageTab.test.tsx` covers key and wheel zoom, both limits, panning, dragging and the reset on activation, and must pass unedited. Resolve by running the `ai/tasks/hygiene/improve-modularity.md` task against `web/src/plugins/image/ImageViewer.tsx`.
This violates §5 (components render; they do not decide) and §6 (extract a hook when an effect obscures the component). One effect of more than forty lines resets the view and manages five listeners, so most of this component is input handling. The zoom limits are written once in the wheel handler here and again in the key handlers in `image-handlers.ts`, so changing a limit in one place would leave the wheel and the keyboard disagreeing. The editor half of the same tab already keeps its logic in `useImageEdit.ts`.
The effect relies on the stage element existing when it runs and on `active` being its only dependency. Splitting it or adding dependencies could reset the zoom unexpectedly or leave a listener attached. The duplicated limits remain until the follow-up.


* Delete the shared transcript scroll hook that no component uses.
Complexity: 1/10, Risk: 1/10
Delete `web/src/shared/transcript/useTranscriptScroll.ts` and `web/src/shared/transcript/useTranscriptScroll.test.ts`. No production file imports the hook, only its test does, so no import changes. Keep `web/src/shared/transcript/useTranscriptPin.ts`, which `Transcript.tsx` uses to follow output. Keep `web/src/plugins/shell/shell-scroll-keys.ts` and `useShellScrollKeys.ts`, which are the scroll keys the shell tab actually runs, with their test `web/src/plugins/shell/shell-scroll-keys.test.ts`. `ai/guidelines/react-code-organization.md` uses `useTranscriptScroll` as an example of a good hook name, so replace it there with a hook that exists, such as `useTranscriptPin`. Before finishing, compare `product/specs/transcript.md` and `product/specs/keyboard-navigation.md` with the shell's handler. Both describe Ctrl+P and Ctrl+N as one-line transcript scrolling, which the unused hook implements and `shell-scroll-keys.ts` does not. Report that difference to the user rather than changing the specs or adding the keys here.
This violates §2 (promote to shared only on the second consumer), because the module sits in shared with no consumer at all. Its passing tests make it look as if those scroll keys work in every transcript, when the shell uses a separate implementation of the same half-page, accelerated and jump-to-bottom rules. Someone fixing a scrolling bug can edit and test this file without changing the app.
Nothing at runtime depends on the hook, so a missed import would fail the type check. The remaining risk is losing the only written implementation of the Ctrl+P and Ctrl+N behavior before someone decides whether the specs or the shell are right.


* Keep each session row's last-activity stamp on its tab instead of in a map keyed by tab label, so a reused name starts fresh.
Complexity: 2/10, Risk: 2/10
`SessionsManager` in `src/sessions/manager.ts` holds `stamps`, a `Map<string, number>` keyed by tab label. The `activity` closure in its `snapshot()` fills the map the first time a label is listed, and only `dispose()` clears it. Add an in-memory `sessionSeenAt?: number` field to `TabRuntime` in `src/tab/types.ts`, beside `lastActivity`, with a comment saying it is when the sessions list first saw this tab. Change the `activity` closure to find the tab with `managers.tab.byLabel(label)`, read the field, and set it through `tabRuntime` from `src/tab/runtime.ts` when it is absent. For a label with no tab, return `Date.now()` and store nothing, because `memberOf` in `src/sessions/snapshot.ts` drops that label anyway. Delete `stamps` and its line in `dispose()`. The signatures of `channelOf` and `sshTabs` do not change, so `src/sessions/snapshot.test.ts` and `src/sessions/rows.test.ts` must pass unedited. No test covers a reused label, so add one to `src/sessions/manager.test.ts` that lists an ssh or remote tab, closes it, opens another under the same label later, and expects the new time.
The map is per-tab state held outside the tab, which principle 2 in `ai/guidelines/architecture-principles.md` forbids for new code, and nothing ties its entries to the tab's life. Harness labels such as `claude` are reused all the time, so a new remote session inherits the stamp of one closed hours earlier. It then shows an old last activity and sorts below older rows, although `product/specs/sessions-tab.md` orders the list by most recent activity. The map also grows for the whole run.
A tab replaced in place under the same label, as when a restored shell takes over from an SSH prompt tab, would start a new stamp and move up the list. The stamp still records when a row was first seen and not when it last changed, so the gap between the column and its spec remains for live rows.


* Report whether a connection close succeeded as data, instead of reading it back from the first words of the message.
Complexity: 3/10, Risk: 2/10
`closeConnection` in `src/connection/close.ts` reports through an `out(text)` callback, and `reportClose` in `src/connection/manager.ts` picks the `connection-closed` or `connection-close-failed` event by testing whether the text starts with `Closed connection `. Define `CloseOutcome = { closed: boolean; text: string }` in `src/connection/types.ts`. Make `closeConnection`, `closeAcp` and `closeSsh` return a `CloseOutcome` and drop the callback. For the browser kind, make `closeBrowserWindow` in `src/browser/tab-helpers.ts` return the same outcome, have the `close` and `closeWindow` arms of `run` in `src/browser/tab.ts` return its `text`, and add a `closeWindow(label, id)` method there that returns the outcome, with a thrown error becoming `closed: false` and the existing `Browser error: ` text. Have `closeTarget` call that method instead of building a `browser window close <id>` command string. `reportClose` then takes the outcome and chooses the event from `closed`, and `CLOSED_PREFIX` goes away. Keep every message word for word. `src/connection/manager.test.ts`, `src/connection/catalog.test.ts` and `src/controller.test.ts` pin the events and messages. `src/connection/close.test.ts` passes a callback and needs its calls updated, as does the browser stub in `src/connection/manager.test.ts`.
The close functions know whether they closed anything, but their contract returns only a sentence, so the caller has to parse it. The wording is repeated in about ten places across two directories. Rewording one of them would turn a successful close into a failure alert with an error sound, and nothing in the types would say so. A new connection kind has to know about the prefix to be reported correctly.
A branch given the wrong `closed` value would send the opposite alert, and the ACP and SSH paths each have several branches. The ACP path also marks state dirty before it reports, and that order should stay. Other callers of the browser's `run` still get plain text, so its failures remain strings there.


* Mark a remote handshake refusal with a flag, so the launch-refused notification no longer depends on the wording of two messages.
Complexity: 3/10, Risk: 3/10
The `onError` handler in `src/remote/entry-factory.ts` sends a `launch-refused` notification only when the message starts with `Remote janissary speaks protocol version ` or `Remote Node.js is `. Those sentences are written in `parseHandshake` in `src/remote/protocol.ts` and in `src/remote/node-version.ts`, and the second arrives from the other host. Have `parseHandshake` return `{ error, refused: true }` for a version mismatch and for a `refusal` in the handshake, and keep plain `{ error }` for malformed input. In `src/remote/channel/index.ts`, pass the flag from the handshake failure through the private `fail` method. Add an optional `refused` field to `ChannelEnding` and a matching parameter to `failEnding` in `src/remote/channel/ending.ts`, pass it to `handlers.onError`, and widen that callback in `src/remote/channel/types.ts` to `(message: string, refused?: boolean)`. The handler in `src/remote/entry-factory.ts` then tests the flag. Nothing on the wire changes, so `REMOTE_PROTOCOL_VERSION` stays as it is. `src/remote/manager.test.ts` covers both notifications and the unrelated-failure case and must pass unedited. The handshake assertions in `src/remote/protocol.test.ts` and `src/remote/serve-start.test.ts` that compare the whole error object need the new field. Add a case with a refusal in unfamiliar wording.
The channel reports every failure as one string, so the code that reacts to a refusal has to recognize it by its text. The handshake already has a separate `refusal` field, and `parseHandshake` throws that distinction away. If a newer host words its refusal differently, or adds a third reason, the launching user gets no notification even though the message was meant for them, and `product/specs/remote-server.md` promises one.
Any refusal a peer sends will now notify, where today only the known wording does. That is intended, but it lets the remote host choose the text of a local notification, as it already can for the Node message. The early return for an entry that is already reconnecting must stay ahead of the check, or a retry loop could notify repeatedly.


* Say that a database is missing with a field on the SQL result, instead of having the SQL tab match the error sentence.
Complexity: 3/10, Risk: 3/10
`missing` in `src/plugins/sql/fold.ts` clears the grid when an error matches `/^Database "[^"]*" does not exist\./u`. That sentence is written separately in `open` in `src/database/browser.ts` and in `src/database/path-handles.ts`. Add an optional `missing?: true` to each kind of `DatabaseResultView` in `src/protocol/database.ts`. Return `{ error, missing: true }` from both places that find no file, widen the error half of `open` and `handleFor` to carry the field, and copy it into every result `DatabaseBrowser` records after a failed open: `schemaResult`, `query`, `run`, `write` and `attempted`, and the `fail` helper in `exportObject`. In `fold.ts`, change `missing` to take the answer and test the field, pass it through `foldSchema` and `foldExport`, and delete the pattern. Keep the sentence itself, which `product/specs/sql-database.md` quotes. `src/database/browser.test.ts` and `src/database/browser-faults.test.ts` cover the errors. The case in `src/plugins/sql/activate.test.ts` that drops the grid for a deleted database builds its answer by hand and needs the new field. Add one case for a file path that contains a double quote.
The host knows the file is gone but sends only a sentence, so the plugin rebuilds the fact with a pattern over user-facing text in another layer. Changing that sentence in either place would leave rows from a deleted database on screen with no failing type check, and the plugin test would still pass because it hard-codes the old wording. The pattern is already wrong for a path containing a double quote, which is a legal file name.
A result path that forgets to copy the field would keep stale rows, which is the failure this removes, and the compiler cannot catch an omitted optional field. The remote decoder in `src/remote/frame/decode-sql.ts` ignores extra fields, so nothing breaks there, but it also does not validate this one.


* Pass command completion its sources as one named object instead of thirteen positional arguments.
Complexity: 3/10, Risk: 2/10
`completeCommandLine` in `src/completion/index.ts` takes `input`, `cursorOffset`, `cwd` and then ten optional sources by position. Define `CompletionSources` in `src/completion/types.ts` with the optional fields `labels`, `connections`, `monitor`, `systemSchedule`, `files`, `modelsFor`, `policy`, `fileReadRoot`, `hostNames` and `readDirectory`. Change the signature to `completeCommandLine(input, cursorOffset, cwd, sources: CompletionSources = {})`, destructure with the defaults the parameters have now, and leave the order of the completers alone. Update the one production caller, `complete` in `src/controller/completion.ts`, to pass named fields. Update the calls in `src/completion/index.test.ts`, `src/completion/file-grep.test.ts` and `src/completion/files.test.ts` that pass anything after `cwd`. Calls with three arguments, including all of `src/completion/tilde.test.ts`, stay as they are. Change only the arguments in those tests, not what they expect. `src/controller/completion.test.ts` covers the production wiring.
Every new completion source was appended to the end of the parameter list, because no object owns what completion can draw on. Many test calls now contain runs of four to six `undefined` values just to reach `policy` or `fileReadRoot`, and a reader has to count positions to know what is being set. `labels` and `connections` are both string arrays next to each other, so swapping them compiles and offers the wrong names. The next source adds a fourteenth position.
The edit touches many test calls, and a source attached to the wrong name in one of them could leave a test passing for the wrong reason. The chain of completers still depends on its order, which this does not make any safer.


* Open a plugin tab from one named request instead of a list of positional strings and a parameter that is either a flag or an object.
Complexity: 5/10, Risk: 3/10
`openPluginTab` in `src/tab/openers.ts` takes ten positional parameters, and its wrapper in `src/tab/opening-state.ts` takes seven, the last being `naming: boolean | PluginTabPreset`. Define `PluginTabRequest` in `src/tab/openers.ts` with `pluginId`, `labelPrefix`, `instanceKey`, `schemaVersion`, `sourceLabel`, `factory`, and the optional `agentNamed` and `preset`. Make the wrapper `openPluginTab(request)`, and make the opener `openPluginTab(target, request, rows)`, with the wrapper still supplying `managers.sessions.view()` only when `agentNamed` is true. Pass `adoptMintedTab`, which has nine positional parameters, the request and the result of `withResources` in place of the separate values. Update the callers: `src/plugins/context.ts`, `src/plugins/launch-tab.ts`, `src/plugins/launch-tab-remote.ts`, both calls in `src/plugins/launch-tab-remote-reuse.ts`, and `src/agent/monitor-tab.ts`. About forty test calls also change, most of them in `src/tab/manager.test.ts` and `src/tab/opening-state.test.ts`, so add a small local helper in those two files that builds a request from defaults. Leave `addPluginTab` in `src/tab/creators.ts` for later. Those two suites and `src/plugins/launch-tab.test.ts` cover terminal adoption, grouping, workspace retention and presets, and their expectations must not change.
The function began with a few identifiers and gained launch, workspace, naming and remote options without ever getting a request type. Four of its parameters are plain strings, so swapping the instance key and the source label compiles, and the tab then opens in the wrong group or fails to be found again. The last parameter means different things by type, which hides that an agent-pool name and a preset cannot be combined. Every new launch option has to be threaded through both signatures and `adoptMintedTab`.
The steps in the opener are order-sensitive: terminals are adopted before state is published, and recording starts after adoption. The change should alter how values arrive and not when they are used. A stubbed `openPluginTab` in a test may read arguments by position, as `src/plugins/launch-tab-remote.test.ts` forwards them, and would need care.


* Have the harness launch report the tab it will open, so role attempts stop finding it by comparing tab lists before and after.
Complexity: 4/10, Risk: 4/10
The private `open` in `src/harness/manager.ts` returns an error string or `undefined`, so `openRoleAttempt` records all tab labels, calls `open`, and looks for a label that was not there before. It also passes a fifth positional callback, `roleRefused`, just to learn about a name refusal. Split `open` into a private `prepareOpen`, which does the creator lookup, `resolveOpenLabel`, the directory and the group, and returns `{ error }`, `{ refused }` or `{ label, start }`, where `start` registers the background launch, calls `spawnTab` and sets the prompt schedule. `open` calls `prepareOpen` and then `start`, and keeps its current return value for `run`, `openDelegated` and the remote-name `relaunch`. `openRoleAttempt` calls `prepareOpen`, returns the error or refusal directly, and runs `start` in a `try`, closing the known label if it throws. Have `resolveOpenLabel` return the refusal text so the `roleRefused` parameter can go, and still report it to the background run. Leave the replacement-tab search in `src/harness/role-tab-walk.ts` alone, because that handles a later refusal by a remote host. The `interactive role walk`, `delegated launch` and `launch-name clashes` groups in `src/harness/manager.test.ts` and the `openRoleAttempt` case in `src/harness/tab-spawn.test.ts` must pass unedited. Add a case where `spawnTab` throws after inserting the tab.
`open` decides the label and then discards it, so its caller recovers the answer from a side effect on shared state. That works only while exactly one tab appears during the call. If a launch ever opened a second tab first, the role walk would watch, type into, or close the wrong one. The missing result type is also why `open` has gathered five parameters, three of them optional and passed as `undefined`.
`open` is the path for typed, delegated, remote and scheduled launches, so a step moved across the split could change the order of the background report, the tab insert and the schedule. An error thrown while starting must still reach ordinary callers, because `src/harness/delegation/local-launch.ts` depends on catching it.


* Give reordering a nested tab its own method on the tab manager, instead of a second meaning for the reorder call on one very long line.
Complexity: 2/10, Risk: 1/10
`reorderTabTo` in `src/tab/manager.ts` is an overload that takes either two numbers or three identity strings. Its signatures and its body, which tests the type of each argument, share one line of more than 500 characters. Replace it with two methods, `reorderTabTo(from: number, to: number)` calling `tabOperations.reorderTabTo`, and `reorderTabToSibling(parentIdentity, sourceIdentity, destinationIdentity)` calling `tabOperations.reorderTabToSibling`. Both functions already exist in `src/tab/operations.ts`. In `src/controller/tab-adapter.ts`, which already exposes the two names separately, point `reorderTabToSibling` at the new method. If the file then exceeds the 200-line code limit, extract a cohesive group of its forwarding methods into a module, as the limit requires. Update the string-form case in `src/tab/arrange.test.ts`, and the stub and assertion in `src/controller/tab-adapter.test.ts`, to use the new name. `src/tab/operations.test.ts` covers both behaviors. The `reorderTabTo` request in `src/protocol/core-rpc.ts` keeps its two forms, so the client does not change.
The two operations differ in arguments and rules, and the layers above and below already name them separately. Only the manager merges them, in a line that looks written to stay under the file-size limit, which `ai/guidelines/code-guidelines.md` forbids. A reader cannot see from the call which operation runs, and a wrong mix of arguments does nothing instead of failing. Leaving it also shows the next person that packing a line is an acceptable way around the limit.
The change is mechanical and a missed caller fails the type check, except where a test stub is loosely typed. The file is near its limit, so the real work may be the extraction, and a poorly chosen split would only move methods around.


* Use the shared record and string-list guards in the server modules that still carry their own copies.
Complexity: 2/10, Risk: 1/10
`src/value-guards.ts` exports `isRecord` for this purpose, but identical private copies remain. Delete `isRecord` and import the shared one in `src/native-commands/decode.ts`, `src/mcp/roles-resource.ts`, `src/sandbox/role-adapter-reads.ts` and `src/remote/serve-delegation-roles.ts`. Replace the same function named `isObject` in `src/models/providers/anthropic.ts`, `src/models/providers/codex.ts` and `src/remote/frame/decode-sql.ts`. In `src/plugins/models/activate.ts`, import `isRecord` from `../api.js`, which already exports it. Then add `isStringArray(value: unknown): value is string[]` to `src/value-guards.ts` with a case in `src/value-guards.test.ts`, and use it in place of the copies in `src/memory/validate.ts`, `src/agent/names.ts`, `src/client-params/guards.ts`, `src/remote/frame/decode-acp-run.ts`, `src/remote/frame/decode-agent.ts` and `src/remote/filesystem/argument-checks.ts`, updating importers instead of re-exporting it. Leave the copies in `src/plugins/*/shared.ts`, because `ai/guidelines/plugins-tabs.md` requires those files to import nothing. Leave the two worker files under `src/file-grep/` as well. The colocated tests of the decoders cover accepted and rejected shapes and must pass unedited. `src/sandbox/role-adapter-reads.ts` has no colocated test, so check that import by type check and by the sandbox suites.
The shared module was added after many decoders existed, and the older ones were never moved over. Because plugin contracts must copy the guard, a private copy looks normal everywhere, so new server code keeps adding more under three different names. These checks guard data from other hosts, provider responses and hand-edited files. A correction to what counts as a record would have to be found in each copy, and a missed one would accept what its neighbor refuses.
The bodies are identical today, so behavior should not change. The version in `src/client-params/guards.ts` returns a plain boolean, and the narrowing one could expose a type mismatch at a caller. The copies in plugin contracts remain, so the pattern stays visible and could spread again.


* Share the project-then-home file lookup between the roles and command settings readers, which each write out the same fallback loop.
Complexity: 3/10, Risk: 3/10
`readRolesFile` in `src/plugins/roles/roles-file.ts` and `readCommandSettings` in `src/native-commands/settings-file.ts` both build a list of existing files with the project's first, try each one, remember the first problem and the last broken path, and add `showing the <source> ... file` to the message when they fall back. Add `readProjectOrHomeFile` to `src/plugins/files.ts`, beside `readJsonConfigFile`, because that is the host file module the plugin import rules allow. It takes the root, the home directory, the file name and a function that reads one path, and returns either the chosen value with its path, its source and any problem from a skipped file, or a result saying that no file exists or that every file is broken, with the path and problem. Rewrite both readers on top of it. Each keeps its own message wording, and roles keeps the creation of its default file, the `create: false` option and the handling of partly damaged files. Command settings keeps `homeRestrictionsLifted`. Leave `src/plugins/hosts/hosts-file.ts`, which reports problems for every file it reads, and `src/plugins/launcher/commands-file.ts`, which prefers the home file. `src/plugins/roles/roles-file.test.ts`, `src/native-commands/manager.test.ts` and `src/native-commands/overridden.test.ts` pin the paths and messages and must pass unedited. Add direct cases for the new function to `src/plugins/files.test.ts`.
The read and decode step was shared, but the rule for which file wins was left to each caller, and the second reader copied the first one's loop. The rule has details that are easy to get wrong, such as which path is reported as unusable when both files are broken. Command settings decide what agents may run, so a fix made only in the roles copy could leave a broken project file silently changing which restrictions apply.
A mistake here affects two features at once, including the command restrictions. The result that says no file exists must stay separate from the one that says all files are broken, or roles could write its defaults when a damaged file is present. Two other readers keep their own lookup, so the precedence rules still have to be checked in three places.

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

* Give fire-and-forget plugin intents one failure policy instead of letting each plugin tab invent its own, so a dropped connection stops producing silent no-ops and unhandled rejections. — deferred: complexity 8/10, needs a per-class visible failure surface decided and built across six tabs (local refusal lines, or disabling plugins via reportFailure on ordinary refusals) plus the contract wording it lands in, across more than ten files.

Existing Debt: `capabilities.intent` in `web/src/plugins/plugin-client-capabilities.ts` throws on any non-ok reply, but the contract documents no failure policy for fire-and-forget calls, so about seventeen call sites fire `void capabilities.intent(...)` with no rejection handler — across the diff, scripts, conversations, sessions, search, models, commands, video and schedules tabs, plus `useDiffRefresh`'s one-second interval — while sibling sites each invent a different policy: `fireIntent` in `web/src/plugins/fire-intent.ts` warns to the console, three sites catch into a local refusal line, the shell routes to `reportFailure` and disables its plugin, and the connections controller sets error state. Severity: 6/10

Existing Risk: 5/10 - While disconnected or refused, user actions in those tabs (changing the diff layout or source, opening a result, creating a conversation) silently do nothing with an unhandled rejection in the console, and the diff tab's refresh loop produces one every second, so the failure the user actually experiences depends only on which plugin they opened.

Proposal Risk: 3/10 - Routing the bare sites through the one fire-and-forget helper removes the unhandled rejections and puts the policy in a single place, but that helper's current policy is a console warning nobody sees, so migrated user-action intents would still fail invisibly until the helper itself learns a visible surface.

Proposal: Decide the policy by intent class and write it into the `intent` contract beside `TabPluginClientCapabilities` in `web/src/plugins/api.ts`: request/response callers keep awaiting and catching into their existing refusal or error surfaces (`web/src/plugins/roles/RoleCard.tsx`, `web/src/plugins/connections/useConnectionsController.ts`, `web/src/plugins/launcher/launcher-actions.ts` stay as they are), and fire-and-forget callers go through `fireIntent` in `web/src/plugins/fire-intent.ts` — extended if needed so its failure is at least as visible as the shell's `reportFailure` path in `web/src/plugins/shell/report-shell-intent-failure.ts` for actions a user just took, while background refreshes (`web/src/plugins/diff/useDiffRefresh.ts`, the models, commands, sessions and schedules refresh buttons) may stay quiet by design. Migrate the bare sites in `web/src/plugins/diff/DiffTab.tsx`, `web/src/plugins/scripts/ScriptsTab.tsx`, `web/src/plugins/conversations/ConversationList.tsx`, `web/src/plugins/sessions/SessionList.tsx`, `web/src/plugins/search/SearchTab.tsx`, `web/src/plugins/video/VideoTab.tsx` and the refresh buttons named above, keeping each tab's existing success behavior identical. Extend `web/src/plugins/fire-intent.test.ts` beyond its current console-warn pin and add one rejection test per migrated tab (the existing tab suites mock `capabilities.intent`; make one case reject and assert the chosen surface).


* Group ACP reply commands by moving `src/acp/command-*` into `src/acp/command/`.
Complexity: 5/10, Risk: 3/10
Move 4 prefixed sources from `src/acp/` into `src/acp/command/` and drop `command-` from their names. The files are `command-block.ts`, `command-example.ts`, `command-line.ts`, `command-protocol.ts`. There is no bare entry. Move 4 colocated tests with them. The tests are `command-block.test.ts`, `command-example.test.ts`, `command-line.test.ts`, `command-protocol.test.ts`. Keep `command-path.ts` and `command-path.test.ts` in `src/acp/` for executable lookup. The target directory does not exist yet. Update imports in about 22 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/acp/command-*` prefix.
The primer and examples explain the syntax that the block and line readers accept. The flat list mixes reply handling with executable lookup and makes each new reply helper repeat the prefix.
The loop could miss a fenced command if its extractor import is stale.


* Group ACP internal tool restrictions by moving `src/acp/internal-*` into `src/acp/internal/`.
Complexity: 4/10, Risk: 3/10
Move 2 prefixed sources from `src/acp/` into `src/acp/internal/` and drop `internal-` from their names. The files are `internal-tools-test-fixture.ts`, `internal-tools.ts`. There is no bare entry. Move the single colocated test, `internal-tools.test.ts`. The target directory does not exist yet. Update imports in about 8 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/acp/internal-*` prefix.
The denial policy and its independent fixture describe which built-in tools a role may use. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
Wait for a third related `internal-` source before creating the directory. The spec lookup in `src/acp/internal-tools.test.ts` uses `../../product/specs/acp.md`. Make it independent of the test directory first.


* Group ACP prompt admission and cancellation by moving `src/acp/prompt-*` into `src/acp/prompt/`.
Complexity: 5/10, Risk: 3/10
Move 2 prefixed sources from `src/acp/` into `src/acp/prompt/` and drop `prompt-` from their names. The files are `prompt-control.ts`, `prompt-state.ts`. There is no bare entry. Move the single colocated test, `prompt-control.test.ts`. The target directory does not exist yet. Update imports in about 15 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/acp/prompt-*` prefix.
The pending prompt types describe the turns that the control object releases. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A stale type import would fail compilation in the prompt runner. Wait for a third related `prompt-` source before creating the directory.


* Group ACP subagent message delivery by moving `src/acp/subagent-*` into `src/acp/subagent/`.
Complexity: 3/10, Risk: 2/10
Move 2 prefixed sources from `src/acp/` into `src/acp/subagent/` and drop `subagent-` from their names. The files are `subagent-delivery.ts`, `subagent-queue.ts`. There is no bare entry. Move 2 colocated tests with them. The tests are `subagent-delivery.test.ts`, `subagent-queue.test.ts`. The target directory does not exist yet. Update imports in about 3 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/acp/subagent-*` prefix.
The queue and its drain logic handle messages waiting for the same session. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A missed delivery import could prevent the queue from draining. Wait for a third related `subagent-` source before creating the directory.


* Group ACP tool selection by moving `src/acp/tool-*` into `src/acp/tool/`.
Complexity: 4/10, Risk: 2/10
Move 2 prefixed sources from `src/acp/` into `src/acp/tool/` and drop `tool-` from their names. The files are `tool-primers.ts`, `tool-table.ts`. There is no bare entry. Move 2 colocated tests with them. The tests are `tool-primers.test.ts`, `tool-table.test.ts`. The target directory does not exist yet. Update imports in about 8 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/acp/tool-*` prefix.
The tool table uses the web and speech primers to describe available commands. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A missed primer import could leave a tool without instructions. Wait for a third related `tool-` source before creating the directory.


* Group nested agent runs by moving `src/agent/nested-*` into `src/agent/nested/`.
Complexity: 3/10, Risk: 2/10
Move 2 prefixed sources from `src/agent/` into `src/agent/nested/` and drop `nested-` from their names. The files are `nested-policy.ts`, `nested-run.ts`. There is no bare entry. There are no colocated tests. The target directory does not exist yet. Update imports in about 2 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/agent/nested-*` prefix.
The policy limits a child to its parent's grants and the run helpers track that child. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A stale import could stop child runs from starting. Wait for a third related `nested-` source before creating the directory.


* Group local agent workspaces by moving `src/agent/workspace-*` into `src/agent/workspace/`.
Complexity: 3/10, Risk: 2/10
Move 2 prefixed sources from `src/agent/` into `src/agent/workspace/` and drop `workspace-` from their names. The files are `workspace-execution.ts`, `workspace-types.ts`. There is no bare entry. Move the single colocated test, `workspace-execution.test.ts`. The target directory does not exist yet. Update imports in about 3 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/agent/workspace-*` prefix.
The execution module consumes the workspace and launch types to start a run. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A missed type path would surface during compilation. Wait for a third related `workspace-` source before creating the directory.


* Group browser sessions for end-to-end testing by moving `src/browser/e2e-*` into `src/browser/e2e/`.
Complexity: 6/10, Risk: 6/10
Move 14 prefixed sources from `src/browser/` into `src/browser/e2e/` and drop `e2e-` from their names. The files are `e2e-child-command.ts`, `e2e-child.ts`, `e2e-exit.ts`, `e2e-frame-filter.ts`, `e2e-guard.ts`, `e2e-loopback.ts`, `e2e-ports.ts`, `e2e-ready.ts`, `e2e-refusal.ts`, `e2e-scratch.ts`, `e2e-server-test-fixture.ts`, `e2e-server.ts`, `e2e-session.ts`, `e2e-spawn.ts`. There is no bare entry. Move 11 colocated tests with them. The tests are `e2e-child-command.test.ts`, `e2e-child.test.ts`, `e2e-exit.test.ts`, `e2e-frame-filter.test.ts`, `e2e-guard.test.ts`, `e2e-ports.test.ts`, `e2e-ready.test.ts`, `e2e-scratch.test.ts`, `e2e-server-launch.test.ts`, `e2e-server-lazy.test.ts`, `e2e-server-lifecycle.test.ts`. The target directory does not exist yet. Update imports in about 11 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/browser/e2e-*` prefix.
Child launch, port allocation, frame filtering and session cleanup all serve the same browser endpoint. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
The child could start from the wrong installation or fail to find the entry point. First make `src/browser/e2e-child-command.ts` locate `main.ts` or `main.js` independently of the caller's depth. `src/browser/e2e-spawn.ts` also walks up twice to find the installation. Adapt that lookup and the path fixtures in `src/browser/e2e-child-command.test.ts` before moving.


* Group Chrome DevTools Protocol window control by moving `src/cdp-*` into `src/cdp/`.
Complexity: 3/10, Risk: 2/10
Move 2 prefixed sources from `src/` into `src/cdp/` and drop `cdp-` from their names. The files are `cdp-pipe.ts`, `cdp-window-resize.ts`. There is no bare entry. Move 2 colocated tests with them. The tests are `cdp-pipe.test.ts`, `cdp-window-resize.test.ts`. The target directory does not exist yet. Update imports in about 3 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/cdp-*` prefix.
The resize helper uses the pipe to read and set the app window bounds. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A stale pipe import would break window resizing. Wait for a third related `cdp-` source before creating the directory.


* Group CLI argument handling by moving `src/cli-*` into `src/cli/`.
Complexity: 4/10, Risk: 3/10
Move 2 prefixed sources from `src/` into `src/cli/` and drop `cli-` from their names. The files are `cli-args.ts`, `cli-info.ts`. There is no bare entry. Move the single colocated test, `cli-args.test.ts`. The target directory does not exist yet. Update imports in about 3 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/cli-*` prefix.
The parser and usage text describe the same flags and subcommands. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
Version reporting depends on the package manifest's location. Wait for a third related `cli-` source before creating the directory. First decouple the `../package.json` lookups in `src/cli-info.ts` and `src/cli-args.test.ts` from their directory depth.


* Group quoted command tokens by moving `src/command/quoted-*` into `src/command/quoted/`.
Complexity: 4/10, Risk: 2/10
Move 2 prefixed sources from `src/command/` into `src/command/quoted/` and drop `quoted-` from their names. The files are `quoted-token.ts`, `quoted-words.ts`. There is no bare entry. There are no colocated tests. The target directory does not exist yet. Update imports in about 10 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/command/quoted-*` prefix.
The word reader uses the token scanner to preserve quoted arguments. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A missed scanner import would break quoted paths. Wait for a third related `quoted-` source before creating the directory.


* Group command name completion by moving `src/completion/command-*` into `src/completion/command/`.
Complexity: 4/10, Risk: 2/10
Move 2 prefixed sources from `src/completion/` into `src/completion/command/` and drop `command-` from their names. The files are `command-names.ts`, `command-policy.ts`. There is no bare entry. Move the single colocated test, `command-policy.test.ts`. The target directory does not exist yet. Update imports in about 13 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/completion/command-*` prefix.
The name completer uses the policy to filter candidates by availability. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A stale policy import would prevent disabled commands from being filtered. Wait for a third related `command-` source before creating the directory.


* Group file command completion by moving `src/completion/file-*` into `src/completion/file/`.
Complexity: 3/10, Risk: 3/10
Move 2 prefixed sources from `src/completion/` into `src/completion/file/` and drop `file-` from their names. The files are `file-grep.ts`, `file-read.ts`. There is no bare entry. Move 2 colocated tests with them. The tests are `file-grep.test.ts`, `file-read.test.ts`. The target directory does not exist yet. Update imports in one other file. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/completion/file-*` prefix.
The read completer delegates grep arguments to the grep completer. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A stale import would interrupt flag or path completion. Wait for a third related `file-` source before creating the directory. The proposal to define file and web command flags once rewrites `src/completion/file-read.ts` and `src/completion/file-grep.ts`. Settle that proposal and refresh its paths first.


* Group controller setup by moving `src/controller/create-*` into `src/controller/create/`.
Complexity: 3/10, Risk: 2/10
Move 2 prefixed sources from `src/controller/` into `src/controller/create/` and drop `create-` from their names. The files are `create-adapters.ts`, `create-managers.ts`. There is no bare entry. Move 2 colocated tests with them. The tests are `create-adapters.test.ts`, `create-managers.test.ts`. The target directory does not exist yet. Update imports in about 2 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/controller/create-*` prefix.
The manager factory assembles the services that the adapters expose to the controller. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A missed factory import could stop controller initialization. Wait for a third related `create-` source before creating the directory.


* Group file command output by moving `src/file-*` into `src/file/`.
Complexity: 3/10, Risk: 2/10
Move 2 prefixed sources from `src/` into `src/file/` and drop `file-` from their names. The files are `file-failure.ts`, `file-row.ts`. There is no bare entry. Move 2 colocated tests with them. The tests are `file-failure.test.ts`, `file-row.test.ts`. The target directory does not exist yet. Update imports in about 6 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/file-*` prefix.
The list and stat commands use both the failure formatter and the metadata row formatter. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A missed formatter import could break file listings. Wait for a third related `file-` source before creating the directory.


* Group grep worker filtering by moving `src/file-grep/filter-*` into `src/file-grep/filter/`.
Complexity: 4/10, Risk: 4/10
Move 3 prefixed sources from `src/file-grep/` into `src/file-grep/filter/` and drop `filter-` from their names. The files are `filter-worker-entry.ts`, `filter-worker-protocol.ts`, `filter-worker.ts`. There is no bare entry. Move the single colocated test, `filter-worker.test.ts`. The target directory does not exist yet. Update imports in one other file. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/file-grep/filter-*` prefix.
The worker client, entry point and message types implement one path filter. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
The worker could fail to load in either the source or compiled tree. First make `src/file-grep/filter-worker.ts` resolve the renamed `worker-entry.ts` and `worker-entry.js` URLs. Update the old paths in `src/file-grep/filter-worker.test.ts` and `src/file-grep/grep.test.ts` before moving.


* Group file mutation tracking by moving `src/file-navigator/file-*` into `src/file-navigator/file/`.
Complexity: 6/10, Risk: 3/10
Move 2 prefixed sources from `src/file-navigator/` into `src/file-navigator/file/` and drop `file-` from their names. The files are `file-identity.ts`, `file-operation-result.ts`. There is no bare entry. Move the single colocated test, `file-operation-result.test.ts`. The target directory does not exist yet. Update imports in about 47 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/file-navigator/file-*` prefix.
The navigator records file identities for undo and uses operation results to report failed moves and copies. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A missed result import could interrupt refusal reporting across file commands. Wait for a third related `file-` source before creating the directory. The shared file-operations proposal assigns `src/file-navigator/file-operation-result.ts` and `src/file-navigator/file-operation-result.test.ts` to `src/file-operations/`. Decide their destination first. That move would leave only `file-identity.ts` here.


* Group navigator filesystem access by moving `src/file-navigator/filesystem-*` into `src/file-navigator/filesystem/`.
Complexity: 6/10, Risk: 3/10
Move 2 prefixed sources from `src/file-navigator/` into `src/file-navigator/filesystem/` and drop `filesystem-` from their names. The files are `filesystem-cache.ts`, `filesystem-port.ts`. Rename the bare entry `filesystem.ts` to `index.ts`. Move 4 colocated tests with them, renaming `filesystem.test.ts` to `index.test.ts`. The tests are `filesystem-cache.test.ts`, `filesystem-port-policy.test.ts`, `filesystem-port.test.ts`, `filesystem.test.ts`. The target directory does not exist yet. Update imports in about 51 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/file-navigator/filesystem-*` prefix.
The local operations, filesystem port and listing cache serve the same tree and its mutations. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A missed port import could prevent a navigator from opening. Wait for a third related `filesystem-` source before creating the directory.


* Group navigator Git status by moving `src/file-navigator/git-*` into `src/file-navigator/git/`.
Complexity: 3/10, Risk: 2/10
Move 2 prefixed sources from `src/file-navigator/` into `src/file-navigator/git/` and drop `git-` from their names. The files are `git-mark.ts`, `git-refresh.ts`. There is no bare entry. There are no colocated tests. The target directory does not exist yet. Update imports in about 3 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/file-navigator/git-*` prefix.
The refresh gathers repository status and the marking helper applies it to tree rows. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A stale import could prevent status badges from appearing. Wait for a third related `git-` source before creating the directory.


* Group navigator view commands by moving `src/file-navigator/view-*` into `src/file-navigator/view/`.
Complexity: 3/10, Risk: 2/10
Move 2 prefixed sources from `src/file-navigator/` into `src/file-navigator/view/` and drop `view-` from their names. The files are `view-args.ts`, `view-paths.ts`. There is no bare entry. Move the single colocated test, `view-paths.test.ts`. The target directory does not exist yet. Update imports in about 5 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/file-navigator/view-*` prefix.
The argument reader parses view steps and the path helper resolves their targets in the same tree. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A stale path import could break cursor movement. Wait for a third related `view-` source before creating the directory.


* Group patch volume case sensitivity by moving `src/file-patch/volume-*` into `src/file-patch/volume/`.
Complexity: 3/10, Risk: 2/10
Move 2 prefixed sources from `src/file-patch/` into `src/file-patch/volume/` and drop `volume-` from their names. The files are `volume-case-test-fixture.ts`, `volume-case.ts`. There is no bare entry. There are no colocated tests. The target directory does not exist yet. Update imports in about 4 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/file-patch/volume-*` prefix.
The patch view probes case sensitivity and the fixture checks the same property independently. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A stale fixture import would prevent the case-sensitive tests from loading. Wait for a third related `volume-` source before creating the directory.


* Group harness browser lifecycle by moving `src/harness/browser-*` into `src/harness/browser/`.
Complexity: 3/10, Risk: 2/10
Move 2 prefixed sources from `src/harness/` into `src/harness/browser/` and drop `browser-` from their names. The files are `browser-gone.ts`, `browser-started.ts`. There is no bare entry. Move the single colocated test, `browser-started.test.ts`. The target directory does not exist yet. Update imports in one other file. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/harness/browser-*` prefix.
The two reporters announce a browser starting and disappearing for the same harness. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A stale import could suppress a browser status update. Wait for a third related `browser-` source before creating the directory.


* Group asciicast recording by moving `src/harness/cast-*` into `src/harness/cast/`.
Complexity: 3/10, Risk: 2/10
Move 2 prefixed sources from `src/harness/` into `src/harness/cast/` and drop `cast-` from their names. The files are `cast-header.ts`, `cast-interval-clock.ts`. There is no bare entry. Move the single colocated test, `cast-header.test.ts`. The target directory does not exist yet. Update imports in about 2 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/harness/cast-*` prefix.
The header and interval clock encode the metadata and timings for the same recording format. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A stale clock import could interrupt recording. Wait for a third related `cast-` source before creating the directory.


* Group Claude screen detection by moving `src/harness/claude-*` into `src/harness/claude/`.
Complexity: 4/10, Risk: 2/10
Move 2 prefixed sources from `src/harness/` into `src/harness/claude/` and drop `claude-` from their names. The files are `claude-continuation.ts`, `claude-permission-gate.ts`. There is no bare entry. There are no colocated tests. The target directory does not exist yet. Update imports in about 7 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/harness/claude-*` prefix.
Both observers interpret Claude's screen to determine whether a turn can proceed after a limit or a permission prompt. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A missed observer import could prevent a delegated turn from advancing. Wait for a third related `claude-` source before creating the directory.


* Group Codex permission handling by moving `src/harness/codex-*` into `src/harness/codex/`.
Complexity: 3/10, Risk: 2/10
Move 2 prefixed sources from `src/harness/` into `src/harness/codex/` and drop `codex-` from their names. The files are `codex-permission-gate.ts`, `codex-workspace-trust.ts`. There is no bare entry. Move the single colocated test, `codex-permission-gate.test.ts`. The target directory does not exist yet. Update imports in about 3 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/harness/codex-*` prefix.
The workspace trust wrapper and approval detector handle permission prompts at launch and during a turn. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A stale import could leave a Codex prompt waiting for input. Wait for a third related `codex-` source before creating the directory.


* Group delegation caller delivery by moving `src/harness/delegation/caller-*` into `src/harness/delegation/caller/`.
Complexity: 4/10, Risk: 2/10
Move 2 prefixed sources from `src/harness/delegation/` into `src/harness/delegation/caller/` and drop `caller-` from their names. The files are `caller-question.ts`, `caller-writes.ts`. There is no bare entry. There are no colocated tests. The target directory does not exist yet. Update imports in about 13 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/harness/delegation/caller-*` prefix.
The caller question flow and write queue coordinate messages sent back to the requesting session. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A stale queue import could interrupt clarification delivery. Wait for a third related `caller-` source before creating the directory.


* Group OpenCode delegation sessions by moving `src/harness/delegation/opencode-*` into `src/harness/delegation/opencode/`.
Complexity: 4/10, Risk: 2/10
Move 2 prefixed sources from `src/harness/delegation/` into `src/harness/delegation/opencode/` and drop `opencode-` from their names. The files are `opencode-api.ts`, `opencode-session.ts`. There is no bare entry. Move the single colocated test, `opencode-api.test.ts`. The target directory does not exist yet. Update imports in about 11 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/harness/delegation/opencode-*` prefix.
The API runner supplies session data for delegated session selection. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A stale API import could prevent the child session from being selected. Wait for a third related `opencode-` source before creating the directory.


* Group delegated role attempts by moving `src/harness/delegation/role-*` into `src/harness/delegation/role/`.
Complexity: 4/10, Risk: 2/10
Move 2 prefixed sources from `src/harness/delegation/` into `src/harness/delegation/role/` and drop `role-` from their names. The files are `role-walk-classify.ts`, `role-walk.ts`. There is no bare entry. Move 2 colocated tests with them. The tests are `role-walk-classify.test.ts`, `role-walk.test.ts`. The target directory does not exist yet. Update imports in about 8 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/harness/delegation/role-*` prefix.
The role walk uses signal classification to decide when to advance to the next entry. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A missed classifier import could interrupt fallback. Wait for a third related `role-` source before creating the directory.


* Group harness launch preparation by moving `src/harness/launch-*` into `src/harness/launch/`.
Complexity: 3/10, Risk: 2/10
Move 2 prefixed sources from `src/harness/` into `src/harness/launch/` and drop `launch-` from their names. The files are `launch-dialog.ts`, `launch-dir.ts`. There is no bare entry. Move the single colocated test, `launch-dir.test.ts`. The target directory does not exist yet. Update imports in one other file. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/harness/launch-*` prefix.
The dialog provides launch choices and the directory resolver prepares the workspace for that launch. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A stale resolver import could prevent a harness from starting. Wait for a third related `launch-` source before creating the directory.


* Group OpenCode harness integration by moving `src/harness/opencode-*` into `src/harness/opencode/`.
Complexity: 4/10, Risk: 2/10
Move 2 prefixed sources from `src/harness/` into `src/harness/opencode/` and drop `opencode-` from their names. The files are `opencode-config.ts`, `opencode-permission-gate.ts`. There is no bare entry. Move 2 colocated tests with them. The tests are `opencode-config.test.ts`, `opencode-permission-gate.test.ts`. The target directory does not exist yet. Update imports in about 7 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/harness/opencode-*` prefix.
The launch configuration supplies the model and effort while the permission detector interprets the resulting session's prompts. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A missed detector import could prevent automatic approval. Wait for a third related `opencode-` source before creating the directory.


* Group harness runtime storage by moving `src/harness/runtime-*` into `src/harness/runtime/`.
Complexity: 3/10, Risk: 2/10
Move 2 prefixed sources from `src/harness/` into `src/harness/runtime/` and drop `runtime-` from their names. The files are `runtime-access.ts`, `runtime-registry.ts`. Rename the bare entry `runtime.ts` to `index.ts`. Move the single colocated test, `runtime-registry.test.ts`. The target directory does not exist yet. Update imports in about 6 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/harness/runtime-*` prefix.
The runtime record, registry and accessors expose live resources for each harness. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A missed registry import could prevent access to a recording. Wait for a third related `runtime-` source before creating the directory.


* Group harness tab creation by moving `src/harness/tab-*` into `src/harness/tab/`.
Complexity: 3/10, Risk: 2/10
Move 2 prefixed sources from `src/harness/` into `src/harness/tab/` and drop `tab-` from their names. The files are `tab-record.ts`, `tab-spawn.ts`. There is no bare entry. Move the single colocated test, `tab-spawn.test.ts`. The target directory does not exist yet. Update imports in one other file. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/harness/tab-*` prefix.
The spawn path creates the initial tab record before starting the process. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A missed record import could prevent new tabs from opening. Wait for a third related `tab-` source before creating the directory.


* Group help page lookup by moving `src/help-*` into `src/help/`.
Complexity: 3/10, Risk: 2/10
Move 2 prefixed sources from `src/` into `src/help/` and drop `help-` from their names. The files are `help-page-files.ts`, `help-pages.ts`. There is no bare entry. Move the single colocated test, `help-pages.test.ts`. The target directory does not exist yet. Update imports in about 3 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/help-*` prefix.
The page reader uses the file helper to find readable help pages. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A stale lookup import could break help navigation. Wait for a third related `help-` source before creating the directory.


* Group MCP catalog publication by moving `src/mcp/catalog-*` into `src/mcp/catalog/`.
Complexity: 4/10, Risk: 2/10
Move 2 prefixed sources from `src/mcp/` into `src/mcp/catalog/` and drop `catalog-` from their names. The files are `catalog-resource.ts`, `catalog-updates.ts`. There is no bare entry. Move 2 colocated tests with them. The tests are `catalog-resource.test.ts`, `catalog-updates.test.ts`. The target directory does not exist yet. Update imports in about 9 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/mcp/catalog-*` prefix.
The resource registration and update forwarder expose the same catalog to clients. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A missed subscription import could leave clients with stale choices. Wait for a third related `catalog-` source before creating the directory.


* Group MCP speech requests by moving `src/mcp/tts-*` into `src/mcp/tts/`.
Complexity: 4/10, Risk: 2/10
Move 2 prefixed sources from `src/mcp/` into `src/mcp/tts/` and drop `tts-` from their names. The files are `tts-executor.ts`, `tts-tool.ts`. There is no bare entry. Move 2 colocated tests with them. The tests are `tts-executor.test.ts`, `tts-tool.test.ts`. The target directory does not exist yet. Update imports in about 7 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/mcp/tts-*` prefix.
The tool schema and executor validate and run speech requests. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A missed schema import could prevent speech requests from reaching the provider. Wait for a third related `tts-` source before creating the directory.


* Group MCP web requests by moving `src/mcp/web-*` into `src/mcp/web/`.
Complexity: 4/10, Risk: 2/10
Move 2 prefixed sources from `src/mcp/` into `src/mcp/web/` and drop `web-` from their names. The files are `web-executor.ts`, `web-tool.ts`. There is no bare entry. Move 2 colocated tests with them. The tests are `web-executor.test.ts`, `web-tool.test.ts`. The target directory does not exist yet. Update imports in about 9 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/mcp/web-*` prefix.
The tool schema and executor validate and run web requests. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A stale executor import could interrupt web tool calls. Wait for a third related `web-` source before creating the directory.


* Group harness monitor feeds by moving `src/monitor/harness-*` into `src/monitor/harness/`.
Complexity: 3/10, Risk: 2/10
Move 2 prefixed sources from `src/monitor/` into `src/monitor/harness/` and drop `harness-` from their names. The files are `harness-feed.ts`, `harness-transcript-feed.ts`. There is no bare entry. Move 2 colocated tests with them. The tests are `harness-feed.test.ts`, `harness-transcript-feed.test.ts`. The target directory does not exist yet. Update imports in one other file. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/monitor/harness-*` prefix.
The screen and transcript readers supply the monitor's harness entries. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A missed feed import could hide new activity. Wait for a third related `harness-` source before creating the directory.


* Group native command settings by moving `src/native-commands/settings-*` into `src/native-commands/settings/`.
Complexity: 5/10, Risk: 3/10
Move 2 prefixed sources from `src/native-commands/` into `src/native-commands/settings/` and drop `settings-` from their names. The files are `settings-file.ts`, `settings-types.ts`. There is no bare entry. There are no colocated tests. The target directory does not exist yet. Update imports in about 16 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/native-commands/settings-*` prefix.
The file reader and writer use the same settings types for snapshots and edits. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A stale type path would surface in command settings consumers. Wait for a third related `settings-` source before creating the directory.


* Group file opening by moving `src/open/file-*` into `src/open/file/`.
Complexity: 4/10, Risk: 2/10
Move 2 prefixed sources from `src/open/` into `src/open/file/` and drop `file-` from their names. The files are `file-command.ts`, `file-manager.ts`. There is no bare entry. Move the single colocated test, `file-manager.test.ts`. The target directory does not exist yet. Update imports in about 7 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/open/file-*` prefix.
The manager delegates command resolution and dispatch to the extracted command handler. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A missed handler import could prevent a file from opening. Wait for a third related `file-` source before creating the directory.


* Group the server plugin contract by moving `src/plugins/api-*` into `src/plugins/api/`.
Complexity: 7/10, Risk: 6/10
Move 12 prefixed sources from `src/plugins/` into `src/plugins/api/` and drop `api-` from their names. The files are `api-capabilities.ts`, `api-host-state.ts`, `api-launch.ts`, `api-origin-tab.ts`, `api-own-tab.ts`, `api-project.ts`, `api-remote-workspace.ts`, `api-topic-action-capability.ts`, `api-topics-commands.ts`, `api-topics-connections.ts`, `api-topics-models.ts`, `api-topics.ts`. Rename the bare entry `api.ts` to `index.ts`. Move 3 colocated tests with them. The tests are `api-contract.test.ts`, `api-topic-action-capability.test.ts`, `api-topics.test.ts`. The target directory does not exist yet. Update imports in about 246 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/plugins/api-*` prefix.
The API entry, capability definitions, launch types and topic contracts describe the same host surface. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A stale contract path could prevent bundled plugins from loading. The proposal to retire `promptAcp` edits `src/plugins/api.ts` and `src/plugins/api-capabilities.ts`. Settle it first. `eslint.config.mjs` exempts `src/plugins/api.ts` from the re-export rule. Update that exception and the plugin import rules in `eslint.plugin-boundaries.mjs` for `api/index.js`. Make `src/plugins/api-contract.test.ts` find the plugin root. Update the `src/plugins/api.ts` reads in `web/src/plugins/commands/chunk-imports.test.ts`, `web/src/plugins/models/chunk-imports.test.ts` and `web/src/plugins/roles/chunk-imports.test.ts`. Update the `../api.js` matcher in the contract test and settle how the frozen `src/plugins/fixture-v1/activate.ts` can keep importing the API before relocating it.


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


* Group plugin declaration helpers by moving `src/plugins/define-*` into `src/plugins/define/`.
Complexity: 4/10, Risk: 3/10
Move 2 prefixed sources from `src/plugins/` into `src/plugins/define/` and drop `define-` from their names. The files are `define-intents.ts`, `define-list-tab.ts`. There is no bare entry. Move 2 colocated tests with them. The tests are `define-intents.test.ts`, `define-list-tab.test.ts`. The target directory does not exist yet. Update imports in one other file. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/plugins/define-*` prefix.
The intent and list tab builders let a plugin declare its handlers and presentation. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A missed builder import could break plugin registration. Wait for a third related `define-` source before creating the directory. First adapt `eslint.plugin-boundaries.mjs` for host helpers under `src/plugins/define/`. The current rule would reject the imports from `src/plugins/api.ts` and the helpers' access to the host API.


* Group diff context expansion by moving `src/plugins/diff/context-*` into `src/plugins/diff/context/`.
Complexity: 4/10, Risk: 3/10
Move 2 prefixed sources from `src/plugins/diff/` into `src/plugins/diff/context/` and drop `context-` from their names. The files are `context-diff.ts`, `context-results.ts`. There is no bare entry. Move 2 colocated tests with them. The tests are `context-cancellation.test.ts`, `context-diff.test.ts`. The target directory does not exist yet. Update imports in about 2 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/plugins/diff/context-*` prefix.
The expansion helper reads full files while the result helper preserves context errors. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A stale import could prevent a diff from expanding. Wait for a third related `context-` source before creating the directory. First extend `eslint.plugin-boundaries.mjs` for `src/plugins/diff/context/diff.ts` to reach `src/error-text.ts`, `src/plugins/diff/git.ts` and `src/plugins/diff/parse-diff.ts` from the deeper directory.


* Group plugin host lifecycle by moving `src/plugins/host-*` into `src/plugins/host/`.
Complexity: 6/10, Risk: 4/10
Move 4 prefixed sources from `src/plugins/` into `src/plugins/host/` and drop `host-` from their names. The files are `host-channels.ts`, `host-dispose.ts`, `host-records.ts`, `host-state.ts`. Rename the bare entry `host.ts` to `index.ts`. Move 2 colocated tests with them, renaming `host.test.ts` to `index.test.ts`. The tests are `host-state.test.ts`, `host.test.ts`. The target directory does not exist yet. Update imports in about 30 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/plugins/host-*` prefix.
The host builds records, subscribes to channels, publishes state and disposes activations. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A missed import could prevent the host from starting or releasing resources. First adapt the host rules in `eslint.plugin-boundaries.mjs` for `src/plugins/host/` and its callers, including the `src/plugins/host.ts` cases in `src/eslint-plugin-boundaries.test.ts`. Make `src/plugins/host.test.ts` resolve `src/plugins/catalog.ts` independently of its own location.


* Group saved host storage by moving `src/plugins/hosts/hosts-*` into `src/plugins/hosts/hosts/`.
Complexity: 5/10, Risk: 3/10
Move 2 prefixed sources from `src/plugins/hosts/` into `src/plugins/hosts/hosts/` and drop `hosts-` from their names. The files are `hosts-file.ts`, `hosts-values.ts`. There is no bare entry. Move 2 colocated tests with them. The tests are `hosts-file.test.ts`, `hosts-values.test.ts`. The target directory does not exist yet. Update imports in about 17 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/plugins/hosts/hosts-*` prefix.
The file reader and writer use the value decoder to validate the saved host catalog. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A stale decoder import could interrupt catalog loading. Wait for a third related `hosts-` source before creating the directory. First adjust `eslint.plugin-boundaries.mjs` so the two files under `src/plugins/hosts/hosts/` can still reach `src/plugins/files.ts` and `src/plugins/api.ts`.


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


* Group model notifications by moving `src/plugins/models-*` into `src/plugins/models/`.
Complexity: 4/10, Risk: 3/10
Move the single prefixed source from `src/plugins/` into `src/plugins/models/` and drop `models-` from its name. The source is `models-topic.ts`. There is no bare entry. There are no colocated tests. The target directory already exists. It contains the models tab's activation, manifest and shared payload. The adapter supplies that payload. Update imports in one other file. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/plugins/models-*` prefix.
The adapter reads model groups and handles actions for the models tab. Keeping the adapter outside the directory makes it harder to find the full feature and gives new helpers two possible homes.
A stale subscription could leave the model list out of date. First adapt `eslint.plugin-boundaries.mjs` for the host adapter in `src/plugins/models/`. The current rules would reject the import from `src/plugins/topics.ts` and the adapter's access to `src/managers.ts`.


* Group plugin origin workspaces by moving `src/plugins/origin-*` into `src/plugins/origin/`.
Complexity: 4/10, Risk: 3/10
Move 3 prefixed sources from `src/plugins/` into `src/plugins/origin/` and drop `origin-` from their names. The files are `origin-workspace-kinds.ts`, `origin-workspace-records.ts`, `origin-workspace.ts`. There is no bare entry. Move the single colocated test, `origin-workspace.test.ts`. The target directory does not exist yet. Update imports in about 3 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/plugins/origin-*` prefix.
The resolver chooses a workspace from tab kinds and local or remote records. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A stale resolver import could prevent a plugin from finding its origin workspace. First adapt `eslint.plugin-boundaries.mjs` for `src/plugins/origin/` and its host callers. The rules would reject the import from `src/plugins/line-capabilities.ts` and the resolver's access to `src/tab/types.ts`.


* Group plugin tab ownership by moving `src/plugins/own-*` into `src/plugins/own/`.
Complexity: 4/10, Risk: 3/10
Move 2 prefixed sources from `src/plugins/` into `src/plugins/own/` and drop `own-` from their names. The files are `own-tab-capabilities.ts`, `own-tab.ts`. There is no bare entry. There are no colocated tests. The target directory does not exist yet. Update imports in about 5 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/plugins/own-*` prefix.
The capability implementation uses the ownership check before acting on a tab. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A stale check import could block tab actions. Wait for a third related `own-` source before creating the directory. First allow host helpers under `src/plugins/own/` in `eslint.plugin-boundaries.mjs` so `src/plugins/context.ts` can import them and they can access `src/tab/lookup.ts`.


* Group plugin command queues by moving `src/plugins/queue-*` into `src/plugins/queue/`.
Complexity: 4/10, Risk: 3/10
Move 2 prefixed sources from `src/plugins/` into `src/plugins/queue/` and drop `queue-` from their names. The files are `queue-capabilities.ts`, `queue-capability-types.ts`. There is no bare entry. There are no colocated tests. The target directory does not exist yet. Update imports in about 3 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/plugins/queue-*` prefix.
The queue capability functions implement the accompanying receipt and command types. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A missed type path would surface when compiling the plugin API. Wait for a third related `queue-` source before creating the directory. First allow host helpers under `src/plugins/queue/` in `eslint.plugin-boundaries.mjs` so `src/plugins/api.ts` and `src/plugins/context.ts` can import them and they can access `src/command-queue/receipts.ts`.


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


* Group SQL tab opening by moving `src/plugins/sql/open-*` into `src/plugins/sql/open/`.
Complexity: 4/10, Risk: 3/10
Move 2 prefixed sources from `src/plugins/sql/` into `src/plugins/sql/open/` and drop `open-` from their names. The files are `open-sibling.ts`, `open-tab.ts`. There is no bare entry. Move the single colocated test, `open-tab.test.ts`. The target directory does not exist yet. Update imports in about 2 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/plugins/sql/open-*` prefix.
The database opener and sibling helper select the tab for a database or memory store. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A stale import could prevent a sibling tab from opening. Wait for a third related `open-` source before creating the directory. First allow `src/plugins/sql/open/` to reach `src/plugins/sql/tabs.ts` and `src/plugins/api.ts` in `eslint.plugin-boundaries.mjs`.


* Group video snapshots by moving `src/plugins/video/snapshot-*` into `src/plugins/video/snapshot/`.
Complexity: 4/10, Risk: 3/10
Move 2 prefixed sources from `src/plugins/video/` into `src/plugins/video/snapshot/` and drop `snapshot-` from their names. The files are `snapshot-ffmpeg.ts`, `snapshot-parse.ts`. Rename the bare entry `snapshot.ts` to `index.ts`. Move 3 colocated tests with them, renaming `snapshot.test.ts` to `index.test.ts`. The tests are `snapshot-ffmpeg.test.ts`, `snapshot-parse.test.ts`, `snapshot.test.ts`. The target directory does not exist yet. Update imports in one other file. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/plugins/video/snapshot-*` prefix.
The command parser and frame extractor support the snapshot entry point. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A missed extractor import could prevent a video frame from being saved. Wait for a third related `snapshot-` source before creating the directory. First allow `src/plugins/video/snapshot/index.ts` to reach `src/plugins/api.ts` in `eslint.plugin-boundaries.mjs`.


* Group project initialization by moving `src/project/init-*` into `src/project/init/`.
Complexity: 4/10, Risk: 4/10
Move 2 prefixed sources from `src/project/` into `src/project/init/` and drop `init-` from their names. The files are `init-command.ts`, `init-commit.ts`. Rename the bare entry `init.ts` to `index.ts`. Move 3 colocated tests with them, renaming `init.test.ts` to `index.test.ts`. The tests are `init-command.test.ts`, `init-commit.test.ts`, `init.test.ts`. The target directory does not exist yet. Update imports in one other file. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/project/init-*` prefix.
The command scaffolds project files and offers to commit the edits. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
The initializer could look for the settings templates in the wrong directory. Wait for a third related `init-` source before creating the directory. First make the `../..` template lookups in `src/project/init.ts` and `src/project/init.test.ts` independent of the module depth so they still find `.codex/` and `.claude/`.


* Group question commands by moving `src/question-*` into `src/question/`.
Complexity: 3/10, Risk: 2/10
Move 2 prefixed sources from `src/` into `src/question/` and drop `question-` from their names. The files are `question-batch-command.ts`, `question-command.ts`. There is no bare entry. Move 2 colocated tests with them. The tests are `question-batch-command.test.ts`, `question-command.test.ts`. The target directory does not exist yet. Update imports in about 6 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/question-*` prefix.
The command handler reads both single and batch questions. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A stale parser import could prevent a batch from opening. Wait for a third related `question-` source before creating the directory.


* Group remote ACP sessions by moving `src/remote/acp-*` into `src/remote/acp/`.
Complexity: 5/10, Risk: 3/10
Move 2 prefixed sources from `src/remote/` into `src/remote/acp/` and drop `acp-` from their names. The files are `acp-session-run.ts`, `acp-session.ts`. There is no bare entry. Move the single colocated test, `acp-session.test.ts`. The target directory does not exist yet. Update imports in about 16 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/remote/acp-*` prefix.
The session and run modules carry ACP turns across the remote channel. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A missed run import could interrupt a remote reply. Wait for a third related `acp-` source before creating the directory.


* Group remote SQL replies by moving `src/remote/channel/sql-*` into `src/remote/channel/sql/`.
Complexity: 3/10, Risk: 2/10
Move 2 prefixed sources from `src/remote/channel/` into `src/remote/channel/sql/` and drop `sql-` from their names. The files are `sql-artifact-staging.ts`, `sql-requests.ts`. There is no bare entry. Move 2 colocated tests with them. The tests are `sql-artifact-staging.test.ts`, `sql-requests.test.ts`. The target directory does not exist yet. Update imports in about 2 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/remote/channel/sql-*` prefix.
The request tracker and artifact staging code assemble SQL replies for the requesting tab. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A stale staging import could interrupt a large result transfer. Wait for a third related `sql-` source before creating the directory.


* Group remote entry setup by moving `src/remote/entry-*` into `src/remote/entry/`.
Complexity: 3/10, Risk: 2/10
Move 2 prefixed sources from `src/remote/` into `src/remote/entry/` and drop `entry-` from their names. The files are `entry-factory.ts`, `entry-transcripts.ts`. There is no bare entry. There are no colocated tests. The target directory does not exist yet. Update imports in about 5 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/remote/entry-*` prefix.
The factory creates a remote entry and the transcript helper routes its process output. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A stale import could prevent an entry from receiving transcripts. Wait for a third related `entry-` source before creating the directory.


* Group remote grep operations by moving `src/remote/filesystem/grep-*` into `src/remote/filesystem/grep/`.
Complexity: 3/10, Risk: 2/10
Move 2 prefixed sources from `src/remote/filesystem/` into `src/remote/filesystem/grep/` and drop `grep-` from their names. The files are `grep-files-arguments.ts`, `grep-files-operation.ts`. There is no bare entry. Move 2 colocated tests with them. The tests are `grep-files-arguments.test.ts`, `grep-files-operation.test.ts`. The target directory does not exist yet. Update imports in about 2 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/remote/filesystem/grep-*` prefix.
The argument decoder validates requests for the grep operation. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A stale decoder import could prevent remote grep from running. Wait for a third related `grep-` source before creating the directory.


* Group remote head and tail operations by moving `src/remote/filesystem/head-*` into `src/remote/filesystem/head/`.
Complexity: 3/10, Risk: 2/10
Move 2 prefixed sources from `src/remote/filesystem/` into `src/remote/filesystem/head/` and drop `head-` from their names. The files are `head-lines-operation.ts`, `head-tail-support.ts`. There is no bare entry. Move the single colocated test, `head-lines-operation.test.ts`. The target directory does not exist yet. Update imports in about 2 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/remote/filesystem/head-*` prefix.
The head operation uses shared line count checks for head and tail. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A stale validator import could interrupt remote line reads. Wait for a third related `head-` source before creating the directory.


* Group remote filesystem dispatch by moving `src/remote/filesystem/operation-*` into `src/remote/filesystem/operation/`.
Complexity: 5/10, Risk: 3/10
Move 2 prefixed sources from `src/remote/filesystem/` into `src/remote/filesystem/operation/` and drop `operation-` from their names. The files are `operation-dispatch.ts`, `operation-types.ts`. There is no bare entry. Move the single colocated test, `operation-dispatch.test.ts`. The target directory does not exist yet. Update imports in about 26 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/remote/filesystem/operation-*` prefix.
The dispatcher applies the descriptor types and routes operations to their handlers. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A missed descriptor import could prevent a remote request from running. Wait for a third related `operation-` source before creating the directory.


* Group remote connection management by moving `src/remote/manager-*` into `src/remote/manager/`.
Complexity: 4/10, Risk: 2/10
Move 2 prefixed sources from `src/remote/` into `src/remote/manager/` and drop `manager-` from their names. The files are `manager-closed.ts`, `manager-reports.ts`. Rename the bare entry `manager.ts` to `index.ts`. Move 2 colocated tests with them, renaming `manager.test.ts` to `index.test.ts`. The tests are `manager-reports.test.ts`, `manager.test.ts`. The target directory does not exist yet. Update imports in about 9 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/remote/manager-*` prefix.
The manager handles channel closure and reports readiness, refusal and other connection events. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A stale cleanup import could leave a disconnected tab open. Wait for a third related `manager-` source before creating the directory.


* Group remote MCP relay by moving `src/remote/mcp-*` into `src/remote/mcp/`.
Complexity: 3/10, Risk: 2/10
Move 2 prefixed sources from `src/remote/` into `src/remote/mcp/` and drop `mcp-` from their names. The files are `mcp-relay-call.ts`, `mcp-relay.ts`. There is no bare entry. Move the single colocated test, `mcp-relay.test.ts`. The target directory does not exist yet. Update imports in one other file. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/remote/mcp-*` prefix.
The relay decodes a call before forwarding it to the remote handler. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A stale decoder import could interrupt tool forwarding. Wait for a third related `mcp-` source before creating the directory.


* Group remote wire protocol by moving `src/remote/protocol-*` into `src/remote/protocol/`.
Complexity: 7/10, Risk: 4/10
Move 2 prefixed sources from `src/remote/` into `src/remote/protocol/` and drop `protocol-` from their names. The files are `protocol-frames.ts`, `protocol-spawn-frame.ts`. Rename the bare entry `protocol.ts` to `index.ts`. Move 1 colocated test with them, renaming `protocol.test.ts` to `index.test.ts`. The tests are `protocol.test.ts`. The target directory does not exist yet. Update imports in about 115 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/remote/protocol-*` prefix.
The codec, frame unions and spawn frame describe the messages exchanged by both peers. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A missed codec import could prevent a remote connection from starting. Wait for a third related `protocol-` source before creating the directory. First change the source changelog lookup in `src/remote/protocol.test.ts` to follow the entry when `src/remote/protocol.ts` becomes `src/remote/protocol/index.ts`.


* Group remote server execution by moving `src/remote/serve-*` into `src/remote/serve/`.
Complexity: 7/10, Risk: 6/10
Move 48 prefixed sources from `src/remote/` into `src/remote/serve/` and drop `serve-` from their names. The files are `serve-acp-frames.ts`, `serve-acp-loop.ts`, `serve-acp-shutdown.ts`, `serve-acp.ts`, `serve-adopt.ts`, `serve-agent-resolution.ts`, `serve-delegation-attach.ts`, `serve-delegation-launch.ts`, `serve-delegation-role-token.ts`, `serve-delegation-role-walk.ts`, `serve-delegation-roles.ts`, `serve-delegation-terminal.ts`, `serve-delegation.ts`, `serve-detach-capture.ts`, `serve-detach-query.ts`, `serve-detach-terminate.ts`, `serve-detach.ts`, `serve-file-navigator.ts`, `serve-harness-env.ts`, `serve-mcp-executor.ts`, `serve-mcp.ts`, `serve-notice.ts`, `serve-pending-questions.ts`, `serve-pending-spawns.ts`, `serve-pipe-process.ts`, `serve-processes-cwd.ts`, `serve-processes-delegating.ts`, `serve-processes-detect.ts`, `serve-processes-dispose.ts`, `serve-processes-reads.ts`, `serve-processes-store.ts`, `serve-processes-types.ts`, `serve-processes-writes.ts`, `serve-processes.ts`, `serve-provision.ts`, `serve-root-lock.ts`, `serve-root-offer.ts`, `serve-root-settle.ts`, `serve-root.ts`, `serve-run-clones.ts`, `serve-shutdown.ts`, `serve-sql-artifacts.ts`, `serve-sql-authorizer.ts`, `serve-sql.ts`, `serve-start.ts`, `serve-store-ready.ts`, `serve-transcript.ts`, `serve-write.ts`. Rename the bare entry `serve.ts` to `index.ts`. Move 23 colocated tests with them, renaming `serve.test.ts` to `index.test.ts`. The tests are `serve-acp-frames.test.ts`, `serve-acp-loop.test.ts`, `serve-acp.test.ts`, `serve-agent-resolution.test.ts`, `serve-delegation-roles.test.ts`, `serve-detach-query.test.ts`, `serve-file-navigator.test.ts`, `serve-mcp.test.ts`, `serve-notice.test.ts`, `serve-processes-browser-lazy.test.ts`, `serve-processes-browser.test.ts`, `serve-processes.test.ts`, `serve-provision.test.ts`, `serve-root-lock.test.ts`, `serve-root-offer.test.ts`, `serve-root-settle.test.ts`, `serve-root.test.ts`, `serve-run-clones.test.ts`, `serve-sql-artifacts.test.ts`, `serve-sql.test.ts`, `serve-start.test.ts`, `serve-transcript.test.ts`, `serve.test.ts`. The target directory does not exist yet. Update imports in about 14 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/remote/serve-*` prefix.
The server handles frame dispatch, process lifetimes, workspace setup, delegation and shutdown on the far side. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A missed startup import could prevent remote sessions from connecting. First decouple `src/remote/serve-start.test.ts` from `../../.nvmrc` and update the generated module URLs in `src/remote/serve.test.ts` for `serve.ts`, `serve-start.ts`, the workspace modules and config. Coordinate `src/remote/serve-file-navigator.ts` and `src/remote/serve-file-navigator.test.ts` with the shared file-operations proposal, which changes the result import and expects the test at its current path.


* Group search matcher workers by moving `src/search/matcher-*` into `src/search/matcher/`.
Complexity: 4/10, Risk: 4/10
Move 2 prefixed sources from `src/search/` into `src/search/matcher/` and drop `matcher-` from their names. The files are `matcher-worker-entry.ts`, `matcher-worker-protocol.ts`. There is no bare entry. There are no colocated tests. The target directory does not exist yet. Update imports in about 7 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/search/matcher-*` prefix.
The entry point and message types define how a worker receives searches and returns matches. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
The worker could fail to load when the client resolves the old entry URL. Wait for a third related `matcher-` source before creating the directory. First adapt the worker URL in `src/search/matching-worker.ts` and its path expectations in `src/search/matching-worker.test.ts` for `worker-entry.ts` and `worker-entry.js`. Update `eslint.plugin-boundaries.mjs` to allow `src/plugins/search/scan.ts` to import the protocol at `src/search/matcher/worker-protocol.ts`.


* Group SSH launches by moving `src/ssh-*` into `src/ssh/`.
Complexity: 4/10, Risk: 2/10
Move 2 prefixed sources from `src/` into `src/ssh/` and drop `ssh-` from their names. The files are `ssh-manager.ts`, `ssh-saved-host.ts`. Rename the bare entry `ssh.ts` to `index.ts`. Move 3 colocated tests with them, renaming `ssh.test.ts` to `index.test.ts`. The tests are `ssh-manager.test.ts`, `ssh-saved-host.test.ts`, `ssh.test.ts`. The target directory does not exist yet. Update imports in about 2 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/ssh-*` prefix.
The command parser, saved host lookup and manager prepare a connection. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A stale lookup import could prevent a saved host from connecting. Wait for a third related `ssh-` source before creating the directory.


* Group instance shutdown by moving `src/stop-*` into `src/stop/`.
Complexity: 3/10, Risk: 2/10
Move 2 prefixed sources from `src/` into `src/stop/` and drop `stop-` from their names. The files are `stop-instance.ts`, `stop-request.ts`. There is no bare entry. Move 2 colocated tests with them. The tests are `stop-instance.test.ts`, `stop-request.test.ts`. The target directory does not exist yet. Update imports in one other file. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/stop-*` prefix.
The stop command and request watcher coordinate shutdown of a running instance. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A missed watcher import could leave a stop request unhandled. Wait for a third related `stop-` source before creating the directory.


* Group subagent attempts by moving `src/subagent/attempt-*` into `src/subagent/attempt/`.
Complexity: 4/10, Risk: 2/10
Move 2 prefixed sources from `src/subagent/` into `src/subagent/attempt/` and drop `attempt-` from their names. The files are `attempt-host.ts`, `attempt-session.ts`. Rename the bare entry `attempt.ts` to `index.ts`. Move 3 colocated tests with them, renaming `attempt.test.ts` to `index.test.ts`. The tests are `attempt-host.test.ts`, `attempt-session.test.ts`, `attempt.test.ts`. The target directory does not exist yet. Update imports in about 4 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/subagent/attempt-*` prefix.
The attempt runner uses the host and session helpers to open a child and collect a result. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A stale session import could interrupt a subagent run. Wait for a third related `attempt-` source before creating the directory.


* Group harness tab state by moving `src/tab/harness-*` into `src/tab/harness/`.
Complexity: 4/10, Risk: 2/10
Move 2 prefixed sources from `src/tab/` into `src/tab/harness/` and drop `harness-` from their names. The files are `harness-runtime-state.ts`, `harness-view.ts`. There is no bare entry. There are no colocated tests. The target directory does not exist yet. Update imports in about 7 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/tab/harness-*` prefix.
The harness view and runtime types describe the visible and live state of one tab. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A missed type path would surface in the protocol or tab factory. Wait for a third related `harness-` source before creating the directory.


* Group tab opening by moving `src/tab/open-*` into `src/tab/open/`.
Complexity: 3/10, Risk: 2/10
Move 2 prefixed sources from `src/tab/` into `src/tab/open/` and drop `open-` from their names. The files are `open-editor-tab.ts`, `open-result.ts`. There is no bare entry. There are no colocated tests. The target directory does not exist yet. Update imports in about 4 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/tab/open-*` prefix.
The editor opener creates or reuses a tab and the result helper applies the resulting pane selection. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A stale import could prevent an opened tab from receiving focus. Wait for a third related `open-` source before creating the directory.


* Group tab command queues by moving `src/tab/queue-*` into `src/tab/queue/`.
Complexity: 3/10, Risk: 2/10
Move 2 prefixed sources from `src/tab/` into `src/tab/queue/` and drop `queue-` from their names. The files are `queue-commands.ts`, `queue-state.ts`. Rename the bare entry `queue.ts` to `index.ts`. Move the single colocated test, `queue-state.test.ts`. The target directory does not exist yet. Update imports in about 2 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/tab/queue-*` prefix.
The queue primitives, command helpers and state methods manage queued lines and receipts. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A missed queue import could prevent queued commands from running. Wait for a third related `queue-` source before creating the directory.


* Group tab renaming by moving `src/tab/rename-*` into `src/tab/rename/`.
Complexity: 3/10, Risk: 2/10
Move 2 prefixed sources from `src/tab/` into `src/tab/rename/` and drop `rename-` from their names. The files are `rename-editor.ts`, `rename-limits.ts`. Rename the bare entry `rename.ts` to `index.ts`. Move the single colocated test, `rename-editor.test.ts`. The target directory does not exist yet. Update imports in about 3 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/tab/rename-*` prefix.
The rename operation, editor handling and label limits govern the same rename request. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A stale limit import could prevent a rename from completing. Wait for a third related `rename-` source before creating the directory.


* Group ElevenLabs speech synthesis by moving `src/tts/providers/elevenlabs-*` into `src/tts/providers/elevenlabs/`.
Complexity: 4/10, Risk: 2/10
Move 2 prefixed sources from `src/tts/providers/` into `src/tts/providers/elevenlabs/` and drop `elevenlabs-` from their names. The files are `elevenlabs-request.ts`, `elevenlabs-voices.ts`. Rename the bare entry `elevenlabs.ts` to `index.ts`. Move 3 colocated tests with them, renaming `elevenlabs.test.ts` to `index.test.ts`. The tests are `elevenlabs-request.test.ts`, `elevenlabs-voices.test.ts`, `elevenlabs.test.ts`. The target directory does not exist yet. Update imports in one other file. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/tts/providers/elevenlabs-*` prefix.
The provider uses the request and voice lookup helpers to synthesize speech. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A stale voice lookup import could prevent speech generation. Wait for a third related `elevenlabs-` source before creating the directory.


* Group tab speech commands by moving `src/tts/tab-*` into `src/tts/tab/`.
Complexity: 3/10, Risk: 2/10
Move 2 prefixed sources from `src/tts/` into `src/tts/tab/` and drop `tab-` from their names. The files are `tab-tts.test-d.ts`, `tab-tts.ts`. There is no bare entry. Move the single colocated test, `tab-tts.test.ts`. The count includes the type assertions in `tab-tts.test-d.ts`. The target directory does not exist yet. Update imports in about 4 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/tts/tab-*` prefix.
The tab runner and its type assertions define which callers may request speech or playback. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A missed import could prevent playback or its type checks. Wait for a third related `tab-` source before creating the directory.


* Group web fetch provider results by moving `src/web/providers/fetch-*` into `src/web/providers/fetch/`.
Complexity: 3/10, Risk: 2/10
Move 2 prefixed sources from `src/web/providers/` into `src/web/providers/fetch/` and drop `fetch-` from their names. The files are `fetch-resolution.ts`, `fetch-result.ts`. There is no bare entry. Move 2 colocated tests with them. The tests are `fetch-resolution.test.ts`, `fetch-result.test.ts`. The target directory does not exist yet. Update imports in one other file. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/web/providers/fetch-*` prefix.
The attempt resolver and result decoder handle provider responses and refusals. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A stale decoder import could interrupt result handling. Wait for a third related `fetch-` source before creating the directory.


* Group local web fetching by moving `src/web/providers/local-*` into `src/web/providers/local/`.
Complexity: 4/10, Risk: 2/10
Move 2 prefixed sources from `src/web/providers/` into `src/web/providers/local/` and drop `local-` from their names. The files are `local-body.ts`, `local-rules.ts`. Rename the bare entry `local.ts` to `index.ts`. Move 3 colocated tests with them, renaming `local.test.ts` to `index.test.ts`. The tests are `local-body.test.ts`, `local-rules.test.ts`, `local.test.ts`. The target directory does not exist yet. Update imports in about 2 other files. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/web/providers/local-*` prefix.
The provider reads a bounded response body and applies URL and content rules. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A stale body reader import could prevent a page from being fetched. Wait for a third related `local-` source before creating the directory.


## declined
