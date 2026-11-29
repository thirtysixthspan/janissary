<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Anchor the pull request description's screenshots claim to the code and tests that pin the panel's appearance.

Existing Issue: The Screenshots section states that no screenshot was captured and that the update is described from code and tests, but it names no code path, line, or test assertion, so a reader cannot check the claim against the implementation. Severity: 2/10

Existing Risk: 2/10 - A reviewer cannot confirm from the description whether the panel's visual layout is pinned at all and may assume its appearance was never verified; the rendering tests already exist on the branch, so the blast radius is limited to review confidence.

Proposal Risk: 1/10 - The claim becomes checkable through named code and tests with no implementation change, so the only remaining risk is that a future UI change drifts from those tests, which would surface as a failing rendering test.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2273 "anchor the screenshots claim in the PR description". Edit only the pull request description's Screenshots section. Replace the unanchored sentence with a statement naming the concrete anchors that stand in for a screenshot: `web/src/shared/questions/PickQuestionForm.tsx` (the checkbox rows, cap hint, and pinned Submit/Cancel footer) and the tests `web/src/shared/questions/PickQuestionForm.test.tsx` "renders one checkbox per declared label plus the custom alternative", "shows each choice description beneath its own checkbox row", "offers Select all and Clear all inside the scrolling body", "pins only Submit and Cancel in the footer", and "shows the cap hint only when a cap is passed". Do not add a screenshot or change any source or test file. Verify that every sentence in the Screenshots section now names a path and line or a named test assertion a reader can open.
