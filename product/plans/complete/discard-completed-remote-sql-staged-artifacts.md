# Discard completed remote SQL staged artifacts when their tab or channel ends

**Complexity: 5/10** — ~25 added production lines across 2 files, 7 requirements, and 6 scenarios (p=4.97).

## Goal

A finished remote export or console result leaves its staged bytes in a private temporary directory so the tab can offer the downloaded file. Today `RemoteSqlRequests.finish(request, true)` deliberately keeps that `SqlArtifactStaging` but removes the only entry that points at it, so tab close, process exit, channel loss, and shutdown can no longer reach it and the directory survives forever. The goal is to keep a reference to every completed stage, reachable by the existing close-and-release paths, and delete those bytes when the owning tab, process, or channel ends.

## Requirements

1. "Keep completed `SqlArtifactStaging` instances in a registry in `src/remote/channel/sql-requests.ts`" so a finished transfer's directory remains reachable after its in-flight entry is removed.
2. Key each retained instance "by session, process, and request" so two completed transfers with the same request id in different scopes cannot be conflated.
3. "dispose them through the existing `discard()` for a tab, a process, and the whole channel" so every retained stage has an owner whose end deletes its directory.
4. "Call that disposal from `discardSqlArtifacts` in `src/remote/channel/requests.ts`" so the channel-level entry point deletes completed stages as well as settling pending work.
5. "including `settleAll()`" so a detached or lost channel deletes every completed stage it still owns.
6. "asserting the staged directory for a completed transfer is gone after tab release and after channel end" in `src/remote/memory-tabs.test.ts` so the user-visible cleanup is pinned end to end.
7. "keep the completion tests in `src/remote/channel/sql-requests.test.ts` passing" so a finished artifact is still delivered immediately with its path and bytes intact.

## Design decisions

- The registry is a `Map` on `RemoteSqlRequests`, which is already one instance per channel; its key combines session, process, and request so ownership is explicit even when identifiers are reused across scopes.
- `finish(request, true)` moves the stage from the live entry into the registry instead of dropping the reference; `discardArtifacts` is a separate public disposal method so `discardSqlArtifacts` can reach completed stages without changing how `discard` settles pending work.
- `discardArtifacts(process?)` deletes and disposes matching entries while leaving other processes' stages alone; calling it with no process disposes the whole channel.
- `settleAll()` calls the same disposal with no filter, so detach, disconnect, and channel close need no new call site.
- The disposal is `SqlArtifactStaging.discard()`, which closes any open handle and removes the private directory; `src/tab/cleanup.ts` and `registerFile` only drop an id mapping and are not a byte-deletion path, so they stay untouched.
- `RemoteMemoryTabs.discardArtifacts` and `releaseOwned` already call `ChannelRequests.discardSqlArtifacts`; that routing is verified, so they gain the new behavior without an edit.
- The spec's remote SQL section gains one sentence about artifact lifetime; no command, flag, or key binding changes, so no help page is touched.

## Preserved behavior

1. A completed export still resolves with its staged path and exact bytes while its tab is live. `restarts the deadline on each accepted chunk and delivers the staged path` must keep passing; a regression would delete the artifact before the caller can use it.
2. A timed-out or invalid transfer still discards its temporary bytes at once and settles once. `reports a stalled transfer once, discards its bytes, and ignores a late chunk` must keep passing; a regression would defer cleanup until channel end and leave partial data behind.
3. A channel lost mid-transfer still settles the pending request and discards its partial bytes. `settles a staged artifact once when the channel is lost` must keep passing; a regression would leave the pending stage in the new registry.
4. An owned SQL tab still closes when its channel ends or its process exits, and a harness tab release still closes the SQL tab. `closes the owned SQL tab when the channel ends or the process exits` must keep passing; a regression would change tab lifecycle while adding artifact cleanup.

## Assumptions

1. `src/remote/channel/sql-requests.ts:99` (`this.finish(frame.request, true)`) is the sole path that keeps a completed stage; every other `finish` call already discards it.
2. `src/remote/channel/sql-artifact-staging.ts:51` (`discard()`) removes the private directory with `rmSync(..., { recursive: true, force: true })`, so repeated disposal is harmless.
3. `src/remote/channel/requests.ts:35` (`discardSqlArtifacts(process?: string): void { this.sql.discard(process); }`) is the only channel-level disposal entry point used by the tabs layer.
4. `src/remote/memory-tabs.ts:98` (`entryForSession(session)?.channel.requests.discardSqlArtifacts(process)`) routes both `closeOwned` and `releaseOwned` to that entry point, as verified at lines 68 and 89.
5. `src/remote/channel/sql-requests.ts:47` (`export class RemoteSqlRequests`) is instantiated once per channel, so a per-instance registry cannot leak stages between channels.
6. `src/tab/manager.ts:210` (`registerFile`) returns a registry id from `fileRegistry.register`, and `src/tab/cleanup.ts:63` only deletes that id from `openFiles`; neither removes bytes.

## Existing functionality

1. `src/remote/channel/sql-artifact-staging.ts:51` `SqlArtifactStaging.discard()` already closes the handle and removes the temporary directory; the fix reuses it rather than adding a second removal path.
2. `src/remote/channel/requests.ts:35` `ChannelRequests.discardSqlArtifacts` already exposes process-scoped and channel-wide disposal to the tabs layer.
3. `src/remote/memory-tabs.ts:67` `closeOwned` already reaches disposal for channel end, process exit, and harness tab release.
4. `src/remote/memory-tabs.ts:87` `releaseOwned` already reaches disposal when the SQL tab itself closes.
5. `src/remote/channel/sql-requests.ts:121` `settleAll()` already runs for every channel settlement path enumerated in `src/remote/channel/index.ts`.
6. `src/remote/channel/sql-requests.ts:139` `finish` already owns the single decision of whether a stage is discarded or retained.

## Implementation steps

1. In `src/remote/channel/sql-requests.ts`, add a private registry keyed by session, process, and request, with a small key helper over `Entry.target`; in `finish(request, true)` move `entry.staging` into that registry and clear it from the entry instead of leaving it unreachable. Leave every other `finish` call discarding its stage as before. Run `npm --silent run check:diff -- --quiet`.
2. In the same file, add public `discardArtifacts(process?: string)` that removes matching registry entries and calls `discard()` on each, filtering by process when one is supplied and covering the whole channel when it is not. Call it from `settleAll()` with no filter. Run `npm --silent run check:diff -- --quiet`.
3. In `src/remote/channel/requests.ts`, extend `discardSqlArtifacts(process?: string)` to call the new `discardArtifacts(process)` in addition to the existing `discard(process)`, so the tabs layer reaches completed stages through the one entry point it already uses. Run `npm --silent run check:diff -- --quiet`.
4. Confirm `src/remote/memory-tabs.ts` needs no production edit: `closeOwned` at line 68 and `releaseOwned` at line 89 already call `discardArtifacts`, which calls `discardSqlArtifacts`. Read both files and confirm neither crosses the 200-line `max-lines` limit; extract a focused module instead of compacting if one does. Run `npm --silent run check:diff -- --quiet`.

## User interface

1. No new surface. The export list entry and console-result link keep their names and behavior while the tab is live.
2. Once the owning tab, process, or channel ends, the staged file is gone, so a previously offered link no longer opens a download.

## Tests

- Add a case to `src/remote/memory-tabs.test.ts` that completes a real staged transfer through `ChannelRequests`, captures the staged path from the settlement, releases the SQL tab through `RemoteMemoryTabs`, and asserts the directory no longer exists; then repeat with a fresh completed transfer and `channelEnded`, asserting the same. Under the old behavior both assertions fail because `finish(request, true)` dropped the only reference and no disposal reached the directory. This ties to requirements 1, 3, 4, and 6.
- Add a case in `src/remote/channel/sql-requests.test.ts` that completes two transfers for different processes, disposes one process, and asserts only that process's directory is gone and the other survives; this ties to requirement 2 and the process filter in requirement 3.
- Add a case in the same file that completes a transfer, calls `settleAll()`, and asserts the directory is gone; this ties to requirement 5.
- Preserved behavior is pinned by the four tests named in `Preserved behavior`; run them unchanged.
- Run `npm --silent run check:diff -- --quiet` after writing the tests; all must pass.

## Out of scope

- Deleting bytes through the plugin's `/open` reference; `src/tab/cleanup.ts` and `registerFile` only drop an id mapping.
- The far-side transfer inactivity deadline and its `cancelSqlArtifacts` call sites, which belong to the next finding.
- Changing the remote protocol version, artifact frame shapes, the 64 MiB cap, or the fifteen-second near-side deadline.
- Adding help or user/developer documentation pages; no command, flag, or key binding changes.

## Verification

- Run `npm --silent run check:diff -- --quiet` after each implementation step and after the tests; it must be green.
- Manually open a remote memory harness's SQL tab, run an export, confirm the download link opens while the tab is live, close the tab, and confirm the `janus-sql-artifact-*` directory under the system temp directory is gone; repeat with a channel disconnect and confirm the same cleanup without an explicit tab close.
