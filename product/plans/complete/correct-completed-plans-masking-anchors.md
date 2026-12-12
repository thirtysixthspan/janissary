# Correct the completed plans' stale masking-module anchors and counted-lines figure

**Complexity: 1/10** — 0 production lines added, 0 production files edited, 4 requirements and 3 existing pinning scenarios (p=3.22)

## Goal

The completed own plan `product/plans/complete/5-new-agent-lint-rules.md` and the completed share-fence plan `product/plans/complete/share-fence-leading-space-counting.md` anchor several helpers in `agent-lint/src/markdown/mask-code.ts` to line numbers that the final fence refactor moved, so a reader following those anchors lands on different code, and the share-fence plan restates its pre-edit counted-lines figure for that module. This fix corrects or removes those stale line anchors following the path-and-function-only style already used in the own plan for its corrected closing-fence and counted-lines assumptions, and restates the counted-lines figure from a recount at this head, so the completed plans stop sending readers to the wrong code while every shipped behavior stays exactly as it is.

## Requirements

1. In `product/plans/complete/5-new-agent-lint-rules.md`, the line anchors for `fenceRun`, `isClosingFence`, `walkFences`, `maskFencedBlocks`, `unclosedFenceOffset`, and `maskCode` in `agent-lint/src/markdown/mask-code.ts` are corrected or removed following the path-and-function-only style already used there for the corrected closing-fence and counted-lines assumptions, so no corrected anchor points at different code (entry proposal: "correct or remove the line anchors for `fenceRun`, `isClosingFence`, `walkFences`, `maskFencedBlocks`, `unclosedFenceOffset`, and `maskCode` in `agent-lint/src/markdown/mask-code.ts`, following the path-and-function-only style already used there for the corrected closing-fence and counted-lines assumptions").
2. In `product/plans/complete/share-fence-leading-space-counting.md`, the line anchors for `leadingSpaces`, `fenceRun`, and `isClosingFence` in `agent-lint/src/markdown/mask-code.ts` are corrected or removed the same way (entry proposal: "do the same for `leadingSpaces`, `fenceRun`, and `isClosingFence` in that module").
3. The share-fence plan's counted-lines figure for `agent-lint/src/markdown/mask-code.ts` is restated by recounting that module's non-blank, non-comment lines at the current head, and the own plan's counted-lines figure of 198 for `agent-lint/src/markdown/link-destinations.ts` is confirmed by the same recount to still hold (entry proposal: "restate its counted-lines figure by recounting that module's non-blank, non-comment lines at the current head (152 at this head, to be recounted before editing)" and "confirming the own plan's counted-lines figure for `agent-lint/src/markdown/link-destinations.ts` still recounts to 198").
4. No code, test, spec, or README wording changes, and the resolved branch-backlog entry is removed on promotion of this plan to `complete/`, leaving every other entry unchanged (entry proposal: "Change no code, test, spec, or README wording").

## Design decisions

- Remove the stale line numbers and anchor by path and function name only, rather than writing today's line numbers, because a line number in a completed plan rots on the next edit while the function name stays findable by search, matching the style already used for `isClosingFence` in assumption 6 and the counted-lines assumption 15 of the own plan.
- Restate the share-fence plan's counted-lines figure from a fresh recount at this head instead of repeating its pre-edit 159, because 159 described the module before the leading-space loops were replaced and does not describe the shipped module (assumption 3).
- Leave the own plan's 198 figure for `agent-lint/src/markdown/link-destinations.ts` unchanged once the recount confirms it, because that figure was already corrected to the shipped module and still recounts to 198 (assumption 4).
- Change no runtime behavior and pin the shipped behavior with the existing tests named under Preserved behavior, because this is a wording-only correction to completed plans.

## Preserved behavior

1. A closing fence followed by a tab closes the fence, so text after it is not masked. Regression never allowed: restoring spaces-only closers so a tab-trailed fence masks the rest of the file. Pinning test: `agent-lint/src/markdown/mask-code.test.ts` "closes on a closing fence followed by a tab".
2. An unclosed fence masks to end of file, and `unclosedFenceOffset` returns the offset of the first fence character. Regression never allowed: the offset landing past the fence run, or masking behaving differently from unclosed-fence reporting. Pinning test: `agent-lint/src/markdown/mask-code.test.ts` "returns the offset of the first backtick of an unclosed backtick fence".
3. An unclosed fence indented three spaces is reported past the indent, at its first fence character. Regression never allowed: the reported offset disagreeing with the fence the masking walk opened on an indented fence. Pinning test: `agent-lint/src/rules/unclosed-code-fence.test.ts` "reports an unclosed fence indented by three spaces past the indent".

## Assumptions

1. `agent-lint/src/markdown/mask-code.ts:14` holds `function leadingSpaces(line: string): number {`, which counts leading `' '` characters and returns the count (`leadingSpaces` in `agent-lint/src/markdown/mask-code.ts`).
2. `agent-lint/src/markdown/mask-code.ts:22` holds `function fenceRun(line: string): Fence | null {` and calls `leadingSpaces(line)` at its head, and `agent-lint/src/markdown/mask-code.ts:45` holds `function isClosingFence(line: string, fence: Fence): boolean {` and uses `leadingSpaces(line) + run.length`, so neither retains an inline leading-space loop (`fenceRun` in `agent-lint/src/markdown/mask-code.ts`; `isClosingFence` in `agent-lint/src/markdown/mask-code.ts`).
3. `agent-lint/src/markdown/mask-code.ts` has 152 counted non-blank, non-comment lines at this head (166 total lines, 14 blank, no comment-only lines), under the 200-line limit in `agent-lint/eslint.config.mjs` (`max-lines`), recounted before editing and matching the entry proposal's figure.
4. `agent-lint/src/markdown/link-destinations.ts` still recounts to 198 counted non-blank, non-comment lines at this head (216 total lines, 18 blank, no comment-only lines), so the own plan's assumption 15 figure needs no correction.
5. `agent-lint/src/markdown/mask-code.ts:78` holds `function walkFences(`, `:112` holds `function maskFencedBlocks(` calling `walkFences`, `:116` holds `export function unclosedFenceOffset(` calling `walkFences`, and `:161` holds `export function maskCode(`, so the shared-walk claims in both completed plans remain true at this head with path-and-function anchors.
6. The stale anchors are the own plan's `:168` `maskCode`, `:85` `walkFences`, `:119` `maskFencedBlocks`, `:123` `unclosedFenceOffset`, `:14` `fenceRun`, and `:40` `isClosingFence` in `agent-lint/src/markdown/mask-code.ts`, and the share-fence plan's `:66` `leadingSpaces`, `:15` `fenceRun`, `:45` `isClosingFence`, and `:40` `isClosingFence` in the same module, each now naming different code.

## Existing functionality

1. Code masking: `maskCode` in `agent-lint/src/markdown/mask-code.ts` blanks fenced blocks through `maskFencedBlocks` and the shared `walkFences` walk, and `unclosedFenceOffset` in the same module reads that walk's result; reused unchanged, this fix only restates their anchors in the completed plans.
2. Fence matching: `fenceRun` and `isClosingFence` in `agent-lint/src/markdown/mask-code.ts` decide opening and closing through the single `leadingSpaces` helper in the same module; reused unchanged, this fix only removes their stale line anchors in the completed plans.
3. Counted-lines limit: `max-lines` in `agent-lint/eslint.config.mjs` skips blank and comment lines at 200, which is the counting rule the recounts in assumptions 3 and 4 follow.

## Implementation steps

Each step's build command is `$janissary/scripts/run.mjs check-diff`, run as `npm --silent run check:diff -- --quiet` after the step.

1. In `product/plans/complete/5-new-agent-lint-rules.md`, remove the stale line numbers for `maskCode`, `walkFences`, `maskFencedBlocks`, `unclosedFenceOffset`, `fenceRun`, and `isClosingFence` in `agent-lint/src/markdown/mask-code.ts` in the design-decision bullet on the unclosed-fence helper, in assumptions 4 and 5, and in existing-functionality items 2 and 3, anchoring each by path and function name only in the style of its assumption 6, and leaving the still-accurate `:6` `blankRange` anchor in assumption 4 and every other anchor untouched.
2. In `product/plans/complete/share-fence-leading-space-counting.md`, remove the stale line numbers for `leadingSpaces`, `fenceRun`, and `isClosingFence` in `agent-lint/src/markdown/mask-code.ts` in assumptions 1 and 2 and existing-functionality items 1 and 2, restate assumption 3's counted-lines figure as 152 counted non-blank, non-comment lines at this head under the 200-line limit, and leave its pre-edit description of the inline loops and every other anchor untouched. Then move this fix plan from `ready/` to `complete/` and remove the resolved entry whole from `product/backlog/pull-request.md`, restoring the master comment-and-heading skeleton when the entry was the last one.

## Tests

Documentation-only plan with no code changes, so no new tests are added and the documents are verified by reading them, per Testing practices. The shipped behaviors the corrected anchors describe stay pinned by the existing tests named under Preserved behavior: `agent-lint/src/markdown/mask-code.test.ts` "closes on a closing fence followed by a tab", "masks to end of file for an unclosed fence", "opens a fence indented 3 spaces", and "returns the offset of the first backtick of an unclosed backtick fence", and `agent-lint/src/rules/unclosed-code-fence.test.ts` "reports an unclosed fence indented by three spaces past the indent". The counted-lines figures are verified by recounting non-blank, non-comment lines (152 for `agent-lint/src/markdown/mask-code.ts` and 198 for `agent-lint/src/markdown/link-destinations.ts` at this head) rather than by a test.

## Out of scope

- Any change to `agent-lint/` source, tests, or fixtures, to `product/specs/agent-lint.md`, or to `agent-lint/README.md`, which already state the shipped behavior correctly.
- Correcting anchors for helpers or files outside the named masking-module helpers in the two completed plans, including the pull request description, whose fence-walk anchors were corrected by its own completed fix plan.
- User and developer documentation under `documentation/`, owned by `update-documentation.md`, and any help-page wording, since no command, flag, or key binding changes.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes via `npm --silent run check:diff -- --quiet` after each step.
2. Search `agent-lint/src/markdown/mask-code.ts` for each named helper (`leadingSpaces`, `fenceRun`, `isClosingFence`, `walkFences`, `maskFencedBlocks`, `unclosedFenceOffset`, and `maskCode`) and confirm no corrected anchor in either completed plan carries a line number or points at different code, and confirm the share-fence plan states 152 counted lines while the own plan's 198 for `agent-lint/src/markdown/link-destinations.ts` still recounts to 198 under the same counting rule. The edit is incomplete if any stale `:66`, `:85`, `:119`, `:123`, or `:168` masking-module anchor remains in the two completed plans, or if the share-fence plan still states 159.
3. Confirm the pinning cases in `agent-lint/src/markdown/mask-code.test.ts` and `agent-lint/src/rules/unclosed-code-fence.test.ts` still describe the shipped behavior untouched, and confirm `git diff` touches no code, test, spec, or README file.
