# Operate servers from the standalone list

**Complexity: 6/10** — ~197 added lines, 7 requirements and 19 test scenarios (p=6.19)

## Goal

Give the standalone servers tab its full layout and live controls. The next subplan completes row selection and keyboard confirmation.

Canonical source: `product/plans/complete/serve-command.md`.

Dependencies: `serve-command-6-expose-directory-server-capabilities.md`, `serve-command-8-publish-local-serve-command.md`, `serve-command-10-route-served-pages.md`.

## Requirements

1. Render server-authoritative rows in the standalone centre or docked tab (46, 50).
2. Send immediate stop from the button and report its result once in notifications (47).
3. Provide the validated row-open intent for the normal open command (49).
4. React to membership changes and refresh activity on Refresh or focus return (51).

Source requirements: 46, 47, 49, 50, 51. The source plan is authoritative for quoted acceptance wording.

## Design decisions

- Reuse the import-free `ServersPayload.rows` contract. Declare `open`, `refresh`, and `stop` with `defineIntents` and the existing empty and single-ID guards. Re-read the current snapshot for each ID. Open with `dispatchLineWithOutput` on the approved row's URL. Stop by stable ID through `stopDirectoryServer`. Report `Stopped serving <dir>.` or the operational failure with `notifyUser` attributed to the servers instance key. A stale, pending or down row cannot call stop again. Deferred remote outcomes become reachable in checkpoint 17.
- Declare the `directoryServers` topic in the manifest and consume it with a synchronous `notify` handler. Update the existing instance in place using `updateTab`. Refresh reads the current snapshot and runs from a button or the transition back to `capabilities.active`. Use server-side newest-first ordering with stable ID ties, and sample activity without publishing on every request. Keep focus and pending button interaction local.

## Preserved behavior

None found

## Assumptions

1. `src/plugins/notifications.ts:32` `record.state === 'active'` limits delivery to already-active plugin records with owned tabs.

## Existing functionality

1. `web/src/plugins/sessions/SessionList.tsx:38` `listRef` is focused on activation.
2. `web/src/plugins/PluginActionsHeader.tsx:6` `PluginActionsHeader` can portal into a dock header.
3. `src/paths.ts:39` `abbreviateWorkspacePath` is the host's display helper for workspace roots.
3. `src/plugins/notifications.ts:40` `dispatch` sends host notifications to declaring plugins.

## Implementation steps

1. Extend `src/plugins/servers/manifest.ts`, `activate.ts` and `shared.ts` with the declared intents and topic projection. Keep `directory` unchanged for identity and tooltips. Add optional `displayDirectory` to the snapshot in `src/plugins/api-directory-server.ts` and the validated payload, and populate it from the owner workspace in `src/directory-server/manager.ts`, falling back to the full path when the nickname is unavailable. Render the authoritative snapshot order. Finish `web/src/plugins/servers/ServerList.tsx`, add `ServerRow.tsx` and `servers.css`, and keep `index.tsx` as the lazy entry. Include `src/open/file-manager.test.ts` in this checkpoint since its default-catalog hosts now subscribe on construction. Update `product/specs/servers-tab.md`, `help/servers.md` and `help/keys.md`. Run `$janissary/scripts/run.mjs check-diff` for this checkpoint.

## UI design

1. Use Directory, URL, Host, Tab, Last activity and a fixed unlabeled action column, 12px inset, with ellipsis and full tooltips. Match Sessions in the centre and two-line docked view, with Directory and Stop above URL, Host and activity. Show Refresh and Split in the centre and Refresh and dock switch when docked. Empty state shows only `No servers running`. Give the circle-xmark button title `Stop` and aria-name `Stop <directory>`. Clicking it stops immediately. Pending and disconnected rows disable the stop button. Keep buttons accessible with their native roles and independent of row click handlers. The tooltip keeps the full directory and URL. Use the existing Font Awesome circle-xmark and the published actions header. The docked second line wraps between fields and ellipsizes any field wider than the line.

## Tests

Extend `src/plugins/servers/activate.test.ts` and `shared.test.ts` for membership changes, refresh, current ID verification, invalid request, stop-once, attributed result, open-through-host, and stale/busy/down rows. Verify command handling and client registration remain green. Extend `web/src/plugins/servers/ServerList.test.tsx` for wide/narrow columns, dock actions, exact empty state, path tooltip, Refresh and later focus refresh, accessible immediate Stop and disabled pending/disconnected controls. Keep the default host fixtures and frozen registration tests passing.

## Out of scope

Row-selection state and keyboard stop confirmation belong to checkpoint 12. Sockets, settings, and sessions rows stay with their existing owners.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Open `servers right` in a scratch app, refresh the activity, then stop a row by its button. Confirm the row disappears and the feed names the stopped directory.
