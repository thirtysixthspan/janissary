# Preserve the shared-channel remote port across harness reattach

**Complexity: 3/10** — ~3 added lines in 1 production file, 8 requirements and 8 test scenarios (p=4.54)

## Goal

An MCP file-tool editor keeps a write route through the remote port created for its harness label. When that harness closes while another tab still holds the channel, the current close release removes the label's map entry but leaves the port and its navigator listener alive. Reattaching the harness then builds a second port under the same session, replaces the listener, and leaves the already-open editor's saves waiting for a reply that goes to the new port. Keep the original port and listener for the channel's remaining life so those saves still settle.

## Requirements

1. Closing a harness whose remote channel is still attached keeps its label's port entry and navigator listener in place.
2. A later `remoteFileToolPort` call for that label, channel, and root returns the same port object and registers no second listener under the port's session.
3. A save through a cache record bound to the original port receives its write-file reply and advances the local cached copy.
4. Closing a harness whose channel has ended still deletes the label's port entry, detaches the navigator listener, and disposes the port.
5. A later save through the ended port's record is still refused with `The remote connection ended.` and leaves the cached copy untouched.
6. A close for a label with no port remains a no-op.
7. A port whose channel was replaced is still released when the next tool call builds a port for the new channel.
8. An unrelated harness's port stays usable when another harness closes.

## Design decisions

- Look the port up in `releaseRemoteFileToolPortOnClose` and delete it only on the ended-channel branch, instead of deleting it first with `forgetPort`. This is the smallest change that makes the later tool call reuse the port.
- Keep the channel's `attached` flag as the single condition for retaining the entry; the channel's own onClose still settles requests with the ended-connection reason.
- Leave `releaseRemoteFileToolPort`, `RemoteFileSystemPort.onClose`, and the remote-before-mcp close ordering in `src/managers.ts` untouched.
- Cover the regression in `src/mcp/remote-file-port.test.ts` with the existing fake channel and cache fixture, adding only the manager stub the successful save needs.
- Update the one spec paragraph in `product/specs/mcp-server.md` that describes the close-time port retirement; no help page documents this port behavior.

## Preserved behavior

1. An ended channel's close must drop the entry, detach the listener, and allow a fresh port on the next call. The test `drops the map entry and detaches the navigator listener when a harness channel ended` pins it.
2. A save through an ended port must report `The remote connection ended.` without changing the cached bytes. The test `keeps the ended-connection save refusal and cached copy for an editor on the released port` pins it.
3. A close for an unknown label must stay harmless. The test `ignores a close for a label with no port` pins it.
4. A swapped channel must retire the old port and attach the new one. The test `still disposes a stale port when the channel is replaced` pins it.
5. Closing one harness must not disturb a sibling harness's port. The test `leaves an unrelated harness port usable when another harness closes` pins it.
6. A still-attached channel must keep answering writes after a harness close. The test `keeps a still-attached shared channel port able to write back after the harness closes` pins it.

## Assumptions

1. `src/mcp/remote-file-port.ts:30` `releaseRemoteFileToolPortOnClose` is the close-time release reached from `src/mcp/manager.ts:132` `releaseRemoteFileToolPortOnClose(label)`.
2. `src/mcp/remote-file-port.ts:47` `if (existing?.channel === channel && existing.root === root) return existing;` is the reuse decision; a retained entry makes the reattached harness take that path.
3. `src/mcp/remote-file-port.ts:33` `existing.channel.detachNavigator(existing.session)` is the listener removal and must run only for an ended channel.
4. `src/managers.ts:167` `'remote'` before `src/managers.ts:169` `'mcp'` in `MANAGER_TAB_RELEASE` settles ended channels before the MCP release; this ordering stays as it is.
5. `src/file-navigator/remote/port.ts:74` `onClose()` sets `ENDED_REASON` and fails pending requests; it needs no change for the retained port.
6. `product/specs/mcp-server.md:47` already says a channel still held by another tab keeps the write-back route; the reattach consequence belongs in the same paragraph.

## Existing functionality

1. `src/mcp/remote-file-port.ts:18` the label-keyed `ports` map and its reuse branch already keep one port per live channel; the fix only changes when the entry is forgotten.
2. `src/file-navigator/remote/port.ts:51` `channel.attachNavigator(session, this)` and `:61` `channel.detachNavigator(this.session)` already own listener registration; retaining the entry simply leaves that registration alone.
3. `src/mcp/remote-file-port.test.ts:24` `fakeChannel` and `:49` `fakeManagers` already supply the channel, listener map, cache root, and save fixture this regression needs.

## Implementation steps

1. Edit `releaseRemoteFileToolPortOnClose` in `src/mcp/remote-file-port.ts`: read the entry with `ports.get(label)`, return when there is no entry or the channel is still attached, and only then delete the entry, detach the navigator, and dispose the port. Leave `forgetPort` and the other exported function as they are. Checkpoint: `$janissary/scripts/run.mjs check-diff` is green, and the existing release tests still pass.
2. Add one regression to `src/mcp/remote-file-port.test.ts`: initialize the cache, create a port on a still-attached channel, materialize a cache record bound to that port, call `releaseRemoteFileToolPortOnClose`, then call `remoteFileToolPort` again for the label. Assert the same port is returned and exactly one `mcp-build` listener remains. Start a save through the record, answer its write-file frame with `{ ok: true }`, and assert the save settles and the cached file holds the new text. Give `fakeManagers` an `editorWatch` stub so a successful save can mark itself saved. Checkpoint: `$janissary/scripts/run.mjs check-diff` is green, with the new test failing under the old delete-first release.
3. Extend the close-retirement paragraph in `product/specs/mcp-server.md` with the reattach consequence: a harness reattached under the same label while the channel is still held reuses the existing port and listener, so the already-open editor's save route is unchanged. Checkpoint: `$janissary/scripts/run.mjs check-diff` is green.

## Tests

- `src/mcp/remote-file-port.test.ts`: new regression test for requirements 1–3. Close a harness on an attached channel, reattach the label, assert port identity and one listener, save through the original cache record, and check the reply arrives and the local copy advances.
- `src/mcp/remote-file-port.test.ts`: existing tests for requirements 4–8 named in Preserved behavior keep passing unchanged.
- No browser or client tests: the change is server-side port bookkeeping with no new surface.

## Out of scope

- The remote-before-mcp release order in `src/managers.ts` and the call in `src/mcp/manager.ts`.
- The close-reason state machine in `src/file-navigator/remote/port.ts` and the ended-save refusal in `src/editor/save.ts`.
- `releaseRemoteFileToolPort` and cache-record retirement on navigator disposal.
- Help pages and the user and developer documentation trees.

## Verification

- Run `$janissary/scripts/run.mjs check-diff`, then `npm --silent run check:diff -- --quiet`, and read the full retained output if the quiet check fails.
- Manual check on a scratch session with two harnesses sharing one remote channel: open a file through the MCP file tool in one harness, close that harness while the other keeps the channel attached, reattach it under the same label, edit and save. The save settles and the remote file shows the new text; with the old code the save hung on a reply routed to a replacement port. Then end the channel and save again: the editor reports `The remote connection ended.` and the cached copy stays unchanged.
