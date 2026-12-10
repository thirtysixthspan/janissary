# Release plugin remote filesystems with their owning host
**Complexity: 6/10** — About 105 added production lines across 11 existing files, with 4 requirements and 10 scenarios (p=5.741).

## Goal

Give each plugin host its own remote filesystem ports so tabs with the same label in different hosts cannot release each other's sessions or cached editor save routes.

## Requirements

1. Replace the “module-level map” with host-owned resources. Two hosts using the same label must keep independent ports and dispose only their own.
2. Use the “plugin host's tab-release lifecycle” for close and shutdown, forgetting the tab's cached save routes and releasing its port once.
3. Release the plugin port “before `RemoteManager.closeTab` tears down the channel.” Send the close frame synchronously for a filesystem session that opened, and send no frame for a session that never opened.
4. Keep the recorded disabled reason for late intents closed by plugin disablement. Release obsolete records on ordinary close and clear them at shutdown.

## Design decisions

- Add an internal `PluginRemoteResources` owner. Pass one instance through the host invocation options, including deferred calls, into both remote capability builders.
- Keep the existing resource identity and remote channel checks for asynchronous reads. Use the tab's closing flag as an additional guard when tab cleanup is running but the tab remains visible to the manager.
- Route remote workspace release and the remote Memory tab detach path through the same resource owner, before giving up their transport hold.
- Treat the disabled reason as a record of an already-closed tab. Keep the existing order of recording it after the disable-driven close.

## Preserved behavior

1. A read resolving after the tab closes produces no cached file. `context.test.ts` pins this in “does not materialize a read that completes after its tab closes.”
2. A tab label reused on a different channel gets a new port. `context.test.ts` pins this in “creates a fresh port when a closed tab label is reused on another channel.”
3. Closing a joined plugin tab leaves the remote channel available to other tabs. `context.test.ts` pins this in “closes the plugin port with its tab while leaving the remote channel available.”
4. A late intent receives the recorded disabled reason. `intent.test.ts` exercises “returns the recorded disabled reason without calling behavior again.”

## Assumptions

1. `src/tab/cleanup.ts:25` sets the tab runtime's `closing` flag before walking release participants.
2. `src/remote/channel/index.ts:134` sends a remote shutdown during `finish()`; a port detached before the channel closes cannot rely on that sweep to send its close frame.
3. `src/plugins/teardown.ts:10` closes owned tabs synchronously before returning their labels to be recorded for late intents.

## Existing functionality

1. Reuse `MANAGER_TAB_RELEASE` in `src/managers.ts:155` for compile-time checked release order.
2. Reuse `forgetRemoteFilesOf` in `src/file-navigator/remote/file-cache.ts:103` to invalidate only the released port's cached save routes.
3. Reuse `disposePluginHost` in `src/plugins/host-dispose.ts:13` for host shutdown.

## Implementation steps

1. Introduce the resource owner beside `remote-capabilities.ts` and pass it from `TabPluginHost` through invocation contexts. Register plugin tab release before remote release, update explicit release and Memory detach, and place the existing disable flow beside plugin teardown to keep the host module within its line limit. Update the filesystem port's disposal to close an opened session synchronously. Run `$janissary/scripts/run.mjs check-diff`.
2. Update the remote capability and close fixtures for host ownership. Include the fake manager registries used by ACP record, tab manager, plugin grouping, launch, notification, teardown, update, and launcher lifecycle tests. Exercise two hosts with the same label, late disabled intents, explicit detaches, and close frame ordering. Update `product/specs/tab-plugins.md` and run `$janissary/scripts/run.mjs check-diff`.

## Tests

1. In `src/plugins/context.test.ts`, run capabilities through real hosts, create the same label in two hosts, and verify closing or disposing one leaves the other's port usable.
2. Keep the existing late materialization, same-label reconnect, and shared channel cases passing through the new lifecycle.
3. In `src/plugins/remote-join-capabilities.test.ts` and `src/remote/memory-tabs.test.ts`, verify the remote filesystem release happens before channel release on both explicit detach routes.
4. In `src/managers.test.ts`, pin the tab release registry order.
5. In `src/file-navigator/remote/port.test.ts`, verify disposal sends the session close before detaching and makes no close frame when disposed before readiness.
6. In `src/plugins/intent.test.ts`, exercise a late intent after the real host close callback has removed the tab.

## Out of scope

The published capability API, transport reconnection policy, and shared remote file cache layout.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a remote session, open a file from a diff tab, leave the editor and source shell open, then close the diff tab. The editor must refuse saving through that closed tab while the source shell remains connected. A late request from a disabled plugin tab must still report its recorded failure.
