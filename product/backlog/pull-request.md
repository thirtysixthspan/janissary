<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Correct the completed plans that still pin protocol version 51 after the reattach repair moved the wire to 52.

Existing Issue: The own plan's Assumption 5, Implementation step 4 and Tests section still name version 51 and a version-50 peer, and the completed remote-relay subplan repeats that promise in its Requirement 5, a design decision and its Verification, while `src/remote/protocol.ts`, `product/specs/remote-server.md` and `src/remote/protocol.test.ts` all say 52. Severity: 5/10

Existing Risk: 5/10 - A worker implementing a later fix from those promises could reinstate version 51, drop the `mcpScope` spawn-frame field at the handshake and leave reattached harnesses refused with `Unauthorized` after adoption.

Proposal Risk: 1/10 - The correction touches only completed plan prose; the constant, handshake, frames and tests stay as they are.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2324 "update the completed plan prose that still promises protocol version 51 to version 52". Edit `product/plans/complete/expose-the-existing-open-and-edit-commands-over-mcp.md` (Assumption 5, Implementation step 4, Tests bullet) and `product/plans/complete/expose-the-existing-open-and-edit-commands-over-mcp-13-remote-relay-and-identity.md` (Requirement 5, the design decision about the constant, and Verification) so they name version 52, the version-51 peer refusal and the two bumps in order. Verify each edited sentence against `src/remote/protocol.ts` and `product/specs/remote-server.md`; do not change code. The still-pending `product/plans/ready/expose-the-existing-open-and-edit-commands-over-mcp-15-specs-help-and-ui-verification.md` also carries version 51 in its Requirement 3 and Assumption 5; that file belongs to subplan 15 and can be declined here if the orchestrator defers it.


* Rename the protocol-version test whose name still says 51 while it asserts 52.

Existing Issue: `src/remote/protocol.test.ts` declares `it('is 51')` with `expect(REMOTE_PROTOCOL_VERSION).toBe(52)`, a title left behind when the reattach repair moved the constant. Severity: 3/10

Existing Risk: 4/10 - A reader or a future repair that trusts the test name misstates the wire contract and can leave a one-version-behind description of the handshake next to a correct assertion.

Proposal Risk: 1/10 - Renaming a single test title cannot change runtime behavior, and the literal assertion stays pinned.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2324 "rename the protocol-version test that still claims version 51". Change the title in `src/remote/protocol.test.ts` from `is 51` to `is 52`, keeping the literal assertion on `REMOTE_PROTOCOL_VERSION` unchanged, and scan the same file for any other version-named test whose title disagrees with its body. No other test or source file changes.


* Release the per-label remote file-tool port when its harness tab closes.

Existing Issue: `src/mcp/remote-file-port.ts` keeps a module-level `ports` map that only deletes an entry when `remoteFileToolPort` replaces a stale channel, and its `releaseRemoteFileToolPort` has no caller outside that replacement path. Severity: 3/10

Existing Risk: 4/10 - In a long-running server, each launched harness label leaves a `RemoteFileSystemPort` and its navigator listener attached to the channel after the tab is gone, so stale sessions accumulate and an editor whose record still names that port can keep a dead route.

Proposal Risk: 2/10 - Releasing on close must not cut write-back from an editor that still has an unsaved draft; the existing `ENDED_REASON` refusal is what should remain for such an editor.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2324 "release remote MCP file-tool ports when their harness closes". Call `releaseRemoteFileToolPort(label)` from the tab-close path nearest the channel release, for example `McpManager.closeTab` in `src/mcp/manager.ts`, after checking that no live editor still routes saves through that port and that `src/editor/save.ts` continues to surface `The remote connection ended.` for a record whose port has ended. Add a test asserting the map entry and navigator listener are gone after close, and that an unrelated harness's port remains usable. Keep `remoteFileToolPort`'s channel-replacement behavior unchanged.


* Describe the reattach credential persistence that the pull request adds.

Existing Issue: The description says each MCP-enabled harness gets its own scoped bearer but never says the value is recorded with the harness session and re-registered when a detached harness is reattached. Severity: 3/10

Existing Risk: 4/10 - A reviewer reading only the description cannot tell that file access survives a restart and reattach, so a lifecycle and credential-storage change ships without a stated intent to check against.

Proposal Risk: 1/10 - Adding one sentence to the description changes no code and leaves every existing claim and anchor intact.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2324 "add the reattach scoped-bearer behavior to the pull request description". Append one sentence to the "What" section stating that a harness's scoped MCP value is persisted with its session record and re-registered with the fresh local and far-side servers when the harness is reattached, so its file tools keep working without a relaunch, with anchors to `src/sessions/attach.ts` and `src/remote/serve-adopt.ts`. Leave the title, all behavior-example transcripts, the screenshots paragraph and every How to verify step byte-for-byte unchanged.
