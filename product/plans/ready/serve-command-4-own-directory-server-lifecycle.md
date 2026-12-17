# Own local server starts and stops through tab lifecycle

**Complexity: 6/10** — ~235 added lines, 13 requirements and 27 test scenarios (p=6.51)

## Goal

Install the directory server manager and pair every local listener with the tab that started it.

Canonical source: `product/plans/complete/serve-command.md`.

Dependencies: `serve-command-2-bind-directory-listener.md`, `serve-command-3-index-directory-servers.md`.

## Requirements

1. Resolve local targets relative to the invoking tab, expand `~/` and `$root/`, and refuse missing or unsupported targets without binding (13–14, “as `open` does”).
2. Start or reuse the applicable listener and return the directory or regular-file URL. A duplicate or nested start retains the original owner and performs no second bind (10–13, “Reply with the existing URL”).
3. Refuse a fixed-port conflict without binding or evicting a running server (16–17, “Refuse both, start nothing”).
4. Stop an exact directory, stable server ID, or matching URL irrespective of ownership. Refuse a missing match and leave a covering ancestor live (25–27, “Any tab's servers, app-wide”).
5. Stop every current local listener through the same stop operation and return a result per server or an empty result list (28, “stops all servers”).
6. Stop and cancel acquisitions for the owner incarnation on tab close, including non-workspaced tabs. Wait for its local listeners before deferred clone removal (31, “The tab that ran serve”).
7. Cancel uncommitted acquisitions and drain all listeners on app quit (32).
8. Publish membership changes for automatic close and shutdown without transcript or notification output (33, source answer on wording).

Source requirements: 10–14, 16–17, 25–28, 31–33, 51. This checkpoint owns host operations and lifecycle. Command replies, file opening and live client projection are wired by the later command and tab plans.

## Design decisions

- Capture the invoking tab label and `tabIncarnation` before starting. Resolve only a regular file or directory using `expandUserPath` and the tab's working directory. Retain the canonical target. Regular files use the canonical parent grant and the file's encoded suffix. Report a missing or nonregular target without starting a listener. Expected refusal outcomes are data for the caller.
- Serialize local start decisions through publication, including overlapping parent/child requests. Compare against the registry before binding, retain the original owner on reuse, and handle a matching fixed port as reuse. An explicit mismatch returns the existing row and requested and actual port information. A candidate already stopping settles before the start repeats lookup, so an address about to close cannot be returned as reusable. A canceled or closing incarnation cannot publish, and a bind that settles late is stopped before the acquisition promise settles. Use the listener's abort and typed occupied-port outcomes.
- Use the registry's exact canonical grant match for a path stop. Resolve aliases where possible and fall back to the normalized absolute spelling when a granted directory has since been removed. Keep the match exact and use the registry's address match for a URL stop. A row stop names an immutable server ID. All stop forms call one per-server operation. Mark and publish `stopping` while an asynchronous stop settles and join concurrent stops on the same handle. Stop-all snapshots the current list, attempts each independently and retains result order. Remove a row after a successful stop. Preserve and report any failed explicit stop without letting it prevent another row's stop.
- On owner close capture that incarnation's active and pending resources synchronously. Start their release before the ordered walk drops the remote channel. The clone release stays deferred from the visible close and waits for directory cleanup to settle. Pass errors to the existing aggregate, attempt the rest of the walk, and leave immediate workspace provisioning cancellation in its existing position. Shutdown begins the same silent cleanup before destroying workspace storage or remote channels, rejects new acquisitions and waits for pending binds and stops. These rules use Assumptions 1–3.

## Preserved behavior

1. Tab closure starts workspace removal in the background. Directory cleanup may delay clone deletion, while the visible close and other resource releases still proceed. Guard against bringing recursive removal back onto the synchronous path. Test: `src/tab/cleanup.test.ts` “removes the workspace clone in the background only when the tab has one”.
2. Closing a remote tab schedules no local clone removal. Guard against accidentally passing its remote path to the local workspace manager. Test: `src/tab/cleanup.test.ts` “schedules no local workspace removal when closing a remote tab”.
3. A manager failure leaves the remaining resource and file references eligible for cleanup. Guard against rejecting out of the walk before those resources are released. Test: `src/tab/cleanup.test.ts` “continues releasing resources and file references after an early manager fails”.
4. Retained ACP records flush after their producers and immediately before remote teardown. Guard against inserting directory disposal between this existing pair. Test: `src/managers.test.ts` “flushes retained records after every producer and immediately before remote teardown”.

## Assumptions

1. `src/managers.ts:155` `MANAGER_TAB_RELEASE` enumerates managed tab release. Its type checks detect a missing or incompatible release entry.
2. `src/tab/cleanup.ts:19` `releases` tracks deferred teardown promises. The walk already aggregates failures after attempting each release.
3. `src/tab/close.ts:64` `newlyClaimed.map` starts cleanup while each tab is still present. The walk can capture the closing incarnation before labels become reusable.

## Existing functionality

1. `src/controller/create-managers.ts:50` `createManagers` assembles resources.
2. `src/controller.ts:127` `MANAGER_DISPOSE_ORDER` is awaited on shutdown.
3. `src/tab/runtime.ts:15` `tabIncarnation` supplies a stable identity even when a display label is reused.
4. `src/open/file-command.ts:54` `workingDirOf` supplies the invocation directory and `src/paths.ts:15` `expandUserPath` provides the existing home and project-root grammar.

## Implementation steps

1. Add `src/directory-server/local-target.ts` for local filesystem resolution and `src/directory-server/manager.ts` for acquisition, registry mutation, subscriptions and release. Reuse the preceding registry's records, URL helpers and matchers and call `startDirectoryListener` with the canonical grant and owner cancellation. Expose manager `start` with origin label, path and optional fixed port, `stop` with origin label and path, URL, stable ID or all discriminator, `list`, `servedFileName`, and `subscribe`. A successful start result has disposition `started`, `exact` or `covered` and carries the actual URL, resolved target path, local origin kind, target kind and snapshot row. Return typed `port-conflict`, `missing`, `occupied`, `failed` and `unavailable` outcomes in the applicable paths. The stop result list contains `stopped`, `not-served`, `no-server`, `failed` or `unavailable` entries. A failed explicit stop carries the retained row, local origin kind and host failure reason. Preserve that row for another stop attempt. Reject an unavailable owner without binding. Lists contain `id`, `directory`, `url`, `host`, `tab`, epoch-millisecond `activity`, `connected`, and `stopping`. For a local row, `host` is `local` and `connected` is true. Subscriptions return an `unsubscribe` handle and publish membership and stopping transitions. Sample listener activity on snapshot reads. Run `$janissary/scripts/run.mjs check-diff` for this checkpoint.
2. Construct the manager after `TabManager` and before `TabPluginHost` in `src/controller/create-managers.ts`. In `src/managers.ts`, add the registry member, place its tab release directly before `remote`, and place its awaited app disposal before `workspace`, preserving the existing ACP record order. In `src/tab/cleanup.ts`, collect the directory manager's release promise while invoking the ordered walk, record a rejection in the existing aggregate, and make the deferred workspace callback wait for its settlement. Keep cancellation of the workspace provision immediate. Port the hand-built close-walk fixtures in `src/tab/cleanup.test.ts`, `src/tab/manager.test.ts`, `src/acp/record-feed.test.ts`, `src/plugins/remote-join-capabilities.test.ts`, `src/plugins/grouping.test.ts`, `src/plugins/update-tab.test.ts`, `src/plugins/launch-tab.test.ts`, `src/plugins/launcher/host-lifecycle.test.ts`, `src/plugins/notifications.test.ts`, and `src/plugins/teardown.test.ts` to supply the directory release entry where their tests run the real walk. Fixtures generated from `MANAGER_TAB_RELEASE` already enumerate the new entry. Record the listener-before-clone dependency in `product/specs/workspaced-agent.md` under Workspace lifecycle. Run `$janissary/scripts/run.mjs check-diff` for this checkpoint.

## Tests

- In `src/directory-server/manager.test.ts`, verify relative and expanded targets, regular-file suffix, absence or nonregular refusal, concurrent exact reuse, ancestor reuse, separate parent start, existing-port mismatch, and occupied fixed port with no row (requirements 1–3).
- In the same file verify exact path stop by a different tab, alias stop, stop after directory removal, missing child refusal, descendant URL and stable-ID stops, duplicate stop settlement, a start racing an explicit stop, mixed stop-all outcomes, and empty stop-all. Verify that stopping transitions publish once and activity reads do not publish (requirements 4–5 and 8).
- In `src/tab/cleanup.test.ts` and `src/directory-server/manager.test.ts`, exercise two tabs sharing a clone, a non-workspaced owner, an in-flight bind losing its owner, a reused label, and failure containment. Verify directory release starts before the remote entry is released, and a held promise delays deferred clone release. Verify closing the borrowing tab leaves the owner's listener live (requirements 6 and 8).
- In `src/managers.test.ts` and `src/controller/create-managers.test.ts`, pin both lifecycle orders, manager availability before plugin construction, and shutdown waiting for directory release before workspace disposal. Exercise last qualifying tab exit through the existing shutdown route and verify app and owner teardown emit no transcript or notification lines (requirements 7–8).

## Out of scope

Plugin capabilities, registered commands and remote session operations land in later subplans. This checkpoint introduces no UI controls.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In the manager integration fixture, start a real listener against a scratch workspace and call the ordinary tab-close entry point on a second tab that reused it. Fetch the reported root URL and confirm it still responds. Close the owner, await deferred cleanup, and confirm the connection is refused and the workspace reference has released. Repeat for an ordinary owner without a workspace and for app shutdown. Read the fixture's transcript and notification queues for unexpected stop output.
