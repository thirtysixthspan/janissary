# Correct the bare-terminator export example to expect the query refusal

**Complexity: 1/10** — docs-only: 0 production lines or files edited, 4 acceptance requirements and 0 test scenarios (p=2.713)

## Goal

The pull request description's "A query beginning with two hyphens is read literally after a bare `--`" transcript pairs the command `memory export 3f2a9c1e-7b4d-4e8a-9f10-2c5d6e7f8a9b -- "--no-verify note"` with an expected answer of `[]`. Reproduced at c86d1632, that command answers `Invalid memory search: dangling operator. Example: "exact phrase" OR prefix* AND NOT term`: the bare `--` correctly delivers the two leading hyphens to the query parser, where an operandless leading minus reads as `NOT` and is refused. The How to verify step 3 only requires the hyphens to reach the parser as the query rather than be read as an option, and that part already passes. This change corrects that one expected line so the published example matches what the application returns. It is a pull request description correction: no application behavior changes.

## Requirements

1. The expected output line in the bare-terminator transcript must be `Invalid memory search: dangling operator. Example: "exact phrase" OR prefix* AND NOT term`, from the Proposal: "Change only that example's expected line to the refusal text".
2. The transcript's command line `memory export 3f2a9c1e-7b4d-4e8a-9f10-2c5d6e7f8a9b -- "--no-verify note"` must stay byte-for-byte unchanged, from the Proposal: "leaving the command, How to verify step 3, and every other transcript byte-for-byte unchanged".
3. The refusal text must be the exact string `runMemoryAction` returns for the query parsed from that command, from the Proposal: "A regression check should assert the example's expected output equals the text `runMemoryAction` returns for that parsed query."
4. Every other paragraph of the description, the PR title, and every repository file other than the plan and the resolved backlog entry must stay byte-for-byte unchanged, from the work task's rule to correct only the named paragraph and leave everything else exactly as the author wrote it.

## Design decisions

- Change the expected line rather than the command or the implementation: the parser behavior and the refusal are already correct and pinned by code and tests, so the example is the inconsistent side.
- Keep How to verify step 3 exactly as written: it asserts the literal tail is read as the query, which is true even though the query is then refused.
- Treat this as a documentation-only correction: no automated test is added, because `src/memory/command.test.ts:86` pins the parse and `src/memory/query.test.ts:85` pins the leading-minus refusal, with the refusal text built in `src/memory/search.ts:15`.
- Apply the description only after the plan and backlog commit is pushed, using `gh pr edit --body-file`, as the work task requires.
- Remove the resolved entry from `product/backlog/pull-request.md` and restore the exact empty master skeleton, and move the plan from `draft/` through `ready/` to `complete/`; these are bookkeeping writes, not code changes.

## Preserved behavior

1. The bare terminator must keep making the single word after it the query even when it starts with two hyphens, so the command is parsed as `query: '--no-verify note'` rather than as an option; the regression would be editing the command or the parser to make the old `[]` example look right. Representative test: `it('exports a query that starts with two hyphens after a bare terminator')` at `src/memory/command.test.ts:86`.
2. A leading operandless minus must keep being refused as a dangling operator, and export must keep refusing an unsearchable query before opening the store; the regression would be claiming an empty result from a query the language refuses. Representative test: `expect(parseMemoryQuery('--"beta"')).toEqual({ error: 'dangling operator' })` at `src/memory/query.test.ts:85`.

## Assumptions

1. `src/memory/command.test.ts:87` — ``parseMemoryCommand(`memory export ${ID} -- "--no-verify note"`)`` is asserted to yield `{ memory: ID, action: 'export', query: '--no-verify note' }`, so the command in the transcript is parsed exactly as shown.
2. `src/memory/query-tokens.ts:139` — `const minus = readsMinusAsNot(run, TERM_CHARACTER.test(run));` makes a leading `--` before a word read as `NOT`, and `src/memory/query.ts:88` throws `new QueryProblem('dangling operator')` when a leading operator has no operand.
3. `src/memory/search.ts:15` — ``return { text: `Invalid memory search: ${problem}. Example: "exact phrase" OR prefix* AND NOT term`, isError: true };`` builds the exact refusal text for the `dangling operator` problem.
4. `src/memory/actions.ts:58` — `const preflight = prepareMemoryMatch(request.query);` and its refusal return make `runMemoryAction` answer that text for this query before opening a store, so `[]` cannot be the exported result.
5. `product/specs/agent-memory.md:78` — "A minus with no operand before it, such as one at the start of a query ... is refused with `dangling operator`" and `product/specs/agent-memory.md:70` applies the same refusal to export.
6. The current PR body at `https://github.com/thirtysixthspan/janissary/pull/2311` contains the bare-terminator transcript whose only wrong line is its expected `[]`.

## Existing functionality

1. `src/memory/command.test.ts:86` (`exports a query that starts with two hyphens after a bare terminator`) already pins the exact command-to-query parse the transcript demonstrates; reuse it as the anchor instead of editing the parser.
2. `src/memory/query.ts:88` (`throw new QueryProblem('dangling operator')`) and `src/memory/search.ts:15` (the refusal text) already produce the answer the example must show, so no implementation change is needed.
3. `gh pr view <reference> --json body` and `gh pr edit <reference> --body-file` already provide the read-and-replace path for a live description correction, as directed by `ai/tasks/feature/work-pull-request-issue.md` Step 8 sub-step 5.

## Implementation steps

1. Read the full current body of PR 2311 and save it unchanged to `./temp/pr-body.md`. Observable result: the saved file holds the bare-terminator transcript with `[]` as its expected line and every other paragraph intact. Confirm with `$janissary/scripts/run.mjs check-diff` (quiet form: `npm --silent run check:diff -- --quiet`) that no repository file changed.
2. In `./temp/pr-body.md`, replace only the expected line of the bare-terminator transcript, changing `[]` to `Invalid memory search: dangling operator. Example: "exact phrase" OR prefix* AND NOT term`. Leave the command line, the "A query beginning with two hyphens is read literally after a bare `--`" sentence, the "Anchored by" sentence, How to verify step 3, and every other byte of the body unchanged. Observable result: the transcript reads `Invalid memory search: dangling operator. Example: "exact phrase" OR prefix* AND NOT term`, matching the text built at `src/memory/search.ts:15` for the query parsed at `src/memory/command.test.ts:87`. Confirm with `$janissary/scripts/run.mjs check-diff` (quiet form: `npm --silent run check:diff -- --quiet`) that lint, typecheck, and tests stay green and no source file changed.
3. Re-read the whole revised body and compare it with the original: the sole difference must be that one expected line. Confirm no other `[]` line, transcript, expectation, anchor, heading, or closing paragraph changed, and that How to verify step 3 still reads the same. Confirm with `$janissary/scripts/run.mjs check-diff` (quiet form: `npm --silent run check:diff -- --quiet`) that the working tree still holds only plan and backlog bookkeeping.
4. Move the plan from `./product/plans/draft/` to `./product/plans/ready/`, then, after the description correction is published, to `./product/plans/complete/`; remove the resolved entry from `./product/backlog/pull-request.md` and restore its exact comment-and-heading skeleton. Commit and push the bookkeeping with `pr-commit`, then apply the correction with `gh pr edit https://github.com/thirtysixthspan/janissary/pull/2311 --body-file ./temp/pr-body.md`. Confirm with `$janissary/scripts/run.mjs check-diff` (quiet form: `npm --silent run check:diff -- --quiet`) that the tree is clean apart from the expected bookkeeping before the commit.

## Tests

Documentation-only plan; no new automated tests. The parse is already pinned by `it('exports a query that starts with two hyphens after a bare terminator')` at `src/memory/command.test.ts:86` (requirements 1 and 2, preserved behavior 1), and the refusal by `expect(parseMemoryQuery('--"beta"')).toEqual({ error: 'dangling operator' })` at `src/memory/query.test.ts:85` (requirements 3 and 4, preserved behavior 2), with the exact text built at `src/memory/search.ts:15` and returned by `runMemoryAction` through `src/memory/actions.ts:58`. Verify by reading the saved body against those code paths rather than adding coverage. Run `npm --silent run check:diff -- --quiet` after each step; the existing tests must keep passing unchanged.

## Out of scope

No change to `src/`, any test, any spec, any help page, or any file under `documentation/user-documentation/` or `documentation/developer-documentation/`. No change to `src/memory/actions.ts`, `src/memory/query.ts`, the transcript's command, How to verify step 3, the PR title, or any other description paragraph, including the other `[]` examples. No merge, close, replacement, force-push, history rewrite, or `npm run check`.

## Verification

Run `$janissary/scripts/run.mjs check-diff` (quiet form: `npm --silent run check:diff -- --quiet`) and require it to be green. Read `./temp/pr-body.md` in full after editing and compare it against `gh pr view https://github.com/thirtysixthspan/janissary/pull/2311 --json body` before publication: the only difference must be the bare-terminator transcript's expected line. Confirm that transcript shows the exact refusal text built at `src/memory/search.ts:15`, that the command line and How to verify step 3 are byte-for-byte unchanged, and that all other paragraphs, the title, and the repository's source and tests are untouched. After publication, confirm the PR is still open and its `headRefOid` matches the pushed commit.
