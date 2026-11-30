<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Close the documentation debt by documenting the MCP questions batch in the in-app help and correcting the spec's stale required-field claim

Existing Issue: The commit adds a `questions` batch form, an `Invalid question batch.` refusal, and optional `kind`/`question` to the advertised MCP contract, but `help/question.md`'s **MCP tool** section still lists only the four single-kind examples and a refusal list without the batch error, while `product/specs/mcp-server.md` still states the MCP layer validates `question` as a string and `kind` as the four-value enum for each call. Severity: 4/10

Existing Risk: 4/10 - A harness author following in-app help never discovers batch calls and cannot find the exact `Invalid question batch.` text when debugging, and the spec's contract claim now contradicts the schema actually advertised by `tools/list`.

Proposal Risk: 1/10 - The work is documentation-only; leaving the four existing worked examples, every existing exact refusal text, and all documented single-call behavior untouched keeps the current contract intact.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "document the MCP questions batch in the in-app help and correct the spec's stale required-field claim". In `help/question.md`'s **MCP tool** section, add a short paragraph teaching the `questions` list form: flat items carrying `id`, `header`, `kind`, `question`, and the per-kind fields, supplied instead of `kind` and `question`, with a compact id-keyed JSON object as the text result. Add one worked batch JSON example beside the four existing single-kind examples, and add `Invalid question batch.` to the exact-refusal list. In `product/specs/mcp-server.md`, revise the paragraph that describes what the MCP layer validates so it says `kind` and `question` are optional when `questions` is supplied and that `questions` is a list of flat items, without changing the four single-kind refusal texts or the existing schema-shape sentences for the other fields. Verify by reading both files against `src/mcp/tools.ts` and `src/mcp/question-tool.ts` and checking that the batch behavior shown is the one pinned by `src/mcp/question-tool.test.ts` and `src/mcp/executor.test.ts`; no behavior change is made, so those tests must keep passing untouched.


* Close the contract-test gap for the advertised MCP questions batch schema

Existing Issue: `src/mcp/tools.test.ts`, the suite that pins the advertised `question` schema, was not changed when `questionInputSchema` gained `questions` and made `kind` and `question` optional, so the new advertised field and that optionality have no assertion. Severity: 3/10

Existing Risk: 3/10 - A later cleanup could drop `questions` from the advertised schema or restore `kind` and `question` as required, hiding batch calls from MCP clients while every existing test stays green.

Proposal Risk: 1/10 - Adding assertions to the existing contract-test file changes no production behavior, and the enum, required-`tab`, description, and four worked-example assertions remain intact.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "add contract tests for the advertised MCP questions batch schema". In `src/mcp/tools.test.ts`, extend the schema property type used by `advertised()` with a `questions` member, then assert that `z.toJSONSchema(questionInputSchema)` advertises `questions` with a type and description, that `questionInputSchema.parse` accepts a call carrying `tab` plus a `questions` array with no `kind` or `question`, and that a call with none of `kind`, `question`, or `questions` still parses at the schema layer and is then refused by `validateQuestionArgs` with `kind must be "ask", "approve", "choose", or "pick".`. Mirror the existing assertion style in that file and keep all current assertions, including the four worked examples and the required-`tab` check. No source change is made; verify with the file's existing vitest suite and confirm the new assertions fail if `questions` is removed from the schema or `kind`/`question` are made required again.
