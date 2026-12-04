<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Deliver the plan's plain lit Memory picture for a resumed harness instead of a pressable button whose intent the server ignores.

Existing Issue: The client supplies an open-memory callback for every tab whose flags contain `memory`, while the server projects that same flag for a resumed harness with no retained store id, so the metadata row renders an enabled native button whose label-only intent `openMemoryFor` silently no-ops. Severity: 5/10

Existing Risk: 5/10 - A person returning to a resumed harness sees a green `Open memory store` control that promises an action, double-clicks it, and gets no SQL tab and no notification, with no way to tell from the row that the store id was never retained.

Proposal Risk: 2/10 - The row then reports readiness honestly as a picture, but a resumed harness still cannot open a store from this icon, so the limitation stays visible rather than hidden behind a dead control.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2308 "render a resumed harness's Memory flag as a plain lit picture rather than a dead button". Add an explicit openable signal to the server-owned view in `src/tab/view.ts` and `src/tab/view-operations.ts` that is set only when the tab carries a store id, then have `web/src/harness/HarnessTab.tsx` pass that signal to `harnessTabIntents` in place of `flags?.includes('memory')`. Keep `web/src/shared/MemoryFlag.tsx` unchanged: a `memory` flag with no callback already renders the inert, accessible picture the spec promises, and `openMemoryFor` in `src/controller/memory.ts` still no-ops for a label with no retained store. Add an integration case to `web/src/harness/HarnessTab.test.tsx` that renders a tab with `flags={['memory']}` and no openable signal, asserts the flag is an `img` named `Memory` with no `Open memory store` button, and verifies a double-click sends no intent; leave the existing local and remote button cases and the `HarnessTabMeta` gesture cases untouched.


* Handle a remote store file that disappears after readiness by refusing the open instead of creating an empty database.

Existing Issue: The far-side SQL engine validates the process's retained store id but never checks that the store file still exists, so `new DatabaseSync(memoryStorePath(store))` recreates an empty file and answers requests against it while the harness icon still reports a ready store. Severity: 6/10

Existing Risk: 6/10 - A person edits a record in what looks like the harness's live store, the edit is written to a brand-new empty database, and the harness's own memory tool sees none of it, so the work is silently lost and the readiness indicator stays green.

Proposal Risk: 2/10 - An open attempt against a deleted store then returns the exact refusal and clears readiness, while a store that still exists keeps its current live read and write path, so the only remaining hazard is a concurrent deletion during an open, which the ordinary SQLite lock already bounds.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2308 "refuse a remote memory open when the store file has disappeared". In `src/remote/serve-sql.ts`, check `existsSync(memoryStorePath(store))` before calling `storeFor`, and on a missing file answer with `sql-reply` error `No memory store "<store>".` and clear the process's retained store so it is no longer reported ready. Add a small store-clearing method on `src/remote/serve-processes.ts` and publish the updated process state through the existing `session-state-result` frame in `src/remote/entry-factory.ts`, so `restoreReadiness` in `src/remote/memory-tabs.ts` returns the harness icon to absent on the near side without a new frame type or protocol bump. Add a case to `src/remote/serve-sql.test.ts` that deletes the store file after launch and asserts the refusal, that no database file is recreated, and that the process state no longer carries the store; keep the existing authorizer, process-reuse, and handle-release cases passing untouched.


* Apply the plan's path-withholding transform at the plugin publication boundary as well as the decode boundary.

Existing Issue: `src/plugins/topic-actions.ts` publishes a remote reply straight to the databases topic without calling `withholdRemotePaths`, so the second boundary the plan and description promise is missing and the test that claims to check it never puts a peer path in the reply. Severity: 7/10

Existing Risk: 6/10 - The decoder currently blanks peer paths on real frames, but any result that reaches the plugin through another route is published with a far-host path that the SQL tab can register as a local download or notification link, leaking a path outside the harness store.

Proposal Risk: 2/10 - Adding the shared transform before publish makes the publication boundary independent of decoder coverage, with no change to how staged artifacts are detected: an already blanked path stays blank, and a staged local path created on the near side is untouched.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2308 "apply withholdRemotePaths at the plugin publication boundary". Import `withholdRemotePaths` from `src/protocol/database.ts` in `src/plugins/topic-actions.ts` and pass every successful `reply.result` through it immediately before `publish`, leaving the refusal result unchanged. In `src/plugins/topics.test.ts`, change the remote console-result case to supply a far-host file such as `/srv/ws/result.txt` in the mocked reply and assert the published result carries an empty `report.file` and no far-host path in its serialized form, and add the same assertion for an export reply; replace the present assertion against a string the fixture never contains. Keep `src/protocol/database.test.ts` and the frame decoder's withholding cases untouched.
