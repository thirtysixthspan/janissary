<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Protect the scoped MCP bearer that is now persisted with remote harness sessions.

Existing Issue: The reattach repair stores each harness's scoped MCP token in `RemoteSessionProcess.mcpScope`, and `saveRemoteSessions` still writes that record through `atomicWriteFile` with no owner-only mode, so the `.janissary/remote-sessions.<hash>.json` file is created with default permissions while carrying a live credential. Severity: 8/10

Existing Risk: 8/10 - Another local user, or anyone who copies the project directory, can read a bearer that authenticates as that harness against the loopback MCP endpoint and use its open and edit file tools until the harness tab closes.

Proposal Risk: 2/10 - The session file becomes owner-only and its mode is pinned by a test; harnesses still receive their own credential in `JANISSARY_MCP_TOKEN` exactly as before, so the change is confined to on-disk visibility.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2324 "write remote session records with owner-only permissions because they now hold a scoped MCP bearer". In `src/sessions/store.ts`, change `saveRemoteSessions` to use the existing `atomicWritePrivateFile` from `src/atomic-write.ts` instead of `atomicWriteFile`, so both newly created and rewritten `remote-sessions.*.json` files are forced to mode 0600 by `fchmodSync` rather than inheriting a previous file's mode. Add a test in `src/sessions/store.test.ts` that saves a record carrying `mcpScope`, asserts the file mode is 0o600 after a first save and after rewriting a pre-existing 0644 file, and that the scope still round-trips through load. Leave `isProcess`, `processOf` and the attach path unchanged; no credential issuance or revocation behavior changes here.


* Correct the completed plans that still pin protocol version 51 after the reattach repair moved the wire to 52.

Existing Issue: The own plan's Assumption 5, Implementation step 4 and Tests section still name version 51 and a version-50 peer, and the completed remote-relay subplan repeats that promise in its Requirement 5, a design decision and its Verification, while `src/remote/protocol.ts`, `product/specs/remote-server.md` and `src/remote/protocol.test.ts` all say 52. Severity: 5/10

Existing Risk: 5/10 - A worker implementing a later fix from those promises could reinstate version 51, drop the `mcpScope` spawn-frame field at the handshake and leave reattached harnesses refused with `Unauthorized` after adoption.

Proposal Risk: 1/10 - The correction touches only completed plan prose; the constant, handshake, frames and tests stay as they are.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2324 "update the completed plan prose that still promises protocol version 51 to version 52". Edit `product/plans/complete/expose-the-existing-open-and-edit-commands-over-mcp.md` (Assumption 5, Implementation step 4, Tests bullet) and `product/plans/complete/expose-the-existing-open-and-edit-commands-over-mcp-13-remote-relay-and-identity.md` (Requirement 5, the design decision about the constant, and Verification) so they name version 52, the version-51 peer refusal and the two bumps in order. Verify each edited sentence against `src/remote/protocol.ts` and `product/specs/remote-server.md`; do not change code. The still-pending `product/plans/ready/expose-the-existing-open-and-edit-commands-over-mcp-15-specs-help-and-ui-verification.md` also carries version 51 in its Requirement 3 and Assumption 5; that file belongs to subplan 15 and can be declined here if the orchestrator defers it.


* Complete the pending subplan 15 consolidation of startup instructions and the open and editor specs.

Existing Issue: `src/mcp/instructions.ts` still lists only question, memory and web, `product/specs/open.md` and `product/specs/editor-tab.md` never state the 16 MiB editor ceiling or the valid-UTF-8-without-NUL text rule, and the updated `help/mcp.md` still says the harness instructions explain all tools. Severity: 4/10

Existing Risk: 5/10 - A harness that defers reading tool descriptions never learns that open and edit exist, and a reader of the behavior specs cannot check the ceiling and text rule the implementation enforces at open and serve time.

Proposal Risk: 1/10 - The work changes startup text and spec prose only; no tool registration, policy or wire behavior moves.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2324 "finish the pending specs and startup-instructions consolidation for the file tools". Add the `open` and `edit` names and a short worked call to `MCP_INSTRUCTIONS` in `src/mcp/instructions.ts`, preserving the existing memory and web guidance and its `WEB_STARTUP_SENTENCE` suffix; extend `product/specs/open.md` and `product/specs/editor-tab.md` with the 16 MiB ceiling and the regular-file, UTF-8, no-NUL text rule including empty and extensionless files, and align `help/mcp.md` so its instruction sentence matches. Check each quoted string against `src/mcp/file-tools.ts`, `src/openers/editor.ts` and `src/open/route.ts`. This is owned exclusively by the still-pending `product/plans/ready/expose-the-existing-open-and-edit-commands-over-mcp-15-specs-help-and-ui-verification.md`, so the orchestrator may decline this entry if it is keeping that subplan separate.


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
