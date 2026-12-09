# List and read individual harness catalogs

**Complexity: 5/10** — eight template requirements, 15 list and read scenarios, and about 52 added production lines (p=5.33)

## Goal

Add a listable view for each harness within the model catalog. This is work unit 3 of `product/plans/complete/expose-janissarys-effective-model-catalog-as-a-read-only-mcp-resource.md` and depends on `expose-janissarys-effective-model-catalog-as-a-read-only-mcp-resource-2-fixed-resource.md`.

## Requirements

1. Register the read-only template `models://catalog/{harness}`. Source plan requirement 8, “a per-harness view”.
2. Return one `application/json` content item containing the addressed harness's key and records. Source plan requirement 8, “Single-key object”.
3. List one distinct URI per catalog key with the original key as its name. Reading that URI returns that same key, including keys that need percent-encoding and the empty, `.` and `..` keys. Source plan requirement 9, “Each harness key in the current catalog appears”.
4. List only the fixed catalog when the snapshot has no harness keys. Source plan requirement 5 and its empty listing test.
5. Return a single-key object with an empty array when that harness exists with zero records. Source plan requirement 10, “Single-key object”.
6. Return the MCP resource-not-found error `-32602` with the requested URI in `data.uri` and no contents when the decoded key is absent. Source plan requirement 11, “MCP resource-not-found error”.
7. Treat malformed percent-encoding as an unknown harness. Source plan encoding decision, “A variable that fails to decode is treated as an unknown harness.”
8. Advertise title `Harness model catalog` and description `One harness's records from the model catalog.` Source plan requirement 19, “Mirrors the run resource's style”.

## Design decisions

- Extend `registerCatalogResources` with a `ResourceTemplate` and a list callback. Each entry supplies the original key as its name and the concrete URI. The SDK merges in the registration metadata. See [Assumption 1](#assumptions).
- Build concrete URIs with `harnessCatalogUri`, using `CATALOG_RESOURCE_URI` and `encodeURIComponent` for ordinary keys. Reserve `%7E`, `%7E.`, and `%7E..` for the empty, `.` and `..` keys respectively so URL parsing preserves them as distinct nonempty path segments. The ordinary encoder writes literal `~`, `~.` and `~..` for those three neighboring keys, so those URIs remain distinct. The later notification unit reuses `harnessCatalogUri`. See [Assumptions 2 and 3](#assumptions).
- Decode the three reserved segments before applying `decodeURIComponent` once to other matches. Check for an own catalog key before serializing, so an inherited property such as `toString` is absent. Throw the SDK error with `uri.href` on a missing key or decode failure. See [Assumptions 2 and 4](#assumptions).
- Take a new snapshot for every list or read. Pass the single-key catalog to `encodeModelCatalog` and echo the requested URI in the JSON content item. See [Existing functionality 2](#existing-functionality).

## Preserved behavior

None found

## Assumptions

1. `node_modules/@modelcontextprotocol/server/dist/mcp-oHn3ureC.mjs:1717` `template.resourceTemplate.listCallback(ctx)` supplies concrete entries. The SDK spreads `template.metadata` into each entry at line 1719.
2. `node_modules/@modelcontextprotocol/server/dist/mcp-oHn3ureC.mjs:1735` `new URL(request.params.uri)` normalizes dot path segments before the SDK matches the template at line 1748. The SDK passes the preserved percent escapes through to the read callback, as shown by `value = match[i + 1]` in `node_modules/@modelcontextprotocol/server/dist/src-DdvbAHrR.mjs:7511`.
3. `src/models/catalog-file.ts:39` `Object.entries(value)` reads the keys from the override. The decoder keeps the empty, `.` and `..` keys.
4. `node_modules/@modelcontextprotocol/server/dist/mcp-BCJHyo7l.d.mts:1626` `ResourceNotFoundError` accepts the requested URI.

## Existing functionality

1. `src/mcp/handler.ts:38` `new ResourceTemplate` is an existing template registration. Work unit 2 supplies the catalog registry and the handler HTTP test fixture.
2. `src/models/catalog-file.ts:63` `encodeModelCatalog` emits the shared format for flags and records.
3. `src/mcp/handler-schema.test.ts:20` `.fetch(new Request` is the existing in-process HTTP request pattern. Use the full JSON-RPC envelope in the catalog tests so error assertions can inspect the error fields.

## Implementation steps

1. Extend `src/mcp/catalog-resource.ts` with the template registered under `harness-catalog`, the exported `harnessCatalogUri` helper, the exact template metadata and JSON MIME type, the list callback, and the single-key read callback. Keep the URI segment encoder and decoder decisions in this module. Extend `src/mcp/catalog-resource.test.ts` with the listed tests. Build and verify with `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/mcp/catalog-resource.test.ts`, extend the fixed listing case into `lists the catalog and one entry per harness key`. Assert names, URIs and metadata in `resources/list` and template metadata in `resources/templates/list` (requirements 1, 3 and 8).
- `src/mcp/catalog-resource.test.ts`, `serves one harness as a single-key object and an empty harness as an empty list`. Check the requested URI and MIME type in the content item, and parse its text to check the one-key shape (requirements 2 and 5).
- `src/mcp/catalog-resource.test.ts`, `refuses an unknown harness with the resource-not-found error`. Include an absent normal key, `toString`, and a malformed percent escape. Assert the exact error code and `data.uri`, and the absence of a result and contents (requirements 6 and 7).
- `src/mcp/catalog-resource.test.ts`, `lists and reads a harness key that needs percent-encoding`. Assert `my harness` is listed at `models://catalog/my%20harness` and read that exact URI (requirement 3).
- `src/mcp/catalog-resource.test.ts`, `round-trips empty and dot harness keys alongside tilde keys`. Include all six keys in one snapshot. Assert their six distinct expected URIs in the list, then read the advertised URI for each and assert the response contains just the original key and its records (requirements 2 and 3).
- `src/mcp/catalog-resource.test.ts`, extend the empty snapshot assertion so the listing contains the fixed URI only (requirement 4).

## Out of scope

Local and far-side endpoint wiring, subscription capability and forwarding, and startup instructions land in later work units. The feature does not mutate the catalog through MCP.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Using the running handler's fetch fixture, list `claude` and an empty `codex` from a snapshot, then read both entries and read `models://catalog/gemini`. Expect only the addressed key in each read, an empty array for Codex, and JSON-RPC `-32602` for Gemini. Returning an empty success payload for Gemini fails the check. The live scratch Janissary check follows host integration.
