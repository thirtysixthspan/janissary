<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Close the technical-debt gap where the edit tool's advertised line schema accepts unsafe whole numbers that its runtime validator refuses

Existing Issue: editInputSchema in src/mcp/file-tools.ts uses z.number().int().min(1), which accepts integers beyond Number.MAX_SAFE_INTEGER, while validateEditArgs refuses them with Number.isSafeInteger, so the advertised contract and the runtime gate disagree on the same input. Severity: 3/10

Existing Risk: 3/10 - A caller that follows the advertised schema can send a very large 1-based line and get only a bare refusal, and the two copies of one rule will drift further as the tool contract grows.

Proposal Risk: 1/10 - Both layers then enforce one safe-integer predicate, so the schema and the validator accept and refuse exactly the same line values.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2324 "align the edit tool's advertised line schema with its runtime validator on unsafe whole numbers". In src/mcp/file-tools.ts, tighten editInputSchema's line check with Zod's safe-integer constraint (z.number().safe().min(1) on the pinned zod 4.6.7) so it matches the Number.isSafeInteger check in validateEditArgs, or define one shared predicate and use it in both places; keep the 1-based minimum and optional behavior unchanged. Add a case to src/mcp/file-tools.test.ts asserting that both editInputSchema.safeParse and validateEditArgs refuse a line beyond Number.MAX_SAFE_INTEGER, beside the existing zero, negative, fraction, numeric-string and non-number cases, so the parity is pinned. Leave the tool name constants, descriptions, path handling, and TOOLS registration untouched, and keep the sibling question and web tool contract tests passing.
