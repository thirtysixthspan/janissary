# List MCP resources in the `mcp` command output

**Complexity: 3/10** — ~8 added lines in 2 production files, 4 behavioral requirements (p=4.38).

## Goal

`mcp` currently reports the local MCP server's status, URL, port, and tools, but an agent reading that block cannot see which resources the same server offers. The server advertises a model catalog, a per-harness catalog, and a delegated-run snapshot. Add those resource URIs to the `mcp` output so one command shows the whole local MCP surface. The token stays hidden and the command keeps only reporting state.

## Requirements

1. While the server runs, `mcp` prints a `resources:` line immediately after the `tools:` line, using the same comma-and-space separated form.
2. That line lists exactly `models://catalog, models://catalog/{harness}, harness://runs/{runId}`, the URIs and templates the server advertises, in that order.
3. While the server is not running, the output stays the existing two-line status and reason block with no `resources:` line.
4. The matching spec, the `mcp` help page, and the MCP server user page describe the new line as part of the running block.

## Design decisions

- Add the line to the existing `render` function rather than creating a second output path. One renderer owns the block.
- Import each URI from the module that defines it. `models://catalog` and the per-harness template already live beside the catalog resource; the run template lives beside the run status. Exporting the per-harness template replaces the private duplicate instead of writing the literal a second time.
- Print the template placeholders as `{harness}` and `{runId}`, exactly as the server advertises them in `resources/templates/list`, rather than the `<harness>` and `<runId>` notation used in prose.
- Keep the list static. The concrete per-harness URIs depend on the live model catalog, and a template communicates availability without reading another manager or starting the server.
- Leave the stopped-state block alone. Resource availability is a property of a running server.

## Preserved behavior

1. The running block keeps `status`, `url`, `port`, and `tools` in that order with unchanged values, and the tools list stays `question, memory, web, open, edit, harness`. The test `prints the four-line running block` must keep passing after its expectation is extended by one line; the regression would be a tool disappearing from the list.
2. The stopped block stays exactly `status: not running` and `reason: <reason>`. The test `prints only status and reason when the server is not running` must keep passing, now also asserting there is no `resources:` line; the regression would be resource details leaking into a block that describes no server.
3. Output never contains the token or the word `token`, and the command never calls `localLaunch`. The test `never prints the token in either state and never reads localLaunch` must keep passing; the regression would be credential disclosure.
4. State comes only from `managers.mcp.status()`, called once. The test `reads state only through the manager status API` must keep passing; the regression would be a second source of truth for server state.
5. An invoked command appends through `appendForInvocation` with the same output. The test `appends through the invocation path when invoked` must keep passing; the regression would be invocation output that differs from typed output.

## Assumptions

1. `src/commands/mcp.ts:6` contains `function render(status: McpStatus): string`, the only formatter for this command's transcript block.
2. `src/commands/mcp.ts:12` builds the tools line as `` `tools: ${TOOLS.map((tool) => tool.name).join(', ')}` ``, the comma-and-space pattern the new line follows.
3. `src/mcp/catalog-resource.ts:4` defines `export const CATALOG_RESOURCE_URI = 'models://catalog';`.
4. `src/mcp/catalog-resource.ts:10` defines `const HARNESS_TEMPLATE = harnessLink('{harness}');`, the advertised per-harness template.
5. `src/harness/delegation/run-status.ts:26` defines `export const RUN_RESOURCE_TEMPLATE = runLink('{runId}');`.
6. `src/commands/mcp.test.ts:10` holds `RUNNING_OUTPUT`, the expected running block used by several assertions.

## Existing functionality

1. `src/commands/mcp.ts:6` `render` already appends status, URL, port, and tools lines from `McpStatus` and the shared tool registry. Extend it with one line.
2. `src/mcp/catalog-resource.ts:32` `registerCatalogResources` owns the catalog URI and its per-harness template. Export the existing template constant from there.
3. `src/mcp/handler.ts:36` `registerRunResource` owns the delegated-run template. Reuse `RUN_RESOURCE_TEMPLATE` rather than restating it.
4. `src/commands/mcp.test.ts:35` `describe('mcp command')` already pins the running and stopped blocks, token secrecy, the status API, and the invocation path. Extend those cases.
5. `help/mcp.md:5` and `documentation/user-documentation/advanced-agents/mcp-server.md:9` show the running block verbatim. Update both blocks.

## Implementation steps

1. In `src/mcp/catalog-resource.ts`, replace the private `HARNESS_TEMPLATE` with an exported `HARNESS_CATALOG_TEMPLATE` and keep the registration call using it. No advertised URI changes. Build with `$janissary/scripts/run.mjs check-diff` (the same scope as `npm --silent run check:diff -- --quiet`).
2. In `src/commands/mcp.ts`, import `CATALOG_RESOURCE_URI` and `HARNESS_CATALOG_TEMPLATE` from `../mcp/catalog-resource.js` and `RUN_RESOURCE_TEMPLATE` from `../harness/delegation/run-status.js`. Add a module-level list of the three URIs in advertised order, and append `resources: <list>` to the running block after `tools:`. The result reads:

   ```
   status: running
   url: http://127.0.0.1:<port>/mcp
   port: <port>
   tools: question, memory, web, open, edit, harness
   resources: models://catalog, models://catalog/{harness}, harness://runs/{runId}
   ```

   Build with `$janissary/scripts/run.mjs check-diff`.
3. In `src/commands/mcp.test.ts`, extend `RUNNING_OUTPUT` and the running-block assertion with the resources line, add an assertion that the printed URIs equal the imported constants, and assert the stopped block has no `resources:` line. Build with `$janissary/scripts/run.mjs check-diff`.
4. Update `product/specs/mcp-server.md`, `help/mcp.md`, `help/commands.md`, and `documentation/user-documentation/advanced-agents/mcp-server.md` to show the new line. Build with `$janissary/scripts/run.mjs check-diff` and read the edited pages to confirm the block matches the command.

## Tests

- `src/commands/mcp.test.ts` — `prints the running block with tools and resources`: exact five-line block, including the resources line in third position from the end.
- `src/commands/mcp.test.ts` — `advertises the catalog and run resource URIs`: the resources line is built from `CATALOG_RESOURCE_URI`, `HARNESS_CATALOG_TEMPLATE`, and `RUN_RESOURCE_TEMPLATE`, so a renamed constant cannot leave stale output.
- `src/commands/mcp.test.ts` — `prints only status and reason when the server is not running`: assert no `resources:` and no `url:` line.
- `src/commands/mcp.test.ts` — the token, status API, and invocation tests continue unchanged and cover both states where applicable.

## Out of scope

- The resources advertised by the server itself: no new resource, no change to `resources/list`, `resources/templates/list`, or what any resource returns.
- A live expansion of per-harness URIs from the current model catalog, and any listing of concrete delegated run ids.
- The remote MCP endpoint's output, the server token, and the other lines of the `mcp` block.
- New documentation for behavior that was not already described.

## Verification

Run `$janissary/scripts/run.mjs check-diff` (equivalently `npm --silent run check:diff -- --quiet`) and require lint, typecheck, and tests to pass. Then start a scratch instance with `ai/tasks/workspace/start-application.md`, type `mcp` in a tab, and confirm the transcript shows the five-line block with the `resources:` line and no token; a mismatch with `product/specs/mcp-server.md` means the edit is incomplete. Stop the server with a broken `.janissary/mcp.json`, run `mcp` again, and confirm only the two-line status and reason block appears. Stop the scratch instance with `ai/tasks/workspace/stop-application.md`.
