# Keep the shared MCP HTTP fixture out of the production build

**Complexity: 1/10** — Test-only fixture rename with zero production files or behavior changes (p=1.578)

## Goal

The MCP contract suites share one in-process HTTP fixture. Its current name matches the server compiler's source glob but not its exclusion, so a production build emits a module that imports a test-only dependency. Rename the fixture so the build skips it while both suites keep using it, and record that a distributed install carries no test-only module.

## Requirements

1. A fresh server build emits no compiled copy of the shared MCP HTTP fixture, so a production install does not carry a module that cannot load without the test runner.
2. Both MCP contract suites send requests through the same shared helper and keep the explicit HTTP status, SSE data, and JSON-RPC result assertions.
3. The renamed fixture is not collected as a test suite by Vitest.

## Design decisions

- Give the fixture a `.test.` segment in its filename so the existing server build exclusion applies, while leaving its ending outside Vitest's test glob.
- Keep the fixture body and its callers' assertions unchanged; only the filename and two import paths change.
- Keep the fixture beside its MCP callers so its scope stays obvious.
- Treat the renamed fixture as a test file for lint too: extend the existing test-file ignores in the type-aware ESLint blocks, since the fixture is no longer part of the compiler's production project.

## Preserved behavior

1. Catalog discovery advertises the fixed URI without reading the snapshot. `lists the fixed catalog with metadata` guards against losing metadata or reading the snapshot too early.
2. Catalog reads return the file-shaped JSON with model flags. `serves the snapshot in the catalog file shape with flags` guards against losing flags or changing the encoding.
3. Invalid tool arguments produce an MCP tool error before the executor runs. `refuses $label with the SDK input-validation text without calling the executor` guards against dispatching malformed calls.
4. Valid tool arguments reach the supplied executor. `forwards a valid call to the executor under the web name` guards against misrouting or dropping arguments.

## Assumptions

1. `tsconfig.json:15` excludes `src/**/*.test.*`, so a filename with a `.test.` segment is skipped by the server compiler.
2. `vitest.config.ts:14` includes only `src/**/*.test.{ts,tsx}`, so a filename ending in `.fixture.ts` is not collected as a suite.

## Existing functionality

1. `src/mcp/http-test-fixture.ts:6` defines `rpc`, the single helper carrying the status, SSE data, and result assertions.
2. `tsconfig.json:15` already excludes `src/**/*.test.*` from the server build, covering type tests and ordinary suites.
3. `product/specs/mcp-server.md:7` already describes the successful POST response framing the helper asserts.
4. `eslint.config.mjs:75` ignores `**/*.test.ts` in the type-aware block, so extending that ignore to `**/*.test.fixture.ts` keeps lint aligned with the compiler exclusion.

## Implementation steps

1. Rename the fixture to `src/mcp/http.test.fixture.ts` and change the imports in `src/mcp/catalog-resource.test.ts` and `src/mcp/handler-schema.test.ts` to point at `./http.test.fixture.js`. Leave the helper body and every assertion unchanged. Confirm no other module imports the old path. Add `**/*.test.fixture.ts` beside the existing `**/*.test.ts` ignores in the type-aware and complexity ESLint blocks so the fixture is linted without project types. Verify the checkpoint with `$janissary/scripts/run.mjs check-diff`.
2. State in `product/specs/testing.md` that a distributed install carries no module that exists only to support tests, while suites may share one helper for their response checks. Verify the checkpoint with `$janissary/scripts/run.mjs check-diff`.
3. Run both MCP suites and a clean server build; confirm the suites pass with their existing cases and the build emits no fixture copy. Verify the checkpoint with `$janissary/scripts/run.mjs check-diff`.

## Tests

The change is a rename of a test-only module, so it adds no application behavior and no new cases. Run `src/mcp/catalog-resource.test.ts` for listings, snapshot reads with flags, the empty catalog, and omission without a reader. Run `src/mcp/handler-schema.test.ts` for initialization, tool metadata, SDK and application validation, and valid executor calls. Both suites must still exercise the shared helper's status, SSE, and result checks. A case that stops compiling or collecting fails the repair.

## Out of scope

The separate root `src/http-test-fixture.ts`, which does not import the test runner, changes to production handlers, resource registration and tool schemas, and changes to the build or Vitest discovery globs. The lint ignore adjustment for the renamed fixture is in scope; no other lint rule changes.

## Verification

Run `$janissary/scripts/run.mjs check-diff`, then `npm run clean` and `npm run build:server`, and confirm no fixture JavaScript is emitted under `dist/mcp/`. Run `npm exec -- vitest run --project server src/mcp/catalog-resource.test.ts src/mcp/handler-schema.test.ts` and expect the same passing case count as the baseline. Read the two import lines and the spec addition to confirm the rename is complete and the spec states the packaging rule.
