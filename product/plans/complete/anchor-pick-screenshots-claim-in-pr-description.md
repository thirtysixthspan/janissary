# Anchor the pick screenshots claim in pull request 2273's description

**Complexity: 1/10** — no production lines added and no production files edited; 11 stated requirements (one anchored sentence plus ten preservation and scope constraints) carry the score with 0 test scenarios and 0 new units (p=3.33).

## Goal

Pull request #2273's "Screenshots" section says "No screenshot was captured: this pull-request update describes the branch from its code and tests and never starts the app" but names no code path, line, or assertion, so a reader cannot check the claim against the implementation. The panel's appearance is in fact pinned by a rendering component and five named tests already on the branch. Replace the unanchored sentence with a statement that names those concrete anchors so the claim is checkable, without adding a screenshot or changing any source file.

## Requirements

1. The Screenshots section names `web/src/shared/questions/PickQuestionForm.tsx` with line anchors for the checkbox rows, the cap hint, and the pinned Submit/Cancel footer.
2. The Screenshots section names the test "renders one checkbox per declared label plus the custom alternative" in `web/src/shared/questions/PickQuestionForm.test.tsx`.
3. The Screenshots section names the test "shows each choice description beneath its own checkbox row" in `web/src/shared/questions/PickQuestionForm.test.tsx`.
4. The Screenshots section names the test "offers Select all and Clear all inside the scrolling body" in `web/src/shared/questions/PickQuestionForm.test.tsx`.
5. The Screenshots section names the test "pins only Submit and Cancel in the footer" in `web/src/shared/questions/PickQuestionForm.test.tsx`.
6. The Screenshots section names the test "shows the cap hint only when a cap is passed" in `web/src/shared/questions/PickQuestionForm.test.tsx`.
7. No screenshot is added to the description or the repository.
8. Every other paragraph of the pull request body stays byte-for-byte as the author wrote it, including both corrected verification steps from the previous repair (the "Flag order and malformed forms" and "Tab switch with a pending pick" steps).
9. The pull request title stays untouched.
10. Only the resolved entry is removed from `./product/backlog/pull-request.md`; because it is the sole entry, the file is restored to the exact master comment-and-heading skeleton.
11. No source, test, spec, help, documentation, or existing plan file is edited.

## Design decisions

1. **The fix is a live-artifact correction, not a code change.** The rendering component and the five tests already exist and are correct; only the reader-facing claim is unanchored. No source, test, spec, help, or documentation file needs editing, and the plan says so rather than inventing a code change to justify the work.
2. **The replacement names paths, lines, and exact test titles.** A reader must be able to open each anchor, so the statement cites the component with line ranges and quotes the five assertion titles verbatim rather than paraphrasing them or citing change-set statistics.
3. **The body is rewritten wholesale from a file, after the push.** `gh pr edit` replaces the entire body, and multi-line markdown breaks in an inline `--body` string, so the full revised body is written to `./temp/pr-body.md` and applied with `--body-file`. Applying it after a successful push means the description never claims work that is not on the branch.
4. **Preservation is the editor's job.** Only the single unanchored sentence in the Screenshots section changes; the surrounding paragraphs, all anchors, and both corrected verification steps are carried across unchanged.
5. **The workflow artifacts are still committed.** The finished plan under `./product/plans/complete/` and the removed backlog entry give the PR a real change to ship, so the `pr-check-changes` guard fires normally.

## Preserved behavior

None found — no application behavior is added, removed, or changed, and no existing test pins the pull request description. Requirements 8 through 11 carry the prose-preservation and scope constraints instead.

## Assumptions

1. `web/src/shared/questions/PickQuestionForm.tsx:90-105` — the `choices?.map` block renders one `type="checkbox"` input per declared choice, each inside its own `choice-question-row`.
2. `web/src/shared/questions/PickQuestionForm.tsx:106-127` — a second `choice-question-row` renders the custom answer checkbox and text field.
3. `web/src/shared/questions/PickQuestionForm.tsx:128-130` — the `max !== undefined` branch renders the `Choose up to {max}.` cap hint.
4. `web/src/shared/questions/PickQuestionForm.tsx:147-152` — the `question-panel-footer` contains only the Submit and Cancel buttons.
5. `web/src/shared/questions/PickQuestionForm.test.tsx:42,52,72,80,104` — the five test titles named by the entry exist verbatim and pin the rendering claims.
6. `product/backlog/pull-request.md:5-13` — the resolved entry is the only one under the heading, and its `Proposal` names exactly the component and five test anchors.
7. `ai/tasks/work-pull-request-issue.md:148-154` — Step 5.5 prescribes applying the correction after the push with `gh pr edit 2273 --body-file ./temp/pr-body.md` and leaving every other paragraph intact.

## Existing functionality

1. `scripts/pr-create-pr.sh:28` — the repo already passes `--body-file "$BODY_FILE"` to `gh` for multi-line markdown, which is the same route Step 5.5 uses.
2. `web/src/shared/questions/PickQuestionForm.test.tsx:41-112` — the `PickQuestionForm rendering` describe block already contains all five named tests, so every anchor a reader opens resolves to a real assertion.

## Implementation steps

1. Read the live body with `gh pr view https://github.com/thirtysixthspan/janissary/pull/2273 --json body`; confirm the Screenshots section holds one italic sentence with no path, line, or assertion, and confirm each named anchor resolves in the component and test file. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Move this plan from `./product/plans/ready/` to `./product/plans/complete/` with plain `mv`, and restore `./product/backlog/pull-request.md` to the exact master comment-and-heading skeleton, removing only the resolved entry. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Commit the plan and backlog removal as one Conventional Commit and push to `feat/question-pick-multi-select`. After the push succeeds, write the full revised body to `./temp/pr-body.md` with only the Screenshots sentence replaced by the anchored statement from Requirements 1 through 6, and apply it with `gh pr edit https://github.com/thirtysixthspan/janissary/pull/2273 --body-file ./temp/pr-body.md`. Do not add a screenshot or touch the title. Build command: `$janissary/scripts/run.mjs check-diff`.
4. Confirm the pull request is still `OPEN` and its `headRefOid` matches local `HEAD`. Build command: `$janissary/scripts/run.mjs check-diff`.

## User interface

1. None — no application screen, control, key binding, or style changes. The edited artifact is the pull request body rendered on GitHub, outside the product's UI tree.

## Tests

No automated tests. The change introduces no code and changes no application behavior; the component and the five named tests are read-only anchors that already pin the panel's rendering. Tests of prose are not introduced.

## Out of scope

- Source, test, spec, help, or user/developer documentation changes.
- Adding a screenshot, or citing change-set statistics such as commit counts, file counts, or line counts.
- Changing the pull request title or any description paragraph other than the Screenshots sentence.
- Merging or closing the pull request, or pushing to any other branch.

## Verification

`$janissary/scripts/run.mjs check-diff` — expected to pass with no lint, typecheck, or test regression.

Manual, reading-based: run `gh pr view https://github.com/thirtysixthspan/janissary/pull/2273 --json body` and compare the live body with the pre-edit body. Confirm the only difference is that the single unanchored Screenshots sentence now names `web/src/shared/questions/PickQuestionForm.tsx` with line ranges for the checkbox rows, cap hint, and pinned footer plus all five quoted test titles from `web/src/shared/questions/PickQuestionForm.test.tsx`; that both corrected verification steps and every other paragraph and the title are unchanged; that no screenshot was added; and that `./temp/pr-body.md` appears in no commit. A missing anchor, a changed paragraph, or an added screenshot shows the edit was not applied correctly.
