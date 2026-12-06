# Release remote MCP file-tool ports when their harness closes

**Complexity: 4/10** — ~14 added production lines across 2 files and 8 behavioral requirements (p=4.93)

## Goal

A remote harness's MCP `open` and `edit` tools keep one label-keyed `RemoteFileSystemPort` in a module-level map so an editor opened through them can save back to the source host. Nothing removes the entry when the harness tab closes, so its navigator listener stays attached to the channel and each closed harness leaves a stale port behind for the life of the server. The fix retires that entry from the tab-close path while leaving a still-live shared-channel route and the existing `The remote connection ended.` save refusal intact.

## Requirements

1. Closing a harness tab removes that label's entry from the `ports` map in `src/mcp/remote-file-port.ts`.
2. When the closed harness's channel has ended, its released port is disposed, detaching its navigator listener from the channel.
3. When the closed harness's channel is still attached (a shared session another tab holds), the port is not disposed and its write-back route stays usable.
4. Releasing a label that has no port entry is a no-op.
5. An editor whose remote port has ended still refuses saves with `The remote connection ended.`, leaves the cached copy untouched, and keeps its draft visible.
6. An unrelated harness's port map entry and navigator listener are unchanged by another harness's close and its file tools still write back.
7. `remoteFileToolPort`'s channel-replacement path keeps disposing the stale port exactly as it does today.
8. The tab-close release does not forget cached remote-file records, so a closed-harness editor keeps the ended-route refusal rather than the orphaned-navigator one.

## Design decisions

- Add a close-specific releaser in `src/mcp/remote-file-port.ts` that deletes the label's map entry and disposes the port only when its channel is no longer attached; call it from `McpManager.closeTab` in `src/mcp/manager.ts`. This is the tab-close path nearest the channel release: `MANAGER_TAB_RELEASE` lists `remote` (which finishes an unreferenced channel and calls each navigator's `onClose`) just before `mcp`.
- Leave `releaseRemoteFileToolPort(label)` unchanged for the channel-replacement call inside `remoteFileToolPort`, so a replaced stale channel is still disposed immediately (Requirement 7).
- Guard disposal on `channel.attached` rather than on open editor tabs: an attached channel is the signal that another tab still holds the session and an editor can still route saves through this port; an ended channel has already settled every attached port with `ENDED_REASON`.
- Do not call `forgetRemoteFilesOf` from the close path. The cached record must survive so `saveRemote` reaches the port and surfaces its ended reason, not `ORPHANED_REMOTE_SAVE_REASON`.
- Share the map lookup between the two releasers with one small helper so both delete the entry before any disposal decision, keeping replacement behavior byte-for-byte equivalent.
- Keep the change in `src/` only: no command, flag, key binding, or user/developer documentation surface changes.

## Preserved behavior

1. A channel's `finish()` calls every navigator listener's `onClose`, which settles a port's requests with `ENDED_REASON`. Representative test: `src/file-navigator/remote/port.test.ts` (`onClose` settles a write with `ENDED_REASON`). The regression to avoid is a close-time `dispose()` overwriting that reason with `CLOSED_REASON` before `onClose` ran.
2. `remoteFileToolPort` replaces a port whose channel or root changed and disposes the old one. No existing test pins this directly, so Requirement 7 adds one in the new test file.
3. The scoped-bearer revoke on tab close and its `401 Unauthorized` behavior stay unchanged. Representative test: `src/mcp/manager.test.ts` (`revokes only the closed harness bearer and leaves other harnesses valid`).
4. A cached remote editor still resolves its write route through `remoteFileFor` at save time. Representative test: `src/file-navigator/remote/file-cache.test.ts` (the ended-harness save that rejects with `ENDED_REASON` and notifies `remote.label`).

## Assumptions

- `src/mcp/remote-file-port.ts:17` — `const ports = new Map<string, RemoteFileToolPort>();` is the only port registry, and its entries are never removed except by the replacement branch at line 37.
- `src/file-navigator/remote/port.ts:74` — `onClose()` sets `closeReason = ENDED_REASON` and settles all pending requests; `dispose()` at line 57 returns early when a close reason is already set, so disposing after `onClose` cannot change the refusal wording.
- `src/remote/channel/index.ts:41` — `get attached(): boolean { return this.state === 'attached'; }` is false after `finish()` (line 132 sets `state = 'closed'`) and true while another tab holds a shared channel.
- `src/managers.ts:155` — `MANAGER_TAB_RELEASE` places `remote` before `mcp` (lines 167 and 169), so the channel release and its `onClose` calls happen before the MCP close hook.
- `src/mcp/manager.ts:129` — `closeTab(label: string): void` already receives the harness label, the same key `ports` uses, so no new lookup key is needed.
- `src/file-navigator/remote/file-cache.ts:103` — `forgetRemoteFilesOf(filesystem)` deletes records, so calling it here would turn the ended-route save into `ORPHANED_REMOTE_SAVE_REASON`; it is therefore out of this path.

## Existing functionality

- `src/mcp/remote-file-port.ts:19` — `releaseRemoteFileToolPort(label)` already deletes the map entry and calls `existing.port.dispose()`; reuse its lookup and disposal for the close path.
- `src/remote/manager.ts:244` — `finishUnreferencedEntry(entry)` calls `entry.channel.finish()`, which notifies every navigator listener and clears the channel's navigator map; this is the channel release the new hook follows.
- `src/file-navigator/remote/port.ts:57` — `dispose()` detaches the port's navigator listener and settles outstanding requests, the teardown the close path needs when the channel ended.
- `src/mcp/manager.ts:125` — `registerScope`/`closeTab` already own per-harness lifecycle cleanup on the same label, the natural home for the new call.
- `product/specs/editor-tab.md:282` — the Saving section already states that later saves through a harness's released port are refused with `The remote connection ended.`; the spec change only needs to record the port release itself.

## Implementation steps

1. In `src/mcp/remote-file-port.ts`, extract a private map-lookup-and-delete helper and use it from `releaseRemoteFileToolPort` so that function's behavior is unchanged. Add `releaseRemoteFileToolPortOnClose(label)`, which deletes the entry through the same helper and disposes the port only when `existing.channel.attached` is false. Observable example: after a channel's `onClose`, the label has no map entry and the channel's navigator map no longer contains `mcp-<label>`; while the channel is still attached, both remain. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `src/mcp/manager.ts`, import `releaseRemoteFileToolPortOnClose` and call it from `McpManager.closeTab(label)` after the existing scoped-token delete. Observable example: closing harness `build` revokes its bearer and retires `build`'s port while harness `review`'s port still answers writes. Build command: `$janissary/scripts/run.mjs check-diff`.
3. In `product/specs/mcp-server.md`, add one sentence under `### The open and edit tools` stating that when the calling harness's tab closes its remote file-tool port is retired from the local server, while an editor already open keeps the ended-route save refusal described in [[editor-tab]]. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- New `src/mcp/remote-file-port.test.ts`, colocated with the source, using a fake `Managers` and a fake `RemoteChannel` that records `attachNavigator`/`detachNavigator` and sent frames:
  - An ended channel's closed harness: after `releaseRemoteFileToolPortOnClose(label)`, the label's map entry is gone (a later `remoteFileToolPort` call creates a fresh port) and `detachNavigator('mcp-<label>')` was called. Covers Requirement 1 and 2.
  - A still-attached shared channel: after the close release, the port is still in the map and a `writeFile` still sends a frame with no close-reason refusal. Covers Requirement 3.
  - Closing a label with no port is a no-op: no throw and no channel calls. Covers Requirement 4.
  - An editor whose port ended: drive `saveFile` against a record whose filesystem had `onClose` called, and assert the rejection and notification carry `ENDED_REASON` and the cached copy is unchanged. Covers Requirements 5 and 8.
  - Two harnesses: close one and assert the other's port still answers a `writeFile` frame and its listener is intact. Covers Requirement 6.
  - Channel replacement: with a different channel/root for the same label, `remoteFileToolPort` disposes the old port and installs the new one. Covers Requirement 7.
- Existing suites that must stay green: `src/mcp/manager.test.ts`, `src/mcp/manager-http.test.ts`, `src/file-navigator/remote/port.test.ts`, `src/file-navigator/remote/file-cache.test.ts`, and `src/remote/mcp-relay.test.ts`.

## Out of scope

- No change to `forgetRemoteFilesOf`, the remote file cache, or the editor save path itself.
- No change to the scoped-bearer lifecycle, remote relay frames, or protocol version.
- No change to user/developer documentation, `help/`, or the pull request description.
- No change to the shape of `RemoteFileToolPort` or `remoteFileToolPort`'s lookup conditions.

## Verification

- Run `$janissary/scripts/run.mjs check-diff` (equivalently `npm --silent run check:diff -- --quiet`) after each implementation and test step; all lint, typecheck, and related tests must pass.
- Manual check in a scratch server: launch two MCP-enabled remote harnesses, use `edit` from each to open a file, close one harness tab, then confirm the closed harness's editor still shows its draft and a save reports `The remote connection ended.`, while the other harness can still `open` a file and save it. A stale map entry would show up as a second `mcp-<label>` listener still attached to the ended channel.
