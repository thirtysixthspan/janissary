# Correct the pull request description's advertised-questions test citation

**Complexity: 1/10** — 0 production lines, 0 files, 4 requirements, 0 test scenarios (p=2.71)

## Goal

The pull request description cites a test titled "advertises a concrete type and description for questions" in `src/mcp/tools.test.ts`, twice: once in the What section and once in the How to verify reading check. No test has that title. The nearest test, "advertises an array branch and description for questions", is the one that pins the questions array branch and its description. A reviewer who searches for the cited title finds nothing and cannot confirm the advertised schema contract the description relies on. This plan replaces both occurrences with the real title and changes nothing else in the description, in the code, or in the tests.

## Requirements

1. The What section sentence that cites the stale test title names "advertises an array branch and description for questions" in `src/mcp/tools.test.ts` instead, keeping the rest of that sentence as the author wrote it.
2. The How to verify reading-check sentence that cites the stale test title names "advertises an array branch and description for questions" in `src/mcp/tools.test.ts` instead, keeping the rest of that sentence and its other citations as the author wrote them.
3. Every other sentence, citation, and title in the description stays byte-for-byte unchanged, including the PR title and the remaining test titles the description cites.
4. No source, test, spec, or help file changes; the only change to the pull request is its description body.

## Design decisions

- The replacement is the exact title at `src/mcp/tools.test.ts:79`, so the citation names a test that exists and asserts the questions array branch and its description. No other title is substituted.
- Both occurrences are replaced, because the description cites the same test in two places and a half-corrected description would still send a reviewer to a missing title.
- The description is corrected after the fix commit is pushed, following the publication order of the work task, so the description never cites a test that is not on the branch.

## Preserved behavior

1. The advertised `questions` property keeps an array branch and a description. Negative assertion: the questions property must not lose its array `anyOf` branch or its description. Test: "advertises an array branch and description for questions" in `src/mcp/tools.test.ts`.

## Assumptions

1. The real test is declared at `src/mcp/tools.test.ts:79` as `it('advertises an array branch and description for questions', () => {`, and it asserts `property.anyOf?.[0]?.type` is `'array'` and that `property.description` is truthy.
2. The stale title "advertises a concrete type and description for questions" appears exactly twice in the pull request 2279 body, once in the What section and once in the How to verify reading check, and nowhere else.
3. No generated title from the `it.each` at `src/mcp/tools.test.ts:51` and `src/mcp/tools.test.ts:52` ("advertises a concrete type and description for %s") yields a `questions` title, because that `it.each` iterates only `options`, `defaultOption`, `defaultOptions`, and `max`.

## Existing functionality

1. The test at `src/mcp/tools.test.ts:79` ("it('advertises an array branch and description for questions'") already pins the questions array branch and description, so the description can cite it without a new test.

## Implementation steps

1. Make no code change. After the plan and backlog edits, run `$janissary/scripts/run.mjs check-diff`, which touches only markdown.
2. Remove the resolved entry from `product/backlog/pull-request.md`: its lead bullet through its Proposal paragraph and the blank lines that separate it, keeping the leading comment, the `# pull-request` heading, and the other two entries byte for byte.
3. Move the plan from `product/plans/ready/` to `product/plans/complete/`, then commit and push the plan move and the backlog removal to `feat/question-batch` through the publication steps of the work task.
4. After the push, read the current body with `gh pr view 2279 --json body`, replace the two occurrences of the stale title with the real title, and leave every other byte of the body unchanged. Write the revised body to `./temp/pr-body.md` with no added trailing newline, then apply it with `gh pr edit 2279 --body-file ./temp/pr-body.md`.

## UI design

None. The change touches no user-visible surface of the application.

## Tests

No tests. The plan changes no application behavior and introduces no code, so there is no test to add. The existing test named in Preserved behavior must keep passing unchanged, and it is the test the corrected citation names.

## Out of scope

- Any other citation in the description, including the test titles in the How to verify section that the other backlog entries on this branch address.
- The other entries in `product/backlog/pull-request.md`.
- The PR title and any description text outside the two stale-title sentences.
- Any change to `src/mcp/tools.ts`, `src/mcp/tools.test.ts`, or the specs.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`, which must pass.
2. Read `src/mcp/tools.test.ts` at line 79 and confirm the title is "advertises an array branch and description for questions" and that the test asserts an array branch and a truthy description on `questions`.
3. Run `gh pr view 2279 --json body --jq '.body | split("advertises a concrete type and description for questions") | length - 1'`. It must print `0`, and the same count for "advertises an array branch and description for questions" must be `2`. The body must otherwise match its pre-edit text, so a reader sees only those two sentences changed.
