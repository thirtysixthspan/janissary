<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Restore a harness's scoped bearer when its session is reattached.

Existing Issue: launchDecision in src/harness/tab-spawn.ts mints a scope only for fresh local launches, so a resumed harness keeps its scoped token in the environment while a fresh McpManager and far-side FarSideMcp hold no registered value and refuse its calls. Severity: 7/10

Existing Risk: 6/10 - After a restart or reattach, a still-running harness loses all MCP access until it is relaunched, with nothing but a 401 to explain it.

Proposal Risk: 3/10 - Persisting and restoring a credential adds state that could outlive its harness, so revocation on close and process finish must keep working.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2324 "restore scoped bearer registration for reattached harnesses". Persist the minted scoped value with the harness session record in src/sessions/attach.ts and, when resumePtyId is present, pass it through SpawnTabOptions so src/harness/tab-spawn.ts can call McpManager.registerScope in src/mcp/manager.ts after the resumed tab is adopted. On the remote side, have src/remote/serve-mcp.ts restore the recorded per-launch value into FarSideMcp's scoped map instead of leaving it empty. Keep registerScope in finishSpawn for fresh launches and keep closeTab, RemoteProcesses.finish and killAll revocation intact. Add a test in src/sessions/harness-roundtrip.test.ts that reattaches an MCP harness and confirms a file tool succeeds with the resumed credential while a closed harness's credential stays refused.
