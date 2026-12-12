# Correct the pull request description's stale fence-walk anchors
**Complexity: 1/10** — 0 added production lines, 0 files edited, 5 requirements, 2 verification scenarios (p=3.25)

## Goal

Correct the opening "What" section of pull request 2524 so its shared-fence-walk claim is proved by anchors that name the code at the current head, after the final fence refactor moved `walkFences` and `unclosedFenceOffset` in `agent-lint/src/markdown/mask-code.ts`. The correction is description-only: no code, test, spec, or README behaviour changes.

## Requirements

1. In the pull request description's "What" section, the anchors formerly citing `agent-lint/src/markdown/mask-code.ts:85` and `:123` are replaced with path-and-function anchors naming `walkFences` and `unclosedFenceOffset` in `agent-lint/src/markdown/mask-code.ts`, verified at the current head.
2. The claim that `unclosed-code-fence` reads the same fence walk that masking uses, so the two cannot disagree about where a fence ends, is preserved unchanged apart from the anchors.
3. Every other paragraph of the pull request description, including the description of the other rules, is preserved exactly; no change-set statistics or commit SHAs are added to the corrected paragraph.
4. No code, test, spec, help, or documentation-tree file changes; the only committed changes are this plan's promotion and removal of the resolved backlog entry.
5. The description correction is applied with `gh pr edit --body-file` only after the plan-and-backlog commit is pushed, never before.

## Design decisions

- Replace the line anchors with path-and-function anchors (`agent-lint/src/markdown/mask-code.ts#walkFences` and `agent-lint/src/markdown/mask-code.ts#unclosedFenceOffset`) rather than new line numbers, so the anchors remain findable by searching for the function names even if the module is edited again.
- Touch only the single anchor parenthetical in the "What" paragraph that names the shared fence walk; preserve all other description text byte-for-byte, including other rules' anchors, which are outside this entry's scope.
- Apply the description edit after the push, per the work task's Step 8.5 ordering, using a body file written under `./temp/`.

## Preserved behavior

1. Masking and unclosed-fence reporting continue to share one fence walk; the regression that must never occur is the description claiming a shared walk that the code no longer has. The representative existing test `returns the offset of the first backtick of an unclosed backtick fence` in `agent-lint/src/markdown/mask-code.test.ts:97` pins the shipped `unclosedFenceOffset` behaviour and must keep passing untouched.
2. Fenced blocks continue to be masked to end of file when unclosed; the regression that must never occur is a behaviour change smuggled into a description-only fix. The representative existing test `masks to end of file for an unclosed fence` in `agent-lint/src/markdown/mask-code.test.ts:51` pins that behaviour and must keep passing untouched.

## Assumptions

1. `agent-lint/src/markdown/mask-code.ts:78` holds `function walkFences(text: string, visit: (info: FenceLine, fence: Fence | null) => Fence | null): FenceWalkResult {`, so the former `:85` anchor no longer names the walk's definition.
2. `agent-lint/src/markdown/mask-code.ts:116` holds `export function unclosedFenceOffset(text: string): number | null {`, so the former `:123` anchor no longer names that helper; line 123 is inside `findClosingRun`.
3. `agent-lint/src/markdown/mask-code.ts:113` calls `walkFences` from `maskFencedBlocks` and `agent-lint/src/markdown/mask-code.ts:117` calls `walkFences` from `unclosedFenceOffset`, so the shared-walk claim remains true at the current head `8fbd0858dde35825d114678f789b92db42cf1ebc`.
4. The resolved backlog entry is entry 1 of `product/backlog/pull-request.md` on branch `feature/five-new-agent-lint-rules`, and its `Proposal` authorises path-and-function anchors or verified current lines.

## Existing functionality

1. `walkFences` in `agent-lint/src/markdown/mask-code.ts:78` is the single fence walk reused by masking (`maskFencedBlocks` at line 112) and by `unclosedFenceOffset` (line 116); no new mechanism is introduced.
2. `gh pr edit <reference> --body-file ./temp/pr-body.md` is the existing mechanism for replacing a pull request body wholesale while preserving the remaining paragraphs by construction of the body file.

## Implementation steps

1. Promote this plan from `product/plans/draft/` to `product/plans/ready/`, then implement the committed part: move it to `product/plans/complete/` and remove entry 1 whole from `product/backlog/pull-request.md`, leaving entry 2 and the file skeleton byte-for-byte unchanged. Run `$janissary/scripts/run.mjs check-diff` as the build command for this step.
2. Commit the plan promotion and backlog removal as one Conventional Commits commit and push to `feature/five-new-agent-lint-rules`. Run `$janissary/scripts/run.mjs check-diff` before committing.
3. After the push succeeds, read the current body with `gh pr view <reference> --json body`, replace only the stale anchor parenthetical in the "What" section with the path-and-function anchors from Requirement 1, write the full body to `./temp/pr-body.md`, and apply it with `gh pr edit <reference> --body-file ./temp/pr-body.md`. Re-read the body and confirm every other paragraph is unchanged and no statistics or SHAs were added to the corrected paragraph.

## Tests

Documentation-only plan with no code changes: no automated tests are added or changed. The existing pinning tests named under Preserved behavior remain untouched and are not run for a description-only change; `$janissary/scripts/run.mjs check-diff` is run for the committed plan and backlog changes.

## Out of scope

- Correcting anchors elsewhere in the description, in the completed feature plans, or in any other file; the completed-plans anchors are a separate backlog entry.
- Any change to `agent-lint/src/markdown/mask-code.ts`, its tests, the specs, the README, help pages, or the `documentation/` trees.
- Merging, closing, or retitling pull request 2524.

## Verification

Run `$janissary/scripts/run.mjs check-diff` for the committed changes. Then, for the description, search `agent-lint/src/markdown/mask-code.ts` for `walkFences` and `unclosedFenceOffset` with `grep -F -e`, confirm the edited anchors name those functions at the current head, and diff the applied body against the pre-edit body to confirm only the anchor parenthetical changed. The edit is incomplete if any `:85` or `:123` mask-code anchor remains in the "What" section or if any other paragraph differs.
