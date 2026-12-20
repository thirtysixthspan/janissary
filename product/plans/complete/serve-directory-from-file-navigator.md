# Serve a directory from the file navigator
**Complexity: 5/10** — About 89 added lines across 11 existing files with four requirements (p=5.65).

## Goal

Let users start a web server for a directory directly from its row in the file navigator. Open the existing web server tab on an automatically assigned port.

## Requirements

1. "add a new context menu item in the file navigator when a directory is selcted" means offer **Serve this directory** on real directory rows. File rows and the `..` navigation row omit it.
2. "serving that directory" means use the clicked row, including nested names with spaces or quotes and when other rows are selected.
3. "opens a web server tab" means focus a new server tab on the machine where the tree lives and let the system assign its port.
4. Keep the existing serving-area and workspace-confinement rules. A stale or ineligible target must never launch a server.

## Design decisions

- Send a typed navigator intent with the navigator's label, tree location and clicked row path. Check the current server-owned tree before resolving a target.
- Use the tab plugin host's guarded inline opener to pass a literal directory path to the serve plugin. Share the existing directory validation and launch path with `serve web`.
- Use a live workspace source for a workspaced tree so the existing terminal launch inherits its confinement and retains the workspace. If its workspace is unavailable, show the refusal in notifications.

## Preserved behavior

1. A file row keeps its existing open actions and grouping. The menu must never advertise serving a regular file. Existing test `lists eleven entries in four groups for an ordinary file row`.
2. A typed shell invocation still starts the same isolated Python server. The default port and workspace confinement must continue to reach the terminal. Existing test `starts python3 in isolated mode on port 0, confined to the origin's clone, and prints nothing`.
3. Typed invocations still require a shell. A typed invocation in another tab must never launch a server. Existing test `refuses an origin that is not a shell tab`.

## Assumptions

1. `web/src/file-navigator/file/navigator-menu-items.ts:44` uses `row.path === '..'` to identify the parent navigation row.
2. `src/file-navigator/manager/state.ts:23` exposes `findOpenFilesTab` for a label's current tree and tab.
3. `src/tab/terminal-workspace.ts:24` uses `terminalConfinement` to validate borrowed local and remote workspaces.

## Existing functionality

1. `web/src/file-navigator/file/navigator-menu-actions.ts:52` builds callbacks for the right-clicked row with `createFileNavigatorActions`.
2. `src/plugins/host.ts:74` exposes `runOpener`, which activates a plugin on demand and runs its opener under the host's guarded call.
3. `src/plugins/serve/command.ts:51` uses `resolveServedDirectory` and launches the server tab through existing host resources.

## Implementation steps

1. Extract the shared launch from `serveCommand` and use it from the serve plugin's inline directory opener. Keep shell command parsing and the shell-origin check in `serveCommand`. Build with `$janissary/scripts/run.mjs check-diff`.
2. Add `fileNavigatorServeDirectory` to the shared contract, decoder and dispatcher. Register its acknowledgment in `src/client/message.ts`. Wire it through the navigator adapter to a service beside the navigator manager. Resolve the row from the current tree, confirm it is still a directory through the tree's filesystem port, and use the live tab owning its workspace or remote channel when needed. Build with `$janissary/scripts/run.mjs check-diff`.
3. Add the menu item to the opening group. Capture the tree location with the menu, drop the menu when its tree is rerooted, and send the clicked row's location on activation. Build with `$janissary/scripts/run.mjs check-diff`.
4. Update the row menu in `product/specs/file-navigator-tab.md` and the entry points in `product/specs/serve-web.md`. Update the existing file navigator context menu description in `documentation/user-documentation/tab-types/file-navigator.md`. Build with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. Put **Serve this directory** after **Open with** in an ordinary directory row's context menu. Use the existing menu keyboard navigation, dismissal and focus behavior. On success focus the web server tab and show its existing metadata. Show applicable refusals in the notifications feed.

## Tests

- `web/src/file-navigator/file/navigator-menu-items.test.ts` and `web/src/file-navigator/FileNavigatorTab.test.tsx` cover the directory-only entry and exact request when another row is selected (requirements 1 and 2).
- `src/client-params/file-navigator.test.ts` covers valid and malformed request shapes (requirement 4).
- `src/file-navigator/serve-directory.test.ts` and `src/plugins/serve/activate.test.ts` cover literal nested paths, workspace source selection, remote channel selection, stale or invalid rows, and an excluded or vanished directory (requirements 2–4).

## Out of scope

Port options in the menu, changes to server networking, and changes to the typed `serve web` command.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a scratch instance, right-click a nested directory containing an `index.html` and choose **Serve this directory**. Confirm the server tab names that directory, that its URL returns the fixture page, and that closing the tab stops the server. A wrong directory, missing tab or still-running server would fail the check.
