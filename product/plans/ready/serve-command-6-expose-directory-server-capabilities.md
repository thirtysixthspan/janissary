# Publish directory server operations to tab plugins

**Complexity: 6/10** — ~163 added lines, 6 existing files and 17 test scenarios (p=6.03)

## Goal

Provide scoped host capabilities and a live, read-only servers topic.

Canonical source: `product/plans/complete/serve-command.md`.

Dependencies: `serve-command-4-own-directory-server-lifecycle.md`, `serve-command-5-parse-serve-command.md`.

## Requirements

1. A declared start uses the live invocation's origin tab and incarnation. Source design decision, “Host owns sockets; the plugin drives them.”
2. A declared stop delegates to the manager by typed target, including the stable server ID used by an intent. Source implementation step 3, “capabilities to start a directory server for the origin tab, stop one, list servers, and answer a URL's served file name.”
3. A declared list returns the current server rows, each containing sampled activity. Source requirement 51, “Start/stop live; activity on refresh.”
4. A declared URL title lookup returns a name for a matching running server or an absent result. Source requirement 23, “File name in strip, URL in header.”
5. A declaring and active plugin with an open tab receives membership and status updates. Source requirement 51, “Start/stop live; activity on refresh.”
6. Invalid or stale calls cannot acquire or release resources. Source design decision, “Host owns sockets.”

Source requirements: 23, 51. The source plan is authoritative for quoted acceptance wording.

## Design decisions

- Publish `startDirectoryServer(path, fixedPort?)`, `stopDirectoryServer(target)`, `listDirectoryServers()` and `servedFileName(url)`. Start takes the raw parsed path so the manager resolves it in the captured origin context. Return a `DirectoryServerStartResult` with `started`, `exact`, `covered`, `port-conflict`, `missing`, `occupied`, `provisioning`, `outside-workspace`, `failed` or `unavailable` as its outcome. A successful start or reuse includes the snapshot row, origin kind (`local` or `remote`), target kind (`directory` or `file`), resolved target path and target URL. A conflict carries the existing row, requested and existing ports and target URL. An occupied result identifies the requested port. An outside-workspace result carries the resolved path and workspace. An unexpected operation failure carries a reason. Keep the raw path for diagnostics that echo user input.
- `stopDirectoryServer` accepts `path`, `url`, `id` and `all` alternatives and resolves to a read-only array of `DirectoryServerStopResult`. A single target yields a single outcome, and `all` yields one result per attempted server or an empty array. Outcomes are `stopped`, `not-served`, `no-server`, `disconnected`, `failed` and `unavailable`. A stopped, disconnected or failed result carries the relevant row and its origin kind. Failed also carries the reason. Use the invocation's origin for path resolution and the manager's app-wide lookup for the stop. An intent supplies a stable ID and can never match a replacement server by row position.
- Declare the full result shapes before any plugin calls these methods. Earlier consumers can handle remote-only outcomes as unavailable while the local manager cannot emit them. The later remote command integration activates the remote backend together with its exact wording. An explicit origin kind keeps a remote host with the saved name `local` distinguishable from an actual local server.
- `listDirectoryServers` and the `directoryServers` topic share `DirectoryServerSnapshotRow`, with string `id`, `directory`, `url`, `host` and `tab`, finite epoch milliseconds in `activity`, and boolean `connected` and `stopping`. Read a fresh snapshot from the same manager for each. Emit only on membership and stop-state changes or eventual remote connectivity changes. HTTP traffic updates the activity sampled on read. `servedFileName` accepts a URL string and returns a file or directory name or `undefined`.
- At context creation capture the live origin tab's label and incarnation for starts. A command-target stop path uses that origin too, while a list or stable-ID intent can target any existing server as the source permits. Keep an active-call flag scoped to this new capability group. Invalid arguments use `TabPluginRejection`. Inactive scope returns the typed unavailable or empty result. For accepted async manager operations use the existing deadline exemption around bounded host work. The manager rechecks the origin just before publishing a new listener.
- Keep the notification topic read-only. Reuse the existing host delivery and disposal and the existing compatibility masks. API 3 remains current. Later plugins use ordinary `dispatchLineWithOutput` for `open` and `notifyUser` for the feed. All transports and sockets stay in the host.

## Preserved behavior

1. Undeclared capabilities keep crossing the host failure boundary. Adding published operations must never make an undeclared call succeed. `src/plugins/context.test.ts` pins this in “disables the plugin when it reaches past its declaration”.
2. Current-host fixture round trips continue and version-mismatch rules hold. The capability addition must never force a fixture manifest or activation rewrite. `src/plugins/fixture-v2/compatibility.test.ts` pins this in “round-trips the same frozen behavior explicitly declared at v3” and the v1 fixture continues its existing compatible round trip.

## Assumptions

1. `src/plugins/host.ts:56` `subscribeHostChannels` subscribes for topics named by manifests at construction.
2. `src/plugins/api-capabilities.ts:65` `CAPABILITIES` is exhaustive over the capability-name union.
3. `src/plugins/topics.ts:139` `TOPIC_SOURCES` requires one complete source per admitted topic, including an action handler and an empty value.

## Existing functionality

1. `src/plugins/context.ts:44` `restrictToDeclared` masks undeclared capabilities.
2. `src/plugins/notifications.ts:58` `subscribeTabPluginNotifications` supplies the normal topic subscription and cleanup hooks.
3. `src/plugins/invoke.ts:74` `guardPluginCall` wraps each call's context and `src/plugins/line-capabilities.ts:83` `deadline.exempt` covers bounded host commands.
4. `src/tab/runtime.ts:15` `tabIncarnation` exposes the stable identity used to detect label reuse.

## Implementation steps

1. Add `src/plugins/api-directory-server.ts` for the public contract and `src/plugins/directory-server-capabilities.ts` for its implementation over `managers.directoryServers`. Use the feature-owned plain data from `src/directory-server/records.ts` and the earlier manager's `start`, `stop`, `list`, `servedFileName` and `subscribe`. Convert manager outcomes to the capability result at that boundary, keeping path resolution, matching, teardown and activity ordering in the manager. In `src/plugins/api.ts` use the space freed by the declaration extraction and intersect the new capability group. Re-export the plain contract types from the published API. Update both the name union and name record in `src/plugins/api-capabilities.ts`. Wire the capability group into `src/plugins/context.ts`, and pass the invocation-active predicate from `src/plugins/invoke.ts`, retiring it in a finally block after the guarded call. Extract the existing topic grant functions and `topicData` closure together into `src/plugins/topic-capabilities.ts` to make room in the context, preserving their overloads and disabled behavior. Run `$janissary/scripts/run.mjs check-diff` for this checkpoint.
2. Extend the name union and exhaustive name map and add the typed notification in `src/plugins/api-topics.ts`. Add the read-only lean source in `src/plugins/topics.ts`, with empty rows and an action handler that does nothing. The source reads and subscribes through the earlier manager. Confirm construction in `src/controller/create-managers.ts` precedes `new TabPluginHost`. No default declaration subscribes yet. When the standalone plugin's manifest later subscribes, its registration checkpoint must supply a narrow manager fixture in both default-catalog constructions in `src/open/file-manager.test.ts`. Update the topic count and the new host topic description in `product/specs/tab-plugins.md`. In `src/plugins/documentation.test.ts` extend the existing pending-reference capability-name exclusion and add a named pending-reference topic exclusion for the developer reference count only. Keep the specification comparison against the full exported topic set and keep all prior reference assertions. Run `$janissary/scripts/run.mjs check-diff` for this checkpoint.

## Tests

- `src/plugins/directory-server-capabilities.test.ts` covers dispatch and typed result for all four operations, start with no origin and a recycled label, unknown stop target ID, malformed port and target, disabled scope, and a retained callback after settlement. Exercise a slow bounded manager promise that leaves the plugin enabled.
- `src/plugins/notifications.test.ts` covers delivery only to a declared active plugin with an open owned tab, one subscriber per topic, unsubscribe on host dispose, activity sampling on a fresh read and no raw HTTP activity broadcast. `src/plugins/api-contract.test.ts` and `src/plugins/context.test.ts` pin the published entry and capability mask. Run both frozen fixture suites and `src/plugins/documentation.test.ts` at the same checkpoint.

## Out of scope

Command and client registration, URL opener routing, and emitting remote-specific outcomes land with their respective consumers. The pending developer reference is outside this change.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Read `src/plugins/api-directory-server.ts`, `src/plugins/directory-server-capabilities.ts`, and `src/plugins/topics.ts` together. Exercise the guarded test fixture with an origin tab and an open observing tab. Starting and stopping should update the observer with stable IDs, and its fresh list should see the latest activity even without a new notification. Call the retained start closure after the invocation has returned and confirm an unavailable result with no manager call. The production application has no declared caller at this checkpoint.
