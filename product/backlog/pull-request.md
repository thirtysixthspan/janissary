<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Correct the pull request description's verification steps that tell the reader to run malformed pick commands with flags after the options.

Existing Issue: How to verify steps 8 and 13 instruct the reader to run `question pick "Q" a b --max 1` and `question pick "Q" a b --default a`, which the implemented grammar rejects because `--max` and `--default` must precede the first option, so the panels those steps expect never open. Severity: 7/10

Existing Risk: 6/10 - A verifier following the published steps sees the shared usage text instead of a panel and may file a false over-cap or focus bug, or reject an otherwise correct change.

Proposal Risk: 2/10 - The commands become well formed and land on already-tested code paths, with no source change and no new behavior to regress.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2273 "correct the malformed pick commands in the verification steps of the PR description". Edit only the pull request description, not source or plan files. In How to verify step 8 replace `question pick "Q" a b --max 1` with `question pick "Q" --max 1 a b`, and in step 13 replace `question pick "Q" a b --default a` with `question pick "Q" --default a a b`; keep each step's existing anchors and expected result unchanged. Confirm by tracing `parsePickCommand` in `src/question-command.ts`, whose leading-flag loop consumes `--max` and `--default` only before the first option and hands the rest to `parseOptionTail`, which rejects any later `--`-prefixed token; `src/question-command.test.ts` "rejects malformed pick command: %s" and "accepts a cap above the option count" pin that split. The expected over-cap and focus behavior is already pinned by `web/src/shared/questions/PickQuestionForm.test.tsx` "is disabled while more labels are checked than the cap allows" and "focuses the first checkbox with no defaults and Submit with a default", so no test or code change is needed.


* Anchor the pull request description's screenshots claim to the code and tests that pin the panel's appearance.

Existing Issue: The Screenshots section states that no screenshot was captured and that the update is described from code and tests, but it names no code path, line, or test assertion, so a reader cannot check the claim against the implementation. Severity: 2/10

Existing Risk: 2/10 - A reviewer cannot confirm from the description whether the panel's visual layout is pinned at all and may assume its appearance was never verified; the rendering tests already exist on the branch, so the blast radius is limited to review confidence.

Proposal Risk: 1/10 - The claim becomes checkable through named code and tests with no implementation change, so the only remaining risk is that a future UI change drifts from those tests, which would surface as a failing rendering test.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2273 "anchor the screenshots claim in the PR description". Edit only the pull request description's Screenshots section. Replace the unanchored sentence with a statement naming the concrete anchors that stand in for a screenshot: `web/src/shared/questions/PickQuestionForm.tsx` (the checkbox rows, cap hint, and pinned Submit/Cancel footer) and the tests `web/src/shared/questions/PickQuestionForm.test.tsx` "renders one checkbox per declared label plus the custom alternative", "shows each choice description beneath its own checkbox row", "offers Select all and Clear all inside the scrolling body", "pins only Submit and Cancel in the footer", and "shows the cap hint only when a cap is passed". Do not add a screenshot or change any source or test file. Verify that every sentence in the Screenshots section now names a path and line or a named test assertion a reader can open.
