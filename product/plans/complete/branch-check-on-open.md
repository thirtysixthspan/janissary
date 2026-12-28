# Check the active branch when opening a file for sync
**Complexity: 3/10** — ~19 added lines, 3 production files and 5 test scenarios (p=4.46)

## Goal

Keep a backlog or plan edit in the checkout the user switched to. In a scratch project with a bare origin, I ran `files product/backlog`, switched to `todays-special` with `git switch -c todays-special` in the janus tab, chose **Edit** on `issues.md`, appended ` changed` and saved. The header still showed `master`. The editor opened under `$git-sync`, pushed `sync: issues.md` to `origin/master` and left the local file at `# Issues`.

## Requirements

1. Resolve the current branch of the loaded navigator's checkout for each eligible open. The report says “creating a branch in a shell does not refresh it”. A feature branch must open the local file without automatic commits or pushes.
2. Check the launch directory's current branch for each fallback open. The editor spec requires that “the governing checkout is on its default branch”. A first open after switching branches must honor the switch.
3. Keep the editor local when Git cannot confirm the checkout. The editor spec says “any git failure all count as off-primary”.

## Design decisions

- The navigator and launch directory both use a cached branch name. Read the current branch at the point of classification using the same bounded Git lookup as editor metadata. Keep default-branch discovery on the existing refresh paths.
- Keep the navigator's metadata readiness check so a tree still loading uses the launch directory. Update the comments explaining the two reads and the fallback.

## Preserved behavior

1. A tree waiting for its first metadata result must still defer to the launch directory. “answers onPrimaryBranch undefined until the first metadata result lands” prevents premature classification.
2. A root above the project must never govern the project's files. “ignores a navigator rooted above the launch dir and follows the launch dir instead” covers this boundary.
3. Switching branches must leave an already-open editor on its original path. “never re-points an already-open synced tab; the decision is the navigator branch at open time” covers this.
4. Ordinary files bypass sync eligibility. “leaves a non-config-listed path outside the branch decision either way” guards the path filter.
5. Interactive expansion must reuse the tree's metadata. “an interactive toggle reuses the cached git map and spawns no new git call” guards refresh behavior.

## Assumptions

1. `src/open/file-manager.ts:204` uses `governingNavigator` to select the checkout after matching the configured path.
2. `src/file-navigator/manager.ts:237` uses `gitMetadataLoaded` to distinguish a loading tree from a completed lookup.

## Existing functionality

1. `src/git/status.ts:97` provides `currentBranchSync` for a bounded local read and returns no name on failure.
2. `src/git/status.ts:133` provides `isPrimaryBranch` for detected defaults, the master and main fallback, and detached checkouts.

## Implementation steps

1. Update `FileNavigatorManager.onPrimaryBranch` in `src/file-navigator/manager.ts` to read the tree root's current branch. In `src/open/launch-dir-branch.ts`, cache only the detected default and read the current branch in `isLaunchDirOnPrimaryBranch`. Correct the gate comments in `src/open/file-manager.ts` and adjust the branch fixtures. Run `$janissary/scripts/run.mjs check-diff`.
2. Align the editor and navigator specs, their user guides and the Git-synced files guide with the open-time check. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The existing editor header shows the local path and omits the sync icon on a feature branch. The navigator header continues to show the branch from its last refresh.

## Tests

- `src/file-navigator/manager.test.ts` checks a loaded subdirectory tree after a switch, including a stale header and a failed Git read.
- `src/open/launch-dir-branch.test.ts` checks a real checkout switching away from master and back without refreshing. Existing tests cover detached HEAD, non-repositories and concurrent refreshes.
- Both new tests returned true instead of false on the first lookup after switching to `todays-special` before the fix.

## Out of scope

Header refresh timing, changing the sync policy for already-open tabs, and changes to explicit commits or the shared worktree.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and `npm run test:server -- src/file-navigator/manager.test.ts src/open/launch-dir-branch.test.ts -t 'shell branch switch|first open after a branch switch'`. Repeat the scratch browser flow above, saving with Enter on **Save file**. Expect the local file to contain `# Issues changed`, no sync icon and the same commit on `origin/master`. A new remote commit or a path under `$git-sync` signals failure.

The fixed scratch build opened `$root/product/backlog/issues.md` with no sync icon after the switch. The save left `M product/backlog/issues.md` on `todays-special`, with `# Issues changed` locally and the original `# Issues` and seed commit on `origin/master`.
