# Register the per-role roles://catalog/{role} template with last-known listing fallback

**Complexity: 3/10** — ~45 added lines in one file, 5 requirements, 5 scenarios (p=4.63)

Source plan: `./product/plans/complete/add-roles-as-mcp-resoource.md`. Depends on: `add-roles-as-mcp-resoource-3-static-roles-catalog-resource.md`.

## Goal

Complete the roles resource set on any handler that carries a roles source: the per-role template `roles://catalog/{role}` whose list callback enumerates one entry per role in effect and whose read returns that one role in the listing wrapper, with the resource-not-found error for an unknown or undecodable name. When the source's read rejects, reads fail but the listing still succeeds from the source's last known text, which is the mechanism the far side's relayed source relies on in `add-roles-as-mcp-resoource-6-relayed-roles-far-side.md`.

## Requirements

1. The template is advertised in `resources/templates/list` with registered name `role`, title `Role`, the exact description `One role from roles://catalog, in the same shape.`, and mime type `application/json` (source requirement 12).
2. The template's `list` callback reads the source fresh on every listing and returns one entry per role built by `roleListEntries` from `add-roles-as-mcp-resoource-2-roles-listing-core.md`: percent-encoded URI, stored name as `name`, the role's own description when non-empty and no description of its own when empty so the template description shows (source requirements 3, 9 and 10).
3. Reading `roles://catalog/<role>` returns one `application/json` content item holding the listing shape with only that role, re-serialized pretty-printed by `findRoleText`, for a segment that percent-decodes, trims and case-insensitively matches a stored role name (source requirements 4 and 5).
4. Reading a per-role URI whose segment fails to percent-decode, or matches no role in the listing the source just returned, fails with the MCP resource-not-found error: JSON-RPC `-32602` carrying the requested URI in `data.uri`, with no contents returned (source requirement 6).
5. When the source's `read` rejects, a per-role read fails with `-32603` carrying the rejection's message and never serves the last known text, while the template `list` callback still succeeds: it lists the per-role entries parsed from `lastKnown()` when the source returns text, lists no per-role entries when `lastKnown` is absent, returns `undefined`, or returns malformed text, and the static `roles://catalog` entry is listed either way because it is a separate registration (source requirement 17a, handler mechanism).

## Design decisions

- Extend `registerRolesResources` in `src/mcp/roles-resource.ts` with a `ResourceTemplate` for `ROLE_RESOURCE_TEMPLATE` whose `list` callback is the SDK's list hook on the template, registered under the name `role` with requirement 1's metadata. This mirrors `registerCatalogResources`, which registers its per-harness template with a `list` callback so both entries appear for clients that never send `resources/templates/list` [Assumption 2].
- The SDK spreads template metadata into each listed entry before the entry's own fields [Assumption 3], so an entry carrying no `description` of its own inherits the template's `One role from roles://catalog, in the same shape.`, while an entry with a non-empty description overrides it. `roleListEntries` already omits the property for an empty stored description, so the list callback passes its entries through unchanged.
- The list callback takes only the SDK's server context, is async, and always calls `roles.read(ctx.mcpReq.signal)` first, so on the far side a listing is held through the link-loss grace window exactly like a read before any fallback applies. Only a rejected `read` reaches the fallback: entries are parsed from `lastKnown()`'s text when present and well-formed, and no entries otherwise, with a malformed last-known text treated as none rather than failing the listing, because requirement 5 says the listing still succeeds. A successful read whose text is malformed is not a rejection case: `parseRolesListing` throws `Roles listing is malformed.`, which the SDK answers as `-32603`, and only a broken relay can produce that text.
- The per-role read callback is async `(uri, variables, ctx)`: it awaits `roles.read(ctx.mcpReq.signal)` (a rejection propagates as `-32603` and `lastKnown` is never consulted for reads), takes the segment as `variables.role` when it is a string and as no match otherwise following the catalog read's treatment of a non-string variable [Assumption 4], parses the text, and asks `findRoleText` for the wrapper. When `findRoleText` returns `undefined` the callback throws `ResourceNotFoundError(uri.href)`, which is the `-32602` error carrying the URI in its data [Assumption 5]. Import `ResourceNotFoundError` and `ResourceTemplate` from `@modelcontextprotocol/server`, the same entry `src/mcp/catalog-resource.ts:1` imports them from.
- No new file, handler parameter or registration site is added: this subplan edits only the registration function in `src/mcp/roles-resource.ts` (roughly 45 counted lines added to about 110 after the third subplan), keeping one owner for the roles resource set and staying well under the 200-line limit.

## Preserved behavior

1. None found. The run resource is preserved in `add-roles-as-mcp-resoource-3-static-roles-catalog-resource.md`, where registration into `createHandler` begins; the catalog listing is preserved in `add-roles-as-mcp-resoource-1-shared-listing-reader-and-segment-codec.md`. This subplan only extends the roles registration function those subplans own.

## Assumptions

1. The pure helpers this registration calls are settled by `add-roles-as-mcp-resoource-2-roles-listing-core.md`: `roleListEntries` builds entries with `encodeResourceSegment` and the conditional description, and `findRoleText` percent-decodes, trims, matches case-insensitively and returns `undefined` for undecodable or unmatched segments.
2. The catalog precedent registers a template with a `list` callback: `src/mcp/catalog-resource.ts:45` `const template = new ResourceTemplate(HARNESS_CATALOG_TEMPLATE, {`.
3. `resources/list` spreads a template's metadata into each listed entry before the entry's own fields, so an entry's `description` overrides the template's: `node_modules/@modelcontextprotocol/server/dist/mcp-oHn3ureC.mjs:1719` `...template.metadata,`.
4. The catalog read treats a non-string segment and an undecodable segment as not-found: `src/mcp/catalog-resource.ts:60` `const harness = typeof segment === 'string' ? decodeHarness(segment) : undefined;` (named `decodeResourceSegment` after the first subplan).
5. `ResourceNotFoundError` is a `-32602` error carrying the URI in its data: `node_modules/@modelcontextprotocol/server/dist/src-DdvbAHrR.mjs:3659` `super(ProtocolErrorCode.InvalidParams, message, { uri });`.
6. List and read callbacks receive the request context whose signal aborts on client cancellation, the signal both callbacks pass to `RolesSource.read`: `node_modules/@modelcontextprotocol/server/dist/mcp-BCJHyo7l.d.mts:2183` `signal: AbortSignal;`.

## Existing functionality

1. `registerCatalogResources` is the registration precedent for a fixed resource plus a listed template: `src/mcp/catalog-resource.ts:32` `export function registerCatalogResources(server: McpServer, readCatalog: CatalogReader): void {`.
2. The SDK imports the roles registration needs already enter the codebase through the catalog module: `src/mcp/catalog-resource.ts:1` `import { ResourceNotFoundError, ResourceTemplate, type McpServer } from '@modelcontextprotocol/server';`.
3. The handler-level test pattern with a fake reader through `createHandler` and `rpc`: `src/mcp/catalog-resource.test.ts:67` `const handler = createHandler(vi.fn<ToolExecutor>(), undefined, undefined, readCatalog);`, extended to the fifth argument here. Error envelopes use the local `rpcEnvelope` helper in the same file.

## Implementation steps

1. In `src/mcp/roles-resource.ts`, extend `registerRolesResources` with the template registration, list callback with last-known fallback, and per-role read callback exactly as the design decisions describe. Build: `$janissary/scripts/run.mjs check-diff`.
2. Add the step-4 tests below to `src/mcp/roles-resource.test.ts`, continuing the handler-level describe block from `add-roles-as-mcp-resoource-3-static-roles-catalog-resource.md` with fake sources whose `read` and `lastKnown` are `vi.fn`s. Build: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. **A harness's resource listing.** `resources/list` shows one entry per role under `roles://catalog/<role>`, named by the stored role name and carrying the role's description, or the template's `One role from roles://catalog, in the same shape.` when the role's description is empty. `resources/templates/list` shows the `Role` template beside the static `Roles` entry from the third subplan. Janissary renders nothing for either. Source: requirements 1, 2 and 5.

## Tests

In `src/mcp/roles-resource.test.ts`, handler-level cases with a fake source returning a fixed two-role listing (one role named `code review` with a description, one named `planning` with an empty description):

- `lists one entry per role and advertises the Role template`: `resources/list` contains the static roles entry plus `roles://catalog/code%20review` named `code review` with its description and `roles://catalog/planning` named `planning` carrying the template description and no description of its own beyond the template's; `resources/templates/list` contains the `role` template with title `Role` and requirement 1's description.
- `serves one role in the roles list wrapper`: reads of `roles://catalog/planning`, `roles://catalog/PLANNING`, `roles://catalog/%20planning` and `roles://catalog/code%20review` each return one JSON content item whose text is the pretty `{"roles":[role]}` wrapper with the stored name spelling.
- `refuses an unknown or malformed role with the resource-not-found error`: `roles://catalog/reviewer`, `roles://catalog/%ZZ` and a built-in name absent from the fake listing each answer the envelope with error code `-32602` and `data.uri` equal to the requested URI, and no result contents.
- `fails reads but lists the last known roles when the reader rejects`: with `read` rejecting `Error('Janissary is not connected.')` and `lastKnown` returning the fixed listing, both reads answer `-32603` with that message, a per-role read of a role present in the kept text still answers `-32603`, and `resources/list` still contains the static entry plus both per-role entries parsed from the kept text.
- `lists no per-role entries when the reader rejects and nothing is known`: a source with no `lastKnown` and a source whose `lastKnown` returns malformed text each list only the static entry while the template listing does not fail.

The static-resource cases from `add-roles-as-mcp-resoource-3-static-roles-catalog-resource.md` keep passing except the interim expectation that no per-role entries exist, which this subplan's first case replaces.

## Out of scope

- Supplying a real source on either endpoint: local in `add-roles-as-mcp-resoource-5-local-endpoint-roles-wiring.md`, far side in `add-roles-as-mcp-resoource-6-relayed-roles-far-side.md`, whose last-known keeping is what makes requirement 5 observable across a link loss.
- Change notifications for either roles URI, and any watcher on the roles file: both excluded by the source plan, and the static description says so.
- Serving a built-in role absent from the listing text through the per-role view: excluded by source requirement 5 and by matching against the parsed listing in the second subplan.

## Verification

Run `$janissary/scripts/run.mjs check-diff`; it must report lint, typecheck and the related tests passing.

Then confirm by reading the extended `registerRolesResources` that the list callback calls `read` before any fallback, that reads never call `lastKnown`, and that the only thrown not-found is `ResourceNotFoundError(uri.href)` on a `findRoleText` miss. In the tests, the listing after a reader rejection, the `-32602` envelope for `reviewer`, and the template description on the empty-description entry are the visible checks; a listing that fails on rejection, a read served from kept text, or a per-role entry for an absent built-in is a failure.
