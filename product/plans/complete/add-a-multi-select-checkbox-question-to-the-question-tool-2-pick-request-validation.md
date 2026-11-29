# Add shared validation for pick requests

**Complexity: 5/10** — 13 requirements, 16 test scenarios, ~35 added lines in one shared module (p=5.57)

Source plan: add-a-multi-select-checkbox-question-to-the-question-tool.md
Depends on: add-a-multi-select-checkbox-question-to-the-question-tool-1-pick-answer-pipeline.md

## Goal

Give the command parser and the MCP tool one shared, pure check for a `pick` request, so a malformed question, label, cap, or default is rejected in exactly one place with the same rules as `choose`. This subplan adds the validator alone. The parser that turns a rejection into usage text and the MCP tool that turns it into `Invalid pick question.` land in later subplans.

## Requirements

1. Per the user's answer "Same as choose" (source requirement 12), a `pick` request with a blank question is rejected.
2. Per the same answer (source requirement 13), a `pick` request with zero options is rejected.
3. Per the same answer (source requirement 14), a `pick` request with a blank label is rejected.
4. Per the same answer (source requirement 15), a `pick` request with a duplicate label is rejected.
5. Per the same answer (source requirement 16), the reserved label `Type your own answer` is rejected as a declared option.
6. Per the scope extra chosen by the user, "a `--max <n>` caps how many labels can be submitted" (source requirement 27), a well-formed `pick` request with a single whole-number `max` is accepted. How that cap limits a submitted answer belongs to answer validation, not here.
7. Per the user's answer "Strict" (source requirement 32), a `--max` that is not a finite whole number of at least 1 is rejected.
8. Per the same answer (source requirement 33), a repeated `--max` is refused. The parser's token walk rejects the second flag before the validator is called, because the validator takes only one cap; subplan 4 pins this case in `src/question-command.test.ts`.
9. Per the same answer (source requirement 34), a `--default` naming an undeclared label is rejected.
10. Per the same answer (source requirement 35), the same `--default` given twice is rejected.
11. Per the same answer (source requirement 36), more default labels than `--max` is rejected.
12. Per the same answer (source requirement 37), a `--max` above the option count is accepted.
13. Per the same answer, a `--max` above the option count imposes no effective cap.

## Design decisions

- Extend `src/shared/question-choice.ts` with `validatePickRequest` rather than adding a new module: the file is 26 lines and grows only by subplan 1's `formatQuestionAnswer`, so the result stays far under the 200-line limit and no extraction is needed. No new import is needed either; the module already imports `QuestionChoice` with the `.js` extension.
- Reuse `validateChoiceRequest` for the question, labels, descriptions, and the reserved label, calling it with no single default. Both kinds therefore reject the same malformed labels, and this module never restates those checks (Assumptions 1 and 2).
- Match default labels exactly as `validateChoiceRequest` matches its single default at `src/shared/question-choice.ts:24` (`!labels.has(defaultOption)`): case-sensitive and whitespace-significant. A blank or undeclared default is rejected as undeclared; a repeat is rejected by exact equality. An absent or empty default list means no defaults, and the result omits `defaultOptions` just as `validateChoiceRequest` omits an absent `defaultOption` at `src/shared/question-choice.ts:25` (Assumption 4).
- Take `max` as one optional `number`. Reject `NaN`, `Infinity`, fractions, zero, and negatives; an absent cap means no cap, and the validator never compares `max` with `choices.length`, which is what makes requirements 12 and 13 true. Because the contract has a single cap, a repeated `--max` is a token-level rejection owned by `add-a-multi-select-checkbox-question-to-the-question-tool-4-pick-command-parser.md` (requirement 8).
- Keep the function pure: it returns a normalized request or `undefined`, never an error string, and does no I/O. Callers choose their own wording: usage text in subplan 4 and `Invalid pick question.` in subplan 6.
- Track source requirements as follows: requirements 1–5 are 12–16, requirement 6 is 27, and requirements 7–13 are 32–37 with 37 split into acceptance and effect. Requirements 32–37 are shared with subplan 4: this subplan pins the validator's decision, that subplan pins the parser's usage-text result.
- Land subplan 1 first. It adds the `max` and `defaultOptions` fields this result feeds and puts `formatQuestionAnswer` in the same file. This subplan has no callers yet, so it stays green on its own; subplans 3, 4, and 6 consume `validatePickRequest` later.

## Preserved behavior

1. A `choose` request still refuses `Type your own answer` as a declared option; it must not start accepting that label once `pick` shares the reserved rule. Test: `src/shared/question-choice.test.ts` "rejects the exact reserved label" at line 28.
2. A `choose` request with a single default still checks exact membership in the declared labels; calling the shared validator with no default must not change that rule. Test: `src/shared/question-choice.test.ts` "rejects a default that does not exactly match an option label" at line 47.

## Assumptions

1. `validateChoiceRequest` at `src/shared/question-choice.ts:7` (`export function validateChoiceRequest(`) owns the shared question, label, description, and single-default rules.
2. `CUSTOM_ANSWER_LABEL` at `src/shared/question-choice.ts:5` (`export const CUSTOM_ANSWER_LABEL = 'Type your own answer';`) is the shared reserved label.
3. `QuestionChoice` at `src/protocol/tab.ts:69` (`export type QuestionChoice = {`, with `description?: string;`) is the shared option shape that `pick` reuses for labels and descriptions.
4. `validateChoiceRequest` omits an absent optional field at `src/shared/question-choice.ts:25` (`return defaultOption === undefined ? { question, choices } : { question, choices, defaultOption };`), the precedent for omitting absent `defaultOptions` and `max` here.

## Existing functionality

1. `validateChoiceRequest` at `src/shared/question-choice.ts:7` (`export function validateChoiceRequest(`) normalizes a `choose` request and owns its label rules.
2. `CUSTOM_ANSWER_LABEL` at `src/shared/question-choice.ts:5` (`export const CUSTOM_ANSWER_LABEL = 'Type your own answer';`) is the single source of the reserved label.
3. `QuestionChoice` at `src/protocol/tab.ts:69` (`export type QuestionChoice = {` with `description?: string;`) is the `{ label, description? }` option type.
4. The existing import at `src/shared/question-choice.ts:1` (`import type { QuestionChoice } from '../protocol/tab.js';`) shows the NodeNext `.js` extension to keep; this subplan needs no new import.
5. The web already imports this module at `web/src/shared/questions/ChoiceQuestionForm.tsx:3` (`import { CUSTOM_ANSWER_LABEL } from '@shared/shared/question-choice';`), so a new function here is consumable on both sides without a new shared alias.

## Implementation steps

Land this step in one commit, after subplan 1. Build command and green check: `$janissary/scripts/run.mjs check-diff`; the tree must be green at this commit without subplans 3, 4, or 6.

1. Add `validatePickRequest` to `src/shared/question-choice.ts`. Its contract: accept the question text, an ordered `QuestionChoice[]`, an optional list of default labels, and one optional numeric cap; return the normalized result or `undefined`. First call `validateChoiceRequest` with the question and choices and no single default, and return `undefined` when it does, so the question and label rules stay identical to `choose`. Then reject a cap that is not a finite whole number of at least 1, a default that is not an exact declared label, a repeated default, and more defaults than the cap. Accept an absent or empty default list and a cap above the option count without comparing the cap to `choices.length`. Preserve the declared order of `choices` and of `defaultOptions` in the result, omit optional keys that have no value, and never return an error string. The single cap parameter leaves repeated `--max` flags to subplan 4's parser. Build command and green check: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. No user-visible surface changes; this is a pure validation function with no callers yet. The panel's rendering of validated defaults and cap arrives in later subplans.

## Tests

- `src/shared/question-choice.test.ts`: a well-formed `pick` request is accepted with its fields preserved in declaration order and absent optional keys omitted (requirements 6 and 12).
- `src/shared/question-choice.test.ts`: blank question, zero options, blank label, duplicate label, reserved label, and blank description cases (requirements 1 through 5, plus the description rule inherited from `validateChoiceRequest`).
- `src/shared/question-choice.test.ts`: caps of `NaN`, `Infinity`, a fraction, zero, and a negative are rejected (requirement 7).
- `src/shared/question-choice.test.ts`: an undeclared default, a blank default, a repeated default, and more defaults than the cap are rejected (requirements 9 through 11); an empty default list is accepted.
- `src/shared/question-choice.test.ts`: a cap above the option count is accepted with no effective cap, and an absent cap leaves no cap in the result (requirements 12 and 13).
- `src/shared/question-choice.test.ts`: the existing `choose` validation cases keep passing, pinning the reuse of `validateChoiceRequest` (preserved behavior 1 and 2).
- `src/question-command.test.ts` in subplan 4 pins the repeated-`--max` case (requirement 8); this subplan pins only the single-cap contract the parser relies on.

## Out of scope

- Answer validation and cap enforcement on submission, which are subplan 3's job, and the panel's over-cap state in later subplans.
- Parser-level usage text and repeated-flag rejection (subplan 4), and MCP type narrowing and the error string (subplan 6).
- No user or developer documentation page is a requirement here; the in-app help and specs belong to subplans 5 and 10.

## Verification

`$janissary/scripts/run.mjs check-diff`

Manual check against the running app: on a shell tab run `question choose "Ship?" "Type your own answer" Ship`. It must print the usage text and open no panel; a panel means the shared reserved-label rule was lost, since `choose` still calls `validateChoiceRequest` directly.

Reading check: open `src/shared/question-choice.ts` and confirm `validatePickRequest` delegates the question, label, and description rules to `validateChoiceRequest` with no single default instead of restating them, returns `undefined` for every rejection in requirements 1 through 5 and 7 through 11, and omits absent optional keys from its result. Then compare the test names in `src/shared/question-choice.test.ts` against requirements 1 through 7 and 9 through 13; a missing case means the shared rules are not fully pinned. A failure also looks like an error string returned by the validator, a second cap parameter, a default compared after lowercasing or trimming, or a cap compared with the option count.
