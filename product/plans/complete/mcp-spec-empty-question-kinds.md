# Qualify the MCP spec's empty-question refusal to the ask and approve kinds

**Complexity: 1/10** — spec-only edit, no production code or tests; 3 requirements, 0 test scenarios (p=2.56)

## Goal

The MCP server spec's refusal list has a bullet that says `question must not be empty.` for an empty question, or for a missing one on `ask` and `approve`. The bullet names no kind for the empty case, so a reader can take it to cover a blank `choose` question, which returns `Invalid choice question.`, or a blank `pick` question, which returns `Invalid pick question.`. This plan qualifies the bullet so it names only `ask` and `approve`, and points `choose` and `pick` to their own bullets. It also states the one exception verified in the code: an `ask` or `approve` call that carries `defaultOptions` or `max` is read as a pick and returns `Invalid pick question.`. No code, test, or help changes.

## Requirements

1. The empty-question bullet in `product/specs/mcp-server.md` names only `ask` and `approve` as the kinds that return `question must not be empty.` for a blank or missing question.
2. The empty-question bullet states that an `ask` or `approve` call carrying `defaultOptions` or `max` returns `Invalid pick question.` instead.
3. The empty-question bullet states that a blank or missing question on `choose` or `pick` returns the `choose` or `pick` text listed in the bullets below it, and does not name the empty-question text.

## Design decisions

- The bullet is qualified in place rather than duplicated. The spec's schema-validation paragraph already says a missing `question` on `choose` or `pick` returns `Invalid choice question.` or `Invalid pick question.`, so the bullet points to the per-kind bullets instead of restating them.
- The `defaultOptions` and `max` exception is included because the bullet would otherwise overclaim. Assumption 2 anchors it.
- The `choose` and `pick` bullets are not edited. They already name their own texts.

## Preserved behavior

1. An `ask` call with `tab` and a missing `question` returns `question must not be empty.` and opens no panel. Negative assertion: it does not return `Invalid pick question.` or `Invalid choice question.`. Test: `returns the exact empty-question text for a single call missing question` in `src/mcp/question-tool.test.ts`.

## Assumptions

1. In `src/mcp/question-tool.ts`, `readSingle` returns `QUESTION_ERROR.emptyQuestion` at line 163 (`if (typeof question !== 'string' || question.trim() === '') return { error: QUESTION_ERROR.emptyQuestion };`). That line sits after the `choose` branch (lines 155 to 162) and the pick routing, so it is reached only for `ask` and `approve`.
2. In `src/mcp/question-tool.ts`, `readSingle` at line 152 (`if (kind === 'pick' || defaultOptions !== undefined || max !== undefined) return readPick(...)`) sends an `ask` or `approve` call that carries `defaultOptions` or `max` to `readPick`. `readPick` at line 102 (`if (kind !== 'pick') return refusal;`) returns `QUESTION_ERROR.invalidPick`, so such a call gets `Invalid pick question.` whatever its question.
3. In `src/mcp/question-tool.ts`, `readSingle` at line 160 returns `QUESTION_ERROR.invalidChoice` for a blank or missing `choose` question, so the `choose` text is `Invalid choice question.`.

## Existing functionality

1. The spec's schema-validation paragraph in `product/specs/mcp-server.md` (`so a missing question on choose or pick returns Invalid choice question. or Invalid pick question.`) already states the per-kind texts for `choose` and `pick`. The bullet points to the per-kind bullets rather than repeating that sentence.
2. The `choose` bullet (`for a choose whose question is blank or missing`) and the `pick` bullet (`for a pick whose question is blank or missing`) in `product/specs/mcp-server.md` already name their own texts, so they need no change.
3. The `QUESTION_ERROR` constant in `src/mcp/question-tool.ts` (`emptyQuestion`, `invalidChoice`, `invalidPick`) holds the exact strings the spec quotes, so no text changes.

## Implementation steps

1. Edit the empty-question bullet in `product/specs/mcp-server.md`, the bullet that begins `question must not be empty.` in the refusal list. Name `ask` and `approve` as the kinds, state the `defaultOptions` or `max` exception with `Invalid pick question.`, and point a blank or missing `choose` or `pick` question to the per-kind bullets below.
2. Leave every other bullet and paragraph in `product/specs/mcp-server.md` unchanged.
3. Leave `src/mcp/question-tool.ts`, `src/shared/question-single.ts`, `src/shared/question-choice.ts`, every test file, and every help and documentation page unchanged.
4. Run `$janissary/scripts/run.mjs check-diff`. A spec-only change may report no checks; record what it reports.

## User interface

None. The change alters no panel, focus behavior, key binding, or visible surface.

## Tests

No application behavior changes and no code is introduced, so no new tests are written. The behavior the bullet describes is already pinned by the preserved-behavior test above. The `defaultOptions` and `max` exception for `ask` and `approve` has no test naming it in `src/mcp/question-tool.test.ts`; the plan does not add one, because the change is spec-only and the task forbids new tests for a documentation-only change.

## Out of scope

- Changing `src/mcp/question-tool.ts`, `src/shared/question-single.ts`, or `src/shared/question-choice.ts`. The refusal texts and routing are correct as built.
- Documenting the `Invalid pick question.` result for an `ask` or `approve` call that carries `defaultOptions` or `max` in a bullet of its own, or in the schema-validation paragraph. The bullet states it only for a blank or missing question.
- Editing the `choose` and `pick` bullets, the batch rule, or any other spec section.
- Editing `help/`, `documentation/user-documentation/`, or `documentation/developer-documentation/`.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`. It should pass, or report no checks for a spec-only change.
2. Read `product/specs/mcp-server.md` at the empty-question bullet. A reader should find that `question must not be empty.` is named for `ask` and `approve` only, that `defaultOptions` or `max` on those kinds returns `Invalid pick question.`, and that a blank or missing `choose` or `pick` question points to the per-kind bullets. Cross-check `src/mcp/question-tool.ts` lines 152, 160, and 163. The change was not made correctly if the bullet still names no kind for the empty case, or if it says `choose` or `pick` return the empty-question text.
3. Run `git diff --stat`. The only changed files should be `product/specs/mcp-server.md`, the plan, and `product/backlog/pull-request.md`.
