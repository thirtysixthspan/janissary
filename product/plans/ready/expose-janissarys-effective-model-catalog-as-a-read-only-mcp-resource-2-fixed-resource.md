# Register the complete catalog as a fixed MCP resource

**Complexity: 4/10** — eight fixed-resource behaviors and six test scenarios (p=4.93)

## Goal

Add the shared MCP registration for a listable, read-only JSON catalog when the endpoint receives a catalog reader. This is work unit 2 of `product/plans/complete/expose-janissarys-effective-model-catalog-as-a-read-only-mcp-resource.md`. Host integration lands in a later work unit.

## Requirements

1. Register the read-only static URI `models://catalog` when a reader is supplied. Source plan requirement 1, “Add a listable models://catalog resource”.
2. Include that URI in `resources/list`. Source plan requirement 2, “listable”.
3. Serve one `application/json` content item with the catalog file's encoded text. Retain harness keys, record order, IDs, and optional names, and omit false flags. Source plan requirement 3, “returning the same { harness: [{ id, name?, disabled?, hidden? }] } shape”.
4. Include disabled and hidden records with their true flags. Source plan requirement 4, “including the flags so a caller can see why a record is not selectable”.
5. Read an empty snapshot as `{}`. Source plan requirement 5, the empty-catalog case.
6. Advertise title `Model catalog` and description `The models each harness on this host accepts for a delegated launch, with disabled and hidden flags.` Source plan requirement 18.
7. Keep the endpoint's tool list unchanged. Source plan requirement 20, “Keep the catalog strictly read-only”.
8. Register no catalog resource when the handler receives no catalog reader. Source plan implementation step 2, “Without a reader, the factory behaves exactly as today.”

## Design decisions

- Pass the URI as a string to the SDK so it advertises the resource in `resources/list` without a list callback. Call the supplied reader once for each read and pass that snapshot to the file encoder. See [Assumptions 1 and 3](#assumptions).
- Add `readCatalog` as a fourth optional argument to `createHandler`, after the existing run reader. Catalog registration uses the supplied reader without checking caller identity. The endpoint's ingress guard and the host-specific reader wiring belong to the later host-integration work unit. See [Assumption 2](#assumptions).
- Put the static registration in the shared catalog module so a later unit can add the template to the same registration.

## Preserved behavior

None found

## Assumptions

1. `src/models/catalog-file.ts:63` `encodeModelCatalog` emits the canonical JSON representation and omits false flags.
2. `src/mcp/handler.ts:78` `if (readRun !== undefined) registerRunResource` registers resources only when the corresponding reader is supplied.
3. `node_modules/@modelcontextprotocol/server/dist/mcp-oHn3ureC.mjs:1709` `Object.entries(this._registeredResources)` includes fixed resources in `resources/list`.
4. `node_modules/@modelcontextprotocol/server/dist/mcp-oHn3ureC.mjs:1716` `if (!template.resourceTemplate.listCallback) continue` excludes the existing run template from the concrete resource listing. `src/mcp/handler.ts:38` passes `list: undefined` for that template.

## Existing functionality

1. `src/mcp/handler.ts:35` `registerRunResource` demonstrates JSON contents registration alongside the tools.
2. `src/mcp/handler-schema.test.ts:20` `.fetch(new Request` exercises the handler with an in-process MCP request.

## Implementation steps

1. Add `src/mcp/catalog-resource.ts` with the shared URI constant `CATALOG_RESOURCE_URI`, `CatalogReader` type for a function returning the existing `ModelCatalog`, and `registerCatalogResources`. Register the fixed URI under the resource name `catalog` with the required metadata. The read response has one entry in `contents` carrying the request URI, `application/json`, and the encoded snapshot as text. Add the optional reader and register the catalog beside the run resource in `src/mcp/handler.ts`. Create `src/mcp/catalog-resource.test.ts` with the existing stateless HTTP request and SSE response pattern from `src/mcp/handler-schema.test.ts`. Build and verify the checkpoint with `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/mcp/catalog-resource.test.ts`, `lists the fixed catalog with metadata`. A fake reader produces a fixed catalog listing with the exact title, description, URI, and MIME type (requirements 1, 2, 6).
- `src/mcp/catalog-resource.test.ts`, `serves the snapshot in the catalog file shape with flags`. Assert that the content item echoes the URI, carries the JSON MIME type, and has the exact text from `encodeModelCatalog`. Include ordered records with an optional name and omitted, explicit false, and true flags. Check that false flags disappear and true flags remain on the records that carry them (requirements 3 and 4).
- `src/mcp/catalog-resource.test.ts`, `serves an empty catalog as an empty object`. Assert the fixed URI returns encoded empty JSON (requirement 5).
- `src/mcp/catalog-resource.test.ts`, `registers no catalog resource and no new tool without a reader`. Supply the same fake run reader in both handlers so the SDK installs `resources/list` in both cases. With no catalog reader the list is empty. Compare the complete `tools/list` responses with and without the catalog reader (requirements 7 and 8).

## Out of scope

Per-harness registration, local and far-side endpoint callers, subscription capability and forwarding, and startup instructions land in later work units. The feature adds no mutating MCP action and no model effort or variant data.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Until host integration, the exposed entry point is the shared handler. Drive the running handler through its SDK fetch interface using the fixture reader in `src/mcp/catalog-resource.test.ts`. Send `resources/list` and then `resources/read` with `models://catalog`. Expect one catalog entry and file-shaped JSON with any true flags. A missing catalog entry or different flags fails this check. Run the scratch Janissary check in the host-integration work unit after wiring the live endpoints.
