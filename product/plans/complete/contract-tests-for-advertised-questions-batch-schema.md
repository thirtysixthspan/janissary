# Add contract tests for the advertised MCP questions batch schema

**Complexity: 2/10** — test-only: 0 production lines or files edited, but 6 behavioral requirements and 4 test scenarios (p=3.54).

## Goal

The local MCP `question` tool advertises `questions` for batch calls and makes `kind` and `question` optional, but `src/mcp/tools.test.ts` — the suite that pins the advertised schema — was never extended for those changes. Its assertions still describe single-question calls only, so a later cleanup could drop `questions` from the advertised schema or restore `kind` and `question` as required while every existing test stays green. This change closes that contract-test gap: it pins the advertised `questions` property, a batch call parsed without `kind` or `question`, and the schema-valid but semantically refused tab-only call. No production behavior changes.

## Requirements

1. The work item asks to "assert that `z.toJSONSchema(questionInputSchema)` advertises `questions`": the advertised JSON Schema read by `advertised()` must expose a `questions` property.
2. The work item asks that `questions` be advertised "with a type and description": the advertised `questions` property must carry a concrete JSON Schema type.
3. The advertised `questions` property must carry a description of its batch use.
4. The work item asks to assert that "`questionInputSchema.parse` accepts a call carrying `tab` plus a `questions` array with no `kind` or `question`": such a call must parse without throwing and yield the supplied `tab` and `questions`.
5. The work item asks to assert that "a call with none of `kind`, `question`, or `questions` still parses at the schema layer": a call carrying only `tab` must parse without throwing.
6. The work item says that call "is then refused by `validateQuestionArgs` with `kind must be \"ask\", \"approve\", \"choose\", or \"pick\".`": passing the parsed tab-only call to `validateQuestionArgs` must return exactly that error.

## Design decisions

- Edit only `src/mcp/tools.test.ts`; the behavior named by the work item is already implemented in code and described in specs (Assumptions 1, 2, 5), so no production module, spec, help page, or PR description changes.
- Extend the existing test-side `QuestionSchema` type and keep using `advertised()` rather than introducing a new schema reader; mirror the `property.type ?? property.anyOf` + `description` convention already used for the four optional fields.
- Pin the advertised type as the concrete `array` that zod emits for `z.array(z.unknown()).optional()` (Assumption 3), instead of a weaker generic truthiness check.
- Pin the batch and tab-only shapes through `questionInputSchema.parse` — the same mechanism the four worked examples use — then pass the parsed tab-only result to `validateQuestionArgs` so the refusal is asserted at the layer that actually produces it.
- Import only `validateQuestionArgs` alongside the existing `./tools.js` import; add no new helpers, fixtures, or test files.

## Preserved behavior

1. The four worked example calls remain advertised and parseable; the suite must not drop or rewrite any of the four `EXAMPLES` strings; `src/mcp/tools.test.ts` test "accepts a documented example through the advertised schema" pins it.
2. `kind` remains advertised as the four-value enum; the enum assertion must not be replaced by a weaker truthiness check; `src/mcp/tools.test.ts` test "advertises an enum of the four question kinds" pins it.
3. `tab` remains required at the schema layer; the `safeParse` refusal of a call without `tab` must not be removed; `src/mcp/tools.test.ts` test "still requires a string tab and accepts a valid call" pins it.
4. The cancellation result remains stated in the tool description; that assertion must not be deleted; `src/mcp/tools.test.ts` test "states the cancellation result in the tool description" pins it.

## Assumptions

1. `src/mcp/tools.ts:22` `questions: z.array(z.unknown()).optional().describe(` and `src/mcp/tools.ts:20-21` `kind: z.enum([...]).optional()` / `question: z.string().optional()` — the schema behavior the new tests pin already exists in production code.
2. `src/mcp/question-tool.ts:148` `if (kind !== 'ask' && kind !== 'approve' && kind !== 'choose' && kind !== 'pick')` and `src/mcp/question-tool.ts:10` `invalidKind: 'kind must be "ask", "approve", "choose", or "pick".',` produce the exact refusal text named by the work item.
3. A prototype against the installed zod 4.6.7 (`package.json` `"zod": "4.6.7"`) shows `z.toJSONSchema` emits `type: 'array'` and `description` for the `questions` property; `src/mcp/tools.test.ts:53` `property.type ?? property.anyOf` is the file's existing type-assertion convention.
4. `src/mcp/tools.test.ts:17` `const advertised = (): QuestionSchema => z.toJSONSchema(questionInputSchema) as QuestionSchema;` is the established schema reader, and `src/mcp/tools.test.ts:14` `Record<'tab' | 'kind' | 'question' | 'options' | ...>` is the property record to extend.
5. `product/specs/mcp-server.md:19` and `product/specs/agent-questions.md:37` already describe the batch call in user-visible terms, so this test-only change needs no spec or help edit.

## Existing functionality

1. `src/mcp/tools.test.ts:17` `advertised()` — reads the advertised JSON Schema through `z.toJSONSchema`.
2. `src/mcp/tools.test.ts:14` `QuestionSchema` — the test-side property record to extend with `questions`.
3. `src/mcp/tools.test.ts:48` `it.each(['options', 'defaultOption', 'defaultOptions', 'max'] as const)` — the per-field type-and-description assertion pattern to mirror.
4. `src/mcp/tools.test.ts:72` `it.each(EXAMPLES)` with `questionInputSchema.parse` — the parse-through-schema assertion pattern to mirror.
5. `src/mcp/question-tool.ts:176` `validateQuestionArgs` — the validator that produces the named refusal for a schema-valid tab-only call.
6. `src/mcp/question-tool.test.ts:6` `expect(validateQuestionArgs(...)).toEqual({ error: QUESTION_ERROR.invalidKind })` — the exact error-object assertion style to mirror.

## Implementation steps

1. **Test-side type.** In `src/mcp/tools.test.ts`, add `questions` to the `QuestionSchema` `properties` record; leave `SchemaProperty` able to describe the new member. Do not change any production module. Build command: `$janissary/scripts/run.mjs check-diff`.
2. **New contract assertions.** In the same file, import `validateQuestionArgs` from `./question-tool.js` beside the existing `./tools.js` import and add the cases listed under `Tests`: the advertised `questions` type and description; `questionInputSchema.parse` of a `tab` plus `questions` batch call with no `kind` or `question`; `questionInputSchema.parse` of a `tab`-only call; and `validateQuestionArgs` refusing that parsed call with the exact named text. Preserve every existing test and example verbatim. Build command: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. No panel, terminal, key binding, or visual surface changes; this change adds assertions only.
2. No text is added to the tool description or to any help page — the advertised `questions` description already lives in `src/mcp/tools.ts`.

## Tests

- `src/mcp/tools.test.ts`, advertised `questions` property (requirements 1 to 3): extend the `QuestionSchema` record with `questions`, then assert `advertised().properties.questions` has a truthy `description` and a concrete type (`type` or `anyOf`), following the existing per-field style.
- `src/mcp/tools.test.ts`, batch parse (requirement 4): assert `questionInputSchema.parse({ tab, questions: [...] })` with no `kind` or `question` returns the supplied `tab` and `questions` without throwing.
- `src/mcp/tools.test.ts`, tab-only refusal (requirements 5 and 6): assert `questionInputSchema.parse({ tab })` yields `{ tab }`, then assert `validateQuestionArgs` of that result equals `{ error: 'kind must be "ask", "approve", "choose", or "pick".' }`.
- No new test file is created and no production code is added; the four worked-example, enum, and required-`tab` assertions stay untouched.

## Out of scope

- Editing `src/mcp/tools.ts`, `src/mcp/question-tool.ts`, or any other production module.
- Changing the tool description, `help/question.md`, `help/commands.md`, `help/keys.md`, any spec under `product/specs/`, or anything under `documentation/` — the batch behavior is already implemented and documented.
- Editing the PR title or description.
- Adding batch-validation coverage beyond the assertions named by the work item.

## Verification

`$janissary/scripts/run.mjs check-diff` runs lint, incremental typecheck, and diff-scoped server tests; it must be green. The manual check is a read of `src/mcp/tools.test.ts`: confirm every original assertion is still present — the four `EXAMPLES`, the `kind` enum, the required-`tab` `safeParse` refusal, the four field type/description cases, the option shapes, and the cancellation text — and that the new cases read `advertised().properties.questions`, parse a `tab` plus `questions` call and a `tab`-only call, and assert the exact `invalidKind` text. Because the work item asks for assertions that fail on regression, temporarily remove `questions` from `questionInputSchema` in `src/mcp/tools.ts` (or make `kind`/`question` required), run `npx vitest run --project server src/mcp/tools.test.ts`, confirm the new assertions fail, then restore the file so `git status` shows only `src/mcp/tools.test.ts` changed among the implementation files.
