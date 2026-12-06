# Register the open and edit tools and wire local execution

**Complexity: 5/10** — ~90 added lines across 6 files with 6 requirements and 10 scenarios (p=5.68).

Source plan: `./product/plans/complete/expose-the-existing-open-and-edit-commands-over-mcp.md`. Depends on: `expose-the-existing-open-and-edit-commands-over-mcp-6-scoped-harness-bearers.md`, `expose-the-existing-open-and-edit-commands-over-mcp-10-file-target-resolution-and-policy.md`.

## Goal

Advertise `open` and `edit` on the MCP endpoint and execute them locally: validate the arguments, require a verified scoped bearer for file access, resolve and open the authorized target through the existing editor entry, and return the exact success or error text. Tool registration, dispatch handlers and executor land in one change so every commit stays green.

## Requirements

1. `TOOLS` in `src/mcp/tools.ts:62` contains definitions named `open` and `edit`, each with the schema and validator from `expose-the-existing-open-and-edit-commands-over-mcp-9-file-tool-schemas-and-validators.md`.
2. `createToolDispatch` in `src/mcp/dispatch.ts:8` has handlers for both names, so `src/mcp/executor.test.ts:57` still finds an executor for every registered tool.
3. A file tool called with only the shared server bearer returns an MCP error result reading `Unauthorized`; a verified scoped bearer carries launch identity into the call.
4. A successful open or edit returns `Opened <name> in Janissary.` after the tab is created or focused, and a refusal returns an error result with the short reason from the resolver or `editorSizeRefusal`, whose text contains `limit 16 MB`.
5. Malformed calls are refused by the MCP SDK's input-validation result; no tab opens for them.
6. An aborted call stops before a tab opens; once a tab exists, cancellation leaves it in place.

## Design decisions

- Add the definitions and their dispatch handlers in one subplan. `src/mcp/executor.test.ts:57` iterates `TOOLS` and fails when a registered name has no handler, so schemas alone cannot be registered first.
- Extend `createToolDispatch(question, web?, files?)` additively; existing callers `createLocalExecutor` in `src/mcp/executor.ts:23` and `createFarSideExecutor` in `src/remote/serve-mcp-executor.ts:9` keep compiling. Until the relay subplan, the far side passes no file handler and its advertised file tools answer with the standard unknown-tool error, which is a complete, green state.
- Keep tool execution in a sibling module that calls `openInEditor` at `src/openers/editor.ts:31` and the resolver from `expose-the-existing-open-and-edit-commands-over-mcp-10-file-target-resolution-and-policy.md`; do not grow `src/mcp/executor.ts` beyond its 36 counted code lines.
- Read launch identity from the `ctx.authInfo` seam added in `expose-the-existing-open-and-edit-commands-over-mcp-6-scoped-harness-bearers.md` rather than from a new wire field.
- Use the editor refusal text from `editorSizeRefusal` verbatim so the `limit 16 MB` wording cannot drift from the editor ceiling.
- Update `VALID_ARGS` in `src/mcp/executor.test.ts:50` in the same change, and the expected tool list in `src/commands/mcp.test.ts:10`, because both pin the registry.

## Preserved behavior

1. None found. The question replay and bearer-refusal tests live in the relay and bearer subplans.

## Assumptions

1. `src/mcp/tools.ts:62` defines `TOOLS: readonly ToolDefinition[]` holding question, memory and web only.
2. `src/mcp/dispatch.ts:8` defines `createToolDispatch(question, web?)` and line 16 returns `unknownToolError(name)` for an unhandled name.
3. `src/mcp/executor.test.ts:57` iterates `TOOLS.map((tool) => tool.name)` and asserts each executor result is not the unknown-tool error.
4. `src/commands/mcp.ts:12` renders `TOOLS.map((tool) => tool.name).join(', ')`.
5. `src/openers/editor.ts:23` defines `editorSizeRefusal(name, bytes)` with the `limit` text from `humanSize(EDITOR_MAX_BYTES)`.

## Existing functionality

1. `src/mcp/tools.ts:23` `questionInputSchema` and line 50 `ToolDefinition` — the definition shape to follow.
2. `src/mcp/dispatch.ts:8` `createToolDispatch` — the shared lookup to extend.
3. `src/mcp/handler.ts:14` `createHandler` — the SDK registration loop and input-validation result.
4. `src/mcp/executor.ts:23` `createLocalExecutor` — the local executor that receives the verified identity.
5. `src/openers/editor.ts:31` `openInEditor` — the shared editor entry.
6. `src/commands/mcp.ts:12` — the advertised status list, pinned by `src/commands/mcp.test.ts:10`.

## Implementation steps

1. Add `open` and `edit` definitions to `TOOLS` in `src/mcp/tools.ts` using the schemas and validators from the schema subplan, and add the two handler entries in `src/mcp/dispatch.ts` in the same change. Also update the `tools/list` expectation in `src/mcp/manager.test.ts`: it pins the advertised registry through a real HTTP call, so the change cannot pass its checks until that list includes the two new names. Build and verify with `$janissary/scripts/run.mjs check-diff`.
2. Add the sibling local file-tool executor that checks identity, calls the resolver from `expose-the-existing-open-and-edit-commands-over-mcp-10-file-target-resolution-and-policy.md`, and returns `Opened <name> in Janissary.` or the short error result. Build and verify with `$janissary/scripts/run.mjs check-diff`.
3. Pass a verified scoped identity from `createHandler` into the file executor, and keep the shared bearer on the existing three-tool path with `Unauthorized` for file tools. Build and verify with `$janissary/scripts/run.mjs check-diff`.
4. Update `VALID_ARGS` in `src/mcp/executor.test.ts`, the running-block expectation in `src/commands/mcp.test.ts`, and `src/mcp/handler.test.ts` / `src/mcp/manager-http.test.ts` for both definitions, malformed input, shared-bearer refusal, oversized refusal and cancellation. Build and verify with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. An MCP open creates or focuses the existing editor tab rendered by `web/src/editor/EditorTab.tsx`; the returned confirmation is MCP tool text, not a UI surface.

## Tests

- `src/mcp/handler.test.ts` and `src/mcp/manager-http.test.ts` — both definitions, literal-path arguments, `line` validation, exact `Opened <name> in Janissary.` text, standard error result, missing or invalid token, disallowed Origin, shared bearer on a file tool and a revoked scoped bearer. Covers requirements 1–5.
- `src/mcp/executor.test.ts` — keep the registered-tool handler test green with the two new names and add cancellation before tab creation. Covers requirements 2 and 6.
- `src/commands/mcp.test.ts` — update the running tool list to include `open` and `edit` in registry order while keeping the token hidden. Covers requirement 1.
- `src/mcp/manager.test.ts` — extend the HTTP `tools/list` expectation to the five registered names, since it pins the same registry the command output renders. Covers requirement 1.

## Out of scope

- Group placement, dedupe, line jump and the command-bar preservation suite; the next subplan owns them.
- Remote relay of these tools; a later subplan owns it.
- New wire frames or protocol version changes.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a scratch project call `mcp` and confirm the tool list now reads `question, memory, web, open, edit`. Call `open` with a scoped bearer on `notes.txt` and confirm `Opened notes.txt in Janissary.`; call it with the shared bearer and confirm `Unauthorized`; call it with an empty path to see the input-validation error, and with a wildcard value to confirm it is treated as a literal filename rather than expanded.
