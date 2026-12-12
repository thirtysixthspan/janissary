# Correct the completed plan's stale fence and counted-lines assumptions

**Complexity: 1/10** — 0 production lines added, 0 production files edited, 4 requirements and 3 existing pinning scenarios (p=3.22)

## Goal

`product/plans/complete/5-new-agent-lint-rules.md` preserves two planning-time assumptions that the shipped code has overtaken: its closing-fence assumption says only trailing spaces close a fence, and its file-size assumption says `link-destinations.ts` has 193 counted lines today. A maintainer trusting the first could restore spaces-only closers and unmask missing text after tab-closed fences, and trusting the second could miss how little headroom the link module has under its 200-line limit. This fix rewrites only those two assumptions in the completed plan to match the shipped code at this head, so the completed plan stops teaching the stale rules while every shipped behavior stays exactly as it is.

## Requirements

1. The closing-fence assumption in `product/plans/complete/5-new-agent-lint-rules.md` states that `isClosingFence` in `agent-lint/src/markdown/mask-code.ts` allows trailing spaces or tabs and rejects any other trailing character (entry proposal: "rewrite the closing-fence assumption to state that isClosingFence in agent-lint/src/markdown/mask-code.ts allows trailing spaces or tabs and rejects any other trailing character").
2. The file-size assumption in the same completed plan states the counted non-blank, non-comment line count of `agent-lint/src/markdown/link-destinations.ts` after `positionAt` moved out to `agent-lint/src/markdown/position.ts` and the optional `label` field was added, and states that this count is under the 200-line limit at this head (entry proposal: "rewrite the file-size assumption to state the counted non-blank non-comment line count of agent-lint/src/markdown/link-destinations.ts after the position helper moved out and the label field was added, which is under the 200-line limit at this head").
3. Any anchor retained for those helpers in the rewritten assumptions is by path and function name only, with no line number that would rot (entry proposal: "Keep any retained anchor to those helpers by path and function name only, with no line number that would rot").
4. No code, spec, or README wording changes, because requirement 18 of the completed plan, `product/specs/agent-lint.md`, and `agent-lint/README.md` already state spaces or tabs correctly (entry proposal: "Change no code, spec, or README wording, because requirement 18, the spec, and the README already state spaces or tabs correctly"), and the resolved branch-backlog entry is removed on promotion to `complete/`.

## Design decisions

- Rewrite the two assumptions in place in the completed plan rather than adding a correction note elsewhere, because the stale sentences are themselves the defect a reader would trust (entry proposal; assumption 6 below).
- State the counted-lines figure as a dated-at-this-head fact tied to the moved `positionAt` helper and the added `label` field, instead of repeating the planning-time 193, because 193 was true before the move and does not describe the shipped module (assumption 2).
- Anchor the rewritten helpers by path and function name only, because a line number in a completed plan rots on the next edit while the function name stays findable (assumption 1).
- Change no runtime behavior and pin the shipped behavior with the existing tests named under Preserved behavior, because this is a wording-only correction to a completed plan (entry proposal risk: "no runtime behaviour moves").

## Preserved behavior

1. A closing fence followed by a tab closes the fence, text after it is not masked, and a fence followed only by trailing spaces still closes. Regression never allowed: restoring spaces-only closers so a tab-trailed fence masks the rest of the file. Pinning test: `agent-lint/src/markdown/mask-code.test.ts` "closes on a closing fence followed by a tab".
2. A closing line with extra text still does not close a fence. Regression never allowed: accepting any other trailing character as a closer. Pinning test: `agent-lint/src/markdown/mask-code.test.ts` "does not close on a closing line with extra text".
3. `linkDestinations` still yields each reference definition once with its raw `label`, including `//`, and leaves `label` unset on inline links. Regression never allowed: dropping or duplicating a destination while only its module's line count is restated. Pinning test: `agent-lint/src/markdown/link-destinations.test.ts` "carries the raw label on a reference definition, including //".

## Assumptions

1. `isClosingFence` in `agent-lint/src/markdown/mask-code.ts` skips the leading indent and the fence run, then returns false on any trailing character that is neither a space nor a tab and true otherwise (`isClosingFence` in `agent-lint/src/markdown/mask-code.ts`).
2. `agent-lint/src/markdown/link-destinations.ts` imports `positionAt` from `./position.js` with no copy or re-export, defines the optional `label` field on `LinkDestination`, and has 198 non-blank, non-comment lines at this head, under the 200-line limit in `agent-lint/eslint.config.mjs` (`linkDestinations` in `agent-lint/src/markdown/link-destinations.ts`; `positionAt` in `agent-lint/src/markdown/position.ts`).
3. The completed plan, the agent-lint spec, and the agent-lint README already state spaces or tabs for closing fences, in requirement 18 of `product/plans/complete/5-new-agent-lint-rules.md` and its matching spec and README sentences, so only the two assumptions need correction.

## Existing functionality

1. Fence masking: `maskCode` in `agent-lint/src/markdown/mask-code.ts` blanks fenced blocks through the shared fence walk, and `isClosingFence` in the same module decides closing-fence trailing characters; reused unchanged, this fix only restates its rule in the completed plan.
2. Link destinations: `linkDestinations` in `agent-lint/src/markdown/link-destinations.ts` yields destinations with the shared `positionAt` helper from `agent-lint/src/markdown/position.ts`; reused unchanged, this fix only restates its module's counted lines in the completed plan.

## Implementation steps

Each step's build command is `$janissary/scripts/run.mjs check-diff`, run as `npm --silent run check:diff -- --quiet` after the step.

1. Rewrite assumption 6 in `product/plans/complete/5-new-agent-lint-rules.md` to state that `isClosingFence` in `agent-lint/src/markdown/mask-code.ts` allows trailing spaces or tabs and rejects any other trailing character, anchoring it by path and function name only with no line number.
2. Rewrite assumption 15 in the same completed plan to state the 198 counted non-blank, non-comment lines of `agent-lint/src/markdown/link-destinations.ts` after `positionAt` moved out and `label` was added, under the 200-line limit at this head, again with no helper line-number anchor. Then move this fix plan from `ready/` to `complete/` and remove the resolved entry from `product/backlog/pull-request.md`, leaving every other entry unchanged.

## Tests

Documentation-only plan with no code changes, so no new tests are added and the documents are verified by reading them, per Testing practices. The shipped behaviors the corrected assumptions describe stay pinned by the existing tests named under Preserved behavior: `agent-lint/src/markdown/mask-code.test.ts` "closes on a closing fence followed by a tab" and "does not close on a closing line with extra text", and `agent-lint/src/markdown/link-destinations.test.ts` "carries the raw label on a reference definition, including //". The counted-lines figure is verified by counting non-blank, non-comment lines in `agent-lint/src/markdown/link-destinations.ts` (198 at this head) rather than by a test.

## Out of scope

- Any change to `agent-lint/` source, tests, or fixtures, to `product/specs/agent-lint.md`, or to `agent-lint/README.md`, which already state the shipped behavior correctly.
- The second branch-backlog entry (sharing the fence module's leading-space counting behind one helper), which stays in `product/backlog/pull-request.md` untouched.
- User and developer documentation under `documentation/`, owned by `update-documentation.md`, and any help-page wording, since no command, flag, or key binding changes.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes via `npm --silent run check:diff -- --quiet` after each step.
2. Read the rewritten assumptions 6 and 15 in `product/plans/complete/5-new-agent-lint-rules.md` and confirm they state spaces-or-tabs with rejection of any other trailing character for `isClosingFence` in `agent-lint/src/markdown/mask-code.ts`, and 198 counted lines under the 200-line limit for `agent-lint/src/markdown/link-destinations.ts` after `positionAt` moved out and `label` was added, with no line-number anchor for those helpers. The edit is incomplete if "193" or a spaces-only closing-fence claim remains in those assumptions.
3. Confirm the existing pinning tests still describe the shipped behavior by reading `agent-lint/src/markdown/mask-code.test.ts` lines for the tab-closing and extra-text cases and `agent-lint/src/markdown/link-destinations.test.ts` for the reference-definition label cases, and confirm `git diff` touches no code, spec, or README file.
