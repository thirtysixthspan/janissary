# Wire the local roles source into the live MCP endpoint behind the existing guard

**Complexity: 2/10** — ~4 added lines in one file, 4 requirements, 2 scenarios (p=3.76)

Source plan: `./product/plans/complete/add-roles-as-mcp-resoource.md`. Depends on: `add-roles-as-mcp-resoource-4-per-role-resource-template.md`.

## Goal

Make the roles resources live on the local MCP endpoint: `listen` in `src/mcp/manager.ts` passes a local `RolesSource` whose read resolves `readRolesListing(managers)` on every call, so a roles tab edit or a hand edit shows on the next read without a restart, under the listener's existing bearer and origin guard. After this subplan the local half of the feature is complete and manually verifiable; the far-side relay is `add-roles-as-mcp-resoource-6-relayed-roles-far-side.md`.

## Requirements

1. The local endpoint serves both roles resources because `listen` passes the local source as `createHandler`'s fifth argument on every handler it builds; the source's `read` ignores the abort signal and resolves `readRolesListing(managers)`, and the source carries no `lastKnown` (source requirements 1 to 4, live half).
2. Every live read and every live list reads the roles file and the local model catalog fresh through that reader chain, so an edit made in the roles tab or by hand is visible on the next read or list with no restart, and neither roles URI publishes change notifications (source requirement 8).
3. Any bearer the endpoint accepts can read and list both roles resources, the shared server token and a harness's scoped bearer alike, with no caller identity required; a missing or invalid bearer is refused `401` and a disallowed origin `403` before any roles read, under the existing listener rules (source requirement 13, local half).
4. With an empty roles file `{}` in effect, a live read of `roles://catalog` returns `{"roles":[]}` and `resources/list` shows no per-role entry; with a broken or absent file the live endpoint serves the same fallback roles `roles list` serves and creates no file (source requirement 7, live half).

## Design decisions

- In `listen` at `src/mcp/manager.ts:94`, pass the local source inline as the fifth argument: an object whose `read` resolves `readRolesListing(managers)` and ignores its signal argument, with no `lastKnown` property, because the local read is synchronous file work that cannot be aborted mid-read and there is no link to lose. Import `readRolesListing` directly from `../commands/roles.js`, the defining module, following the direct-import rule; the cycle check is settled below.
- The change is exactly one import line and one argument line, taking `src/mcp/manager.ts` from 196 counted lines to 198: the file is deliberately kept under the 200-line `max-lines` limit by inlining the one-line source object rather than adding a helper function or a const block, and no extraction is needed.
- No cycle results: `src/commands/roles.ts` runtime-imports `node:os`, `../command/append.js`, `../harness/effort-levels.js`, `../harness/index.js` and `../plugins/roles/roles-file.js`, none of which imports `src/mcp/manager.ts`, and a precedent for a remote module importing the command registry already exists at `src/remote/serve-agent-resolution.ts:2`. The `import-x/no-cycle` rule and the typechecker verify this at the step's build.
- Freshness needs no new machinery in this subplan: the handler calls `read` per read and per list (`add-roles-as-mcp-resoource-3-static-roles-catalog-resource.md`, `add-roles-as-mcp-resoource-4-per-role-resource-template.md`), and `readRolesListing` reloads the catalog and re-reads the roles file on every call (`add-roles-as-mcp-resoource-1-shared-listing-reader-and-segment-codec.md`), so a hand edit is picked up by construction. There is no roles watcher to add and no notification to publish, as both roles descriptions already state.

## Preserved behavior

1. Resource ingress rules: a missing or wrong bearer is still refused with `401` and a disallowed origin with `403` before any resource read, catalog included. The regression to guard against is the endpoint wiring loosening those checks for the new resources. Keep `applies the existing bearer and origin rules to the catalog resource` in `src/mcp/manager-http.test.ts` passing; the new roles case below extends the same file rather than replacing it.

## Assumptions

1. `listen` builds the handler with its readers and hands it to the guarded listener: `src/mcp/manager.ts:96` `const handler = createHandler(` and `src/mcp/manager.ts:102` `const server = createMcpServer(handler, token, scoped);`, so bearer and origin checks run before the handler sees a request.
2. The local catalog reader precedent beside the new argument: `src/mcp/manager.ts:95` `const readCatalog = () => managers.models.snapshot();`.
3. `src/mcp/manager-http.test.ts` has no `homedir()` mock, unlike `src/commands/roles.test.ts:13` `vi.mock('node:os', async (importOriginal) => {`, so its roles assertions compare against `readRolesListing(managers)` computed in the same process instead of writing home fixtures.
4. The fixture managers in `src/mcp/manager-http.test.ts` carry a real `ModelCatalogManager` rooted at a temporary directory and a `launchDir` at that root, so a project roles file written under the root is the file in effect for the reader chain: the project candidate is pushed before the home candidate at `src/plugins/roles/roles-file.ts:123` `if (existsSync(projectPath)) candidates.push({ path: projectPath, source: 'project' });`, ahead of the home push at line 124.

## Existing functionality

1. `listen` and its reader locals: `src/mcp/manager.ts:94` `async function listen(port: number, token: string, managers: Managers, scoped: ScopedBearers) {`. The local source joins `readCatalog` there.
2. `readRolesListing` from the first subplan, imported directly: `src/commands/roles.ts:18` `export function rolesListing(roles: readonly Role[], catalog: LaunchCatalog): { roles: RoleListing[] } {` is the listing assembly it wraps, exported beside it by that subplan.
3. The guarded listener construction that enforces bearer and origin before the handler: `src/mcp/manager.ts:102` `const server = createMcpServer(handler, token, scoped);`. Reused unchanged.
4. The catalog-resource ingress case this subplan's new case mirrors: `src/mcp/manager-http.test.ts:890` `it('applies the existing bearer and origin rules to the catalog resource', async () => {`.

## Implementation steps

1. In `src/mcp/manager.ts`, import `readRolesListing` from `../commands/roles.js` and pass the inline local source as `createHandler`'s fifth argument in `listen`, exactly as the design decision describes. Nothing else in the manager changes: no new subscription, no watcher, no dispose change, because a stateless source holding only `managers` owns nothing to release. Build: `$janissary/scripts/run.mjs check-diff`.
2. Add the step-5 tests below to `src/mcp/manager-http.test.ts`, reusing its fixture managers and its existing token, scoped-bearer and origin helpers. Build: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. **A harness's resource listing on the live local endpoint.** A harness connected to the local server now sees `Roles` (`roles://catalog`) and one entry per role in effect, each showing its description or the template's, and reads `roles://catalog/<role>` for one role. Janissary renders nothing new; the entries appear in the harness's own resource UI. Source: requirements 1 to 4 of this subplan.

## Tests

In `src/mcp/manager-http.test.ts`:

- `applies the existing bearer and origin rules to the roles resources`: a missing bearer and a wrong bearer are refused `401` and a disallowed origin `403` before a roles read; the shared token and a registered scoped bearer each read `roles://catalog` with `200` and each list resources with `200`; the `200` read text equals `readRolesListing(managers)` computed in the test at that moment, and a per-role read for a role named in that text returns the one-role wrapper for it.
- `serves a fresh roles listing after the project roles file changes, and an empty listing for an empty file`: write a project roles file under the fixture root (in the file format the `roles.test.ts` helper writes) holding one role, read `roles://catalog` and see that role; rewrite the file with an empty object and read `{"roles":[]}` with no per-role entries in `resources/list`; write the role back with a changed description and read the new description, all against the same running listener with no restart. The catalog-enabled model filter is not exercised here because this file has no `homedir()` mock; the filtered shape stays pinned in `src/commands/roles.test.ts` through the shared reader.

The existing catalog ingress case named under Preserved behavior keeps passing unchanged in the same file.

## Out of scope

- The far-side endpoint serving the same resources through the relay: `add-roles-as-mcp-resoource-6-relayed-roles-far-side.md`, including the far half of source requirement 13, which the same listener guard already enforces there.
- Any roles watcher, change notification or legitimation of caching: excluded by source requirement 8.
- The discovery sentence and `mcp` resources line that advertise these URIs to harnesses and operators: `add-roles-as-mcp-resoource-10-discovery-specs-and-help.md`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`; it must report lint, typecheck and the related tests passing, including the catalog ingress case.

Then, in a scratch instance, open a Claude harness tab with MCP enabled and ask it to list the `janissary` server's resources. Expected: `roles://catalog` and one `roles://catalog/<role>` entry per role, each showing its description. Read `roles://catalog` and compare it with `roles list` in the same tab: the texts match. Read `roles://catalog/CODE%20REVIEW` (with the stored role's actual name and spacing) and expect that role; read `roles://catalog/reviewer` for a name not in effect and expect a `-32602` error with `data.uri`. Edit a role's description in the roles tab and read again without restarting: the new description shows. A mismatch with `roles list`, a stale read after the edit, or a successful read of the absent name is a failure.
