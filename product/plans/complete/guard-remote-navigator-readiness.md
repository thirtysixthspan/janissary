# Share remote file navigator opening and guard readiness
**Complexity: 4/10** — About 85 added production lines across 4 existing files, with 3 requirements and 5 regression scenarios (p=4.91).

## Goal

Use the same attachment and registration path for the metadata-row folder button and the `files` command so a late workspace report cannot move a retargeted navigator and an unavailable attachment leaves no empty tab.

## Requirements

1. A navigator stays rooted on its current target when an earlier remote workspace reports ready, as required by “a retargeted remote navigator whose earlier `ready` promise resolves late.”
2. When a fresh navigator cannot attach, “close the freshly opened tab” from either opening route and register no navigator state.
3. Use the “workspaceOf(sourceLabel) synchronously” bound when already known, then replace it on a successful retarget or clear it on a local retarget.

Keep the documented `files` working directory after readiness when it is inside the remote workspace.

## Design decisions

- Use `OpenPort` in both entry points and wire the creation poll through its manager factory.
- Capture both the navigator state and its assigned filesystem port when observing readiness, because in-place retargets keep the state object and replace the filesystem.
- Use the existing remote channel and promise even during remote provisioning. Keep each route's root choice, including command subdirectories, and reuse the existing watcher and git re-root sequence when the resolved root changes.

## Preserved behavior

1. The folder button keeps source focus and uses the left sidebar for fresh remote tabs. `manager.test.ts` pins this in “opens the metadata-row navigator remotely and keeps focus on its source tab.”
2. A remote command's requested dock remains authoritative. `open-command.test.ts` pins this in “docks the new tree where the command asked.”
3. A remote command while provisioning still reports the not-ready line and opens no tree. `open-command.test.ts` pins this in “refuses to open while the remote workspace is provisioning.”
4. A remote command's subdirectory survives readiness re-rooting. `open-command.test.ts` pins this in “re-roots the tree onto the workspace once it resolves to a different directory.”
5. A remote editor reveals its source tree without selecting the editor's local cache path. `reveal-editor.test.ts` pins the remote reveal path.

## Assumptions

1. `src/file-navigator/open.ts:113` mutates `state.filesystem` in place during retargets.
2. `src/remote/manager.ts:78` lets a new tab `attach` to a nonclosed entry even before workspace readiness.

## Existing functionality

1. Reuse `reRootTree` in `src/file-navigator/navigation.ts:45` for watcher, cache, git metadata, and cwd updates.
2. Reuse `makeOpenPort` in `src/file-navigator/manager/ports.ts:35` for manager-scoped watcher operations.
3. Reuse `TabManager.closeTab` in `src/tab/manager.ts:187` to remove a tab whose initial attachment fails.

## Implementation steps

1. Pass the shared open port into the command opener, and use one fresh remote open and guarded readiness implementation in `open.ts`. Keep the folder button's existing retarget path and use the same readiness handling there. Run `$janissary/scripts/run.mjs check-diff`.
2. Extend the folder and command fixtures to exercise late readiness, immediate workspace bounds, and attachment rollback. Record the resulting remote open behavior in the navigator spec and affected existing help and user docs. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The metadata-row folder button keeps focus on the clicked source and preserves any existing navigator's dock. If a fresh connection cannot be attached, the tab strip contains no empty navigator.
2. The `files` command keeps its existing dock, focus, and waiting rules. Failed remote attachment leaves no navigator in the strip or sidebar.

## Tests

1. In `src/file-navigator/open.test.ts`, resolve the first of two remote sources after the second and verify the same navigator keeps its second root, owner, watch, and workspace bound.
2. Use a known workspace before readiness and verify the initial workspace bound. Retarget it to a local directory and verify that old bound is cleared.
3. In `src/file-navigator/open.test.ts` and `src/file-navigator/open-command.test.ts`, reject a fresh attachment and verify no visible tab or backing state remains.
4. Run the existing manager and reveal tests for the broader navigator contracts.

## Out of scope

Remote connection retries, command syntax, and the navigation protocol.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a session with two provisioning remote tabs, click the folder button on each in sequence and let the first connection finish last. The existing navigator must keep the second host and root. With a disconnected source that cannot attach, neither the button nor `files in <label>` should leave an empty navigator.
