# Add the pure roles listing core: constants, source type, parsing and matching

**Complexity: 3/10** — ~85 added lines in one new module, 6 requirements, 5 scenarios (p=4.62)

Source plan: `./product/plans/complete/add-roles-as-mcp-resoource.md`. Depends on: `add-roles-as-mcp-resoource-1-shared-listing-reader-and-segment-codec.md`.

## Goal

Create the new `src/mcp/roles-resource.ts` module holding everything about the roles resources that does not touch the MCP SDK server or any transport: the two URIs, the `RolesSource` type later subplans pass around, a guarded parse of the roles listing text, the per-role list entries, and the per-role selection with its one-role serialization. Registration in `add-roles-as-mcp-resoource-3-static-roles-catalog-resource.md` and `add-roles-as-mcp-resoource-4-per-role-resource-template.md` consumes these helpers, so matching runs against the parsed listing text and the per-role view can never serve a role the catalog view leaves out.

## Requirements

1. `parseRolesListing(text)` accepts exactly a JSON text holding an object whose `roles` is an array of objects each with a string `name` and a string `description`, and returns the role objects as parsed, in listing order, so re-serializing a role keeps the listing's key order (source requirement 4, parse foundation).
2. `parseRolesListing(text)` throws an `Error` with the message `Roles listing is malformed.` for any text that fails that guard, including non-JSON text, a non-object top level, a missing or non-array `roles`, and any role whose `name` or `description` is missing or not a string.
3. `roleListEntries(roles)` returns one entry per role in listing order, each entry's `uri` built as `roles://catalog/` joined to `encodeResourceSegment(stored name)` so `code review` is listed as `roles://catalog/code%20review`, and each entry's `name` the stored role name (source requirements 3 and 9).
4. A per-role entry carries the role's own `description` when the stored description is a non-empty string, and carries no `description` property of its own when the stored description is an empty string, so the template description shows instead in the listing built in `add-roles-as-mcp-resoource-4-per-role-resource-template.md` (source requirement 10).
5. `findRoleText(roles, segment)` percent-decodes the segment with `decodeResourceSegment`, then matches the decoded name after trimming surrounding whitespace and ignoring case against the trimmed stored names, returning the pretty-printed `{"roles":[role]}` text of the matched role with its stored spelling and key order, so `roles://catalog/PLANNING` and `roles://catalog/%20planning` both return the role stored as `planning` (source requirements 4 and 5).
6. `findRoleText` returns `undefined` when the segment fails to percent-decode and when no role in the parsed listing matches, including a built-in role name the listing does not contain; matching scans the parsed array rather than indexing an object, so a stored role named `__proto__` or `code review` resolves correctly (source requirements 5 and 6, selection foundation).

## Design decisions

- The new module `src/mcp/roles-resource.ts` owns `ROLES_RESOURCE_URI` (`roles://catalog`), `ROLE_RESOURCE_TEMPLATE` (`roles://catalog/{role}`) and the exported `RolesSource` type. `RolesSource` has `read`, an async function taking an `AbortSignal` and resolving the listing JSON text or rejecting, and an optional `lastKnown`, which returns the text of the last successful `read` or `undefined`. The relay name `ROLES_RELAY` is not defined here; `add-roles-as-mcp-resoource-6-relayed-roles-far-side.md` adds it beside these exports because it is the far side's relay vocabulary, not the listing core's.
- `parseRolesListing` parses into `unknown` first, catching any `JSON.parse` failure and rethrowing it as the one `Roles listing is malformed.` error so every malformed text has the same message, then narrows with `typeof`, `Array.isArray` and object checks behind one type-guard predicate for a parsed role, so the type-aware lint rules (`no-unsafe-assignment`, `no-unsafe-member-access` in `eslint.config.mjs`) hold with no `any` and no unsafe member access. The parsed-role type and the list-entry type stay module-internal and unexported: every consumer of these helpers (`registerRolesResources` in the next two subplans and `relayedRolesSource` in the sixth) lives in this same module, so no other file needs either type. Matching runs against this parsed listing, never against `readRolesFile` directly, so requirement 5's file-only rule falls out of this module: a built-in role absent from the listing text cannot match. Each role object is kept as parsed (not rebuilt field by field) so `findRoleText` re-serializing it with two-space pretty-printing preserves the listing's key order exactly.
- `roleListEntries` builds each entry through `encodeResourceSegment` from `add-roles-as-mcp-resoource-1-shared-listing-reader-and-segment-codec.md`, imported from `./catalog-resource.js`, reusing the codec where it lives rather than moving it. The empty-description case omits the `description` property by conditional spread, the same shape `rolesListing` uses for a conditional `effort` at `src/commands/roles.ts:25`.
- `findRoleText` takes the raw `{role}` template variable as the SDK passes it and decodes it inside, so the registration subplan's read callback stays a thin wiring of parse, find and not-found. A non-string template variable never reaches this helper; the registration callback treats it as no match, as the catalog template read already does for a non-string `{harness}` variable at `src/mcp/catalog-resource.ts:60`.
- This module imports nothing from `src/commands/roles.ts`, `src/remote/` or any effectful owner: its only runtime import is the segment codec, which keeps it a pure module testable by direct calls and keeps every later consumer cycle-free. The module is exported but unregistered and unused by production code until `add-roles-as-mcp-resoource-3-static-roles-catalog-resource.md`; ESLint does not flag exported-unused helpers, and the direct unit tests below are its first consumer.

## Preserved behavior

1. None found. This subplan adds one new pure module and registers nothing; the catalog codec behavior it builds on is preserved in `add-roles-as-mcp-resoource-1-shared-listing-reader-and-segment-codec.md`, and the resource behavior is preserved in `add-roles-as-mcp-resoource-3-static-roles-catalog-resource.md` and `add-roles-as-mcp-resoource-4-per-role-resource-template.md`.

## Assumptions

1. `add-roles-as-mcp-resoource-1-shared-listing-reader-and-segment-codec.md` has exported the codec this module imports: `src/mcp/catalog-resource.ts:14` `export function harnessCatalogUri(harness: string): string {` with `encodeResourceSegment` and `decodeResourceSegment` exported beside it, the decoder answering `undefined` for a segment that fails to decode.
2. The listing text this module parses is the `rolesListing` shape with string `name` and `description` on every role: `src/commands/roles.ts:11` `type RoleListing = {`.
3. The catalog template read already treats a missing decode and a non-string variable as no match and answers not-found: `src/mcp/catalog-resource.ts:60` `const harness = typeof segment === 'string' ? decodeHarness(segment) : undefined;` (named `decodeResourceSegment` after the first subplan).
4. Relative imports under `src/` carry the `.js` extension for TypeScript source, per `ai/guidelines/imports-and-barrel-files.md` and the `import-x/extensions` rule in `eslint.config.mjs`.

## Existing functionality

1. The segment codec exported in place by the first subplan: `src/mcp/catalog-resource.ts:14` `export function harnessCatalogUri(harness: string): string {`. Reused through `encodeResourceSegment` and `decodeResourceSegment`; not copied into the new module.
2. The conditional-spread idiom for an optional entry field: `src/commands/roles.ts:25` `.map(({ harness, model, effort }) => ({ harness, model, ...(effort !== undefined && { effort }) })),`. Reused in prose form for the conditional `description`, without importing anything from `src/commands/roles.ts`.
3. The per-harness template's variable handling as the precedent for segment treatment: `src/mcp/catalog-resource.ts:59` `const segment = variables.harness;`. Followed by `findRoleText`'s caller in the fourth subplan.

## Implementation steps

1. Create `src/mcp/roles-resource.ts` with `ROLES_RESOURCE_URI`, `ROLE_RESOURCE_TEMPLATE`, the `RolesSource` type, `parseRolesListing`, `roleListEntries` and `findRoleText` exactly as the design decisions describe. The file is estimated at about 85 counted lines, well under the 200-line `max-lines` limit, and imports only `./catalog-resource.js` at runtime. Register nothing and change no existing file. Build: `$janissary/scripts/run.mjs check-diff`.
2. Add the step-2 unit tests below in the new `src/mcp/roles-resource.test.ts`, following the neighboring test style in `src/mcp/catalog-resource.test.ts` (vitest `describe`, `it`, `expect`, direct calls, no handler). Build: `$janissary/scripts/run.mjs check-diff`.

## Tests

In the new `src/mcp/roles-resource.test.ts`, driving the pure helpers directly with hand-written listing texts in the `roles list` shape:

- `parses a listing keeping role objects and order`: a two-role text parses to both roles in order, and re-serializing the first role object keeps the listing's key order.
- `throws Roles listing is malformed for text outside the listing shape`: non-JSON text, a top-level array, a missing `roles`, a non-array `roles`, and a role missing `name` or with a numeric `description` each throw `Error` with that exact message.
- `builds list entries with encoded URIs, stored names and descriptions, omitting an empty description`: `code review` lists as `roles://catalog/code%20review` with its description, and a role with an empty description lists with no `description` property.
- `finds a role by trimmed, case-insensitive, decoded segment`: `PLANNING`, `%20planning` and `code%20review` each return the pretty one-role wrapper carrying the stored `name` spelling, and a stored `__proto__` role is found by its own segment.
- `returns undefined for an unknown, absent built-in or undecodable role`: `reviewer`, a built-in name absent from the listing text, and `%ZZ` each return `undefined`.

## Out of scope

- Registering either resource with an MCP server: `add-roles-as-mcp-resoource-3-static-roles-catalog-resource.md` (static) and `add-roles-as-mcp-resoource-4-per-role-resource-template.md` (template, list callback and not-found error).
- The far-side relay source and its last-known keeping: `add-roles-as-mcp-resoource-6-relayed-roles-far-side.md`. The `RolesSource` type defined here is the contract that subplan implements on the far side.
- Reading the roles file or the model catalog: this module only parses text a `RolesSource` already produced; reading stays in `readRolesListing` from the first subplan.
- Any change to `src/mcp/catalog-resource.ts`, `src/commands/roles.ts` or the listing text itself.

## Verification

Run `$janissary/scripts/run.mjs check-diff`; it must report lint, typecheck and the new unit tests passing.

Then confirm by reading `src/mcp/roles-resource.ts` that it registers nothing, imports no effectful owner and no `src/commands/` module, and holds no state between calls: every helper is a pure function of its arguments plus the segment codec. A registration call, a file read, or an import from `src/mcp/handler.ts` in this file is a failure of this subplan's boundary, because registration belongs to the next two subplans.
