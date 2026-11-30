# Reconcile the batch refusal spec with the schema's input-validation errors

**Complexity: 1/10** — spec-only edit, no production code or tests; 11 requirements, 0 test scenarios (p=3.33)

## Goal

The MCP server spec and the agent-questions spec say a malformed batch is refused with `Invalid question batch.`, including a batch whose `questions` is not a list or whose top-level `kind` or `question` is wrong in type or value. The MCP schema the tool registers refuses those wrong-shape values first, with the SDK's `Input validation error:` tool error, so the batch text never appears on the local path. A client that matches on the batch text misses those refusals, and a reader of the spec expects one refusal for every bad batch. This plan corrects the spec sentences so they split the two layers the way the code does. No behavior changes.

## Requirements

1. The MCP server spec's batch refusal paragraph says a batch whose top-level `kind` or `question` holds a value the schema accepts is refused with `Invalid question batch.`.
2. The MCP server spec's batch refusal paragraph says a batch whose `questions` value is not a list is refused by the MCP layer's input-validation error and opens no panel.
3. The MCP server spec's batch refusal paragraph says a batch with a top-level `kind` outside the four values is refused by the MCP layer's input-validation error and opens no panel.
4. The MCP server spec's batch refusal paragraph says a batch with a top-level `question` that is not a string is refused by the MCP layer's input-validation error and opens no panel.
5. The MCP server spec says the relay path, which has no schema check, answers those three shapes with `Invalid question batch.`.
6. The MCP server spec's batch refusal paragraph names a list item that is not an object as a shape refused with `Invalid question batch.`, in place of the phrase "that is not a list of objects", which mixed the list-level and item-level cases.
7. The MCP server spec's schema paragraph lists a `questions` value that is not a list among the values the MCP layer refuses with its input-validation error.
8. The agent-questions spec's schema paragraph lists a `questions` value that is not a list among the values refused with the MCP layer's `Input validation error:` text.
9. The agent-questions spec's batch paragraph says a malformed batch that gives a top-level `kind` or `question` with a value the schema accepts is refused with `Invalid question batch.`.
10. The agent-questions spec's batch paragraph says the three wrong-shape values are refused by the MCP layer's input-validation error on a local call, and with `Invalid question batch.` on the relay path.
11. The `defaultOption` clauses in both specs, which name the `approve` and `pick` refusal, stay exactly as they are.

## Design decisions

- The spec changes to match the code, not the reverse. The schema in `src/mcp/tools.ts` is what the handler registers, and the input-validation refusal is the behavior the existing schema paragraph already describes (see Assumptions 1 and 2).
- The relay path keeps its shared-validator texts. The relay has no schema check, so it answers all wrong-shape batch values with `Invalid question batch.` (see Assumption 3). The spec states that difference rather than making the relay match the local path, because the task forbids behavior changes.
- The batch paragraph and the schema paragraph in the MCP spec keep their roles. The schema paragraph owns the layer split. The batch paragraph points to it instead of restating every case.
- No tests are added. The change is spec-only, and the behaviors it describes are already pinned (see Preserved behavior). The plan-template forbids tests of documentation.

## Preserved behavior

1. A batch call with a valid top-level `kind` and a valid `questions` list is refused with exactly `Invalid question batch.` and opens no panel. Negative assertion: the call is not refused by the MCP layer's input-validation error. Test: `refuses a batch that also gives a top-level $label with exactly Invalid question batch.` in `src/mcp/question-tool.test.ts`.
2. A batch call carrying `tab` and `questions` without `kind` or `question` still parses in the MCP layer. Negative assertion: the MCP layer does not reject it for lacking `kind` or `question`. Test: `accepts a batch call carrying tab and questions without kind or question` in `src/mcp/tools.test.ts`.
3. A call without a string `tab` is still refused by the MCP layer. Negative assertion: it does not parse and does not reach the shared validator. Test: `still requires a string tab and accepts a valid call` in `src/mcp/tools.test.ts`.
4. An `approve` or `pick` batch item carrying a `defaultOption` is refused with `Invalid question batch.`. Negative assertion: it is not accepted as a prefill. Test: `refuses a batch $label item carrying defaultOption with exactly Invalid question batch.` in `src/mcp/question-tool.test.ts`.

## Assumptions

1. `src/mcp/tools.ts:22` declares `questions: z.array(z.unknown()).optional()`, and `src/mcp/tools.ts:20` declares `kind: z.enum(['ask', 'approve', 'choose', 'pick']).optional()`, so the schema refuses a non-list `questions` and an unknown `kind` before the handler runs.
2. `node_modules/@modelcontextprotocol/server/dist/mcp-oHn3ureC.mjs` `validateToolInput` throws `Input validation error: Invalid arguments for tool ${toolName}`, and `tools/call` turns that error into an `isError` tool result through `createToolError`. A probe run at HEAD against the real handler returned that text for a non-list `questions` string, a non-list `questions` object, an unknown `kind` alongside `questions`, and a non-string top-level `question` alongside `questions`.
3. `src/remote/mcp-relay.ts:20` returns `validateQuestionArgs(args)` with no schema check. A probe at HEAD of the same four wrong-shape values returned `{"error":"Invalid question batch."}` from that function.
4. `src/mcp/question-tool.ts` `readBatch` refuses with `QUESTION_ERROR.invalidBatch` when `args.kind !== undefined || args.question !== undefined`, and when `!Array.isArray(args.questions)`. The probe run showed a schema-valid top-level `kind: 'ask'` with a valid `questions` list returns `Invalid question batch.` through the local handler, so the batch text is reached only for schema-accepted top-level values.
5. The probe also showed that a list whose items are not objects, such as `questions: ['x']`, and an empty list return `Invalid question batch.` on both paths, because the schema accepts any list item and `readBatchItem` and `validateBatchShape` refuse them.
6. `product/specs/mcp-server.md:33` already states that the MCP layer refuses a value outside the advertised shapes with its own input-validation error, and `product/specs/mcp-server.md:21` is the batch refusal paragraph that contradicts it for the three shapes named above.

## Existing functionality

1. `QUESTION_ERROR.invalidBatch` in `src/mcp/question-tool.ts` (`invalidBatch: 'Invalid question batch.'`) is the exact text the batch paragraphs quote, and the spec keeps quoting it unchanged.
2. The schema paragraph in `product/specs/mcp-server.md` (`The MCP layer validates each local call against the advertised schema before the handler runs`) already describes the layer split for single calls and names `Input validation error:` as the MCP-layer text, so the batch wording can point to it.
3. The precedent `product/plans/complete/mcp-spec-optional-kind-and-question.md` made the same kind of spec-only correction to the same schema paragraph and was checked with `check-diff`.

## Implementation steps

1. Edit `product/specs/mcp-server.md`, the batch refusal paragraph that begins `A batch that also gives a top-level kind or question`. Keep the list of batch-level causes that are about items, the blank or duplicate id, the blank header, the over-long header, and the `approve` or `pick` item carrying a `defaultOption`, as written. Replace the phrase "that is not a list of objects" with the item-level wording "holds an item that is not an object". State that a top-level `kind` or `question` triggers `Invalid question batch.` only when its value is one the schema accepts. State that a `questions` value that is not a list, a top-level `kind` outside the four values, or a top-level `question` that is not a string is refused first by the MCP layer's input-validation error, as the schema paragraph below describes, and that the relay path answers those three shapes with `Invalid question batch.`. Leave the sentence `A single call keeps every refusal text listed below.` as the last sentence.
2. In the same file, edit the schema paragraph that begins `The MCP layer validates each local call against the advertised schema`. In its list of values refused with an input-validation error, add a `questions` value that is not a list, so the example list reads `a non-string tab, a non-string question or defaultOption, a questions value that is not a list, an unknown kind, or a fractional max`.
3. Edit `product/specs/agent-questions.md`, the paragraph that begins `The MCP layer validates a local call against the advertised schema`. Add a `questions` value that is not a list to the list of values refused with the MCP layer's `Input validation error:` text.
4. In the same file, edit the paragraph that begins `The same tool accepts a questions list`. Replace the sentence `A malformed batch, including one that also gives a top-level kind or question, is refused with exactly Invalid question batch. and opens no panel.` with wording that keeps `Invalid question batch.` for a malformed batch, limits the top-level case to a `kind` or `question` whose value the schema accepts, and points to the validation paragraph above for the three wrong-shape values, with the relay exception. Leave the sentence about the `defaultOption` on `ask`, `approve`, and `pick` items unchanged.
5. Leave `src/`, every test file, `help/`, and both documentation trees unchanged.
6. Run `$janissary/scripts/run.mjs check-diff`. No code changed, so the run is expected to report no checks or to pass on the unchanged tree.

## UI design

None. The change alters no panel, focus behavior, key binding, or visible surface. It corrects two spec paragraphs that describe the MCP tool's refusal texts.

## Tests

No application behavior changes and no code is introduced, so no tests are written. The behaviors the corrected spec describes are pinned by the preserved-behavior tests above. The MCP handler's schema refusal for a non-list `questions` is not pinned by a test in `src/mcp/handler.test.ts`, because that file mocks the SDK; the plan does not add one, since the task forbids inventing tests for a documentation-only change.

## Out of scope

- Changing the schema in `src/mcp/tools.ts`, the validator in `src/mcp/question-tool.ts`, or the relay in `src/remote/mcp-relay.ts`. The relay's batch text for schema-shaped values is a real difference from the local path, and this plan only states it.
- Changing any refusal text.
- Editing the `defaultOption` clauses that the recent refusal entry changed.
- Editing the command-line `question batch` usage text, which the spec describes separately and which stays as written.
- Editing `documentation/user-documentation/` or `documentation/developer-documentation/`, or `help/`.
- Touching the other entries in `product/backlog/pull-request.md`.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`. It should pass or report no checks, because only specs and the plan change.
2. Read `product/specs/mcp-server.md` at the batch refusal paragraph and the schema paragraph. A reader should find that a non-list `questions`, an unknown top-level `kind`, and a non-string top-level `question` are named as input-validation refusals on a local call, that the relay path answers those three with `Invalid question batch.`, and that a top-level `kind` or `question` with a valid value still yields `Invalid question batch.`. The change was not made correctly if the paragraph still says any top-level `kind` or `question` yields the batch text on every path.
3. Read `product/specs/agent-questions.md` at the validation paragraph and the batch paragraph. A reader should find the same split, and the sentence about `approve` and `pick` items carrying `defaultOption` should read exactly as it did before this change.
4. Run `git diff --stat` and confirm only `product/specs/mcp-server.md` and `product/specs/agent-questions.md` change, plus the plan files and the pull-request backlog.
