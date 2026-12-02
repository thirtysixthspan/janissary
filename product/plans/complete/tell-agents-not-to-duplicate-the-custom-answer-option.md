# Tell agents not to duplicate the custom answer option

**Complexity: 2/10** — ~2 added lines in 2 production files, 7 requirements, 2 test scenarios (p=4.16)

## Goal

Issue text: "questions ask through the multiple choice question tool should not double up on the other question as janissary already provides one. For example: 4. Other / Type your own answer. / Type your own answer". Agents that ask a `choose` or `pick` question sometimes add an "Other" option, or spell out "Type your own answer" themselves, to offer a free-form answer. Every `choose` and `pick` panel already ends with a built-in "Type your own answer" row, so the human sees two ways to give the same kind of answer. The fix adds one sentence of guidance to each of the two instruction texts an agent reads — the advertised MCP `question` tool description and the `QUESTION_PRIMER` injected into command-driven agents — telling them the option is provided automatically and they should not add one of their own.

## Requirements

1. The advertised MCP `question` tool description states that `choose` and `pick` already include a "Type your own answer" option (issue text: "as janissary already provides one").
2. The advertised MCP `question` tool description tells the caller not to add its own "Other" option (issue text: "4. Other").
3. The advertised MCP `question` tool description tells the caller not to add its own "Type your own answer" option (issue text: "Type your own answer.").
4. The `QUESTION_PRIMER` states that `choose` and `pick` already include a "Type your own answer" option (issue text: "as janissary already provides one").
5. The `QUESTION_PRIMER` tells the caller not to add its own "Other" or "Type your own answer" option (issue text: "4. Other", "Type your own answer.").
6. `product/specs/agent-questions.md` records that the advertised tool description and the primer carry this guidance.
7. Option-label validation, the usage text, panel rendering, and answer formatting keep their current behavior.

## Design decisions

- The guidance belongs in the two strings agents actually read: `TOOLS[0].description` in `src/mcp/tools.ts`, advertised through `tools/list`, and `QUESTION_PRIMER` in `src/question-command.ts`, injected into command-driven agents. Adding it to either alone would leave one class of agent uninformed.
- No validator changes. The exact reserved label is already refused by `CUSTOM_ANSWER_LABEL` in `src/shared/question-choice.ts`; the issue is that agents volunteer a second custom-answer option in the first place, so the fix is instruction text, not a new option shape or a new rejection rule.
- The guidance names only `choose` and `pick`. An `approve` panel has no typed-answer row and an `ask` panel is free text, so neither can duplicate the built-in option (`product/specs/agent-questions.md:50,58`).
- The wording uses the issue's own terms, "Other" and "Type your own answer", so an agent recognizes the pattern it tends to add. One sentence per surface carries all three messages and stays beside the existing per-kind rules rather than inside a worked example.

## Preserved behavior

1. The MCP tool description still names the tab's environment source, and the new sentence must not displace it: `advertises the JANISSARY_TAB source in the tool description` in `src/mcp/tools.test.ts`.
2. The primer still teaches the labelled-block rule and the no-trailing-command rule, and the new sentence must not replace them: `teaches the labelled block rule and keeps the no-trailing-command rule` in `src/question-command.test.ts`.
3. Every worked call still appears in both instruction texts, and the guidance must be additive: `includes a worked example call in the tool description` in `src/mcp/tools.test.ts` and the example assertions in `teaches the labelled block rule and keeps the no-trailing-command rule`.
4. The exact reserved label is still refused rather than silently accepted: `rejects malformed pick command: question pick "Q" "Type your own answer" a` in `src/question-command.test.ts`.

## Assumptions

- `src/mcp/tools.ts:57-76` — `TOOLS` holds the advertised tool definitions and the `question` entry's `description` is the array served by `tools/list`; one new string in that array reaches every MCP agent.
- `src/question-command.ts:44-64` — `QUESTION_PRIMER` is the instruction text injected for command-driven agents, with syntax lines followed by rules and examples; the new sentence goes among the rules.
- `src/shared/question-choice.ts:7` — `CUSTOM_ANSWER_LABEL = 'Type your own answer'` names the built-in row that already gives a free-form answer, and is the wording to reuse in the guidance.
- `product/specs/agent-questions.md:50,58` — the choice panel has a typed-answer field and the pick panel a final `Type your own answer` row, while approve has one button per option; this is why the guidance is limited to two kinds.

## Existing functionality

1. `TOOLS` in `src/mcp/tools.ts:57` — the advertised tool-definition array; extend the `question` entry's description.
2. `QUESTION_PRIMER` in `src/question-command.ts:44` — the command-facing instruction text; extend it with one rule sentence.
3. `CUSTOM_ANSWER_LABEL` in `src/shared/question-choice.ts:7` — the reserved label naming the built-in row; reuse its exact wording so the guidance matches what the panel shows.

## Implementation steps

1. In `src/mcp/tools.ts`, add one sentence to the `TOOLS[0].description` array beside the per-kind field descriptions. State that `choose` and `pick` already add a "Type your own answer" option and that the caller should not include its own "Other" or "Type your own answer" option. Leave the existing examples, the tab sentence, and the cancellation sentence untouched. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `src/question-command.ts`, add one sentence to `QUESTION_PRIMER` after the syntax lines and before the quoting rule, carrying the same guidance in the primer's terser voice. Leave the grammar lines, examples, and all existing sentences in place. Build command: `$janissary/scripts/run.mjs check-diff`.
3. In `product/specs/agent-questions.md`, extend the paragraph describing the advertised contract (around line 27 and its per-kind paragraph) to record that the tool description and the primer both tell callers that `choose` and `pick` already provide a "Type your own answer" option and that callers should not add "Other" or "Type your own answer" themselves. Build command: `$janissary/scripts/run.mjs check-diff`.

## UI design

None. The change edits agent-facing instruction strings and a spec paragraph only; no panel, control, layout, state, or key binding changes.

## Tests

1. `src/mcp/tools.test.ts`, in the `question tool contract` block: assert `TOOLS[0].description` contains the new guidance sentence, covering requirements 1, 2, and 3. Mirror the existing `toContain` assertions on that description.
2. `src/question-command.test.ts`, in the `QUESTION_PRIMER` block: assert the primer contains the new guidance sentence, covering requirements 4 and 5. Mirror the existing string assertions in that block.
3. The preserved-behavior tests named above continue to run unchanged and pin requirement 7 without new tests.

## Out of scope

- No change to label validation, the reserved-label rejection, the usage text, or the grammar.
- No change to panel rendering, answer format, focus, or keyboard navigation.
- No runtime stripping or rewriting of a caller's option list; agents are guided, not coerced.
- No new help or user-documentation pages: those documents describe human-facing behavior, which this change does not alter.
- No guidance added for `ask` or `approve`, which have no built-in custom-answer row.

## Verification

`$janissary/scripts/run.mjs check-diff`. Because this change edits instruction text and adds no application behavior, the manual check is reading-based: open `src/mcp/tools.ts` and confirm the `question` description says `choose` and `pick` already add "Type your own answer" and asks callers not to add "Other" or "Type your own answer"; open `src/question-command.ts` and confirm `QUESTION_PRIMER` carries the same rule while retaining every syntax line, example, and the "NO trailing command." sentence; open `product/specs/agent-questions.md` and confirm the advertised-contract paragraph records the guidance. A failure looks like a guidance sentence in only one of the two instruction texts, a removed example or grammar line, or a modified validator or panel file.
