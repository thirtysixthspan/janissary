# Resolve the nine remaining filler-phrase warnings in agent instructions

**Complexity: 1/10** — documentation-only change to four instruction files with 5 stated requirements and no production-code lines, files, test scenarios or new units to count (p=2.84).

## Goal

Remove every `filler-phrase` warning reported by `npm run lint:agents` from the agent instruction files, without losing the information the flagged passages carry: readers must still be able to identify the phrases they are told to avoid, and the two passages that use a flagged phrase grammatically must still say what they said before.

## Requirements

1. `npm run lint:agents` reports no `filler-phrase` warnings after the change, down from nine.
2. The five examples in `ai/guidelines/human-writing-guidelines.md` still name the phrases to omit, in a form a reader can still identify as examples of filler.
3. The two examples in the checklist in `ai/tasks/documentation/update-documentation.md` still name the phrases a documentation writer should not use.
4. The monitor persona in `ai/personas/monitor/activity.md` still states that summarizing recent activity is its only job and that it never makes suggestions.
5. The minimalism task in `ai/tasks/planning/improve-plan-with-minimalism.md` still states that a rung-1 hit removes the unneeded work outright rather than merely marking it optional.

## Design decisions

- Write each quoted example phrase as a code span. The `filler-phrase` rule masks code spans and does not report phrases inside them, and its documentation tells authors who want an example phrase to pass to write it as a code span, so the example stays visible word for word while the warning goes away.
- Rephrase the two grammatical uses in ordinary words instead of code-spanning them, because those passages are instructions to follow, not examples to recognize.
- Change no rule, no lint configuration, and no other warning class; the remaining `overlong-instruction`, `generic-instruction`, and `duplicate-block-across-files` warnings belong to other backlog items and stay untouched.
- Change no application behavior, spec, help file, or user documentation, because nothing observable outside the instruction files changes.

## Preserved behavior

1. A phrase written as a code span is not reported by `filler-phrase`, and a quoted phrase in prose still is; the regression that must never occur is the rule being weakened or disabled to silence the warnings. The representative existing test is `reports a quoted phrase and does not report a phrase in a code span or fence` in `agent-lint/src/rules/filler-phrase/rule.test.ts`, which must keep passing.
2. The banned-word list and the filler examples on the same line of `ai/guidelines/human-writing-guidelines.md` keep naming the same phrases to avoid; the regression that must never occur is an example being deleted or paraphrased so a reader can no longer tell which wording to omit. No existing test pins this wording, and none may be added for files under `ai/` (see Tests), so it is preserved by reading the edited line against the original.

## Assumptions

1. `ai/guidelines/human-writing-guidelines.md:7` — the curly-quoted items after `Omit filler such as` are examples to avoid, not wording to use, so preserving them verbatim as code spans keeps the guidance intact.
2. `agent-lint/src/rules/filler-phrase/rule.ts:43` — the rule checks `maskCode(file.text)`, so a phrase inside a code span is masked out and not reported, while the same phrase in prose is reported.
3. `ai/personas/monitor/activity.md:3` — `your only job is to summarize their recent activity` is a grammatical use stating the monitor's duty, not an example of filler, so it must be rephrased rather than code-spanned.
4. `ai/tasks/planning/improve-plan-with-minimalism.md:98` — `not just a note that it's optional` is a grammatical use contrasting outright removal with merely flagging work as optional, so it must be rephrased rather than code-spanned.

## Existing functionality

1. The code-span exemption in the `filler-phrase` rule at `agent-lint/src/rules/filler-phrase/rule.ts:43` (`maskCode`) is the mechanism the example phrases will use; it is reused as documented in `agent-lint/README.md` under `filler-phrase`, which states that authors who want an example phrase to pass write it as a code span.
2. The banned-word list on `ai/guidelines/human-writing-guidelines.md:7` already writes its example words as code spans (`` `utilize` ``, `` `leverage` ``, and so on), so the filler examples on the same line take the same form and the line stays visually consistent.

## Implementation steps

1. In `ai/guidelines/human-writing-guidelines.md`, rewrite the filler examples after `Omit filler such as` as code spans, keeping each phrase word for word and dropping the surrounding quotation marks and the commas that belonged to the quoted list. Build command for this step: `$janissary/scripts/run.mjs check-diff`.
2. In the checklist in `ai/tasks/documentation/update-documentation.md`, rewrite the two parenthetical filler examples as code spans, keeping each phrase word for word. Build command for this step: `$janissary/scripts/run.mjs check-diff`.
3. In `ai/personas/monitor/activity.md`, rephrase the duty clause so it no longer contains the flagged infinitive phrase, keeping the meaning that summarizing recent activity is the monitor's only job. Build command for this step: `$janissary/scripts/run.mjs check-diff`.
4. In `ai/tasks/planning/improve-plan-with-minimalism.md`, rephrase the rung-1 instruction so it no longer contains the flagged two-word sequence, keeping the contrast between removing the work outright and merely calling it optional. Build command for this step: `$janissary/scripts/run.mjs check-diff`.

After each step, run `npm --silent run check:diff -- --quiet` and fix any failure before moving on.

## Tests

Documentation-only change with no code changes, so no new automated tests: Testing practices forbids adding automated test coverage of files in the repository's `ai/` tree, and every file edited here lives under `ai/`. The existing `filler-phrase` rule tests in `agent-lint/src/rules/filler-phrase/rule.test.ts` pin the code-span exemption this change relies on and must keep passing; they are run through the diff check only if paths they cover change, so they are also confirmed by reading the rule and its README section. Verification is the lint run and a read of each edited passage against its original meaning, under Verification below.

## Out of scope

- Changing the `filler-phrase` rule, its phrase list, or `agent-lint.config.json`.
- Fixing any other warning class the linter reports; those are separate backlog items.
- Editing specs under `product/specs/`, files under `help/`, or pages under `documentation/user-documentation/`, none of which describe the changed passages.

## Verification

Run `$janissary/scripts/run.mjs check-diff` (in this checkout, `npm --silent run check:diff -- --quiet`) and confirm it is clean. Then run `npm run lint:agents` and confirm its output contains no `filler-phrase` lines, while the pre-existing warnings of other classes remain unchanged. Finally, read each of the four edited passages beside its original wording and confirm the examples still identify the same phrases and the two rephrased instructions still carry the same duty and the same remove-outright contrast; a passage that reads differently from its original is the visible failure.
