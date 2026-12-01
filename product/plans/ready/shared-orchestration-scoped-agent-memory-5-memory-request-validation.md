# Add the pure validator for memory tool requests with the approved refusal texts

**Complexity: 5/10** — ~110 added lines, 11 requirements, ~20 scenarios, no edited production files (p=5.528)

## Goal

This is subplan 5 of 21 for the shared orchestration-scoped agent memory feature in `./product/plans/complete/shared-orchestration-scoped-agent-memory.md`. It adds one pure function that takes the raw arguments of a `memory` call, whether they came from the MCP tool or from a parsed command, and returns either a checked request or the one approved refusal text the call should get. The actions in subplans 6 and 7 only ever see checked requests. Keeping the checks in one module means the check order and every approved text are decided in one place, and a test can pin them without opening a store.

## Requirements

1. `validateMemoryArgs(args)` returns either a checked request or `{ error }`, never both. The error text is one of the approved texts named in Requirements 3 to 8, and no other text comes from this function. Its return shape copies the question validator's (Existing functionality 1).
2. The checks run in this fixed order: the store id (Requirement 3), the action (Requirement 4), the record content (Requirement 5), the update fields (Requirement 6), the search limit (Requirement 7), and the record number (Requirement 8). The first failing check decides the text, so a call with a malformed store id and the action `bogus` gets the store-id text. The source design says "The runner checks a request in the order the failure list below is written."
3. A `memory` value that is missing or not a string, or that fails `isMemoryStoreId`, returns `Invalid memory store id "<id>".`, where `<id>` is the value when it is a string and an empty string otherwise. Source requirement 27: "A call naming a store id that is not a lowercase UUID returns `Invalid memory store id "<id>".` and creates nothing."
4. An `action` other than `record`, `search`, `get`, `update`, or `remove` returns `action must be "record", "search", "get", "update", or "remove".`. That covers `list`, `open`, a missing value, and a value that is not a string. Source requirements 28 and 46, where `list` is not an action over MCP.
5. A `record` call whose content is missing, not a string, or blank returns `content must not be empty.`. An `update` call that gives a blank `content` returns the same text. Blank means `trim()` leaves an empty string. Source requirement 29: "A record or a content update whose content is blank returns `content must not be empty.`" The same text serves both actions because the feature uses one rule for content.
6. An `update` call with none of `title`, `content`, or `refs` given returns `update needs title, content, or refs.`. A `title` of `""` and a `refs` of `[]` each count as given. Source requirement 31. The rule for what counts as given is in Design decisions.
7. A `search` call whose `limit` is present must hold a number that is a whole number from 1 to 50. Any other value returns `limit must be a whole number from 1 to 50.`. That covers the string `"5"`, a fraction, zero, 51, `null`, and `NaN`. An absent `limit` is valid, and a `limit` on any other action is ignored. Source requirement 32.
8. A `get`, `update`, or `remove` call whose `id` is missing, not a number, or not a whole number of zero or more returns `id must be a whole number.`. A fraction, a negative number, `NaN`, and a string such as `"3"` all count, and zero is valid. Source requirement 62: "An MCP get, update, or remove call whose `id` is missing or not a whole number returns `id must be a whole number.`" Over MCP a string `id` is refused by the SDK before it gets here (Design decisions and Assumption 1).
9. A valid call returns a request that names its `memory` store id and its `action`, and carries only the fields that action uses, as Design decisions lists them. Absent optional fields are left out of the request.
10. Validation never touches the disk. It does not check whether the store exists, and it does not compute a path. A well-formed id with no store file gets a valid request, and the store-id check is the only place the id's shape matters.
11. A `search` call with no `query` is a valid request, and so is one whose query is only whitespace. The empty-query refusal belongs to `parseMemoryQuery` in `shared-orchestration-scoped-agent-memory-2-identifier-split-and-search-query.md`, which the search action in subplan 7 calls and wraps in the `Invalid memory search:` text. This function never produces that text.

## Design decisions

- The function is `validateMemoryArgs` and lives in `src/memory/validate.ts`. It takes the arguments as `Record<string, unknown>`, the same parameter type `validateQuestionArgs` takes (Assumption 3). The same file exports the request type, a union on `action` with one variant per action. The type is named `MemoryRequest`. The runner in subplan 6 and the search action in subplan 7 switch on `action` and never re-check fields.
- Request fields keep the MCP argument names: `memory` for the store id, `id` for the record number, and `title`, `content`, `refs`, `query`, and `limit` as they are. Each action carries these fields:
  - `record` carries `memory`, `action`, and `content`, plus `title` and `refs` when they are given.
  - `search` carries `memory` and `action`, plus `query` and `limit` when they are given.
  - `get` and `remove` carry `memory`, `action`, and `id`.
  - `update` carries `memory`, `action`, and `id`, plus only the `title`, `content`, or `refs` that are given.
  Absent optional fields are left out of the object rather than set to `undefined`. This function fills in no defaults. Subplan 6 supplies an empty title when a record has none, and subplan 7 supplies the default limit of 10.
- A field counts as given by its own JSON type. `title`, `content`, and `query` are given when they are strings, and `refs` is given when it is an array in which every element is a string. A value of another type counts as absent, so `record` with a non-string `content` gets the content text, and `update` with a non-string `title` and nothing else gets the update-fields text. `memory` and `action` fail their checks when missing or of the wrong type. `limit` is checked only when its key is present, so `null` fails it, and `id` fails its check whenever it is not a whole number. These rules apply to direct calls. The MCP schema refuses most wrong types first (next bullet).
- Type strictness is split between two layers. The MCP schema in `shared-orchestration-scoped-agent-memory-9-mcp-memory-tool.md` refuses a wrong JSON type for `memory`, `title`, `content`, `query`, `refs`, and `id` with the SDK's own text, and it passes `action` and `limit` through `lenient`, so this function can return the approved texts for them (Assumptions 1 and 2). Subplan 9 declares `id` as a plain number, so a fraction reaches this function and gets the id text. A string `id` gets the SDK text over MCP instead. That is the source design's split, and it stands as written here. This function still checks every type itself.
- Whole-number checks use `Number.isInteger`. That rejects `NaN`, fractions, and strings. The command parser passes `NaN` for a `--limit` that is not a number, so `NaN` must fail here. Zero is a valid record number because no record has id 0, so the runner reports `No memory 0 in store <uuid>.` for it, which is the correct text for a well-typed but absent record. There is no upper bound on `id`. A huge whole number such as `1e20` is valid and reaches the runner, which reports `No memory <n> in store <uuid>.`, because a bound would give the wrong text for a well-formed number.
- The check order is the order of Requirement 2, with the record number last, as the source's failure list has it.
- The MCP memory entry in subplan 9 calls this function through its definition's `validate` slot, which `shared-orchestration-scoped-agent-memory-8-mcp-tool-validation-and-dispatch.md` introduces. The command in `shared-orchestration-scoped-agent-memory-18-memory-command-core.md` passes its parsed arguments through the same function, and the parser in `shared-orchestration-scoped-agent-memory-17-quoted-words-and-command-parser.md` produces the argument shape the MCP tool does. Both entry points share one check.
- The store-id check is `isMemoryStoreId` from `shared-orchestration-scoped-agent-memory-1-memory-directory-and-state-registry.md`, and it runs only on string values.
- This subplan depends on subplan 1 (`shared-orchestration-scoped-agent-memory-1-memory-directory-and-state-registry.md`) and on nothing later. Its check-diff stays green at its own commit because nothing imports `validate.ts` until subplan 9.

## Preserved behavior

None found

## Assumptions

1. The MCP SDK validates a call's arguments against the tool's input schema before the handler runs, and it throws `Input validation error: Invalid arguments for tool` on a failed parse: `node_modules/@modelcontextprotocol/server/dist/mcp-oHn3ureC.mjs:1642` `throw new ProtocolError(ProtocolErrorCode.InvalidParams, \`Input validation error: Invalid arguments for tool ${toolName}: ${parseResult.error}\`);`.
2. The `lenient` helper lets a value of any JSON type through, because its union ends in `z.unknown()`: `src/mcp/tools.ts:16` `const lenient = <T extends z.ZodType>(branch: T) => z.union([branch, z.unknown()]);`. The question schema already uses it for the fields its validator judges, as in `src/mcp/tools.ts:25` `question: lenient(z.string()).optional()`.
3. The question validator returns the typed arguments or `{ error }`, which is the shape this function copies: `src/mcp/question-tool.ts:178` `export function validateQuestionArgs(args: Record<string, unknown>): QuestionArgs | { error: string } {`.
4. The MCP handler validates every call as a question today, so per-tool validation is new work in subplan 8: `src/mcp/handler.ts:22` `const validated = validateQuestionArgs(args as Record<string, unknown>);`.

## Existing functionality

1. The question validator as the model for a pure refusal: `src/mcp/question-tool.ts:178` `export function validateQuestionArgs(`.
2. The store-id check: `isMemoryStoreId` in `src/memory/directory.ts`, which `shared-orchestration-scoped-agent-memory-1-memory-directory-and-state-registry.md` adds.
3. The argument-wrapping convention: `src/mcp/tools.ts:16` `const lenient = <T extends z.ZodType>(branch: T) => z.union([branch, z.unknown()]);`.
4. The pure-parser rule: `ai/guidelines/architecture-principles.md:31` `## 4. Parse pure, execute effectful`.

## Implementation steps

Every step's build command is `$janissary/scripts/run.mjs check-diff`, and the subplan leaves the tree green at its own commit.

1. Add `src/memory/validate.ts` with `validateMemoryArgs` and the `MemoryRequest` union, following Requirements 1 to 11 and the Design decisions. Import `isMemoryStoreId` from `./directory.js` and no other memory module, so the file reads no path and opens no store. Keep each check in a small named function, one per check plus a helper for the given-values rule, and call them from `validateMemoryArgs` in the Requirement 2 order. One function holding six ordered checks and the per-action branches would exceed the `sonarjs/cognitive-complexity` warning limit of 15 (`eslint.config.mjs:98`). Define each approved text once as a named constant. Read the arguments as untyped values and narrow each one with `typeof`, `Array.isArray`, and `Number.isInteger` before comparing it, so the type-aware rules have nothing to flag and no `as` cast is needed. The module should come to about 110 lines, well under the 200-line `max-lines` limit (`eslint.config.mjs:62`).
2. Add `src/memory/validate.test.ts` (listed under Tests).
3. Run `$janissary/scripts/run.mjs check-diff`. Nothing calls the validator yet, so the rest of the tree is unchanged.

The file list is `src/memory/validate.ts`, `src/memory/validate.test.ts`, and `src/memory/directory.ts` from subplan 1, which must land first.

## UI design

None. The refusal texts are shown by the tool and the command in subplans 9 and 18.

## Tests

`src/memory/validate.test.ts`, pure, with no temporary directory. Every refusal case also checks that the result has only an `error` key (Requirement 1).

- A `memory` value that is missing, a number, or not a lowercase UUID returns `Invalid memory store id "".` for the missing and numeric cases and shows the string itself for `"ABC"` (Requirement 3).
- A malformed id together with action `bogus` returns the store-id text. An update with blank content and nothing else returns the content text, not the update-fields text (Requirement 2).
- Action `list`, action `open`, a missing action, and action `3` each return the action text (Requirement 4).
- A record with empty content, whitespace-only content, and no content each return the content text. An update with `content` of `"  "` returns the content text (Requirement 5).
- An update with only a title, one with only `refs: []`, and one with only `title: ""` are valid requests. An update with nothing given returns the update-fields text, and so does an update whose `title` is a number or whose `refs` holds a non-string (Requirement 6).
- A search with `limit` of 0, 51, 2.5, `"5"`, `null`, and `NaN` each returns the limit text. Limits 1 and 50 are valid, and so is an absent limit. A `limit` of `"x"` on a `record` call is ignored and the record is valid (Requirement 7).
- Get, update, and remove with an absent id, `-1`, `1.5`, `"3"`, and `NaN` each return the id text. Id 0 is valid, and so is `1e20` (Requirement 8).
- Each action's valid request carries exactly the fields Design decisions lists, with absent optional fields left out (Requirement 9).
- A search with no query is a valid request with no `query` key. A search with a whitespace-only query is valid and keeps that query (Requirement 11).
- A well-formed id with no store file gets a valid request. The tests need no temporary directory and create no file, which pins Requirement 10.

## Out of scope

- The check that a store exists, and the creation of one (subplans 3 and 6).
- The empty-query and syntax refusals of search, which are `parseMemoryQuery` in subplan 2 and the search action in subplan 7.
- The default search limit of 10, which subplan 7 applies.
- The JSON wrapping of results and the not-found text (subplans 6 and 7).
- The MCP schema and the SDK's wrong-type text (subplan 9).
- The command's usage text and its parsing (subplans 17 and 18).

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes.
2. Reading check: open `src/memory/validate.ts` and confirm that `validateMemoryArgs` runs the checks in the order store id, action, content, update fields, limit, record number, that its only memory-module import is `isMemoryStoreId` from `./directory.js`, and that it calls no store function and builds no path. A failure looks like an import of `openMemoryStore` or `memoryStorePath`, or a call to either inside the validator.
3. Concrete check: run `npx vitest run src/memory/validate.test.ts` and confirm the case for a malformed id with action `bogus` passes and asserts the store-id text, not the action text. The check needs no edit to the test. A failure, or an action-text result for that call, means the order is reversed.
