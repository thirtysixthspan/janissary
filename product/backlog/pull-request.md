<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Update the remote server spec's protocol version and relay prose to match the shipped file tools.

Existing Issue: product/specs/remote-server.md still describes protocol version 50 and says the constant must not move again, while the implementation is at 51 and the PR adds relayed file tools the spec never mentions. Severity: 6/10

Existing Risk: 5/10 - An operator planning a mixed deployment reads a version note that contradicts the handshake and misjudges which peers can connect.

Proposal Risk: 2/10 - The change is prose only and the code remains the authority; the only residual risk is a later version bump leaving the note behind again.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2324 "update the remote server spec's protocol version and relay prose". In product/specs/remote-server.md, replace the version-50 note in the remote MCP section with the version-51 contract from src/remote/protocol.ts, and add the relayed open and edit behavior: verified launch identity on mcp-call, full-file transfer bounded by the 16 MiB editor ceiling, write-back to the source host, and save refusal once the harness closes. Cross-check every quoted string against product/specs/mcp-server.md's remote relay section and the implementation; change no code. The protocol test in src/remote/protocol.test.ts pins the constant and the version-50 handshake refusal, so leave those assertions untouched.


* Add the two file tools to the harness startup instructions the help page says explain them.

Existing Issue: help/mcp.md now says the server sends harness instructions that explain open and edit, but src/mcp/instructions.ts still lists only question, memory and web. Severity: 6/10

Existing Risk: 5/10 - A harness that defers tool descriptions never learns the two new tools, so the documented onboarding path silently omits the feature.

Proposal Risk: 2/10 - Adding two sentences to a static instruction string is low risk; keeping WEB_STARTUP_SENTENCE on its own line preserves the existing web-description guarantee.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2324 "add open and edit to the MCP startup instructions". Add explicit guidance to MCP_INSTRUCTIONS in src/mcp/instructions.ts for open and edit, naming the literal path argument, the optional 1-based line and the scoped-bearer requirement, beside WEB_STARTUP_SENTENCE. Add a colocated assertion in src/mcp/handler.test.ts that the instructions name both tools so a future tool addition cannot silently omit them. Keep the help/mcp.md wording consistent and change no tool behavior; no automated assertion over product/specs/ is needed.


* Correct the pull request description's oversized-file transcript to the size wording the code emits.

Existing Issue: The Behavior examples transcript quotes "edit: big.txt is 16.0 MB — too large to edit in-app (limit 16 MB)." while editorSizeRefusal formats 16 MiB plus one byte as "16 MB" through humanSize, and the cited test pins only the "limit 16 MB" fragment. Severity: 2/10

Existing Risk: 3/10 - A reader relying on the exact transcript cannot match the emitted error and may write a brittle assertion against "16.0 MB".

Proposal Risk: 1/10 - Correcting one quoted line in the description changes no code and cannot regress behavior.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2324 "correct the oversized-file transcript in the pull request description". In the Behavior examples block for oversized targets, change the quoted refusal to "edit: big.txt is 16 MB — too large to edit in-app (limit 16 MB).", matching editorSizeRefusal in src/openers/editor.ts and humanSize in src/openers/size.ts. Keep the existing anchor to src/mcp/executor.test.ts and do not change the test or the refusal wording. Do not edit any other description claim.


* Route remote harness file tools through the remote navigator cache so they open and save the source host's file.

Existing Issue: MCP file calls from a remote harness are executed locally by createFileExecutor, which resolves paths under managers.tab.launchDir because a remote tab deliberately has no workspaceDir, so open reads a same-named local file and saves never take the remote write-back route. Severity: 9/10

Existing Risk: 8/10 - A remote harness silently opens a local file and writes edits to the wrong machine, which is data misdirection on the feature's core path.

Proposal Risk: 4/10 - Routing through the remote port and cache adds a transfer and identity check on a path already covered by src/remote/mcp-relay.test.ts and src/file-navigator/remote/file-cache.test.ts; a mistake there could duplicate tabs or discard drafts.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2324 "route remote harness file tools through the remote navigator". In src/mcp/file-executor.ts, detect a remote caller from the verified identity's tab, a tab with no workspaceDir but a live remote entry, and hand the resolved target to the transfer path in src/file-navigator/manager/files.ts (openNavigatorFile) instead of managers.openFile.openResolved, carrying the source-side size refusal and the calling identity. Keep the local path unchanged for local harnesses. Ensure the materialized record in src/file-navigator/remote/file-cache.ts carries authorizedRoot and sourceId so saveFile in src/editor/save.ts writes back to the source host, and reuse an existing editor via findOpenEditor in src/tab/open-editor-tab.ts without rematerializing. Add a test in src/remote/mcp-relay.test.ts with a remote harness tab that has no workspaceDir, asserting the read goes through the remote port and the saved bytes reach the source host rather than the local project directory. Existing local open, dedupe and line-placement tests must keep passing untouched.


* Restore a harness's scoped bearer when its session is reattached.

Existing Issue: launchDecision in src/harness/tab-spawn.ts mints a scope only for fresh local launches, so a resumed harness keeps its scoped token in the environment while a fresh McpManager and far-side FarSideMcp hold no registered value and refuse its calls. Severity: 7/10

Existing Risk: 6/10 - After a restart or reattach, a still-running harness loses all MCP access until it is relaunched, with nothing but a 401 to explain it.

Proposal Risk: 3/10 - Persisting and restoring a credential adds state that could outlive its harness, so revocation on close and process finish must keep working.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2324 "restore scoped bearer registration for reattached harnesses". Persist the minted scoped value with the harness session record in src/sessions/attach.ts and, when resumePtyId is present, pass it through SpawnTabOptions so src/harness/tab-spawn.ts can call McpManager.registerScope in src/mcp/manager.ts after the resumed tab is adopted. On the remote side, have src/remote/serve-mcp.ts restore the recorded per-launch value into FarSideMcp's scoped map instead of leaving it empty. Keep registerScope in finishSpawn for fresh launches and keep closeTab, RemoteProcesses.finish and killAll revocation intact. Add a test in src/sessions/harness-roundtrip.test.ts that reattaches an MCP harness and confirms a file tool succeeds with the resumed credential while a closed harness's credential stays refused.
