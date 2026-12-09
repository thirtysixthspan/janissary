# Share the in-process MCP HTTP test fixture

**Complexity: 1/10** — Test fixture extraction with zero production files or behavior changes (p=1.578)

## Goal

Use one in-process request and response helper across the catalog resource and handler schema suites so MCP SDK framing changes can be made in one place.

## Requirements

1. Both suites use the same helper to send a JSON-RPC request and read its success result. The backlog calls for sharing “the in-process HTTP request and response parsing across MCP contract tests.”
2. A response fails the test if its HTTP status differs from 200, its SSE body lacks a data line, or its JSON-RPC message lacks a result. The backlog says to keep the “explicit status, SSE data, and result assertions.”

## Design decisions

- Move the catalog suite's stricter helper into a test fixture beside its callers. Accept the handler, method, and optional params as described in the backlog proposal.
- Build the handler in the schema suite with its supplied executor so the shared fixture can exercise either suite's setup.

## Preserved behavior

1. Catalog discovery advertises the fixed URI without reading the snapshot. `lists the fixed catalog with metadata` guards against missing metadata or an early catalog read.
2. Catalog reads return the file-shaped JSON with model flags. `serves the snapshot in the catalog file shape with flags` guards against losing flags or changing the encoding.
3. Invalid tool arguments produce an MCP tool error before invoking the executor. `refuses $label with the SDK input-validation text without calling the executor` guards against dispatching malformed memory calls.
4. Valid tool arguments reach the supplied executor. `forwards a valid call to the executor under the web name` guards against misrouting or dropping the arguments.

## Assumptions

1. `src/mcp/handler.ts:59` defines `createHandler`, which returns an `McpHttpHandler` with or without a catalog reader.

## Existing functionality

1. `src/mcp/catalog-resource.test.ts:11` defines `rpc`, including the HTTP status, SSE data, and result checks to move into the shared fixture.
2. `src/mcp/handler-schema.test.ts:34` defines `callTool`, which extracts the tool payload from the JSON-RPC result.

## Implementation steps

1. Move `rpc` from the catalog suite to `src/mcp/http-test-fixture.ts` and import it in both suites. Remove the schema suite's duplicate and create each handler with its current executor. For example, a `resources/list` request yields the decoded resources object while a `tools/call` request still yields its tool payload. Verify the checkpoint with `$janissary/scripts/run.mjs check-diff`.
2. Describe the existing successful POST response framing exercised by both suites in `product/specs/mcp-server.md`. Verify with `$janissary/scripts/run.mjs check-diff`.

## Tests

Run `src/mcp/catalog-resource.test.ts` for listings, snapshot reads with flags, the empty catalog, and omission without a reader. Run `src/mcp/handler-schema.test.ts` for initialization, tool metadata, SDK and application validation, and valid executor calls. Both suites exercise the shared helper and its success assertions. The repair adds no application behavior or test cases.

## Out of scope

Changes to the production handler, resource registration, and listener tests.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and run the two suites together with `npm exec -- vitest run --project server src/mcp/catalog-resource.test.ts src/mcp/handler-schema.test.ts`. Expect the same 39 passing cases as the baseline. Review the fixture and both imports to confirm one request and parsing implementation owns the three response checks, and confirm the spec matches the exercised framing.
