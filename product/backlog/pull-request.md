<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Close the contract-test gap for the advertised MCP questions batch schema

Existing Issue: `src/mcp/tools.test.ts`, the suite that pins the advertised `question` schema, was not changed when `questionInputSchema` gained `questions` and made `kind` and `question` optional, so the new advertised field and that optionality have no assertion. Severity: 3/10

Existing Risk: 3/10 - A later cleanup could drop `questions` from the advertised schema or restore `kind` and `question` as required, hiding batch calls from MCP clients while every existing test stays green.

Proposal Risk: 1/10 - Adding assertions to the existing contract-test file changes no production behavior, and the enum, required-`tab`, description, and four worked-example assertions remain intact.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "add contract tests for the advertised MCP questions batch schema". In `src/mcp/tools.test.ts`, extend the schema property type used by `advertised()` with a `questions` member, then assert that `z.toJSONSchema(questionInputSchema)` advertises `questions` with a type and description, that `questionInputSchema.parse` accepts a call carrying `tab` plus a `questions` array with no `kind` or `question`, and that a call with none of `kind`, `question`, or `questions` still parses at the schema layer and is then refused by `validateQuestionArgs` with `kind must be "ask", "approve", "choose", or "pick".`. Mirror the existing assertion style in that file and keep all current assertions, including the four worked examples and the required-`tab` check. No source change is made; verify with the file's existing vitest suite and confirm the new assertions fail if `questions` is removed from the schema or `kind`/`question` are made required again.
