<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Remove the duplicated option-tail parsing introduced for pick by sharing it with choose.

Existing Issue: The new pick parser repeats the choose parser's entire option walk, so the grammar for `--option`, `--description`, and bare `--` rejection now has two independent copies that can drift. Severity: 4/10

Existing Risk: 4/10 - A future change to option labels or descriptions applied to one parser leaves the other quietly stale, so one question form accepts text the other rejects.

Proposal Risk: 2/10 - A shared helper leaves one grammar source of truth, and the existing choose and pick parsing tests pin the behavior that must stay identical.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2273 "share the option-tail parser between the choose and pick commands". In `src/question-command.ts`, extract the option-tail token walk duplicated in `parseChooseCommand` and `parsePickCommand` into one pure helper that takes the token array and a starting index and returns either the ordered `QuestionChoice[]` (honouring the `--option` escape, at most one trailing `--description` per choice, and rejection of any other `--` token) or an error. Keep each parser's kind-specific leading flags where they are: choose's single `--default`, and pick's `--max` plus repeated `--default`, then hand the remaining tokens to the shared helper and pass the result to `validateChoiceRequest` or `validatePickRequest` respectively. Add a regression case in `src/question-command.test.ts` that feeds the same option tail, including an `--option` label and a `--description`, to a `question choose` and a `question pick` command and asserts identical choices and descriptions, and keep the existing malformed-flag and repeated-description cases for both forms. Do not change either command's accepted grammar or its usage text.
