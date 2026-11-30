# Document the batch ask prefill in the question help page

**Complexity: 1/10** — docs-only change with no production lines or files and four requirements (p=2.71)

## Goal

The `question` help page never shows that a batch `ask` segment can take a typed `--default <text>` prefill, although the agent-questions spec and the batch parser both accept it. A reader of `help question` has no way to learn that a typed batch step can start with prefilled text. This plan adds one example to the page's Examples list that places the prefill directly after a batch ask question, followed by one sentence describing it. The change is documentation only, and it lets a reader meet the feature where they look.

## Requirements

1. The `question` help page gains one example in its Examples list showing a `question batch` command whose `ask` segment carries `--default "Draft notes"` directly after its question. The source is `product/specs/agent-questions.md:15`, which says an `ask` segment may carry `--default <text>` after its question.
2. The example's sentence says the `--default` text prefills that step's text field. The source is the same spec line, "to prefill its step," and `web/src/shared/questions/batch-steps.ts:104`, where an ask step's input starts from `step.defaultOption`.
3. The example's sentence says the prefilled text is submitted unless the human changes it. The source is `src/shared/question-choice.ts:80`, where `refusesQuestionAnswer` never refuses an ask answer, so Submit stays enabled with the prefill in place.
4. The example is a valid command that parses to a batch whose ask item carries `defaultOption` `Draft notes`. The source is the existing test "moves an ask --default text into the step prefill" in `src/question-batch-command.test.ts`.

## Design decisions

- The example goes into the existing Examples list in `help/question.md`, because that list already shows the CLI batch form at its batch example line. A separate section would split the page's one-command-per-bullet style.
- The example is a two-step batch, so the prefill appears in the same shape as the batch example the page already shows. The prefill is the only new element.
- The usage lines stay unchanged, because the spec's grammar line `product/specs/agent-questions.md:24` also omits `--default` and the spec is the source the help page must match. This follows Assumption 3.
- The rule is stated as one sentence after the example rather than as a new usage line, because the prefill is an optional modifier on one segment.

## Preserved behavior

1. The batch parser reads an `ask` segment's prefill only when `--default` directly follows the question, and takes the next token as the prefill. The negative assertion is that the `--default` token must not end up inside the question text or in the segment's other fields. The existing test that pins this is "moves an ask --default text into the step prefill" in `src/question-batch-command.test.ts`.
2. An ask item's `defaultOption` reaches the shared validator and is carried through as the step prefill. The negative assertion is that the prefill must not be dropped or moved to another item. The existing test that pins this is "accepts a valid questions batch and carries an ask defaultOption as its prefill" in `src/mcp/question-tool.test.ts`.

## Assumptions

1. The web batch form seeds an ask step's text field from the item's prefill when no answer is saved: `web/src/shared/questions/batch-steps.ts:104`, `return text ?? step.defaultOption ?? '';`.
2. An ask answer is never refused by step validity, so a prefilled ask step can be submitted unchanged: `src/shared/question-choice.ts:80`, `return kind === 'choose' && answer.trim() === '';`, which returns false for an ask answer.
3. The spec already states the ask prefill rule, so the spec needs no edit: `product/specs/agent-questions.md:15`, "an `ask` segment may also carry `--default <text>` after its question to prefill its step."
4. The batch parser reads the prefill only directly after the question: `src/question-batch-command.ts:15`, `rest[2]?.toLowerCase() === '--default'`, and `src/question-batch-command.ts:16`, `prefill = rest[3];`.

## Existing functionality

1. The Examples list in `help/question.md`, under the `**Examples**` heading, holds the existing batch example `question batch --id release --header Release choose "Release?" ...`, which the new example follows.
2. The help check: `scripts/diff-checks.mjs:46`, `if (hasHelpMarkdownChanges(files))`, queues `test:help`, which runs `src/commands.test.ts`, so a help edit is checked by `check-diff`.
3. The batch parser's ask prefill branch: `src/question-batch-command.ts:15-23`, the mechanism the example is verified against.

## Implementation steps

1. Edit `help/question.md` only. Add one bullet to the Examples list directly after the existing batch example bullet. The bullet holds a two-step `question batch` command in which the second segment is `--id notes --header Notes ask "Notes?" --default "Draft notes"`, followed by one sentence saying the `--default` text prefills the notes step's text field and is submitted unless the human changes it. No other line changes. Build command: `$janissary/scripts/run.mjs check-diff`, which runs `test:help` for a help change.
2. Leave `product/specs/agent-questions.md` unchanged, because it already states the rule at line 15. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Make no code change under `src/` or `web/`. Build command: `$janissary/scripts/run.mjs check-diff`.

## User interface

1. The `help question` output gains one example bullet in the Examples list. No layout, key binding, or component changes. The bullet matches its neighbors: an inline code command followed by a sentence ending in a period.
2. The same text appears on the docs Command Reference page, which is generated from `help/question.md`, with no change to the generator.

## Tests

This plan changes no application behavior and adds no code, so it adds no tests. Documentation tests are not introduced. The existing help check, `src/commands.test.ts` run through `test:help` by `check-diff`, covers the edited file. Requirement 4 is confirmed by reading the existing test named in Preserved behavior entry 1.

## Out of scope

- The batch usage lines in `help/question.md` and the grammar line in the spec, which keep their current `--default` omission.
- The MCP paragraph in `help/question.md`, which already describes an `ask` item's `defaultOption` as the prefill.
- `help/commands.md`, since no command is added or renamed.
- Any change to the parser, the validator, the web form, or the spec.
- `documentation/user-documentation/` and `documentation/developer-documentation/`, which are owned by `update-documentation.md`.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`. All checks pass, including `test:help` (`src/commands.test.ts`).
2. Read `help/question.md` and confirm the new bullet sits in the Examples list directly after the `question batch --id release` bullet, that `--default "Draft notes"` follows `ask "Notes?"` with no other token between them, and that the sentence says the default prefills the notes step's text field and is submitted unless changed. Then read `src/question-batch-command.ts:15-16` and confirm `rest[2]` is checked for `--default` and `rest[3]` is the value, so the example is the form the parser reads. A failure is a `--default` placed after another token, or a sentence that omits the submit rule.
3. Run `git diff --stat` and confirm that only `help/question.md`, the plan file, and `product/backlog/pull-request.md` changed.
