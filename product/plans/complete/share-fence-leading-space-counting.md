# Share the fence module's leading-space counting behind one helper

**Complexity: 2/10** — ~9 added lines, 1 production file, 4 requirements and 7 existing pinning scenarios (p=4.28)

## Goal

`agent-lint/src/markdown/mask-code.ts` counts a fence line's leading spaces in three places: the inline loop in `fenceRun`, the inline loop in `isClosingFence`, and the `leadingSpaces` helper the fence walk uses for the unclosed-fence offset, so the indent rule for a fence lives in three copies. A future change to fence indent handling that updates only one or two of the copies would make the unclosed-fence column disagree with the fence the masking walk actually opened, misdirecting the author to the wrong character on an indented fence. This fix makes the one existing helper the only loop that counts indent spaces in the module, with every current masking and offset outcome preserved, so the indent rule has a single home.

## Requirements

1. Exactly one loop in `agent-lint/src/markdown/mask-code.ts` counts leading spaces, and `fenceRun`, `isClosingFence`, and the fence walk that computes the unclosed-fence offset all use that one helper (entry: "Share the fence module's leading-space counting behind one helper instead of three copies").
2. Fences indented by at most three spaces still open and close in `maskCode`, and a fence-like line indented four spaces still does not open a fence (entry proposal: "fences indented by at most three spaces still open and close in maskCode").
3. A tab-trailed closing fence still closes (entry proposal: "a tab-trailed closing fence still closes").
4. `unclosedFenceOffset` still returns the first fence character's offset for backtick and tilde fences indented zero and three spaces (entry proposal: "unclosedFenceOffset still returns the first fence character's offset for backtick and tilde fences indented zero and three spaces").

## Design decisions

- Reuse the existing `leadingSpaces` helper for all three call sites rather than adding an indent field to `Fence`, because the helper already exists for the walk offset and `isClosingFence` can recompute the same count through it with no interface change (entry proposal: "extract the leading-space loop into one helper used by fenceRun, isClosingFence, and the walk that computes the unclosed-fence offset, or have fenceRun return its indent count for the walk to reuse").
- Move the helper above `fenceRun` so all three callers sit below its definition, matching the file's existing helper-before-caller order.
- Change no behavior, test expectation, spec, or README wording, because the counting behavior is unchanged and the existing offset and masking tests pin every preserved outcome (entry proposal: "Preserve every current outcome" and "leaving all expectations unchanged").

## Preserved behavior

1. A fence indented three spaces opens and closes in `maskCode`, so the lines between its markers are masked and the line after the closing fence stays visible. Regression never allowed: an indented fence no longer opening, or a fence-like line indented four spaces masking following text. Pinning test: `agent-lint/src/markdown/mask-code.test.ts` "opens a fence indented 3 spaces".
2. A closing fence followed by a tab still closes the fence, so text after it is not masked. Regression never allowed: restoring spaces-only closers so a tab-trailed fence masks the rest of the file. Pinning test: `agent-lint/src/markdown/mask-code.test.ts` "closes on a closing fence followed by a tab".
3. `unclosedFenceOffset` returns the offset of the first backtick of an unclosed backtick fence at zero indent. Regression never allowed: the offset landing on a leading space or past the fence run. Pinning test: `agent-lint/src/markdown/mask-code.test.ts` "returns the offset of the first backtick of an unclosed backtick fence".
4. `unclosedFenceOffset` returns the offset of the first tilde of an unclosed tilde fence indented three spaces, past the indent. Regression never allowed: the offset disagreeing with the fence the masking walk opened on an indented fence. Pinning test: `agent-lint/src/markdown/mask-code.test.ts` "returns the offset of the first tilde of an unclosed tilde fence indented three spaces".

## Assumptions

1. `leadingSpaces` in `agent-lint/src/markdown/mask-code.ts:66` counts leading `' '` characters and returns the count, and the fence walk already uses it for the unclosed offset (`leadingSpaces` in `agent-lint/src/markdown/mask-code.ts`; `offset = start + leadingSpaces(line)` in `walkFences`).
2. The two remaining copies are the inline loop at the head of `fenceRun` in `agent-lint/src/markdown/mask-code.ts:15` and the inline loop at the head of `isClosingFence` in `agent-lint/src/markdown/mask-code.ts:45`, each counting the same leading spaces the helper counts.
3. `agent-lint/src/markdown/mask-code.ts` has 159 counted non-blank, non-comment lines at this head, under the 200-line limit in `agent-lint/eslint.config.mjs:9` (`max-lines`), so replacing the two inline loops with helper calls needs no new module.

## Existing functionality

1. Leading-space helper: `leadingSpaces` in `agent-lint/src/markdown/mask-code.ts:66` already implements the count for `walkFences`; reused by `fenceRun` and `isClosingFence` instead of their inline loops, it becomes the module's only indent loop.
2. Fence opening and closing: `fenceRun` in `agent-lint/src/markdown/mask-code.ts:14` decides the at-most-three-spaces opening indent and `isClosingFence` in `agent-lint/src/markdown/mask-code.ts:40` skips the indent plus the fence run before checking trailing characters; both keep their decisions and only change how the indent count is obtained.
3. Unclosed-fence reporting: `unclosedCodeFence` in `agent-lint/src/rules/unclosed-code-fence.ts:5` imports `unclosedFenceOffset` from `agent-lint/src/markdown/mask-code.ts:1` and reports at its first fence character; reused unchanged, its indented-fence case keeps pinning the shared counting.

## Implementation steps

Each step's build command is `$janissary/scripts/run.mjs check-diff`, run as `npm --silent run check:diff -- --quiet` after the step.

1. In `agent-lint/src/markdown/mask-code.ts`, move the existing `leadingSpaces` helper above `fenceRun`, replace `fenceRun`'s inline leading-space loop with a call to it, and replace `isClosingFence`'s inline leading-space loop with the helper count plus `run.length`, leaving the walk's existing helper call for the unclosed offset untouched, so exactly one loop in the module counts indent spaces. Then move this fix plan from `ready/` to `complete/` and remove the resolved entry from `product/backlog/pull-request.md`, leaving every other entry unchanged and restoring the master comment-and-heading skeleton when the entry was the last one.

## Tests

No new tests are added, because this is a behavior-preserving refactor and the existing tests pin every preserved outcome with their expectations unchanged; the baseline run of the two fence test files passes at this head before the change. The scenarios that must keep passing are `agent-lint/src/markdown/mask-code.test.ts` "opens a fence indented 3 spaces" and "does not treat a fence-like line indented 4 spaces as a fence" for requirement 2, "closes on a closing fence followed by a tab" for requirement 3, "returns the offset of the first backtick of an unclosed backtick fence" and "returns the offset of the first tilde of an unclosed tilde fence indented three spaces" for requirement 4, and `agent-lint/src/rules/unclosed-code-fence.test.ts` "reports an unclosed indented fence once through the registry with the seven NDJSON fields" plus "reports an unclosed fence indented by three spaces past the indent" for the shared counting behind requirement 1.

## Out of scope

- Any change to fence behavior, test expectations, `product/specs/agent-lint.md`, or `agent-lint/README.md`, which already state the preserved behavior correctly.
- Any change to the other agent-lint rules, the code-span masking in the same module, or `agent-lint/src/markdown/position.ts`.
- User and developer documentation under `documentation/`, owned by `update-documentation.md`, and any help-page wording, since no command, flag, or key binding changes.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes via `npm --silent run check:diff -- --quiet` after the implementation step.
2. The agent-lint package checks that the root diff check does not cover pass: `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint test`, followed by the root `npm run lint:agents`.
3. Read `agent-lint/src/markdown/mask-code.ts` and confirm exactly one leading-space loop remains, in `leadingSpaces`, with `fenceRun`, `isClosingFence`, and the walk offset all calling it, and confirm `git diff` touches no test expectation, spec, or README file. The change is incomplete if any inline `while (line[index] === ' ')` loop survives outside the helper.
