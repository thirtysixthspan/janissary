<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Project held child frames onto the caller side when an attach settles instead of discarding them.

Existing Issue: SessionRouter.discardUnclaimed clears every frame still held for a process no tab claimed, so a child-created that arrives after the Attach inventory snapshot but before the attach settles is dropped and the running child never gets a projected tab. Severity: 4/10

Existing Risk: 4/10 - the child runs invisibly, its output and terminal frames are dropped too, and the user sees neither the tab nor its completion until a later attach rebuilds from the inventory.

Proposal Risk: 1/10 - forwarding the held child frames preserves arrival order and the projection's run-id map already dedupes a created/closed pair, though the window still depends on discardUnclaimed being the only place unclaimed frames leave.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "project child frames still held when an attach settles". In src/remote/channel/sessions.ts, discardUnclaimed currently calls this.pending.clear() and closes the hold; add a PendingFrames method in src/remote/channel/pending.ts that removes and returns the unclaimed child frames in arrival order while keeping the byte total correct, and in discardUnclaimed hand each returned frame to this.handlers.onChildFrame before clearing the rest and setting holding false. The projection in src/remote/child-tabs.ts already keys by run id, so a created/state/closed sequence for a dead child nets out and a live one ends with a tab. Extend src/remote/attach.test.ts: with the attach hold open, deliver child-created for a run absent from the session-state inventory, settle the attach, and assert the tab exists in the caller's group; add a case where child-created is followed by child-closed and assert exactly one tab is created and closed. Keep the existing inventory reconciliation and terminal-frame cases passing.


* Reap the PTY a projected child registers when a replayed terminal frame closes its tab during creation.

Existing Issue: RemoteChildTabs.created registers the run in its map and then calls attachRemote, so a held child-closed frame claimed while registerRemotePty attaches the listener closes the tab through the ordinary walk before the PTY is recorded, and registerRemotePty then stores a PTY session for a tab that no longer exists. Severity: 2/10

Existing Risk: 2/10 - the orphaned session keeps its label and channel id, its output and exit are never routed, and it survives until shutdown, but nothing user-visible breaks and the next creation for the run overwrites the map entry.

Proposal Risk: 1/10 - reaping after the creation returns removes the orphan, while the re-entrant close ordering itself stays and could return if held-frame delivery changes.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "reap the PTY of a projected tab closed during its creation". In src/remote/child-tabs.ts created(), after this.managers.harness.attachRemote(...) returns, re-check children.has(frame.runId): when a replayed child-closed claimed during the attach removed the run, call this.managers.pty.closeTab(label) to reap the session registerRemotePty recorded after the tab closed, and return before clearBusy. Cover it in src/remote/attach.test.ts by opening the attach hold, holding child-created and child-closed for the same run, letting the session-state answer reconcile create the tab, and asserting the tab is closed once and the PTY registry holds no entry for its label; the existing terminal-frame case must keep passing.


* Correct the version-53 spec sentence that says unknown child frames outside an attach are dropped.

Existing Issue: product/specs/remote-server.md still states that a child frame for an unknown process outside an attach is dropped, while SessionRouter.child now forwards it to the caller-side projection and a child-created frame there creates the projected tab. Severity: 2/10

Existing Risk: 2/10 - a future change made to match the sentence would re-drop the live creation the projection depends on, and an implementer reading the spec cannot tell which layer owns an unknown child frame.

Proposal Risk: 1/10 - the paragraph will describe the shipped routing, but the projection's own drop rules for state and terminal frames of an unknown run must be stated or the same ambiguity returns.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "correct the unknown child frame sentence in the version-53 spec". In product/specs/remote-server.md's version-53 paragraph, replace "a frame for an unknown process outside an attach is dropped" with the behavior this commit ships: outside an attach, a child frame with no process listener reaches the caller-side projection, which projects a created frame for a known run and ignores lifecycle or terminal frames for a run it does not hold; during an attach the frames are held and delivered once the projected tab's listener registers, and anything still held for a process no tab claimed is discarded when the attach settles. Keep the nonempty-field and Attach-inventory sentences, and keep the paragraph consistent with the projected-tab paragraph under Delegated runs on the far side.


* Test the projected tab's release path so its channel detach cannot regress silently.

Existing Issue: RemoteChildTabs.tabReleased detaches the child's process id from the channel and deletes the run entry when the tab is released, but no test exercises its matching branch because the terminal-frame case deletes the map entry before the close walk runs. Severity: 2/10

Existing Risk: 2/10 - a change to the release ordering could leave the listener attached or the map entry pointing at a closed tab, and no test would fail.

Proposal Risk: 1/10 - the release path becomes pinned, though the test observes the detach only through its effects because the router's listener table is private.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "test the projected tab release path". In src/remote/attach.test.ts, project a child, close its tab directly through managers.tab.closeTab instead of sending child-closed, and assert the effects of RemoteChildTabs.tabReleased in src/remote/child-tabs.ts: a later child-closed for the same run calls no second closeTab, and output for the child process id reaches no PTY data listener after the detach. Keep the existing terminal-frame close case passing.
