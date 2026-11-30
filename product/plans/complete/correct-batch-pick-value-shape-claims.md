# Correct the claim that a batch pick value is always a JSON array

**Complexity: 1/10** — 0 added production lines, 0 production files, 6 requirements, 0 new test scenarios, 0 new units (p=2.95)

## Goal

The agent-questions spec, the question help page, and pull request 2279's description each say that a `pick` value inside a batch answer is always a JSON array. The code does not behave that way: a pick step answered with a typed alternative yields a plain string in the same batch object. This plan corrects those three claims so each states the real shape, and changes no code, because the code already produces both shapes and the agent-facing behavior is correct. The point is that an agent reading the documented shape must not treat every pick value as a list.

## Requirements

1. The batch-answer paragraph in `product/specs/agent-questions.md` states that a `pick` value is a JSON array of checked labels, or the plain trimmed text when a typed alternative is the answer, and that every other kind is a string. The current sentence "Within that object a `pick` value stays a JSON array and every other kind is a string" is replaced, and no other sentence in that paragraph changes.
2. A typed alternative that is blank or whitespace-only in a batch `pick` step is described as an empty array, since that is what the record holds for it; the spec sentence in requirement 1 says so, matching the single-pick sentence earlier in the spec.
3. The text result paragraph in `help/question.md` (the batch paragraph beginning "Supply `questions` instead of `kind` and `question`") states the same two shapes in place of "with `pick` values as arrays and every other kind as a string", and nothing else in that paragraph or the page changes.
4. The pick sentence of the single-question help paragraph in `help/question.md` (checked labels as JSON array text, typed alternative as plain text) stays as written, because it is already correct for single questions.
5. The pull request 2279 description's How to verify step 3 expectation, which currently reads "with a `pick` value as a JSON array and the `ask` value as a string", names the same two shapes, and every other paragraph of the description is byte-for-byte unchanged.
6. No file under `src/`, `web/src/`, `documentation/user-documentation/`, or `documentation/developer-documentation/` changes.

## Design decisions

- The code is the source of truth. The documented shape follows `formatQuestionAnswer` and the batch answer assembly, which already serialize a pick step as an array for checked labels and as a string for a typed alternative. (Assumptions 1 to 3.)
- Each correction states the two shapes in the same words the single-question pick sentences already use, so the three documents agree with each other. (Existing functionality 2 and 3.)
- Only the sentences the entry names are edited. The description is edited after the push, as the task's Step 8 requires, so it never describes work that is not on the branch.
- Documentation under `documentation/` is not touched; the help page is edited only because it documents the batch answer shape today.

## Preserved behavior

1. A batch record's `pick` value with checked labels is serialized as a JSON array inside the object and must not be flattened to a string. Negative assertion: no checked-label pick reaches the agent as a bare string. Test: `src/shared/question-choice.test.ts` "serializes a record as compact JSON object text with pick arrays intact".
2. A single `pick` answered with a typed alternative reaches the agent as plain text and must not be wrapped as a JSON array. Negative assertion: a string answer is never quoted or bracketed. Test: `src/mcp/executor.test.ts` "serializes a resolved $label answer through the pick executor result" (the `string` row).
3. A batch answer returns through the MCP text result as one compact JSON object keyed by id and must not be returned as a bare value. Negative assertion: a batch never returns a list or string instead of the id-keyed object. Test: `src/mcp/executor.test.ts` "registers a batch on the resolved tab and returns compact JSON object text".

## Assumptions

1. `formatQuestionAnswer` returns a record as `JSON.stringify` output and a string unchanged: `src/shared/question-choice.ts:85`, "if (isRecord(answer)) return JSON.stringify(answer);".
2. `validatePickAnswer` accepts a string only when its trimmed value is non-blank: `src/shared/question-choice.ts:58`, "if (typeof answer === 'string') return answer.trim() !== '';".
3. `pickAnswer` returns the trimmed custom text as a string when the custom alternative is checked, and an empty array when that text is blank: `web/src/shared/questions/pick-selection.ts:59`, "if (state.customChecked) {".
4. `stepAnswer` returns the pick answer from `pickAnswer` unchanged, and `assembleBatchAnswer` stores it under the step id without conversion: `web/src/shared/questions/batch-steps.ts:57`, "if (step.kind === 'pick') return pickAnswer(pickState(step, input), asPickQuestion(step));".
5. The server accepts a batch record through `validateBatchAnswer` and resolves it unchanged: `src/questions.ts:112`, "if (!isAnswerRecord(answer) || !validateBatchAnswer(entry.questions, answer)) return false;", followed by `this.finish(entry, answer);`.

## Existing functionality

1. `formatQuestionAnswer` in `src/shared/question-choice.ts:85`, which already produces both the record JSON and the string text for the agent.
2. The single-question pick sentences in `product/specs/agent-questions.md:42` ("checked option labels reach the agent as compact JSON array text ... a typed alternative reaches it as its plain trimmed text") and `help/question.md:46`, whose wording the corrected batch sentences reuse.
3. `pickAnswer` in `web/src/shared/questions/pick-selection.ts:59`, the function that defines the pick value shape in the panel.
4. The three preserved-behavior tests listed above, which already pin both shapes.

## Implementation steps

1. Edit `product/specs/agent-questions.md`, the batch paragraph at line 44, replacing the sentence "Within that object a `pick` value stays a JSON array and every other kind is a string." with the corrected two-shape sentence. Run `$janissary/scripts/run.mjs check-diff` after the change.
2. Edit `help/question.md`, the batch paragraph at line 48, replacing "with `pick` values as arrays and every other kind as a string" with the same two-shape wording. Run `$janissary/scripts/run.mjs check-diff` after the change.
3. Move this plan from `./product/plans/ready/` to `./product/plans/complete/`, remove the resolved entry from `./product/backlog/pull-request.md`, and commit and push to `feat/question-batch` through the Step 8 publication flow.
4. After the push succeeds, read the body with `gh pr view 2279 --json body`, replace only the How to verify step 3 expectation sentence, write the full body to `./temp/pr-body.md`, and apply it with `gh pr edit 2279 --body-file ./temp/pr-body.md`.

## UI design

None. The change corrects documentation text only; no panel, control, focus, or key binding changes.

## Tests

No tests are added. The change alters no application behavior and introduces no code, so there is no new behavior for a test to cover, and the task forbids inventing tests for documentation. The three preserved-behavior tests above are the existing tests that pin both shapes, and they keep passing unchanged because no code changes; `$janissary/scripts/run.mjs check-diff` runs them when a code change is present and may report no checks for this docs-only diff.

## Out of scope

- Changing any code, including the formatter, the batch validator, the pick panel, or the MCP executor.
- Editing the single-question pick sentences, which are already correct.
- Editing any other paragraph of the pull request description, its title, or any other backlog entry.
- Editing `documentation/user-documentation/` or `documentation/developer-documentation/`.
- Changing the `pick` wire format, including whether a blank typed alternative should become an empty array.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. For a docs-only diff it may report no checks, and that result is recorded, not treated as proof.

Reading-based check: open `product/specs/agent-questions.md` line 44 and confirm that it states a `pick` value is a JSON array of checked labels, or plain trimmed text for a typed alternative, and that every other kind is a string. Open `help/question.md` line 48 and confirm it states the same two shapes. Open `src/shared/question-choice.ts:58` and `web/src/shared/questions/pick-selection.ts:61`-`:62` and confirm a typed alternative is a string and a checked-label pick is an array, which the two documents must match. After the push, run `gh pr view 2279 --json body --jq .body` and confirm step 3's expectation names both shapes and the rest of the body matches the body read before the edit. A failure is any remaining sentence in these three places that says a batch `pick` value is always an array.
