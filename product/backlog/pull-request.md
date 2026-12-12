<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request






* Share the fence module's leading-space counting behind one helper instead of three copies.

Existing Issue: The mask module counts leading spaces in three separate loops, two pre-existing in its fence-open and fence-close helpers and a third added for the unclosed-fence offset, so the indent rule for a fence lives in three places. Severity: 2/10

Existing Risk: 3/10 - A future change to fence indent handling that updates only one or two of the copies would make the unclosed-fence column disagree with the fence the masking walk actually opened, misdirecting the author to the wrong character on an indented fence.

Proposal Risk: 1/10 - The counting behaviour is unchanged for the indented fences the existing tests pin, so the only risk is a mechanical extraction error that those offset and masking tests would catch.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2524 "share the fence module's leading-space counting behind one helper". In agent-lint/src/markdown/mask-code.ts, extract the leading-space loop into one helper used by fenceRun, isClosingFence, and the walk that computes the unclosed-fence offset, or have fenceRun return its indent count for the walk to reuse, so exactly one loop in that module counts indent spaces. Preserve every current outcome: fences indented by at most three spaces still open and close in maskCode, a tab-trailed closing fence still closes, and unclosedFenceOffset still returns the first fence character's offset for backtick and tilde fences indented zero and three spaces. Verify with the existing agent-lint/src/markdown/mask-code.test.ts unclosed-offset and tab-closing cases and the agent-lint/src/rules/unclosed-code-fence.test.ts indented fixture case, plus the package lint, typecheck, and test scripts and the root diff check, leaving all expectations unchanged.
