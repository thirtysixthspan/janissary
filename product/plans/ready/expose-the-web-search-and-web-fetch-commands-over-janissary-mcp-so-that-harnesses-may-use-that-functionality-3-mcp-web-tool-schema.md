# Define and validate the MCP web tool arguments

**Complexity: 6/10** — 110 added lines in one new module with no existing production file edited, driven by 17 requirements and 72 test scenarios (p=6.26).
Source plan: `./product/plans/complete/expose-the-web-search-and-web-fetch-commands-over-janissary-mcp-so-that-harnesses-may-use-that-functionality.md`.
Depends on: none.

## Goal

Write the `web` tool's argument contract before any executor exists: one flat object whose `action` is exactly `search` or `fetch`, the named fields of each action with the grammar's types, ranges and defaults, and a refusal for every input that is not a valid call. The module maps a validated call onto the existing `WebSearchCommand` and `WebFetchCommand` shapes, so the executor subplan hands the record straight to a runner. This subplan is pure definition and validation: it registers nothing, calls no provider, and reads no token, and a later subplan wires it into `TOOLS` and `createToolDispatch`.

## Requirements

1. “Harnesses run `web search` through the `search` action of ‘one `web` tool’ with named arguments.” A call whose `action` is `search` carries its arguments as named fields.
2. “Harnesses run `web fetch` through the `fetch` action of the same tool with named arguments.” A call whose `action` is `fetch` carries its arguments as named fields.
3. “The `search` action uses flat fields `query`, `results`, `maxChars`, `depth`, and `provider` next to `action`.” Those five names are the whole `search` field set, and each sits beside `action` in one flat object.
4. “The `fetch` action uses flat fields `url`, `format`, `timeout`, `maxChars`, `offset`, and `provider` next to `action`.” Those six names are the whole `fetch` field set.
5. “The named `search` arguments retain the defaults and ranges in the `web search` command grammar.” An omitted `results`, `maxChars`, `depth`, or `provider` takes the grammar's default, `results` is a whole number from 1 to 20, and `maxChars` is a whole number from 200 to 100000.
6. “The named `fetch` arguments retain the defaults and ranges in the `web fetch` command grammar.” An omitted `format`, `timeout`, `maxChars`, `offset`, or `provider` takes the grammar's default, `timeout` is a whole number from 1 to 120, `maxChars` is a whole number from 200 to 100000, and `offset` is a whole number of 0 or more.
7. “Keep a `query` string as query data, preserving quotes and operators after whitespace normalization.” The whole string is the query: quotes, `site:`, and `-site:` stay as typed, each run of whitespace becomes one space, and no flag scanning applies.
8. “Reject unknown fields … before provider dispatch.” A field the tool does not declare is refused.
9. “Reject … fields for the other action … before provider dispatch.” A `search` call carrying `url`, `format`, `timeout`, or `offset`, and a `fetch` call carrying `query`, `results`, or `depth`, are refused.
10. “Reject … missing or blank required fields … before provider dispatch.” A `search` call with no `query`, or a `query` that is only whitespace, is refused, and so is a `fetch` call with no `url`.
11. “Reject … invalid types before provider dispatch.” A field of the wrong JSON type, a fractional number, and a number outside its range are each refused.
12. “Invalid input uses ‘MCP’s error flag.’” A refusal is an error result: the validator returns the error string the handler turns into that flag, and a schema refusal is already the SDK's error result.
13. “Use the SDK’s `Input validation error:` prefix for schema errors.” Every refusal the schema makes reaches the caller with that prefix and no other text of this module's own.
14. “Use `WEB_SEARCH_USAGE` or `WEB_FETCH_USAGE` for semantic validation errors.” A blank or missing `query` returns `WEB_SEARCH_USAGE`; a missing `url`, or a `url` that is not an absolute `http:` or `https:` URL, returns `WEB_FETCH_USAGE`.
15. “Validate a flat object with exact `action` values `search` and `fetch`.” `action` is required and must be exactly one of those two values, so a missing `action`, an unknown `action`, and a call with no arguments at all are refused.
16. “Invalid arguments make zero provider requests.” A refused call reaches no provider, cache, or token read, because this module performs no I/O and imports no runner or provider module.
17. Every field of the flat schema carries a description, so the schema a later subplan registers already describes each field to a harness.

## Design decisions

- Create `src/mcp/web-tool.ts` exporting `WEB_TOOL`, `WEB_DESCRIPTION`, `webInputSchema`, and `validateWebArgs`, and nothing else. No definition object and no `TOOLS` entry: registration belongs to the executor subplan, which assembles the entry inline the way `src/mcp/tools.ts:61` (`export const TOOLS: readonly ToolDefinition[] = [`) assembles the `question` and `memory` entries. Registering here is not possible anyway, because `src/mcp/executor.test.ts:55` (`has an executor handler for the registered tool %s`) demands a dispatch handler and a `VALID_ARGS` entry for every name in `TOOLS`.
- Name the schema `webInputSchema`, matching `questionInputSchema` at `src/mcp/tools.ts:22` (`export const questionInputSchema = z.object({`) and `memoryInputSchema` at `src/memory/tool.ts:4` (`export const memoryInputSchema = z.object({`), and import Zod the way `src/mcp/tools.ts:1` (`import { z } from 'zod';`) does.
- Build one flat strict object: `action` required as an exact two-value enum, and the other nine fields optional with the grammar's types and bounds. Strictness is what makes requirement 8 observable — a plain `z.object` drops an unknown key instead of refusing it, which is why the existing `question` schema lets a call carrying `memory` fields through untouched (assumption 25).
- Refuse a field of the other action inside the schema, on the same flat object, keyed on `action`. Keeping it in the schema puts the refusal on the SDK's text path (requirement 13) and leaves the advertised JSON Schema one flat object; a schema-level check does not change what the SDK advertises.
- `maxChars` and `provider` belong to both actions and are accepted on either; only the fields unique to one action are refused on the other.
- Wrap no field in `lenient` (`src/mcp/lenient.ts:3`, `export const lenient = <T extends z.ZodType>(branch: T) => z.union([branch, z.unknown()]);`). Every field the validator judges has already passed the schema's type check, so nothing has to reach the validator untyped.
- Take numbers as JSON numbers. A numeric field given as a string, `null`, a fraction, or a value outside its range is a schema refusal, and Zod's whole-number check already refuses a value beyond the safe-integer range, which is the bound the grammar's own whole-number rule applies (assumption 21), so `offset` needs only its minimum.
- Apply defaults in the mapping, not in the schema, so the advertised JSON Schema carries no `default` keyword and every default comes from the exported constant of the command module that owns it.
- Map in one place: `results` becomes `numResults` and `timeout` becomes `timeoutSeconds`, every other field keeps its name, and the returned record keeps `action` beside the mapped command fields so a consumer narrows on `action` and hands the rest to a runner.
- Declare the returned union as a type alias, as `MemoryRequest` is at `src/memory/validate.ts:5` (`export type MemoryRequest =`), with no `error` key on its success members, so it satisfies the `validate` signature at `src/mcp/tools.ts:53` (`validate: (args: Record<string, unknown>) =>`).
- `validateWebArgs` receives what the SDK already parsed, as `src/mcp/handler.ts:22` (`const validated = definition.validate(args as Record<string, unknown>);`) passes it, and assumes it: `action` is one of the two values, so the two branches are exhaustive and this module defines no third refusal text. Its tests parse first, as `src/mcp/tools.test.ts:180` (`const parsed = questionInputSchema.parse({ tab: 'build', ...call });`) does.
- Split the refusals by layer. The schema refuses a shape: an unknown field, a field of the other action, a wrong type, a fractional or out-of-range number, an `action` outside the two values, and a missing `action`. The validator refuses a meaning: a missing or whitespace-only `query`, and a missing `url` or one that `isWebFetchUrl` refuses.
- Pass the `url` through unchanged. `isWebFetchUrl` and the local provider's own `new URL` at `src/web/providers/local.ts:23` (`let url = upgradedUrl(new URL(request.url));`) already tolerate surrounding whitespace, so this module neither trims nor rewrites it, and it does not refuse embedded credentials — that is the destination policy's job in the guard subplan.
- Normalize `query` the way the typed grammar does: trim, collapse each run of whitespace to one space, keep quotes and operators, and never scan for `--` flags, so a query that begins with `--` stays data.
- Accept `depth` and `format` only as their exact lowercase values. The typed grammar folds case; a named-argument contract advertises exact values, so a differently cased `depth` or `format` is a schema refusal. Pass `provider` through unchanged, because resolution already folds case (assumption 19) and an unknown name is a resolution refusal line rather than a validation error (assumption 20).
- Keep the module pure: no provider, cache, token, filesystem, or transcript access, which is the parse-pure seam the architecture principles ask of a parser.
- Write each field's `.describe()` text here, because the surface subplan owns only the tool description and must not change the schema.
- Keep `WEB_DESCRIPTION` to one short sentence naming the `search` and `fetch` actions, with no worked example; the surface subplan replaces that sentence with the final description and its two examples.
- Keep everything in the one module. The schema with its nine field descriptions, the cross-action check, the validator, the mapping, and the two constants are expected to stay well under the 200-line limit at `eslint.config.mjs:62` (`'max-lines': ['error', { max: 200, skipBlankLines: true, skipComments: true }],`), so no extraction is planned. Relative imports carry the `.js` extension (`eslint.config.mjs:135`, `'import-x/extensions': ['error', 'ignorePackages',`), and the module imports nothing from `src/mcp/tools.ts`, so the later registration there adds no import cycle.

## Preserved behavior

1. The MCP handler advertises exactly the definitions in `TOOLS`, and this subplan adds none: `tools/list` still advertises `question` and `memory` only, and no `web` entry appears in `TOOLS` or in the handler's registrations. The existing test `registers the question tool and returns a non-error text result for a valid question` in `src/mcp/handler.test.ts` must keep passing.
2. Every registered tool has a dispatch handler, so a name in `TOOLS` without one cannot ship; this subplan leaves `TOOLS` and `createToolDispatch` untouched and adds no entry to the executor test's `VALID_ARGS`. The existing test `has an executor handler for the registered tool %s` in `src/mcp/executor.test.ts` must keep passing.
3. Authentication protects the MCP handler, and an unauthenticated call never reaches a tool; this module adds no path around the bearer check. The existing test `answers 401 for an unauthenticated /mcp request without reaching the MCP handler` in `src/mcp/listener.test.ts` must keep passing.
4. Typed web commands append one result to the originating transcript, never zero and never two, and this subplan edits neither the command parsers nor the runners. The existing test `runs the entry point and appends the input and output once` in `src/commands/web.test.ts` must keep passing.
5. ACP role sessions apply role grants to their web commands; an ungranted action is refused with `Command not allowed for role "<role>": <command>.` and never reaches a runner. The existing test `refuses a web fetch the role did not grant and a web search it did not grant` in `src/acp/tool-table.test.ts` must keep passing.

## Assumptions

1. A tool definition carries a Zod input schema and a validation function. `src/mcp/tools.ts:49`, `export type ToolDefinition = {`.
2. The validation function returns either a record or an error string. `src/mcp/tools.ts:53`, `validate: (args: Record<string, unknown>) => (Record<string, unknown> & { error?: never }) | { error: string };`.
3. The installed Zod is version 4, which is what the strict object, the whole-number check, and the schema-level cross-action check rely on. `package.json:130`, `"zod": "4.6.7"`.
4. The MCP schemas already import Zod. `src/mcp/tools.ts:1`, `import { z } from 'zod';`.
5. The handler hands the registered schema to the SDK, which checks a call against it before the tool callback runs. `src/mcp/handler.ts:20`, `inputSchema: definition.inputSchema`.
6. A schema refusal is an error result whose text starts with the SDK's prefix, and the executor is never called. `src/mcp/handler-schema.test.ts:64`, `expect(result.text).toMatch(/^Input validation error: Invalid arguments for tool memory:/);`.
7. The spec records that prefix as the MCP layer's own input-validation text. `product/specs/mcp-server.md:35`, “whose text starts with `Input validation error:`”.
8. The handler passes the arguments the SDK parsed to the definition's validate. `src/mcp/handler.ts:22`, `const validated = definition.validate(args as Record<string, unknown>);`.
9. A validator error becomes an error result and the executor is not called. `src/mcp/handler.ts:23`, `if (validated.error !== undefined) return toolResult(validated.error, true);`.
10. Nothing but the handler calls a definition's validate in production. `src/mcp/handler.ts:22`, `definition.validate(args as Record<string, unknown>)`, is its only call site; every other reference is a test spying on a `TOOLS` entry.
11. The far-side endpoint uses the same handler, so a remote call is checked by the same schema. `src/remote/serve-mcp.ts:59`, `this.handler = createHandler(createFarSideExecutor(this.relay));`.
12. The relay path answers only `question`, so no relay path reaches a `web` validator. `src/remote/mcp-relay.ts:19`, `if (frame.tool !== QUESTION_TOOL) return { error: unknownToolError(frame.tool) };`.
13. Search grammar bounds and defaults are exported by its command module. `src/web/search/command.ts:15`, `export const WEB_SEARCH_MIN_RESULTS = 1;`.
14. Fetch grammar bounds and defaults are exported by its command module. `src/web/fetch/command.ts:15`, `export const WEB_FETCH_MIN_TIMEOUT_SECONDS = 1;`.
15. The typed search trims its input and splits it on whitespace runs. `src/web/search/command.ts:97`, `input.trim().split(/\s+/)`.
16. The typed search joins the query tokens with single spaces. `src/web/search/command.ts:100`, `const query = (flagStart === -1 ? rest : rest.slice(0, flagStart)).join(' ');`.
17. A blank typed query is refused with `WEB_SEARCH_USAGE`. `src/web/search/command.ts:101`, `if (query === '') return { error: WEB_SEARCH_USAGE };`.
18. A typed fetch refuses a URL that is not an absolute HTTP(S) URL with `WEB_FETCH_USAGE`. `src/web/fetch/command.ts:136`, `if (url === undefined || url.startsWith('--') || !isWebFetchUrl(url)) return { error: WEB_FETCH_USAGE };`.
19. Provider names are folded to lower case at resolution. `src/web/providers/search-resolution.ts:53`, `const requested = name.toLowerCase();`.
20. An unknown provider name is a resolution refusal line, not a validation error. `src/web/providers/search-resolution.ts:20`, `unknown provider "${typedName}"`.
21. The grammar's whole-number rule is the safe-integer range. `src/positive-integer.ts:4`, `return Number.isSafeInteger(parsed) && parsed >= 1 ? parsed : undefined;`.
22. A query keeps quotes and operators as typed. `product/specs/web-search.md:9`, “Quotes and operators such as `site:` and `-site:` are kept as typed”.
23. Every field of an existing MCP tool schema carries a description. `src/memory/tool.ts:5`, `memory: z.string().describe(`.
24. A test reads a tool's advertised schema with `z.toJSONSchema`. `src/mcp/tools.test.ts:24`, `const advertised = (): QuestionSchema => z.toJSONSchema(questionInputSchema) as QuestionSchema;`.
25. A plain Zod object drops an unknown key instead of refusing it, so an existing validator never sees one. `src/mcp/handler.test.ts:75`, `{ tab: 'build', kind: 'ask', question: 'Which port?', memory: 'x', action: 'record', content: 'c' },`.

## Existing functionality

1. `src/mcp/tools.ts:49`, `export type ToolDefinition = {`, is the shape the four exports must satisfy once a later subplan registers them.
2. `src/mcp/tools.ts:53`, `validate: (args: Record<string, unknown>) =>`, is the signature `validateWebArgs` must match.
3. `src/mcp/tools.ts:22`, `export const questionInputSchema = z.object({`, is the flat-object precedent with a description on every field.
4. `src/memory/tool.ts:4`, `export const memoryInputSchema = z.object({`, is the second flat-object precedent, with optional fields and an enum for its action.
5. `src/mcp/tools.ts:61`, `export const TOOLS: readonly ToolDefinition[] = [`, is the registry a later subplan adds to and this one leaves alone.
6. `src/web/search/command.ts:7`, `export type WebSearchCommand = {`, is the shape the search mapping produces.
7. `src/web/fetch/command.ts:6`, `export type WebFetchCommand = {`, is the shape the fetch mapping produces.
8. `src/web/search/command.ts:15`, `export const WEB_SEARCH_MIN_RESULTS = 1;`, supplies the `results` bounds and default beside it (`WEB_SEARCH_MAX_RESULTS`, `WEB_SEARCH_DEFAULT_RESULTS`).
9. `src/web/search/command.ts:21`, `export const WEB_SEARCH_MIN_CHARS = 200;`, supplies the search `maxChars` bounds and default beside it (`WEB_SEARCH_MAX_CHARS`, `WEB_SEARCH_DEFAULT_MAX_CHARS`).
10. `src/web/search/command.ts:27`, `export const WEB_SEARCH_DEFAULT_DEPTH: WebSearchDepth = 'basic';`, supplies the `depth` default, and `src/web/search/command.ts:5`, `export type WebSearchDepth = 'basic' | 'advanced';`, fixes its two values.
11. `src/web/search/command.ts:29`, `export const WEB_SEARCH_DEFAULT_PROVIDER = 'auto';`, supplies the search `provider` default.
12. `src/web/fetch/command.ts:15`, `export const WEB_FETCH_MIN_TIMEOUT_SECONDS = 1;`, supplies the `timeout` bounds and default beside it (`WEB_FETCH_MAX_TIMEOUT_SECONDS`, `WEB_FETCH_DEFAULT_TIMEOUT_SECONDS`).
13. `src/web/fetch/command.ts:21`, `export const WEB_FETCH_MIN_CHARS = 200;`, supplies the fetch `maxChars` bounds and default beside it (`WEB_FETCH_MAX_CHARS`, `WEB_FETCH_DEFAULT_MAX_CHARS`).
14. `src/web/fetch/command.ts:27`, `export const WEB_FETCH_MIN_OFFSET = 0;`, supplies the `offset` minimum, with `WEB_FETCH_DEFAULT_OFFSET` beside it.
15. `src/web/fetch/command.ts:31`, `export const WEB_FETCH_DEFAULT_FORMAT: WebFetchFormat = 'markdown';`, supplies the `format` default.
16. `src/web/fetch/command.ts:33`, `export const WEB_FETCH_DEFAULT_PROVIDER = 'auto';`, supplies the fetch `provider` default.
17. `src/web/search/command.ts:31`, `export const WEB_SEARCH_USAGE =`, is the exact text a blank or missing query returns.
18. `src/web/fetch/command.ts:35`, `export const WEB_FETCH_USAGE =`, is the exact text a missing or unusable URL returns.
19. `src/web/fetch/command.ts:58`, `export function isWebFetchUrl(value: string): boolean {`, is the URL check the validator reuses instead of writing its own.
20. `src/web/fetch/command.ts:54`, `export function isWebFetchFormat(value: unknown): value is WebFetchFormat {`, is what a test uses to pin the advertised `format` enum against the grammar's own values.
21. `src/web/fetch/command.ts:52`, `const WEB_FETCH_FORMATS: ReadonlySet<string> = new Set(['markdown', 'text', 'html']);`, is the grammar's own list of fetch formats; it is module-private, so the schema restates the three values the way `src/memory/tool.ts:8`, `action: lenient(z.enum(['record', 'search', 'get', 'update', 'remove'])).optional().describe(`, restates the five memory actions.
22. `src/mcp/tools.test.ts:24`, `const advertised = (): QuestionSchema => z.toJSONSchema(questionInputSchema) as QuestionSchema;`, is the existing way a test reads a tool's advertised schema.

## Implementation steps

1. Create `src/mcp/web-tool.ts` with `WEB_TOOL`, `WEB_DESCRIPTION`, and `webInputSchema`: one flat strict object whose only required field is `action` as the exact two-value enum, whose other nine fields are optional and carry the grammar's types and bounds from the two command modules' exported constants, with a description on every field, plus the schema-level check that refuses a field belonging to the other action. Build and verify with `$janissary/scripts/run.mjs check-diff`.
2. In the same module, add the returned type alias and `validateWebArgs`: read `action` from the parsed record, refuse a missing or whitespace-only `query` with `WEB_SEARCH_USAGE`, refuse a missing `url` or one that `isWebFetchUrl` refuses with `WEB_FETCH_USAGE`, normalize the query, apply each omitted field's default from its exported constant, and return the mapped record that keeps `action` beside the command fields. Build and verify with `$janissary/scripts/run.mjs check-diff`.
3. Add `src/mcp/web-tool.test.ts` covering everything in `Tests`. Build and verify with `$janissary/scripts/run.mjs check-diff`.

Steps 1 and 2 edit the same new file and land in that order; step 3 depends on both. No existing file is edited, so no other test changes and each checkpoint is green on its own: `check-diff` lints the changed files, typechecks with `tsc --noEmit`, and runs the server tests related to the change, and none of those flags an export nothing imports yet. The executor subplan (`expose-the-web-search-and-web-fetch-commands-over-janissary-mcp-so-that-harnesses-may-use-that-functionality-4-local-mcp-web-tool-execution.md`) imports `WEB_TOOL`, `WEB_DESCRIPTION`, `webInputSchema`, and `validateWebArgs` and consumes the already-mapped record, so this module lands first.

## UI design

1. No application surface changes in this subplan, and no `tools/list` entry: the tool is not registered, so a harness sees nothing new until the executor subplan registers it.
2. The text this module owns is the refusal text — the SDK's `Input validation error:` prefix for a schema refusal, and `WEB_SEARCH_USAGE` or `WEB_FETCH_USAGE` for a semantic one — plus the field descriptions the schema advertises once it is registered.
3. `WEB_DESCRIPTION` carries one short sentence naming both actions and no worked example; the surface subplan replaces it with the final description and its two examples.

## Tests

- `src/mcp/web-tool.test.ts`, action and field sets: a minimal `search` call and a minimal `fetch` call parse, a full `search` call and a full `fetch` call parse, and an unknown `action`, a missing `action`, and a call with no arguments are refused. Covers requirements 1, 2, 3, 4, and 15.
- `src/mcp/web-tool.test.ts`, field-set enforcement: an unknown field is refused, each of `url`, `format`, `timeout`, and `offset` on a `search` call and each of `query`, `results`, and `depth` on a `fetch` call is refused, and `maxChars` and `provider` are accepted on both actions. Covers requirements 8 and 9.
- `src/mcp/web-tool.test.ts`, types and ranges: a number given as a string, a `null`, a non-string `query`, a non-string `url`, a fractional number, each bounded field below its minimum and above its maximum, an `offset` beyond the safe-integer range, and a `depth` or `format` outside its enum are refused. Covers requirement 11.
- `src/mcp/web-tool.test.ts`, defaults and boundaries: every omitted optional field takes its grammar default, which is nine assertions because `maxChars` and `provider` default on both actions, and the minimum and maximum of `results`, of both `maxChars` fields, and of `timeout`, plus `offset` 0, are accepted. Covers requirements 5 and 6.
- `src/mcp/web-tool.test.ts`, query data: a run of whitespace collapses to one space, quotes and `site:` and `-site:` survive, and a query that begins with `--` stays data. Covers requirement 7.
- `src/mcp/web-tool.test.ts`, semantic refusals: a missing `query`, a whitespace-only `query`, a missing `url`, a relative `url`, and a non-HTTP(S) `url` return the matching usage constant as the error, while a `url` carrying embedded credentials and a `url` padded with spaces are accepted here. Covers requirements 10, 12, and 14.
- `src/mcp/web-tool.test.ts`, mapped record: `results` arrives as `numResults`, `timeout` as `timeoutSeconds`, `action` is kept beside them, a success carries no `error` key, and a refusal is exactly the error text and nothing else. Covers requirements 5, 6, and 12.
- `src/mcp/web-tool.test.ts`, advertised schema: read with `z.toJSONSchema` and assert that the advertised schema closes the object to unknown keys, that `action` is the only required property, that every property carries a description, and that the advertised `format` enum is exactly the three values `isWebFetchFormat` accepts. Covers requirements 3, 4, 15, and 17.
- No test stubs a provider, a cache, or a network call, because the module imports none of them, and the SDK's own prefix for a schema refusal is pinned later by the executor subplan's `src/mcp/handler-schema.test.ts` extension, since nothing registers this tool yet. Covers requirements 13 and 16.

## Out of scope

Registration in `TOOLS` or `createToolDispatch`, an executor, provider calls, the guarded transport and registry, endpoint caches, the `tools/list` description and worked examples, startup instructions, `mcp` status output, the spec and `help/mcp.md` updates, remote wiring, offline frame normalization, and every behavior in the source plan's `Out of scope` list. No existing file is edited. No case folding of `depth` or `format`, no validation of provider names, no trimming or rewriting of the URL, and no refusal of embedded credentials, which the destination policy owns.

## Verification

Run `$janissary/scripts/run.mjs check-diff`.

Nothing imports this module at this checkpoint, so the manual check is reading-based here and the end-to-end check belongs to the executor subplan, which calls the `web` tool over the real listener.

Read `src/mcp/web-tool.ts` and confirm: it exports exactly `WEB_TOOL`, `WEB_DESCRIPTION`, `webInputSchema`, and `validateWebArgs`; the schema is one flat object whose only required field is `action` with the two exact values; the nine optional fields carry the grammar's types and bounds and a description each; an unknown field and a field of the other action are refused by the schema rather than by the validator; the defaults come from the two command modules' exported constants rather than restated numbers; `results` maps to `numResults` and `timeout` to `timeoutSeconds`; and a blank query, a missing URL, and a non-HTTP(S) URL return the matching usage constant. Then read `src/mcp/tools.ts`, `src/mcp/dispatch.ts`, and `src/mcp/handler.ts` and confirm none of them mentions `web`, and grep for `web-tool` to confirm only its own test imports it. A registered tool, a provider or runner import, a restated bound, or a validator that sees an unknown field fails the check.
