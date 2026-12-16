# Release remote file-tool ports with their remote entry

**Complexity: 3/10** — About 19 added production lines across four files, with eight test scenarios (p=4.71).

## Goal

Tie remote MCP file-tool port lifetime to the entry holding the remote connection so the final entry ending releases its ports.

## Requirements

1. A final entry ending disposes its file-tool ports even if their creating tabs closed earlier.
2. A sibling or projected child can continue opening files independently while it shares a connection.
3. Detaching releases local file-tool routing without closing the remote filesystem session over the wire.

## Design decisions

- Index the existing MCP filesystem sessions only within their owning RemoteEntry, using their wire session IDs. Each session keeps its root and editor write-back handle.
- Release the entry's ports where its remote cache is cleared. Give the existing port disposal a reason and a way to omit the close frame on detach.
- Keep scoped bearer revocation in McpManager.

## Preserved behavior

1. Existing editors can write back after the source tab closes while a sibling holds the connection. “keeps a still-attached shared channel port able to write back after the harness closes” pins this.
2. A stale port is replaced when the session's channel changes, as pinned by “still disposes a stale port when the channel is replaced”.
3. The saved root for a projected child stays distinct from the caller workspace, as pinned by “never roots a projected child's file port at the caller workspace before its run directory is known”.
4. A disposed port sends one close before its listener is removed, as pinned by “sends the close frame during disposal, before detaching from the channel”.

## Assumptions

1. `src/remote/manager.ts:192` exposes the entry a label holds through `entryOf`. Siblings can hold the same entry.
2. `src/remote/manager.ts:264` sends channel shutdown before marking the last released entry ended via `channelClosed`.

## Existing functionality

1. `src/remote/attach.ts:106` centralizes local ending in `markEntryEnded`.
2. `src/file-navigator/remote/port.ts:56` uses `dispose` for pending requests, watchers, and listener teardown.

## Implementation steps

1. Move the port registry onto RemoteEntry, wire disposal into markEntryEnded, and remove port release from McpManager. Migrate the tests to entries with persistent identity. Run `$janissary/scripts/run.mjs check-diff`.
2. Pin last-holder release, detach, and independent roots in a shared entry. Update the remote editor lifecycle in `product/specs/mcp-server.md`. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/mcp/remote-file-port.test.ts` checks reuse, replacement on root or channel change, same-label isolation across different entries, and cached write-back while the shared entry lives.
- `src/remote/attach.test.ts` checks file-tool closure with the entry, final-holder release and Detach, and the projected child root.

## Out of scope

MCP authorizations, path resolution, and the wire protocol.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Open a remote MCP editor while a sibling holds the session. Closing the originating harness should leave the editor's write-back operational. Releasing the final holder should send one filesystem-close and leave no route. Detaching should retire the local port with no filesystem-close frame.
