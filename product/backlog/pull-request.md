<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request






* Correct the completed plan's stale fence and counted-lines assumptions to match the shipped code.

Existing Issue: The completed plan's assumptions still say a closing fence allows only trailing spaces and that the link module has 193 counted lines today, while the shipped code allows trailing spaces or tabs and the module now has 198 counted lines. Severity: 3/10

Existing Risk: 3/10 - A maintainer trusting the spaces-only assumption could restore spaces-only closers and unmask missing text after tab-closed fences, and trusting the old count could push the link module past its 200-line limit without noticing how little headroom remains.

Proposal Risk: 1/10 - The change is wording only in a completed plan, and the shipped tab-closing and counted-limit behaviour stays pinned by the existing fence and link tests, so no runtime behaviour moves.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2524 "correct the completed plan's stale fence and counted-lines assumptions". In product/plans/complete/5-new-agent-lint-rules.md, rewrite the closing-fence assumption to state that isClosingFence in agent-lint/src/markdown/mask-code.ts allows trailing spaces or tabs and rejects any other trailing character, and rewrite the file-size assumption to state the counted non-blank non-comment line count of agent-lint/src/markdown/link-destinations.ts after the position helper moved out and the label field was added, which is under the 200-line limit at this head. Keep any retained anchor to those helpers by path and function name only, with no line number that would rot. Change no code, spec, or README wording, because requirement 18, the spec, and the README already state spaces or tabs correctly; verify the counted lines by counting non-blank non-comment lines in that module, confirm the existing mask-code tab-closing and link-destination tests still describe the shipped behaviour, and run the root diff check for this documentation-only change.


* Share the fence module's leading-space counting behind one helper instead of three copies.

Existing Issue: The mask module counts leading spaces in three separate loops, two pre-existing in its fence-open and fence-close helpers and a third added for the unclosed-fence offset, so the indent rule for a fence lives in three places. Severity: 2/10

Existing Risk: 3/10 - A future change to fence indent handling that updates only one or two of the copies would make the unclosed-fence column disagree with the fence the masking walk actually opened, misdirecting the author to the wrong character on an indented fence.

Proposal Risk: 1/10 - The counting behaviour is unchanged for the indented fences the existing tests pin, so the only risk is a mechanical extraction error that those offset and masking tests would catch.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2524 "share the fence module's leading-space counting behind one helper". In agent-lint/src/markdown/mask-code.ts, extract the leading-space loop into one helper used by fenceRun, isClosingFence, and the walk that computes the unclosed-fence offset, or have fenceRun return its indent count for the walk to reuse, so exactly one loop in that module counts indent spaces. Preserve every current outcome: fences indented by at most three spaces still open and close in maskCode, a tab-trailed closing fence still closes, and unclosedFenceOffset still returns the first fence character's offset for backtick and tilde fences indented zero and three spaces. Verify with the existing agent-lint/src/markdown/mask-code.test.ts unclosed-offset and tab-closing cases and the agent-lint/src/rules/unclosed-code-fence.test.ts indented fixture case, plus the package lint, typecheck, and test scripts and the root diff check, leaving all expectations unchanged.
