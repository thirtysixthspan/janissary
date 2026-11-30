# Return the exact batch refusal for malformed MCP batch calls

**Complexity: 4/10** — ~7 added production lines in one file, 8 requirements, 18 test scenarios, 2 new units (p=4.99)

## Goal

A malformed batch sent through the MCP `question` tool should be refused with exactly `Invalid question batch.` and open no panel, as Requirement 14 of the completed batch plan requires. Today the advertised zod schema in `src/mcp/tools.ts` rejects some malformed batch-shaped calls before the handler runs, so the agent receives the SDK's `Input validation error:` text instead. An agent that sees that text may read it as a transport failure and retry the same call. This plan relaxes the advertised schema for the three top-level fields that carry the batch decision, `kind`, `question`, and `questions`, so those calls reach the shared validator in `src/mcp/question-tool.ts` and receive the validator's own exact text.

## Requirements

1. A call that passes `questions` and also gives a top-level `kind` of any value, including the string `batch` or a non-string, is refused with exactly `Invalid question batch.` and opens no panel. Source: Requirement 14 of `product/plans/complete/let-one-question-call-ask-several-questions-at-once.md`, "a malformed batch sent through the MCP tool, including one that gives both `questions` and a top-level `kind` or `question`, is refused with exactly `Invalid question batch.` and opens no panel."
2. A call that passes `questions` and also gives a top-level `question` of any value, including a non-string, is refused with exactly `Invalid question batch.` and opens no panel. Source: the same Requirement 14 sentence.
3. A call whose `questions` value is not a list, such as a string or `null`, is refused with exactly `Invalid question batch.` and opens no panel. Source: Requirement 14, "malformed batch"; and the backlog entry "questions given as a string".
4. The refusals in requirements 1 to 3 come from the shared validator and reach the MCP client as a tool error result (`isError` true) with the exact text. No SDK `Input validation error:` text appears for them, and the executor is never called. Source: the backlog entry "the agent receives the SDK's input validation error instead of the exact `Invalid question batch.` text".
5. A single call whose `kind` is absent, is not a string, or is outside `ask`, `approve`, `choose`, and `pick` is refused with exactly `kind must be "ask", "approve", "choose", or "pick".` and opens no panel. Source: `product/plans/complete/let-one-question-call-ask-several-questions-at-once.md` line describing the single call missing `kind`, which "reaches `validateQuestionArgs` and receives `kind must be "ask", "approve", "choose", or "pick".`".
6. A single call whose `question` is not a string is refused by the shared validator with that kind's existing text: `question must not be empty.` for `ask` and `approve`, `Invalid choice question.` for `choose`, and `Invalid pick question.` for `pick`. It is never refused by the SDK for the type of `question`. Source: the same plan line, which makes a missing `question` reach `question must not be empty.` rather than an SDK error.
7. The advertised JSON schema still names the four-value enum for `kind` and the array type for `questions`, each as the first branch of an `anyOf`, so the advertised contract keeps its documented shapes. Source: the existing contract assertions in `src/mcp/tools.test.ts`, re-pinned to the branch.
8. A non-string `tab` is still refused by the MCP layer with the SDK's `Input validation error:` text and opens no panel. Source: the completed plan's `tab` contract, which stays a string.
9. A valid batch still reaches the executor with its validated flat items and returns the executor's text as a non-error result. Source: the completed plan's batch behavior, unchanged by this fix.

## Design decisions

- The advertised schema is relaxed, not the validator. The user decided this explicitly: `kind`, `question`, and `questions` accept any value at the schema layer, and the shared validator in `src/mcp/question-tool.ts` owns every refusal. This keeps one owner for each refusal text, as the batch plan requires.
- Each of the three fields is a zod union of its existing branch and an unknown branch, through one module-local helper in `src/mcp/tools.ts`. The branch keeps the four-value enum, the string type, and the array type in the advertised JSON schema as the first `anyOf` branch, so agents still see the documented shapes. The unknown branch lets any other value through to the handler. The parsed output for a value the first branch accepts is unchanged, so valid calls parse exactly as before.
- A single call with a non-string `question` now returns the validator's empty-question text (or the `choose` and `pick` texts) instead of the SDK's input-validation error. The validator already treats a non-string question as empty, so no new text is introduced. This is a deliberate change for the single path, recorded here because the completed plan did not name it.
- `tab`, `options`, `defaultOption`, `defaultOptions`, and `max` keep their existing zod types. Their refusals are unchanged, and the relaxation stays limited to the three fields the decision names.
- No new refusal text is added. The text used for every malformed batch is the existing `QUESTION_ERROR.invalidBatch`.

## Preserved behavior

1. A refused single call keeps its exact validator text and never returns the batch refusal. Negative assertion: a single call with an unknown kind must not return `Invalid question batch.`. Existing test to keep passing: `src/mcp/question-tool.test.ts` "rejects an unknown kind with the exact error text".
2. A non-string `tab` is still refused by the schema before the handler runs. Negative assertion: a non-string `tab` must not reach the validator or the executor. Existing test to keep passing: `src/mcp/tools.test.ts` "still requires a string tab and accepts a valid call".
3. A valid batch is still accepted and carries its items as a flat list. Negative assertion: a valid batch must not return an error. Existing test to keep passing: `src/mcp/question-tool.test.ts` "accepts a valid questions batch and carries an ask defaultOption as its prefill".
4. The advertised `max` stays a positive whole number. Negative assertion: the advertised `max` must not allow a fractional or zero value. Existing test to keep passing: `src/mcp/tools.test.ts` "advertises both option shapes and a positive whole-number cap".

## Assumptions

1. `src/mcp/handler.ts:22` `const validated = validateQuestionArgs(args as Record<string, unknown>);` receives the arguments the SDK passes to the tool callback, which are the schema's parsed output.
2. `node_modules/@modelcontextprotocol/server/dist/mcp-oHn3ureC.mjs:1643` `return parseResult.data;` returns the schema's parsed output to the tool callback, and `node_modules/@modelcontextprotocol/server/dist/mcp-oHn3ureC.mjs:1642` `Input validation error:` is the only refusal the schema path emits, so relaxing the schema removes that refusal for the relaxed fields.
3. `src/mcp/question-tool.ts:16` `invalidBatch: 'Invalid question batch.',` is already the exact batch refusal text.
4. `src/mcp/question-tool.ts:135` `if (args.kind !== undefined || args.question !== undefined) return refusal;` already refuses a batch that gives a top-level `kind` or `question`, whatever its value, so the validator needs no new branch for requirements 1 and 2.
5. `src/mcp/question-tool.ts:178` `if (args.questions !== undefined) return readBatch(args);` already routes any `questions` value, including `null` and a string, to the batch reader, which refuses a non-list.
6. `src/mcp/question-tool.ts:147` `function readSingle(` already refuses a kind outside the four values with `QUESTION_ERROR.invalidKind`, and already treats a non-string question as empty with `QUESTION_ERROR.emptyQuestion`.

## Existing functionality

1. `src/mcp/question-tool.ts:177` `export function validateQuestionArgs(` is the shared validator that owns every refusal text for the MCP tool.
2. `src/mcp/tools.ts:29` `options: z.union([z.array(z.string()), z.array(choiceOptionSchema)])` is the existing precedent in the same schema for a union whose advertised JSON schema is an `anyOf`.
3. `src/mcp/handler.ts:22` the tool callback maps a validator error to a tool error result with `toolResult(validated.error, true)`, so no new result path is needed.
4. `src/mcp/handler.ts` `createHandler` returns an `McpHttpHandler` whose `fetch` serves one JSON-RPC request, which the new real-schema test drives without mocking the SDK.
5. `src/mcp/question-tool.test.ts` already holds the exact-text batch refusal cases the validator must keep passing, including the `it.each` over malformed batches and the top-level `kind` and `question` cases.

## Implementation steps

1. In `src/mcp/tools.ts`, add a module-local helper that wraps a zod schema in a union with an unknown branch, and apply it to `kind`, `question`, and `questions`, keeping each field's description and `.optional()`. Leave `tab`, `options`, `defaultOption`, `defaultOptions`, `max`, and the tool description unchanged. Run `$janissary/scripts/run.mjs check-diff`.
2. In `src/mcp/tools.test.ts`, re-pin the two contract assertions that read the advertised `kind` enum and the `questions` array type to their first `anyOf` branch, keeping their descriptions. Add cases where a malformed batch and a non-string single `kind` or `question` parse unchanged and reach the validator's exact text. Run `$janissary/scripts/run.mjs check-diff`.
3. In `src/mcp/handler.test.ts`, the mocked-SDK tests stay in that file. Re-pin the non-string-field case so `tab` still throws, and `kind` and `question` pass through the schema unchanged. Run `$janissary/scripts/run.mjs check-diff`.
4. Create `src/mcp/handler-schema.test.ts`, which does not mock the SDK. It drives `createHandler(...).fetch` with a JSON-RPC `tools/call` request and reads the SSE `data:` line, asserting the exact text, the `isError` flag, and that the executor is not called for each malformed batch, a valid batch reaching the executor, and a single unknown kind. Run `$janissary/scripts/run.mjs check-diff`.
5. In `src/mcp/question-tool.test.ts`, extend the malformed-batch `it.each` tables with a string `questions`, a `null` `questions`, a non-string top-level `kind`, a top-level `kind` of `batch`, and a non-string top-level `question`, and add a single-call non-string `question` case. Run `$janissary/scripts/run.mjs check-diff`.
6. Update `product/specs/mcp-server.md` and `product/specs/agent-questions.md` so the batch refusal paragraph, the single-call refusal list, and the schema paragraph describe that `kind`, `question`, and `questions` reach the shared validator whatever their type. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

None. The change alters only what the MCP layer accepts before the shared validator runs. A refused call opens no panel, and a valid call opens the panel exactly as before.

## Tests

- Requirements 1 to 4: `src/mcp/handler-schema.test.ts`, one case each for a top-level `kind` of `batch`, a non-string top-level `kind`, a non-string top-level `question`, and a string `questions`, asserting the exact `Invalid question batch.` text with `isError` true and no executor call. Also `src/mcp/question-tool.test.ts` for the validator-level cases of the same shapes, plus a `null` `questions`.
- Requirement 5: `src/mcp/handler-schema.test.ts` for a single call with a `batch` kind and no `questions`, asserting the exact unknown-kind text. Also `src/mcp/tools.test.ts` for a single call with a non-string `kind`.
- Requirement 6: `src/mcp/tools.test.ts` for a single `ask` with a non-string `question`, asserting `question must not be empty.`, and `src/mcp/question-tool.test.ts` for the validator-level single case.
- Requirement 7: `src/mcp/tools.test.ts`, the re-pinned `kind` enum and `questions` array assertions on the first `anyOf` branch.
- Requirement 8: `src/mcp/handler.test.ts`, the non-string `tab` case, which still throws.
- Requirement 9: `src/mcp/handler-schema.test.ts`, the valid batch forwarded to the executor.

## Out of scope

- The top-level `options`, `defaultOption`, `defaultOptions`, and `max` fields keep their zod types. A batch that also gives a malformed one of those still receives the SDK's input-validation text. The batch decision names only `kind`, `question`, and `questions`, and widening the rest would change the advertised shapes the existing contract tests pin.
- `src/mcp/executor.ts`, `src/mcp/handler.ts`, and `src/remote/mcp-relay.ts` are unchanged. The relay path already reaches the validator without a schema check.
- No help page changes. `help/question.md` already lists `Invalid question batch.` as the refusal text, and no command, flag, or key binding changes.
- No edits under `documentation/`.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm it passes.

Then, with Janissary running, read the MCP port and bearer token from `.janissary/mcp.json` in the project, and send a batch-shaped mistake to the endpoint `http://127.0.0.1:<port>/mcp`. Use a `POST` with `Authorization: Bearer <token>`, `Content-Type: application/json`, `Accept: application/json, text/event-stream`, and `MCP-Protocol-Version: 2025-11-25`, and a JSON-RPC body calling tool `question` with `"tab"` set to a real open tab, `"kind":"batch"`, and a one-item `questions` array. The response's `data:` line must carry `"text":"Invalid question batch."` with `"isError":true`, and no panel may open on that tab. Before this change the same call returned `Input validation error:`. A failure looks like that text or a panel opening for the call.
