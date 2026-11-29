# Describe question pick in the functional specs

**Complexity: 1/10** — 2 spec-only requirements, 0 production files edited and 0 test scenarios (p=2.35)

Source plan: add-a-multi-select-checkbox-question-to-the-question-tool.md (in `ready/` until promoted to `complete/`)
Depends on: `add-a-multi-select-checkbox-question-to-the-question-tool-1-pick-answer-pipeline.md`, `add-a-multi-select-checkbox-question-to-the-question-tool-2-pick-request-validation.md`, `add-a-multi-select-checkbox-question-to-the-question-tool-3-pick-answer-validation.md`, `add-a-multi-select-checkbox-question-to-the-question-tool-4-pick-command-parser.md`, `add-a-multi-select-checkbox-question-to-the-question-tool-5-command-inventory-and-help.md`, `add-a-multi-select-checkbox-question-to-the-question-tool-6-mcp-pick-tool.md`, `add-a-multi-select-checkbox-question-to-the-question-tool-7-pick-selection-logic.md`, `add-a-multi-select-checkbox-question-to-the-question-tool-8-pick-question-form.md`, `add-a-multi-select-checkbox-question-to-the-question-tool-9-panel-dispatch-and-focus.md`

Land after subplans 1–9: they ship the behavior these specs describe.

## Goal

Bring the four functional specs in line with the shipped `question pick` behavior: the command grammar and usage line, the checkbox panel, its focus and Tab rules, the JSON-list result, and the role and native-vocabulary counts. The prose help pages and the in-app command table are owned by other subplans; this one edits `product/specs/` only and adds no code.

## Requirements

1. "The feature text names 'the panel UI, command parsing, primer, role/command inventory, and spec' as in scope: the primer, usage text, command forms, command match, and role inventories list `question pick`." (source requirement 57; this subplan owns only its `product/specs/` portion, with the primer, usage text, command forms, and command match in subplan 4.)
2. "The feature text names the spec as in scope: `product/specs/agent-questions.md` and the in-app help under `help/` describe `question pick`, its flags, and its JSON list result." (source requirement 58; this subplan owns the `product/specs/` portion, with the prose help pages in subplan 5 and the `help/commands.md` command-table row in subplan 4.)

## Design decisions

- Treat `product/specs/` as behavior documentation, not design prose: state the exact `question pick` usage line from source requirement 51 and the two exact refusal strings from source requirements 52 (`Invalid pick question.`) and 53 (`kind must be "ask", "approve", "choose", or "pick".`), and say what happens on empty, duplicate, malformed, and over-cap input. Do not paraphrase those strings.
- Take the exact strings from the source plan's requirements, not from `help/question.md`. Its refusal list at `help/question.md:34` (`kind must be "ask", "approve", or "choose".`) holds the old text; subplan 5 updates that page, so mirroring it here would copy a stale string.
- Keep each `[[spec]]` cross-reference consistent with the existing files, and explain the why inline at the surprising rule, such as why a blank typed alternative returns `[]`.
- Update every count in this subplan and in one pass: the `ask` grant list nineteen → twenty, the `tell` grant "twenty-six of the twenty-seven" → "twenty-seven of the twenty-eight", and the native vocabulary twenty-seven → twenty-eight in both `product/specs/roles.md` and `product/specs/application-commands.md`. Leave no spec saying twenty-seven where the code now says twenty-eight.
- Edit only the four `product/specs/` files. The in-app command-table row in `help/commands.md` belongs to `add-a-multi-select-checkbox-question-to-the-question-tool-4-pick-command-parser.md`; the prose pages `help/question.md`, `help/roles.md`, `help/ask.md`, and `help/tell.md` belong to `add-a-multi-select-checkbox-question-to-the-question-tool-5-command-inventory-and-help.md`.
- Land after subplans 1–9. Their behavior is already present, so every implementation step leaves the tree green with `$janissary/scripts/run.mjs check-diff` at this subplan's own commit; no step waits on future code.

## Preserved behavior

None found

## Assumptions

1. `product/specs/agent-questions.md:5` (`### Commands`) is the questions behavior spec; the new prose belongs in its `### Question panel` at `:25` and `### Keyboard focus and navigation` at `:39`.
2. `product/specs/roles.md:68` (``The `ask` role grants``) holds the default `ask` grant list, which ends at `:70` (``and `notify`.``) with nineteen entries.
3. `product/specs/roles.md:70` (`twenty-six of the twenty-seven`) is the `tell` grant count, and `:72` (`The published native vocabulary has twenty-seven entries`) is the vocabulary count.
4. `product/specs/application-commands.md:70` (`question ask`, `question approve`, and `question choose`) is the per-form row list that gains `question pick`.
5. `product/specs/application-commands.md:17` (`The native vocabulary has twenty-seven commands`) is the count that becomes twenty-eight.
6. `product/specs/harness.md:528` (`question approve`, or `question choose` command) is the human-answer command list that gains `question pick`.
7. `help/commands.md:104` (``| `question choose` |``) is the command-table row owned by `add-a-multi-select-checkbox-question-to-the-question-tool-4-pick-command-parser.md`, and `help/question.md:11` (`question choose "<question>" [--default <label>] <option> [--description <text>] ...`) is the prose help page owned by `add-a-multi-select-checkbox-question-to-the-question-tool-5-command-inventory-and-help.md`; neither is edited here.

## Existing functionality

1. `product/specs/agent-questions.md:11` (``An agent issues `question choose ...``) is the paragraph pattern to extend with a `question pick` paragraph.
2. `product/specs/agent-questions.md:16` (`Usage: question ask "<question>"`) leads the shared usage block whose `choose` line at `:18` the new `pick` line follows.
3. `product/specs/agent-questions.md:25` (`### Question panel`) holds the choice-form description that the checkbox-form paragraph follows.
4. `product/specs/agent-questions.md:41` (`When a choice panel opens, focus starts on **Submit**`) is the focus rule the `pick` focus and Tab rules follow.
5. `product/specs/agent-questions.md:21` (`returns the answer as command output`) is the text-answer rule the JSON-list result sentence joins.
6. `product/specs/roles.md:72` (``An existing roles file is not changed, so its saved `tell` keeps the grants it lists``) is the migration rule, so no new migration prose is needed.

## Implementation steps

Land both steps after subplans 1–9. Each names `$janissary/scripts/run.mjs check-diff` as its build command and as the check that proves it green, and each leaves the tree green at this subplan's own commit.

1. **Questions spec.** In `product/specs/agent-questions.md`, add a `question pick` paragraph after the `choose` paragraph at `:11`. State the full grammar from source requirement 29 (`question pick "<question>" [--max <n>] [--default <label>]... <option> [--description <text>] ...`), that `--default` and `--max` come before the first option, that `--description` attaches to the option just before it, and that `--option` escapes a label starting with `--`. State that a blank question, zero options, a blank or duplicate label, the reserved label `Type your own answer`, an unknown flag-shaped token, a `--max` or `--default` after the first option, a non-whole or repeated `--max`, an undeclared or repeated `--default`, and more `--default` labels than `--max` each return the shared usage text and open no panel, while a `--max` above the option count is accepted with no effective cap. Add the exact usage line from source requirement 51 after the `choose` line in the shared block at `:16-19`, and state the exact refusal strings `Invalid pick question.` and `kind must be "ask", "approve", "choose", or "pick".` Under `### Question panel` at `:25`, describe the checkbox form with one checkbox per option, descriptions beneath, the `Type your own answer` row, the `Choose up to <n>.` hint on capped panels, Select all (hidden when the cap is below the option count) and Clear all, and the pinned Submit/Cancel footer. Under `### Keyboard focus and navigation` at `:39`, state that focus starts on Submit when a default is checked and on the first checkbox otherwise, that Tab and Shift+Tab wrap through the checkboxes, custom row, Select all when shown, Clear all, Submit when enabled, and Cancel, that arrow keys add no behavior, that Enter submits only while Submit is enabled, and that a tab switch does not force focus to Cancel for `pick`, as for `choose`, with no partial selection or typed text kept across the switch. Alongside the text-answer rule at `:21`, state that checked labels reach the agent as compact JSON array text, an empty submission as `[]`, and a typed alternative as its plain trimmed text, with the why of the blank-alternative `[]` rule inline. Keep the existing `[[keyboard-navigation]]` reference style. Build command and green check: `$janissary/scripts/run.mjs check-diff`.
2. **Counts and remaining specs.** In `product/specs/roles.md`, add `question pick` immediately after `question choose` in the `ask` grant list at `:68-70` and change "those nineteen" at `:71` to "those twenty"; change `tell`'s "twenty-six of the twenty-seven" at `:70` to "twenty-seven of the twenty-eight"; change "The published native vocabulary has twenty-seven entries" at `:72` to twenty-eight. Leave the "An existing roles file is not changed" migration sentence at `:72` as it is. In `product/specs/application-commands.md`, add `question pick` after `question choose` in the per-form row list at `:70` and change "The native vocabulary has twenty-seven commands" at `:17` to twenty-eight. In `product/specs/harness.md`, add `question pick` to the human-answer command list at `:527-528`. Do not edit `help/commands.md` or any prose help page here; subplans 4 and 5 own those. Build command and green check: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. No UI is added or changed in this subplan, and no production file is edited. The spec only describes the checkbox panel, its per-option descriptions, the custom row, the hint, Select all / Clear all, and the pinned footer that the form subplans already built.

## Tests

This subplan changes no application behavior and introduces no code, so it adds no tests and introduces no tests of documentation. The behavior it describes is pinned by the tests named in subplans 1–9, and its exact usage and refusal strings come from source requirements 51–53.

## Out of scope

- The command-table row in `help/commands.md`, owned by `add-a-multi-select-checkbox-question-to-the-question-tool-4-pick-command-parser.md`; the prose help pages `help/question.md`, `help/roles.md`, `help/ask.md`, and `help/tell.md`, owned by `add-a-multi-select-checkbox-question-to-the-question-tool-5-command-inventory-and-help.md`.
- Any source or panel change: the help pages and the behavior itself land in earlier subplans.
- User-documentation pages under `documentation/user-documentation/`; a gap there is a separate documentation follow-up, not a plan requirement.

## Verification

`$janissary/scripts/run.mjs check-diff`

Reading check (this subplan changes no application behavior and adds no code): read `product/specs/agent-questions.md`, `product/specs/roles.md`, `product/specs/application-commands.md`, and `product/specs/harness.md` together. In `agent-questions.md`, confirm the `pick` paragraph follows `choose` with the full grammar and its flags, that the malformed cases return the shared usage text and open no panel, that the shared block carries the exact `question pick` usage line after `choose`, that the two exact refusal strings are present, that the panel section describes checkboxes, descriptions, the custom row, the `Choose up to <n>.` hint, Select all hidden under a cap, Clear all, and the pinned footer, that the focus section states the wrap and no arrow behavior plus the tab-switch exception, and that the JSON-list result, `[]`, and the trimmed typed text are all stated with the blank-alternative why. In `roles.md`, confirm the `ask` list names `question pick` and reads "twenty" rather than "nineteen", `tell` reads "twenty-seven of the twenty-eight", the vocabulary reads "twenty-eight entries", and the migration sentence is unchanged. In `application-commands.md`, confirm the per-form row list names `question pick` and the vocabulary reads "twenty-eight commands". In `harness.md`, confirm the human-answer list names `question ask`, `question approve`, `question choose`, and `question pick`. Also confirm no existing `ask`, `approve`, or `choose` sentence was removed or contradicted. A stale count such as twenty-seven or twenty-six, a missing `pick` paragraph, a paraphrased refusal string, or a changed existing sentence shows the change was not made correctly.
