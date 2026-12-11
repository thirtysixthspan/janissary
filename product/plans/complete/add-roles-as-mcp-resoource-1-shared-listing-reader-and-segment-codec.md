# Extract the shared roles listing reader and the resource segment codec

**Complexity: 3/10** — ~21 added lines across 2 files, 3 requirements, 6 pinned scenarios (p=4.45)

Source plan: `./product/plans/complete/add-roles-as-mcp-resoource.md`. Depends on: nothing earlier.

## Goal

Give every later roles-resource subplan one shared way to produce the exact text `roles list` prints, and one shared way to encode and decode a URI path segment, without changing any existing output. `roles list` keeps printing byte-identical text, and every model-catalog URI keeps its current spelling. This subplan is a behavior-preserving extraction only: it registers no resource and changes no wire frame.

## Requirements

1. An exported `readRolesListing(managers)` in `src/commands/roles.ts` returns the roles in effect as pretty-printed JSON text with the `{"roles":[...]}` wrapper, exactly as `roles list` prints at that moment: each role's `models` keeps only entries whose harness and model are enabled in the local model catalog, each as `{harness, model}` plus `effort` when the entry stores one, in entry order, and `commands` keeps the role's native ACP grants in file order (source requirement 2, reader foundation).
2. Every call to `readRolesListing` reloads the model catalog and reads the roles file fresh with `create: false`, so a broken project file serves the home file's roles, a broken home file serves the default roles, a partly damaged file serves its well-formed roles, and with neither file present it serves the default roles and creates no file; an empty roles file reads as `{"roles":[]}` (source requirement 7, reader foundation).
3. `encodeResourceSegment(name)` and `decodeResourceSegment(segment)` are exported from `src/mcp/catalog-resource.ts`, and `harnessCatalogUri` plus the `{harness}` resource read call them, with output unchanged for every harness key including the empty key, `.` and `..` spelled `%7E`, `%7E.` and `%7E..` (source preserved behavior 3, codec foundation).

## Design decisions

- Move the assembly out of the `roles` command's `run` into the one exported `readRolesListing(managers)` in the same file, typing its parameter as `Managers` imported from `../managers.js`, the defining module: it calls `managers.models.reload()` [Assumption 3], builds the `LaunchCatalog` from `managers.models.modelsFor(name)` over `HARNESS_NAMES` with `[...EFFORT_LEVELS]` as efforts, reads the roles with `readRolesFile(homedir(), managers.tab.launchDir, { create: false })` [Assumption 2], and returns the pretty-printed JSON text of `rolesListing(read.roles, catalog)` [Assumption 1]. It holds no state and caches nothing, so requirement 8's freshness at every later call site falls out of calling it every time. The move is counted-line neutral in spirit: `src/commands/roles.ts` is at 43 counted lines today and the reader adds about 4 net lines over the `run` body it replaces.
- The command's `run` keeps its own usage check first: it computes the leftover argument and, when there is one, appends `ROLES_LIST_USAGE` and returns having read nothing [Assumption 4]; otherwise it appends `readRolesListing(managers)`. The registry entry, its name, match and samples do not change.
- Split the segment spelling out of `harnessCatalogUri` at `src/mcp/catalog-resource.ts:14` `export function harnessCatalogUri(harness: string): string {`: the new exported `encodeResourceSegment(name)` owns the empty, `.` and `..` cases and otherwise returns `encodeURIComponent(name)`, and `harnessCatalogUri(harness)` becomes the catalog URI prefix joined to that encoded segment through the existing private `harnessLink` helper. Export the private decoder at `src/mcp/catalog-resource.ts:21` `function decodeHarness(segment: string): string | undefined {` under the name `decodeResourceSegment(segment)`, keeping its `%7E` spellings and its `undefined` answer for a segment that fails to decode, and update its one call site in the `{harness}` read in the same change. The split adds about 4 counted lines to the 60 counted lines `src/mcp/catalog-resource.ts` holds today. The codec stays in `src/mcp/catalog-resource.ts` rather than moving to a module of its own, because `src/mcp/roles-resource.ts` in `add-roles-as-mcp-resoource-2-roles-listing-core.md` is its second consumer and the direct-import rule prefers importing the symbol where it lives.
- Importing `src/commands/roles.ts` from `src/mcp/` in a later subplan is safe on cycle grounds and is decided there; this subplan adds no new import of `roles.ts` anywhere. The runtime imports `roles.ts` already has (`node:os`, `../command/append.js`, `../harness/effort-levels.js`, `../harness/index.js`, `../plugins/roles/roles-file.js`) do not reach back into `src/mcp/manager.ts`, so the extraction introduces no import cycle.

## Preserved behavior

1. `roles list` output: the command still prints the same pretty JSON with only catalog-enabled models and the command grants, in the same key order, after the same catalog reload. The regression to guard against is the shared reader changing the command's text, its key order, or its reload. Keep `prints pretty JSON of each role with its enabled models and commands` in `src/commands/roles.test.ts` passing.
2. No roles file created: with neither roles file present, `roles list` serves the default roles and writes nothing. The regression to guard against is the shared reader, or a later resource read through it, creating `~/.janissary/roles.json`. Keep `reads the defaults without creating a roles file` in `src/commands/roles.test.ts` passing.
3. Local catalog listing: `models://catalog` and its per-harness entries list and read as today. The regression to guard against is the shared segment codec changing a per-harness URI. Keep `lists the catalog and one entry per harness key` in `src/mcp/catalog-resource.test.ts` passing, with `round-trips empty and dot harness keys alongside tilde keys` in the same file covering the `%7E` spellings.

## Assumptions

1. `roles list` builds its JSON with `rolesListing`, which keeps only entries whose harness and model are in the enabled catalog: `src/commands/roles.ts:18` `export function rolesListing(roles: readonly Role[], catalog: LaunchCatalog): { roles: RoleListing[] } {`.
2. A reader that passes `create: false` gets the default roles in memory and writes nothing when neither roles file exists: `src/plugins/roles/roles-file.ts:139` `if (candidates.length === 0 && options.create === false) {`.
3. `roles list` reloads the catalog and reads the roles in effect from the launch directory: `src/commands/roles.ts:39` `managers.models.reload();` and `src/commands/roles.ts:44` `const read = readRolesFile(homedir(), managers.tab.launchDir, { create: false });`.
4. The usage refusal runs before any catalog or roles read: `src/commands/roles.ts:38` `if (argument) { append(ROLES_LIST_USAGE); return; }` precedes the reload at line 39.
5. The catalog's segment codec spells the empty key and dot keys with `%7E` escapes: `src/mcp/catalog-resource.ts:14` `export function harnessCatalogUri(harness: string): string {` and `src/mcp/catalog-resource.ts:21` `function decodeHarness(segment: string): string | undefined {`.
6. The listing entry shape the reader must reproduce is the local `RoleListing` type: `src/commands/roles.ts:11` `type RoleListing = {`.

## Existing functionality

1. `rolesListing` assembles the filtered listing object the command prints: `src/commands/roles.ts:18` `export function rolesListing(roles: readonly Role[], catalog: LaunchCatalog): { roles: RoleListing[] } {`. Reused unchanged by the new reader.
2. `readRolesFile` owns the project-to-home-to-default fallback chain and the no-create rule: `src/plugins/roles/roles-file.ts:139` `if (candidates.length === 0 && options.create === false) {`. Reused unchanged; the broken-file fallback itself is already pinned by `falls back along the chain and names the file that broke` in `src/plugins/roles/roles-file.test.ts`.
3. The per-harness segment codec: `src/mcp/catalog-resource.ts:14` `export function harnessCatalogUri(harness: string): string {`. Split and exported in place as the design decision describes; `harnessCatalogUri` keeps the same output.
4. The shared MCP test helpers `rpc` and `modernRpc` drive a handler without a listener: `src/mcp/http.test.fixture.ts:13` `export async function rpc(`. Untouched here; later subplans use them.

## Implementation steps

1. In `src/commands/roles.ts`, add the exported `readRolesListing(managers)` as the design decision describes, taking the `Managers` type the command already receives, and change the command's `run` to append its result after the existing usage check. No signature, registry or output change anywhere else in the file. Build: `$janissary/scripts/run.mjs check-diff`.
2. In `src/mcp/catalog-resource.ts`, extract and export `encodeResourceSegment`, export the decoder as `decodeResourceSegment`, and rewire `harnessCatalogUri` and the `{harness}` read to call them, keeping every produced URI byte-identical. This step adds no tests; the existing cases named under Tests keep passing. Build: `$janissary/scripts/run.mjs check-diff`.
3. Scope expansion (added during implementation, complexity rating unchanged): in `src/remote/serve.test.ts` only, mark the cases that start a real `DetachedPeer` skipped when `<tmpdir>/jp-XXXXXX/peer.sock` reaches darwin's 104-byte `sockaddr_un` limit (the `detached peer rendezvous` suite, the `relaying into a session rooted at <home>/<repo-name>` suite, and the link-state delegation case). Why: in a deeply nested workspace `TMPDIR` alone pushes that socket path past the limit, so `listen` fails with `EINVAL` and those 38 cases fail on the unmodified tree as well; the conditional skip keeps them running wherever the path fits and lets `check-diff` go green. No production code or assertion changes.

## Tests

No new cases in this subplan. The existing cases that pin the moved code must keep passing unchanged: `prints pretty JSON of each role with its enabled models and commands`, `prints an empty roles array for an empty roles file`, `reads the defaults without creating a roles file` and `refuses extra arguments without reading the model catalog` in `src/commands/roles.test.ts`, where the last case proves the usage refusal still reads nothing after the extraction; and `lists the catalog and one entry per harness key` and `round-trips empty and dot harness keys alongside tilde keys` in `src/mcp/catalog-resource.test.ts`. Requirement 7's no-file and empty-file cases are those same `roles.test.ts` cases, and its broken-file fallback stays pinned in `src/plugins/roles/roles-file.test.ts` as noted under Existing functionality. `readRolesListing` holds no state, so requirement 8's fresh-read behavior is pinned at the resource layer in `add-roles-as-mcp-resoource-3-static-roles-catalog-resource.md` and `add-roles-as-mcp-resoource-5-local-endpoint-roles-wiring.md`, not here.

## Out of scope

- Registering any roles resource: the static catalog resource is `add-roles-as-mcp-resoource-3-static-roles-catalog-resource.md` and the per-role template is `add-roles-as-mcp-resoource-4-per-role-resource-template.md`.
- The `RolesSource` type and any parsing of listing text: `add-roles-as-mcp-resoource-2-roles-listing-core.md`.
- Any change to `roles list` output, the roles file format or fallback, the model catalog contents, or any harness URI spelling.
- The remote relay, the wire protocol and the far-host catalog: `add-roles-as-mcp-resoource-6-relayed-roles-far-side.md`, `add-roles-as-mcp-resoource-7-catalog-wire-and-opening-frame.md` and `add-roles-as-mcp-resoource-8-far-host-local-catalog-copy.md`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`; it must report lint, typecheck and the related tests passing, including every case named under Tests.

Then confirm the extraction changed no output by reading the diff of `src/commands/roles.ts` and `src/mcp/catalog-resource.ts` beside the cases above: the reader holds the reload, the `LaunchCatalog` build, the `create: false` read and the pretty-print that `run` held before, in the same order, and `harnessCatalogUri` still spells the empty, `.` and `..` keys `%7E`, `%7E.` and `%7E..`. In a scratch instance, type `roles list` in a project with a roles file and in one without: the transcript shows the same pretty JSON in both, and no `roles.json` appears under the home directory in the second. Any output difference, a created roles file, or a changed catalog URI is a failure.
