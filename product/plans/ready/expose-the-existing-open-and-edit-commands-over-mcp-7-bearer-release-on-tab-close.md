# Revoke a harness's scoped bearer when its tab closes

**Complexity: 3/10** — ~40 added lines across 4 files with 2 requirements and 5 scenarios (p=4.54).

Source plan: `./product/plans/complete/expose-the-existing-open-and-edit-commands-over-mcp.md`. Depends on: `expose-the-existing-open-and-edit-commands-over-mcp-6-scoped-harness-bearers.md`.

## Goal

Give `McpManager` a per-tab release so the scoped bearer minted for a harness is revoked the moment its tab closes, and register that release with the existing compile-checked tab-close walk. The server-wide listener and the credentials of other harnesses are untouched.

## Requirements

1. Closing a harness tab revokes only that harness's scoped bearer; a later call with it is refused by the guard before a tool runs.
2. The manager joins the existing tab-release registry so the close walk calls it, and both compile-time completeness checks keep the method and the registry entry in sync.

## Design decisions

- Add `closeTab(label: string): void` to `McpManager` (`src/mcp/manager.ts:96`) and add `mcp` to `MANAGER_TAB_RELEASE` in `src/managers.ts:155` in the same change. The list at line 155 requires a typed `closeTab` and the check at line 186 requires every typed releaser to be listed, so doing one without the other fails to compile.
- Keep `McpManager.dispose` at line 123 as the app-shutdown path; it is not a per-harness release.
- Store scoped tokens in the label-keyed map that `McpManager` already hands to `guard` in `expose-the-existing-open-and-edit-commands-over-mcp-6-scoped-harness-bearers.md`, deleting the entry in `closeTab`. Sharing that single map means revocation takes effect on the next request with no second store and no per-tab field on `Tab` (`architecture-principles.md` §2 permits existing label-keyed resource managers).
- Reuse `forgetRemoteFilesOf` already wired by `expose-the-existing-open-and-edit-commands-over-mcp-4-remote-writeback-and-lifecycle.md`; do not add a second cache-retirement call here.
- Let `closeTab` be a no-op for a label that never had a scoped bearer, so an ordinary tab close stays uneventful.

## Preserved behavior

1. None found. The existing `mcp` command and server-wide listener keep their behavior.

## Assumptions

1. `src/managers.ts:155` defines `MANAGER_TAB_RELEASE` without `mcp`, and line 181 checks that every listed manager declares `closeTab(label: string): void`.
2. `src/managers.ts:186` checks the reverse direction: every manager declaring `closeTab` must be listed.
3. `src/mcp/manager.ts:96` defines `export class McpManager` whose `dispose` at line 123 is the shutdown path.
4. `src/tab/cleanup.ts` performs the tab-close walk through `MANAGER_TAB_RELEASE`.
5. `src/mcp/guard.ts:12` reads its scoped-token map on each request, so deleting an entry takes effect immediately.

## Existing functionality

1. `src/managers.ts:155` `MANAGER_TAB_RELEASE` — the compile-checked registry to join.
2. `src/mcp/manager.ts:96` `McpManager` — the owner of launch credentials.
3. `src/mcp/guard.ts:12` `guard` — the authentication boundary that stops a revoked token.
4. `src/file-navigator/remote/file-cache.ts:75` `forgetRemoteFilesOf` — the existing cache-route retirement.
5. `src/tab/cleanup.ts` — the existing per-tab release walk.

## Implementation steps

1. Add a label-keyed scoped-token map to `McpManager` and register each minted credential from `expose-the-existing-open-and-edit-commands-over-mcp-6-scoped-harness-bearers.md` into it. Build and verify with `$janissary/scripts/run.mjs check-diff`.
2. Add `closeTab(label)` that deletes the entry, and add `mcp` to `MANAGER_TAB_RELEASE` in `src/managers.ts` in the same change so both completeness checks stay satisfied. Build and verify with `$janissary/scripts/run.mjs check-diff`.
3. Add tests in `src/mcp/manager.test.ts` and `src/tab/cleanup.test.ts` for one tab's bearer being revoked while another's stays valid, and for closing an ordinary tab being a no-op. Build and verify with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. None. Revocation has no new visual state; the existing tab and metadata row disappear with the tab as before.

## Tests

- `src/mcp/manager.test.ts` — a scoped bearer is registered at launch, removed on `closeTab`, and an unknown label is a no-op. Covers requirement 1.
- `src/mcp/guard.test.ts` — a request with a revoked token is refused before dispatch. Covers requirement 1.
- `src/tab/cleanup.test.ts` — the close walk calls the manager's `closeTab` and other releasers still run. Covers requirement 2.
- `src/managers.test.ts` — keep the duplicate-entry check passing with `mcp` added. Covers requirement 2.

## Out of scope

- Remote-side bearer release; the next subplan owns it.
- Changing the server-wide token or the `mcp` command output.
- New per-tab `Tab` fields.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a scratch project launch two MCP harnesses, close one, and confirm a file tool call with its old scoped bearer gets `Unauthorized` while the other harness's call still works. Confirm `mcp` keeps printing the same four-line block.
