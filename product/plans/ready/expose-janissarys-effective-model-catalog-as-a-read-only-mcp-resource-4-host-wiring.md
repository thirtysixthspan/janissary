# Serve each host's own catalog through its MCP endpoint

**Complexity: 5/10** — four production files, eight requirements, and 16 test scenarios (p=5.44)

## Goal

Wire both MCP resource views to the local launch catalog and the far host's own launch catalog. This is work unit 4 of `product/plans/complete/expose-janissarys-effective-model-catalog-as-a-read-only-mcp-resource.md`. It depends on `expose-janissarys-effective-model-catalog-as-a-read-only-mcp-resource-1-model-snapshot.md`, `expose-janissarys-effective-model-catalog-as-a-read-only-mcp-resource-2-fixed-resource.md`, and `expose-janissarys-effective-model-catalog-as-a-read-only-mcp-resource-3-harness-resource.md`.

## Requirements

1. On the local host, a new read reflects a reload, Delete, or a Refresh that changed the catalog “without a restart” (source plan requirement 6).
2. On every host, the catalog resources show the same catalog used for model admission, including duplicate records in their original order. Source plan requirement 7 calls for the read to agree with `isKnownModel`.
3. An ID with at least one enabled record is admitted for the chosen harness. This includes a hidden enabled record and an enabled duplicate alongside a disabled record of the same ID. Source plan requirement 7 and the duplicate behavior in `product/specs/models-tab.md`.
4. An ID that is absent or whose records for that harness are all disabled is refused before provisioning with `Invalid harness request. Unknown model for harness "<harness>".` Source plan requirement 7.
5. The far host reads the effective catalog once for the remote session. Later reads and admission keep using that value. Source plan requirement 21 covers the “far side's fixed catalog.”
6. A shared server token or a tab's scoped bearer can read either view without a resolved caller identity. Source plan requirement 12 covers “any bearer the endpoint accepts.”
7. A missing or invalid bearer receives `401` before the resource read. Source plan requirement 13.
8. A disallowed origin receives `403` before the resource read. Source plan requirement 13.
9. The MCP and harness specs document both read-only URIs, the JSON shape and flags, access, the unknown-harness JSON-RPC error, and the far host's session-lifetime catalog. This is the read and host part of source plan requirement 21. The next unit documents change notifications.

## Design decisions

- Pass a lazy closure calling the local manager's snapshot as the fourth handler argument. The listener is constructed before the models manager is assigned. See [Assumption 1](#assumptions).
- Retain the remote construction-time catalog in a private field on `RemoteDelegation`. The existing admission check reads that field, and the `readCatalog` property copies it using `copyModelCatalog`. Pass the property through the existing far-side delegation context. See [assumptions 2 and 3](#assumptions).
- Keep the order and flags of all records, including duplicate IDs. Continue delegating eligibility to `knownModel`. See [assumption 5](#assumptions).
- Register both catalog views behind the existing route and ingress guard alongside the run reader. See [assumption 4](#assumptions).

## Preserved behavior

1. The run resource returns exactly the `result` action's snapshot for a settled run. Catalog registration cannot displace it. Pinned by `serves the run resource with exactly the result action JSON for a settled run` in `src/mcp/manager-http.test.ts`.
2. The run resource still refuses missing and invalid bearers with `401` and disallowed origins with `403`. Catalog registration cannot loosen these checks. Pinned by `applies the existing bearer and origin rules to the run resource` in `src/mcp/manager-http.test.ts`.
3. A remote run resource still resolves its own host's record. The far-side MCP endpoint must keep passing its run reader. Pinned by `serves a remote run resource from the far-side record while the near side holds none` in `src/remote/serve-mcp.test.ts`.
4. Remote admission continues to reject missing and disabled IDs with the same error before provisioning. A resource read must never reload or replace the admission value. Pinned by `checks a delegated model against this host's catalog` in `src/remote/serve-mcp.test.ts`.

## Assumptions

1. `src/controller/create-managers.ts:69` `managers.mcp = new McpManager` precedes the assignment to `managers.models`.
2. `src/remote/serve-delegation.ts:91` `readCatalog(options.projectDir ?? process.cwd())` reads one effective catalog at construction.
3. `src/remote/serve-processes.ts:72` `new FarSideMcp` receives the process table's delegation.
4. `src/mcp/listener.ts:10` `guard(toNodeHandler(handler), token, scoped)` validates the MCP ingress.
5. `src/models/catalog-file.ts:55` `.some((record) => record.disabled !== true && record.id === id)` treats the ID as known if any matching record is enabled.

## Existing functionality

1. `src/mcp/manager.ts:93` `createHandler` receives the existing local readers.
2. `src/remote/serve-mcp.ts:67` `this.handler = createHandler` wires the far-side run reader.
3. `src/harness/delegation/local-service.ts:17` `managers.models.isKnownModel` is the local admission path.
4. `src/models/manager-catalog.ts:3` `copyModelCatalog` returns detached catalog snapshots.
5. `src/mcp/manager-http.test.ts:146` `readResource` makes an authenticated JSON-RPC read through the live listener. `resourceStatus` probes guard outcomes in the same suite.
6. `src/remote/serve-mcp.test.ts:66` `vi.mock('../mcp/handler.js'` captures the real far-side constructor's arguments while replacing the HTTP handler used by the fixture.

## Implementation steps

1. In `src/mcp/manager.ts`, pass the lazy local reader to `createHandler`. In `src/remote/serve-processes-types.ts`, add `readCatalog` with the shared `CatalogReader` type to `FarSideDelegation`. In `src/remote/serve-delegation.ts`, expose the copied reader of the private catalog and validate launches against that catalog. In `src/remote/serve-mcp.ts`, pass the reader as the optional fourth handler argument. The existing run reader and identity resolution keep their current arguments. In `src/mcp/manager-http.test.ts`, construct the real `ModelCatalogManager` in the fixture. Use scratch-project overrides and reload the manager after file edits made once the listener is running. Dispose the model manager during teardown. Add the far-side registration test in `src/remote/serve-mcp.test.ts`. Describe the behavior after the run resource in `product/specs/mcp-server.md` and beside the delegated launch model and effort paragraph in `product/specs/harness.md`. Build and verify this checkpoint with `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/mcp/manager-http.test.ts`, `applies the existing bearer and origin rules to the catalog resource`. Use `resourceStatus` for the rejected calls. Use `readResource` to assert successful catalog JSON for each URI with both the scoped bearer and the shared server token (requirements 6–8).
- `src/mcp/manager-http.test.ts`, `serves a Delete through the catalog resource and refuses the deleted model at launch`. Write and reload an override with two enabled Claude records while the listener is running. Read the affected catalog to confirm the override is live. Delete one record and read it again to confirm both true flags. Use the existing provisioning fixture to check that the deleted ID is refused and that the remaining enabled ID returns a launch receipt (requirements 1–4).
- `src/mcp/manager-http.test.ts`, `reads a refreshed catalog through the existing listener`. Configure the model manager fixture with a successful Claude provider that supplies an ID absent from its initial catalog and skipped Codex and OpenCode providers. Call Refresh and verify that a new resource read returns that ID through the existing listener (requirement 1).
- `src/remote/serve-mcp.test.ts`, `serves this host's catalog and admits exactly its enabled ids`. Capture the fourth argument sent by the real `FarSideMcp` constructor in the existing `createHandler` mock, and reset the capture with the other mock state before each test. Use `vi.importActual` for the shared handler and pass in the captured reader to exercise `resources/read` through the SDK fetch handler while keeping the fake transport in place. Assert both URI forms show the preseeded far-side records, including a disabled-only ID and a duplicate ID with one disabled and one hidden enabled record. Replace the override on disk after the first read and verify both a new read and launches still use the original catalog. Check exact refusal for the disabled-only and newly introduced IDs and a receipt for the mixed duplicate ID. Close the imported handler and keep the fixture's process cleanup (requirements 2–5).

## Out of scope

Subscription forwarding, subscription capability advertisement, and startup instructions land in later units. The far host does not reload during its remote session, and the feature adds no mutating MCP tool, model effort, or variant data.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a scratch instance, open a Claude harness with the **MCP server** checkbox enabled. Ask it to list Janissary resources and read `models://catalog`. Expect the fixed URI and one URI per harness, with JSON matching the project override or bundled catalog. Open `models` and delete one Claude model in the Models tab. Re-read `models://catalog/claude`, then ask the harness to launch a delegated Claude child naming that model. Expect the two true flags and the refusal `Invalid harness request. Unknown model for harness "claude".` With no `gemini` entry in the scratch catalog, read `models://catalog/gemini` and confirm a resource-not-found error. A stale catalog, admitted deleted ID, or empty success for Gemini fails the check.
