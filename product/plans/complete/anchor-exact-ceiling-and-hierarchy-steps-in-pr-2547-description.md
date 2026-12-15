# Anchor the exact-ceiling and hierarchy verification steps in the pull request description

**Complexity: 1/10** — 0 production lines added, 0 production files edited, 5 requirements, 0 test scenarios, 0 new units (p=2.84)

## Goal

Edit only the pull request 2547 body so its How to verify steps 5 and 6 each name the code test that proves the stated expected output, matching the anchored behavior examples above them. Step 5 covers a unit exactly at its ceiling reporting nothing, for sentences, list items, and paragraphs. Step 6 covers a sub-bullet measured apart from its parent. This comes from the recorded branch-backlog entry in `product/backlog/pull-request.md:5`, which states that those steps give exact expected output without naming the code line or test that proves it.

## Requirements

1. The exact-ceiling step names the boundary tests in `agent-lint/src/rules/overlong-instruction/rule.test.ts` that pin at-ceiling silence for sentences, list items, and paragraphs, with each anchor re-checked against the branch head when applied.
2. The hierarchy step names the parent and sub-bullet case in `agent-lint/src/rules/overlong-instruction/rule.test.ts` and the segmentation case in `agent-lint/src/markdown/segment-blocks.test.ts`, with each anchor re-checked against the branch head when applied.
3. Every expected output in the pull request body stays word for word unchanged, and every paragraph other than the two anchored steps stays exactly as written, with the pull request title untouched.
4. No code or tests change. The only repository changes are this plan's promotion to complete and removal of the resolved backlog entry, restoring the master skeleton when the backlog is drained. The pull request body correction is applied after the push.
5. The pull request stays open on `agent-lint/overlong-instruction`, with the correction visible in the body after publication.

## Design decisions

- Add the anchors inside the existing numbered How to verify steps, after their Expect lines, so the expected output text itself is not reworded and the new text reads as provenance for the step.
- Name tests by their verbatim test titles and by path with line number, following the anchoring style already used in the behavior examples, for example the test at `agent-lint/src/rules/overlong-instruction/rule.test.ts:248`.
- Include the segmentation case for the hierarchy step because the rule reaches the parent and sub-bullet behavior through `segmentBlocks` with `closeAtIndentedListItems` at `agent-lint/src/rules/overlong-instruction/rule.ts:43`, and that mode is pinned in `agent-lint/src/markdown/segment-blocks.test.ts`.
- Apply the body edit only after committing and pushing the plan promotion and backlog removal, so the live description never describes work that is not yet on the branch.

## Preserved behavior

1. Step 5's expected output, exit 0 and no output lines at all for a 200-word unit, must continue word for word. The regression to avoid is silently rewording or changing that expectation while adding its anchor. The representative existing test that pins at-ceiling silence for the list item in that step is "reports nothing for a list item at the default ceiling and once one word over" at `agent-lint/src/rules/overlong-instruction/rule.test.ts:187`.
2. Step 6's expected output, exit 0 and exactly one line, `Overlong list item: 210 words (maximum 200)` at line 2 column 3, and no line for the parent, must continue word for word. The regression to avoid is altering the count, position, or parent-silence claim while adding its anchor. The representative existing test that pins that behavior is "does not count a sub-bullet in its parent and reports the sub-bullet in its own right" at `agent-lint/src/rules/overlong-instruction/rule.test.ts:207`.
3. Every other paragraph of the pull request body, including the setup, happy-path, and invalid-threshold steps, must continue exactly as written. The regression to avoid is wholesale body replacement introducing unintended changes outside steps 5 and 6.

## Assumptions

1. `agent-lint/src/rules/overlong-instruction/rule.test.ts:234` contains `"reports nothing for a sentence at the default ceiling and once one word over"`, whose first assertion at line 235 expects no findings for a 100-word sentence. This is the sentence at-ceiling anchor for step 5.
2. `agent-lint/src/rules/overlong-instruction/rule.test.ts:187` contains `"reports nothing for a list item at the default ceiling and once one word over"`, whose first assertion at line 188 expects no findings for two 100-word sentences in a list item. This is the list-item at-ceiling anchor for step 5.
3. `agent-lint/src/rules/overlong-instruction/rule.test.ts:132` contains `"reports nothing at the default ceiling and once one word over"`, whose first assertion at line 133 expects no findings for a 400-word paragraph. This is the paragraph at-ceiling anchor for step 5.
4. `agent-lint/src/rules/overlong-instruction/rule.test.ts:207` contains `"does not count a sub-bullet in its parent and reports the sub-bullet in its own right"`, expecting only `{ line: 2, column: 3, message: 'Overlong list item: 210 words (maximum 200)' }` at line 209. This is the hierarchy anchor for step 6.
5. `agent-lint/src/markdown/segment-blocks.test.ts:63` contains `"closes blocks at every list item and counts its marker from the line start when the mode is on"`. This is the segmentation anchor for step 6.
6. `agent-lint/src/rules/overlong-instruction/rule.ts:43` calls `segmentBlocks(file.text, 1, { closeAtIndentedListItems: true })`, so the segmentation mode pinned at assumption 5 is the mechanism the hierarchy step exercises.

## Existing functionality

1. The pull request body's behavior examples already anchor claims to code and test locations, such as `agent-lint/src/rules/overlong-instruction/rule.ts:56` and the test at `agent-lint/src/rules/overlong-instruction/rule.test.ts:248`. The new anchors reuse that style in the How to verify section.
2. `segmentBlocks` with `{ closeAtIndentedListItems: true }` at `agent-lint/src/rules/overlong-instruction/rule.ts:43` is the existing mechanism that closes a block before an indented list item, so a sub-bullet is measured apart from its parent. No new mechanism is introduced.
3. The pull request branch backlog entry-removal and skeleton rules in the work task provide the existing publication path for a description-only correction, including applying the body edit after the push with `gh pr edit --body-file`.

## Implementation steps

First, verify each anchor line against the checked-out branch head by reading the named test files at the lines recorded in Assumptions, and confirm pull request 2547 is still open on `agent-lint/overlong-instruction`. Then fetch the current body with `gh pr view` using the recorded pull request URL, and in a scratch copy under `temp/` add only the two anchor additions: one after step 5's Expect line naming the sentence, list-item, and paragraph boundary tests, and one after step 6's Expect line naming the parent and sub-bullet case and the segmentation case. Keep every Expect line and every other paragraph byte-for-byte identical to the fetched body, and do not touch the title. Write the fix plan, rate it, move it from draft to ready, then remove the resolved entry from `product/backlog/pull-request.md` and restore the exact master skeleton there because it is the only remaining entry. Promote the plan from ready to complete. After each repository change, run `$janissary/scripts/run.mjs check-diff` and fix any failure before moving on. Commit the plan promotion and backlog removal with the pr-commit helper and push to the same branch, using the bounded rebase-and-retry policy on a rejected push and rerunning the diff check after any rebase. Only after a successful push, apply the prepared body with `gh pr edit` and the body file, then confirm the pull request is still open and its head matches the pushed commit.

## Tests

This is a description-only correction with no code changes, so no new or changed automated tests are written. The existing tests named as anchors in Requirements are the proof the steps cite and must remain untouched. Verification is by reading those test files at the cited lines and by running `$janissary/scripts/run.mjs check-diff` on the plan and backlog changes.

## Out of scope

Any change to code, tests, fixtures, functional specs, help pages, or the user and developer documentation trees is out of scope, because the recorded entry states the expected outputs were already verified against the message and threshold code and the sentence walk, and no behavior changes. Changing the pull request title, rewording any expected output, editing paragraphs other than steps 5 and 6, merging, closing, or replacing the pull request, and pushing to any branch other than `agent-lint/overlong-instruction` are also out of scope.

## Verification

Run `$janissary/scripts/run.mjs check-diff` after the repository changes and after any rebase. Then read the pushed pull request body with `gh pr view 2547 --json body` and confirm three things: step 5 names the sentence, list-item, and paragraph boundary tests in `agent-lint/src/rules/overlong-instruction/rule.test.ts`; step 6 names the parent and sub-bullet case there and the segmentation case in `agent-lint/src/markdown/segment-blocks.test.ts`; and every Expect line and every other paragraph is unchanged from the pre-edit body. Confirm each cited line still holds the named test title in the branch files, and confirm the pull request remains open with its head at the pushed commit. A visible failure would be an anchor line pointing at a different test title, a missing anchor in the live body, or any altered expected-output wording.
