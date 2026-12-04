<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Handle the remote SQL tab routing collision when two tabs name the same store.

Existing Issue: The new store-to-tab map in the SQL plugin holds a single key per store id while the tabs themselves are keyed by session, process and store, so two owned tabs naming the same store overwrite each other and every later action and cleanup follows whichever was recorded last. Severity: 6/10

Existing Risk: 6/10 - Grid reads, writes and exports raised from the first tab update or dispatch against the second tab's key, and pruning the second tab erases the first tab's mapping, leaving its next intent addressed to a key that no open tab owns.

Proposal Risk: 2/10 - Remotes become indexed by their full session-and-process key so each tab's payload, pending request and release stay on their own tab; the residual risk is a missed index entry on an unusual close path, which colocated interleaving tests would expose.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2308 "handle the remote SQL tab routing collision when two tabs name the same store". In src/plugins/sql/tabs.ts replace the single `remoteKeys` store-to-key entry with a lookup that retains every remote tab keyed by the full `remoteInstanceKey` triple, and make `prune` drop only the entry for the key actually closing rather than every tab sharing that store. In src/plugins/sql/request.ts and src/plugins/sql/intents.ts carry the owning tab key into `apply` from the tab the intent was invoked on, so `apply` and `dispatch` never derive a remote tab key from the store name alone; keep `keyFor` only where the full target is unambiguous. The remote opener in src/plugins/sql/open-tab.ts already derives the full key from `remoteInstanceKey`; keep it as the single identity source. Add tests in src/plugins/sql/open-tab.test.ts and src/plugins/sql/request.test.ts where two tabs with the same store but different processes issue interleaved reads and one is closed, asserting each tab keeps its own payload, request id and remote target. The path-backed key and one-tab reopen tests in src/plugins/sql/open-tab.test.ts must keep passing unchanged.


* Correct the harness spec's stale claim that no server emits the disconnected memory flag.

Existing Issue: The edited Memory store id paragraph now says a detached or transport-lost remote harness shows the inert disconnected Memory state and still says no server in this version emits that state, so the spec contradicts itself about the very state this change adds. Severity: 4/10

Existing Risk: 4/10 - A reader following the spec to judge the icon concludes the disconnected state is not real and skips the projection, close-on-detach and client gating this change relies on.

Proposal Risk: 1/10 - The spec then describes one state shared by server and client; the only residual risk is a later edit reintroducing the old claim, which a direct read of the paragraph catches.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2308 "correct the harness spec's stale claim that no server emits the disconnected memory flag". In product/specs/harness.md remove the sentence "No server in this version emits the disconnected state." from the Memory store id section and fix the capitalised "A resumed harness" that now follows a semicolon in the same paragraph. Leave the local-harness wording and the new remote-state sentences intact; no code, client behavior, or tooltip changes, and the flag projection covered by src/tab/view.test.ts and web/src/harness/HarnessTab.test.tsx must keep passing untouched.


* Gate the new remote-memory capability the way the host gates its other plugin capabilities.

Existing Issue: `openMemoryTarget()` is added directly to the capability object in `createPluginContext` with no `isEnabled()` check, while every neighbouring capability returns its disabled value when the plugin is off. Severity: 3/10

Existing Risk: 3/10 - A plugin that is disabled or does not declare the capability can still read the far-side session, process and store of a memory sibling open, exposing the coordinates of a store it has no promise to see.

Proposal Risk: 1/10 - The capability then answers undefined whenever the plugin is disabled or has not declared it, matching the contract the other capabilities already enforce; a fixture that forgets to declare it notices the undefined instead of silently receiving a target.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2308 "gate the new remote-memory capability the way the host gates its other plugin capabilities". In src/plugins/context.ts move `openMemoryTarget` into a gated helper beside the other capability builders, or inline the same `isEnabled()` guard and `declaration.capabilities` membership check those builders use, so it returns undefined when the plugin is disabled or has not declared the capability. Keep the contract type in src/plugins/api.ts, the capability name in src/plugins/api-capabilities.ts and the SQL manifest's declaration in src/plugins/sql/manifest.ts unchanged. Add a case in src/plugins/context.test.ts showing that a plugin without the declaration gets no target while the SQL activation's declared capability still returns the origin's memory field; the capability-count documentation test and the SQL open tests must keep passing unchanged.
