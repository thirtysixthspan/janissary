<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request






* Correct the pull request description's stale fence-walk anchors, which the final fence refactor moved.

Existing Issue: The description's opening summary anchors the shared fence walk and the unclosed-fence helper in the masking module to specific lines, but the final leading-space sharing refactor moved those helpers, so the cited lines now hold different code and no longer prove the shared-walk claim. Severity: 2/10

Existing Risk: 3/10 - A reviewer following those anchors lands on unrelated code and may discount the claim that masking and unclosed-fence reporting use one walk, weakening the evidence for a core design point of the change.

Proposal Risk: 1/10 - Replacing the anchors with current lines can rot again on the next edit to that module, while path-and-function anchors remain findable by search even though they are less precise.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2524 "correct the description's stale fence-walk anchors". In the pull request description's "What" section, replace the line anchors for `walkFences` and `unclosedFenceOffset` in `agent-lint/src/markdown/mask-code.ts` with path-and-function anchors, or with current lines verified by searching for those function names in that file, keeping the claim that masking and the unclosed-fence rule use the one shared walk. Change no code or behavior. Verify by searching `agent-lint/src/markdown/mask-code.ts` for both function names and confirming every anchor in the edited description still names the code that proves its claim, and confirm the description of the other rules is untouched.


* Deliver the completed plans' stale masking-module anchors and counted-lines figure, which the final fence refactor moved.

Existing Issue: The completed own plan and the share-fence fix plan anchor several masking helpers to lines that now hold different code, and the fix plan restates its pre-edit counted-lines figure for that module, so a reader following those anchors or trusting that figure is sent to the wrong code or wrong headroom. Severity: 3/10

Existing Risk: 3/10 - A maintainer following a stale anchor edits or reviews the wrong function, and trusting the overstated counted-lines figure misjudges how close the masking module sits to its file-size limit.

Proposal Risk: 1/10 - The change is wording only in completed plans, and the shipped fence behaviour stays pinned by the existing masking and unclosed-fence tests, so no runtime behaviour moves; path-and-function anchors can still drift in name if a helper is renamed.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2524 "correct stale masking-module anchors in the completed plans". In `product/plans/complete/5-new-agent-lint-rules.md`, correct or remove the line anchors for `fenceRun`, `isClosingFence`, `walkFences`, `maskFencedBlocks`, `unclosedFenceOffset`, and `maskCode` in `agent-lint/src/markdown/mask-code.ts`, following the path-and-function-only style already used there for the corrected closing-fence and counted-lines assumptions, and in `product/plans/complete/share-fence-leading-space-counting.md` do the same for `leadingSpaces`, `fenceRun`, and `isClosingFence` in that module and restate its counted-lines figure by recounting that module's non-blank, non-comment lines at the current head (152 at this head, to be recounted before editing). Change no code, test, spec, or README wording. Verify by searching `agent-lint/src/markdown/mask-code.ts` for each named helper, confirming no corrected anchor points at different code, confirming the own plan's counted-lines figure for `agent-lint/src/markdown/link-destinations.ts` still recounts to 198, and confirming the pinning cases in `agent-lint/src/markdown/mask-code.test.ts` and `agent-lint/src/rules/unclosed-code-fence.test.ts` still describe the shipped behaviour untouched.
