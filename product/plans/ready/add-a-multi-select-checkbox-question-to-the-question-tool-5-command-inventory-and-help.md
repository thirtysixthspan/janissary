# Describe question pick in the in-app help pages

**Complexity: 2/10** — 0 production files and 0 test scenarios, 14 documentation requirements (p=3.49)

Source plan: add-a-multi-select-checkbox-question-to-the-question-tool.md
Depends on: add-a-multi-select-checkbox-question-to-the-question-tool-4-pick-command-parser.md

## Goal

Make `question pick` discoverable to a human reading the in-app prose help: `help/question.md` teaches its syntax, flags, MCP arguments, error strings, and JSON-list answer, while `help/roles.md`, `help/ask.md`, and `help/tell.md` name it among the commands granted to the `ask` and `tell` roles. This is the in-app-help portion of source requirement 58; this subplan changes no application behavior and adds no code.

## Requirements

1. Per source requirement 58 ("the in-app help under `help/` describe `question pick`, its flags, and its JSON list result"), `help/question.md` lists the `question pick` usage line with its `--max`, `--default`, and `--description` flags.
2. Per source requirement 58, `help/question.md` describes the multi-select checkbox use case.
3. Per source requirement 58, `help/question.md` includes a `question pick` example.
4. Per source requirement 58's "its JSON list result", `help/question.md` states that a checked-label answer reaches the agent as compact JSON array text.
5. Per source requirement 58's "its JSON list result", `help/question.md` states that a typed alternative reaches the agent as plain text.
6. Per the source feature text, `help/question.md` lists `pick` among the MCP tool's accepted `kind` values.
7. Per the source "New keys" answer, `help/question.md` documents the MCP `pick` argument `defaultOptions` as a list of labels.
8. Per the source "New keys" answer, `help/question.md` documents the MCP `pick` argument `max` as a whole number.
9. Per the source "Mirror choose" answer, `help/question.md` lists the exact refusal text `Invalid pick question.`
10. Per the source "Mirror choose" answer, `help/question.md` lists the exact kind-error text `kind must be "ask", "approve", "choose", or "pick".`
11. Per source requirement 58, `help/roles.md` names `question pick` in the default `ask` role's grant description.
12. Per source requirement 58, `help/ask.md` names `question pick` in the default `ask` role's grant description.
13. Per source requirement 58, `help/tell.md` names `question pick` in the default `tell` role's grant description.
14. Per source requirement 58, `help/tell.md` reads "twenty-seven of the twenty-eight native commands".

## Design decisions

- Edit only the four prose help pages. The command table row, usage line, primer, command definitions, role inventories, and native-count assertions are owned by `add-a-multi-select-checkbox-question-to-the-question-tool-4-pick-command-parser.md` (Assumption 8); do not repeat them here.
- Land this subplan after `add-a-multi-select-checkbox-question-to-the-question-tool-4-pick-command-parser.md`. That subplan puts the `question pick` row in `help/commands.md`, so the prose pages can describe a form the command table already lists.
- Follow the existing `choose` help blocks as the model for the new `pick` prose rather than inventing a new layout (Assumptions 1, 2, 5).
- Keep every existing help sentence for `ask`, `approve`, and `choose` intact; extend the grant sentences and refusal lists in place rather than replacing them, so no currently documented behavior is lost.
- The MCP argument keys and error strings documented here are produced by the later MCP-tool subplan; a docs-only commit can describe them without any code change, so no future code is required for this subplan's `$janissary/scripts/run.mjs check-diff` to be green.

## Preserved behavior

None found

## Assumptions

1. `help/question.md:11` (`question choose "<question>" [--default <label>] <option> [--description <text>] ...`) is the usage block to which the `pick` line is added.
2. `help/question.md:29` ("`kind` is `ask`, `approve`, or `choose`.") is the MCP argument paragraph that must name `pick` and describe its arguments.
3. `help/question.md:34` ("`kind must be \"ask\", \"approve\", or \"choose\".`") is the exact kind-error string to be replaced.
4. `help/question.md:38` ("`Invalid choice question.`") is the last line of the refusal list, where `Invalid pick question.` is added.
5. `help/question.md:23` (the `question choose ...` example line) is the model for a `question pick` example.
6. `help/roles.md:17` ("choose a described option with an optional preselected default via `question choose`") and `help/ask.md:26` (the same fragment) are the default `ask` grant sentences to extend.
7. `help/tell.md:26` ("The default tell role has twenty-six of the twenty-seven native commands" and "question ask, approve, and choose") is the `tell` grant sentence whose list and counts change.
8. `help/commands.md:104` (the `question choose` row) and the hard-coded form list in `src/commands.test.ts` are owned by `add-a-multi-select-checkbox-question-to-the-question-tool-4-pick-command-parser.md`, so this subplan does not touch either.

## Existing functionality

1. The `choose` usage line at `help/question.md:11` is the model for the `question pick` usage line.
2. The `choose` MCP paragraph at `help/question.md:29` ("`defaultOption` names one label exactly") is the model for describing `defaultOptions` and `max`.
3. The refusal list at `help/question.md:31` ("A refused call opens no panel and returns one of these exact texts:") is the existing place to add the two new exact strings.
4. The `choose` use-case and example lines at `help/question.md:16` and `help/question.md:23` are the models for the `pick` use case and example.
5. The default-grant sentences at `help/roles.md:17` and `help/ask.md:26` already enumerate native commands and are the sentences extended with `question pick`.

## Implementation steps

Each step edits help Markdown only, leaves the tree green at its own commit, and names `$janissary/scripts/run.mjs check-diff` as both its build command and the check that proves it green.

1. **Question help page.** In `help/question.md`, add a `question pick` usage line after the `choose` line, a multi-select use case, and a `question pick` example, each following the existing `choose` entries. In the MCP paragraph, add `pick` to the `kind` values and describe `defaultOptions` as a list of labels and `max` as a whole number. In the result sentence, state that a checked-label answer is compact JSON array text and a typed alternative is plain text. In the refusal list, change the kind-error string to `kind must be "ask", "approve", "choose", or "pick".` and add `Invalid pick question.` Build command and green check: `$janissary/scripts/run.mjs check-diff`.
2. **Role and ask help pages.** In `help/roles.md`, extend the default `ask` grant sentence to name `question pick`; the `tell` clause already says it grants all of those commands, so it needs no separate addition there. In `help/ask.md`, extend the default `ask` grant sentence the same way. Leave all other grant text unchanged. Build command and green check: `$janissary/scripts/run.mjs check-diff`.
3. **Tell help page.** In `help/tell.md`, add `question pick` to the default `tell` grant list and change "twenty-six of the twenty-seven native commands" to "twenty-seven of the twenty-eight native commands". Leave the saved-roles migration note and all other notes unchanged. Build command and green check: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. `help question` renders the new `question pick` usage, use case, example, MCP arguments, error strings, and JSON-list result as plain text, in the same sections as the existing `choose` text.
2. `help roles`, `help ask`, and `help tell` render the updated grant prose and, for `tell`, the updated native count.
3. No panel, control, key binding, or style changes here. The in-app command-table row belongs to `add-a-multi-select-checkbox-question-to-the-question-tool-4-pick-command-parser.md`, not this subplan.

## Tests

This subplan changes no application behavior and introduces no code; it edits only four Markdown help pages. No tests are added, and tests of documentation are not introduced. The `src/commands.test.ts` assertions over the command table are owned by `add-a-multi-select-checkbox-question-to-the-question-tool-4-pick-command-parser.md`.

## Out of scope

- The command-table row in `help/commands.md`, the hard-coded form list in `src/commands.test.ts`, `QUESTION_USAGE`, `QUESTION_PRIMER`, the command match and samples, `COMMAND_FORMS`, `NATIVE_ACP_COMMANDS`, both role grant lists, and the native-vocabulary length assertions (27 → 28), all owned by `add-a-multi-select-checkbox-question-to-the-question-tool-4-pick-command-parser.md`.
- The functional spec `product/specs/agent-questions.md` and the spec count updates, owned by the later specs subplan.
- The MCP tool behavior, its argument keys, and its error strings themselves, owned by the later MCP-tool subplan; this subplan only documents them.
- The checkbox panel, selection logic, cap hint, and focus rules, which belong to later subplans.
- User-documentation pages under `documentation/user-documentation/`; any gap there is a separate follow-up, not a requirement of this subplan.

## Verification

`$janissary/scripts/run.mjs check-diff`

Reading check (this subplan changes no application behavior and adds no code): read `help/question.md`, `help/roles.md`, `help/ask.md`, and `help/tell.md` together. Confirm `help/question.md` lists the `question pick` usage with `--max`, `--default`, and `--description`, describes the multi-select use case with a `pick` example, names `pick` among the MCP `kind` values, documents `defaultOptions` and `max`, lists the exact `Invalid pick question.` and `kind must be "ask", "approve", "choose", or "pick".` strings, and states that a checked-label answer is compact JSON array text while a typed answer is plain text. Confirm `help/roles.md` and `help/ask.md` each name `question pick` in the default `ask` grant description, and that `help/tell.md` names `question pick` in the default `tell` grant list and reads "twenty-seven of the twenty-eight native commands". A missing `pick` mention, a stale count of twenty-seven, or an unchanged error string shows the change was not made correctly.
