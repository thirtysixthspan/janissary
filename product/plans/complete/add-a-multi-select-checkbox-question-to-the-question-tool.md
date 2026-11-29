# Add a multi-select checkbox question to the question tool

**Complexity: 8/10** — 58 requirements, 17 production files edited, ~400 added lines (p=8.55)

## Goal

Agents and humans can ask a single question today through `question ask`, `question approve`, and `question choose`, but none of them lets the human pick several answers at once. This plan adds a `question pick "<question>" <option> [<option> …]` command and matching Janissary tool kind. The panel shows the labels as checkboxes, accepts any number of selections, and always offers "Type your own answer" as an alternative that returns the typed text instead of a list. The structured answer, either one value or a list of selected labels, is carried end to end through the protocol, `Questions.answer` validation, `QueuedQuestion.resolve`, and the RPC wire format, while `ask`, `approve`, `choose`, and their keyboard navigation keep working.

## Requirements

1. The feature text asks for "a `question pick "<question>" <option> [<option> …]` command": a well-formed `question pick` opens a pending question panel on the issuing tab.
2. The feature text asks for a matching "Janissary tool kind": the MCP `question` tool accepts `kind: "pick"`.
3. The panel must "render the labels as checkboxes".
4. The panel must "accept any number of selections".
5. The panel must "always offer "Type your own answer" as an alternative".
6. A submitted typed alternative "returns the typed text instead of a list".
7. A submitted set of checked labels returns "a list of selected labels".
8. Per the user's answer "Zero allowed", Submit stays enabled while no label is checked and no text is typed.
9. Per the user's answer "Zero allowed", submitting with nothing checked and no typed text returns an empty list, meaning "none of these".
10. Per the user's answer "Zero allowed", `Questions.answer` accepts an empty list for a `pick` question.
11. Per the user's answer "Option order", a returned list holds the checked labels in the order the caller declared them, regardless of the order they were checked.
12. Per the user's answer "Same as choose", a `question pick` with a blank question returns the shared usage text and opens no panel.
13. Per the user's answer "Same as choose", a `question pick` with zero options returns the shared usage text and opens no panel.
14. Per the user's answer "Same as choose", a `question pick` with a blank label returns the shared usage text and opens no panel.
15. Per the user's answer "Same as choose", a `question pick` with a duplicate label returns the shared usage text and opens no panel.
16. Per the user's answer "Same as choose", a `question pick` that uses the reserved label "Type your own answer" returns the shared usage text and opens no panel.
17. Per the user's answer "Same as choose", a `question pick` containing an unknown flag-shaped token returns the shared usage text and opens no panel.
18. Per the user's answer "Same as choose", the MCP tool refuses the same malformed `pick` requests without opening a panel.
19. Per the user's answer "Sends empty list", submitting with "Type your own answer" checked and blank or whitespace-only text sends an empty list, the same as nothing checked.
20. A non-blank typed alternative is returned trimmed, matching the `choose` form's "submits the typed alternative trimmed" behavior.
21. Per the user's answer "Declared and unique", `Questions.answer` rejects a `pick` list containing a label the question did not declare and keeps the question open.
22. Per the user's answer "Declared and unique", `Questions.answer` rejects a `pick` list that repeats a label and keeps the question open.
23. Per the user's answer "Declared and unique", `Questions.answer` rejects a list answer to an `ask`, `approve`, or `choose` question and keeps the question open.
24. `Questions.answer` rejects a blank or whitespace-only string answer to a `pick` question and keeps it open, following the `choose` rule "refuses a blank or whitespace-only choose answer".
25. Scope extra chosen by the user: a `--description <text>` after an option attaches a description shown beneath that option's checkbox, as in `choose`.
26. Scope extra chosen by the user: a repeatable `--default <label>` starts each named label checked.
27. Scope extra chosen by the user: a `--max <n>` caps how many labels can be submitted.
28. Scope extra chosen by the user: the panel offers "Select all" and "Clear all" controls.
29. Per the user's answer "Before options", the command grammar is `question pick "<question>" [--max <n>] [--default <label>]... <option> [--description <text>] ...`.
30. Per the user's answer "Before options", a `--max` or `--default` after the first option returns the shared usage text and opens no panel.
31. Per the user's answer "Before options", `--option <label>` introduces a label that starts with `--`, as in `choose`.
32. Per the user's answer "Strict", a `--max` that is not a whole number of at least 1 returns the shared usage text and opens no panel.
33. Per the user's answer "Strict", a repeated `--max` returns the shared usage text and opens no panel.
34. Per the user's answer "Strict", a `--default` naming an undeclared label returns the shared usage text and opens no panel.
35. Per the user's answer "Strict", the same `--default` given twice returns the shared usage text and opens no panel.
36. Per the user's answer "Strict", more `--default` labels than `--max` returns the shared usage text and opens no panel.
37. Per the user's answer "Strict", a `--max` above the option count is accepted and imposes no effective cap.
38. Per the user's answer "Strict", the MCP tool refuses the same invalid `max` and default values without opening a panel.
39. Per the user's answer "Block Submit", every checkbox stays operable under a `--max` cap, so the human can check more labels than the cap.
40. Per the user's answer "Block Submit", Submit is disabled while more labels are checked than the cap allows.
41. Per the user's answer "Block Submit", a capped panel shows the hint "Choose up to <n>."
42. Per the user's answer "Block Submit", `Questions.answer` rejects a `pick` list longer than the cap and keeps the question open.
43. Per the user's answer "Hide under cap", "Select all" checks every label and clears the typed alternative.
44. Per the user's answer "Hide under cap", "Clear all" unchecks every label and clears the typed alternative.
45. Per the user's answer "Hide under cap", "Select all" is hidden when a `--max` is lower than the option count.
46. Per the user's answer "Hide under cap", "Clear all" is always shown.
47. Per the user's answer "New keys", the MCP tool takes `pick` options as a list of `{label, description?}` objects, as for `choose`.
48. Per the user's answer "New keys", the MCP tool takes `pick` defaults in a new `defaultOptions` key holding a list of labels.
49. Per the user's answer "New keys", the MCP tool takes the `pick` cap in a new `max` key holding a whole number.
50. Per the user's answer "New keys", `defaultOptions` and `max` are refused on any kind other than `pick`.
51. Per the user's answer "Mirror choose", `QUESTION_USAGE` gains the line `       question pick "<question>" [--max <n>] [--default <label>]... <option> [--description <text>] ...` after the `choose` line.
52. Per the user's answer "Mirror choose", the MCP tool refuses an invalid `pick` request with exactly `Invalid pick question.`
53. Per the user's answer "Mirror choose", the MCP kind error reads exactly `kind must be "ask", "approve", "choose", or "pick".`
54. Per the user's answer "JSON list only", a checked-label answer reaches the agent, through both command output and the MCP text result, as compact JSON array text such as `["Introduction","Conclusion"]`.
55. Per the user's answer "JSON list only", an empty list reaches the agent as `[]`.
56. Per the user's answer "JSON list only", a typed answer reaches the agent as its plain trimmed text, as in `choose`.
57. The feature text names "the panel UI, command parsing, primer, role/command inventory, and spec" as in scope: the primer, usage text, command forms, command match, and role inventories list `question pick`.
58. The feature text names the spec as in scope: `product/specs/agent-questions.md` and the in-app help under `help/` describe `question pick`, its flags, and its JSON list result.

## Design decisions

- The answer value becomes "either one value or a list of selected labels" end to end, as the feature text requires: the value `Questions.register` resolves, `QueuedQuestion.resolve`, `Questions.answer`, the `answerQuestion` RPC params, and its guard in `src/client-params/core.ts` widen from `string` to `string | string[]`. `ask`, `approve`, and `choose` keep accepting only strings. This follows the MCP elicitation multi-select result shape, where a multi-select value is a string array, and the array results of prompt libraries. Sources: https://modelcontextprotocol.io/community/seps/1330-elicitation-enum-schema-improvements-and-standards, https://unpkg.com/@clack/prompts@1.2.0/README.md, https://github.com/SBoudrias/Inquirer.js/tree/main/packages/checkbox
- The `pick` form uses native checkbox inputs inside the same `fieldset` and screen-reader-only `legend` that `ChoiceQuestionForm` uses. Each checkbox is its own Tab stop and Space toggles it. Arrow keys do not rove between checkboxes as they do in a radio group. The form keeps an explicit Enter handler that requests submit, because browsers disagree on whether Enter submits from a focused checkbox. Sources: https://www.w3.org/WAI/ARIA/apg/patterns/checkbox/, https://www.w3.org/WAI/tutorials/forms/grouping/, https://design-system.service.gov.uk/components/checkboxes/
- "Type your own answer" is mutually exclusive with the checked labels. Choosing it clears the checked labels, and checking a label clears it. The wire value is a string or a list, never both, so the feature's "returns the typed text instead of a list" is a clean either/or. Sources: https://design-system.service.gov.uk/components/checkboxes/, https://designnotes.blog.gov.uk/2021/11/15/letting-users-tick-a-none-checkbox/, https://code.claude.com/docs/en/agent-sdk/user-input
- Per the user's answer "JSON list only", a checked-label answer reaches the agent as JSON array text, and a typed answer stays plain text. Serialization happens only at the two text edges, `runQuestionCommand` output and the MCP executor's text result, so the remote `mcp-result` frame (Assumption 3) is unchanged. The primer and help say that a `pick` answer that is a JSON list is the checked labels. Sources: https://modelcontextprotocol.io/specification/2025-06-18/server/tools, https://modelcontextprotocol.io/community/seps/1330-elicitation-enum-schema-improvements-and-standards, https://code.claude.com/docs/en/agent-sdk/user-input
- `pick` reuses `choose`'s `choices` field on `QuestionRequest` and `PendingQuestionView` for its labels and descriptions, and adds `defaultOptions` (a label list) and `max` (a whole number), both set only for `pick`. `pick` request validation reuses `validateChoiceRequest`'s label rules (Existing functionality 6), so both kinds reject the same malformed labels, and it lives in the same module.
- `choose` and `pick` share one pure `parseOptionTail(tokens, start)` in `src/question-command.ts` for the option tail after each parser's leading flags; it is the single implementation of `--option`, `--description`, and the bare-`--` rejection. Both parsers keep their own leading flags, validator, and result shape, and both published grammar lines stay in `QUESTION_USAGE`.

## Preserved behavior

1. An `approve` panel sends the chosen option label as a string. It must not send a list or a different label after the answer type widens. Test: `web/src/shared/questions/QuestionPanel.test.tsx` "renders approve options and sends the chosen label".
2. An `ask` panel sends the typed answer as a string. It must not send a list or wrap the text. Test: `web/src/shared/questions/QuestionPanel.test.tsx` "renders a text input and sends the typed answer".
3. A `choose` panel submits the listed label verbatim as a string. It must not send a list or alter the label. Test: `web/src/shared/questions/QuestionPanel.test.tsx` "preselects the default choice, enables Submit, and submits the listed label verbatim".
4. In `ask` and `approve` panels, Tab and ArrowLeft/ArrowRight cycle the answer buttons and wrap. The new `pick` form's focus handling must not change that cycling or let focus leave the panel. Test: `web/src/shared/questions/QuestionPanel.test.tsx` "cycles Tab and ArrowLeft/ArrowRight between the answer buttons, wrapping around".
5. In a `choose` panel, Tab from Cancel enters the radio group and Shift+Tab returns to Cancel. Adding checkbox wrapping must not alter the radio form's wrap targets. Test: `web/src/shared/questions/QuestionPanel.test.tsx` "wraps Tab from Cancel into the radio group and Shift+Tab back to Cancel".
6. Switching to a tab with a pending `ask` or `approve` question focuses its Cancel button. Adding `pick` must not stop Cancel from being focused for those kinds. Test: `web/src/useFocusOnTabSwitch.test.ts` "focuses the question dialog Cancel button instead when the active tab has a pending question".
7. Cancelling a question resolves the waiting caller with `Question cancelled.`. The widened answer type must not resolve a cancel as a list or as `null`. Test: `src/questions.test.ts` "reports cancellation to the waiting agent".
8. A second question on the same tab stays queued until the first resolves. A `pick` question must not bypass or reorder the queue. Test: `src/questions.test.ts` "holds a second question until the first resolves".
9. `question choose` still parses with and without a default. Adding `pick` parsing must not change the parsed `choose` result. Test: `src/question-command.test.ts` "parses a choose question with and without a default".
10. An MCP `choose` call delivers its choices and default to the question manager. Adding the `pick` kind must not drop or reshape `choose` arguments. Test: `src/mcp/executor.test.ts` "registers a choose with choices and defaultOption reaching the question manager".
11. `question choose`'s option-tail grammar stays the same now that `pick` shares its walker: `--option` yields a literal flag-looking label, one `--description` attaches to the option before it, and both grammar lines remain in `QUESTION_USAGE`. Test: `src/question-command.test.ts` "parses the same option tail identically for choose and pick".

## Assumptions

1. Question kinds are a closed union at `src/protocol/tab.ts:65`: "export type QuestionKind = 'ask' | 'approve' | 'choose';".
2. Answers reach the server only through the `answerQuestion` RPC at `src/protocol/core-rpc.ts:34`: "`{ method: 'answerQuestion'; params: { tab: string; id: string; answer: string | null } }`".
3. Agent-visible results are text: the remote MCP relay frame at `src/remote/protocol-frames.ts:197` is "`{ type: 'mcp-result'; call: string; text: string; isError: boolean }`".

## Existing functionality

1. Per-tab active question plus FIFO queue, cancellation, and kind validation in `Questions` at `src/questions.ts:64`: "answer(tab: string, id: string, answer: string | null): boolean".
2. Command tokenizing and per-kind parsing at `src/question-command.ts:75`: "export function parseQuestionCommand".
3. Shared usage text at `src/question-command.ts:8`: "export const QUESTION_USAGE".
4. Agent primer at `src/question-command.ts:102`: "export const QUESTION_PRIMER".
5. Command-line recognition at `src/question-command.ts:89`: "/^question\s+(ask|approve|choose)\b/i".
6. Shared reserved custom label and option validation at `src/shared/question-choice.ts:5`: "export const CUSTOM_ANSWER_LABEL = 'Type your own answer';".
7. MCP argument validation at `src/mcp/question-tool.ts:51`: "export function validateQuestionArgs".
8. MCP tool description and schema at `src/mcp/tools.ts:11`: "export const questionInputSchema".
9. MCP executor returning the answer as a text result at `src/mcp/executor.ts:34`: "return { text: answer, isError: false };".
10. Single-choice radio form with a custom-answer field, Submit/Cancel footer, and focus wrapping at `web/src/shared/questions/ChoiceQuestionForm.tsx:12`: "export function ChoiceQuestionForm".
11. Kind dispatch and the `answerQuestion` send in `QuestionPanel` at `web/src/shared/questions/QuestionPanel.tsx:38`: "const respond = (value: string | null) =>".
12. Tab-switch focus rule that exempts `choose` at `web/src/useFocusOnTabSwitch.ts:36`: "if (pending.kind !== 'choose') questionPanelRef.current?.focusCancel();".
13. Role command inventories at `src/plugins/roles/shared.ts:13` ("'question choose',") and `src/plugins/roles/default-roles.ts:47`.
14. Command forms at `src/commands/forms.ts:27`: "forms: ['question ask', 'question approve', 'question choose']".
15. Command match at `src/commands/question.ts:29`: "/^question\s+(ask|approve|choose)\b/i".
16. Choice form styles at `web/src/theme.css:715`: ".choice-question-fieldset".
17. RPC guard for a string list at `src/client-params/guards.ts:30`: "export function isStringArray(value: unknown): boolean".
18. Native ACP vocabulary and routing: `NATIVE_ACP_COMMANDS` at `src/plugins/roles/shared.ts:3` lists every agent-callable form, and `nativeCommandTool` at `src/acp/native-commands.ts:19` routes any listed form not matched by an earlier prefix to `'question'` ("return 'question';"), so listing `question pick` there is enough to make it agent-callable.
19. Text-only command result path at `src/commands/question.ts:22`: "async function finishQuestion(result: Promise<string>, ...)" records the awaited answer as the tab's command output.

## Implementation steps

1. **Answer type and shared `pick` rules.** Add `'pick'` to `QuestionKind` in `src/protocol/tab.ts`, and add the optional `defaultOptions` and `max` fields to `PendingQuestionView` and to `QuestionRequest` in `src/questions.ts`. Extend the existing shared module `src/shared/question-choice.ts`, which is 26 lines and already imported by both server and web, with three pure functions instead of creating a new module. `validatePickRequest` reuses `validateChoiceRequest` for the question and labels, then checks `max` and `defaultOptions`. `validatePickAnswer` checks an answer: a list must be declared, unique, and within the cap, and a string must be non-blank. Declaration order needs no helper of its own. Each producer filters the declared `choices` by the selected set. In `Questions`, widen the resolved value and `QueuedQuestion.resolve` to `string | string[]`, and widen `answer` to take `string | string[] | null`. `answer` delegates `pick` checks to the shared answer validator and rejects a list for any other kind. `pendingFor` projects the two new fields. Widen the `answerQuestion` params in `src/protocol/core-rpc.ts` to `string | string[] | null`. Widen its guard in `src/client-params/core.ts` to also accept `isStringArray(p.answer)`, imported from `./guards.js`. Widen `Controller.answerQuestion` in `src/controller.ts` to match. Add `formatQuestionAnswer` to `src/shared/question-choice.ts`: it returns a string unchanged and a list as `JSON.stringify` text. `runQuestionCommand` (`src/question-command.ts:96`) keeps its `string | Promise<string>` return by mapping the registered promise through it, so `src/commands/question.ts`'s `finishQuestion` and the ACP tool path stay text-only. `createLocalExecutor` in `src/mcp/executor.ts` passes its awaited answer through it before building the text result, so the remote `mcp-result` frame is untouched. `Questions` remains the only holder of the list form. Build command: `$janissary/scripts/run.mjs check-diff`.
2. **Command grammar, primer, and inventories.** Add `parsePickCommand` to `src/question-command.ts` beside `parseChooseCommand`. The file stays under the 200-line limit with the parser, the usage and primer lines, and one shared helper, so no new module was needed. `parseChooseCommand` and `parsePickCommand` each keep their own leading flags, validator, and result shape, and both walk the option tail through one pure `parseOptionTail(tokens, start)`: it takes a literal label after `--option`, attaches one `--description` to the choice immediately before it, rejects a second description for that choice, and rejects any other `--`-prefixed token. `parsePickCommand` reads `--max` once and repeated `--default` labels before handing the tail to `parseOptionTail`, then passes the choices and those flags to `validatePickRequest`; `parseChooseCommand` reads its single `--default` first and passes the shared choices to `validateChoiceRequest`. `parseQuestionCommand` dispatches `pick` to it. Add the `pick` line to `QUESTION_USAGE`, and add the syntax, a `pick` example, and the JSON-list result rule to `QUESTION_PRIMER`. Extend the `ask|approve|choose` alternations in `isQuestionCommandLine` and in `src/commands/question.ts`'s match, and add a `pick` sample there. Add `'question pick'` immediately after `'question choose'` in the forms in `src/commands/forms.ts`, in `NATIVE_ACP_COMMANDS` in `src/plugins/roles/shared.ts`, and in both the `ask` and `tell` command lists in `src/plugins/roles/default-roles.ts`. The native vocabulary grows from 27 to 28 entries, so update the hard-coded `toHaveLength(27)` assertions in `src/plugins/roles/roles-file.test.ts` and `web/src/plugins/roles/RolesTab.test.tsx` to 28. Leave `ROLES_PAYLOAD_SCHEMA_VERSION` unchanged, because the payload shape does not change. Existing roles files are not migrated, so a saved role gains `question pick` only when edited, as the roles spec already says for `subagent` and `notify`. Update the in-app help: `help/question.md` (usage, use case, example, MCP `pick` arguments, the `Invalid pick question.` and new kind error texts, and the JSON-list result), the `question pick` row in `help/commands.md` (within the 200-character row limit), and the `question pick` mentions and native counts in `help/roles.md`, `help/ask.md`, and `help/tell.md` (twenty-six of twenty-seven becomes twenty-seven of twenty-eight). Build command: `$janissary/scripts/run.mjs check-diff`.
3. **MCP tool kind.** Add optional `defaultOptions` and `max` (unknown-typed, like `defaultOption`) to `questionInputSchema` in `src/mcp/tools.ts`, and describe `pick` and its JSON-list result in the tool description. In `src/mcp/question-tool.ts`, add `pick` to the kind check and the `invalidKind` text, add `invalidPick: 'Invalid pick question.'`, and read `pick` through the existing `readChoices` object reader plus the shared request validator. Refuse `defaultOptions` or `max` on any other kind. Carry `defaultOptions` and `max` through `QuestionArgs` and the `register` call in `src/mcp/executor.ts`. Build command: `$janissary/scripts/run.mjs check-diff`.
4. **Panel form.** Create `web/src/shared/questions/pick-selection.ts`, a pure module that owns the form's state transitions. It covers toggling a label, which clears the alternative; checking or typing the alternative, which clears the labels; Select all and Clear all; whether Select all is shown; whether Submit is enabled; and the derived answer, either the trimmed typed text or the declaration-ordered labels, with blank typed text giving an empty list. It imports `CUSTOM_ANSWER_LABEL` from `@shared/shared/question-choice`, as `ChoiceQuestionForm.tsx` does, and stays free of React. Create `web/src/shared/questions/PickQuestionForm.tsx`, a thin component over that module. It follows `ChoiceQuestionForm`'s structure, classes, Enter handling, and Cancel↔first-control Tab wrap, adapted to checkboxes as set out in `UI design`. Dispatch `pick` to it in `QuestionPanel.tsx`, and widen `respond` to `string | string[] | null`. Exempt `pick` alongside `choose` in `web/src/useFocusOnTabSwitch.ts`. Add at most one hint rule to `web/src/theme.css`. Build command: `$janissary/scripts/run.mjs check-diff`.
5. **Specs.** Update `product/specs/agent-questions.md` with a `question pick` paragraph under Commands, the added usage line, the checkbox form under Question panel, the `pick` focus and Tab rules under Keyboard focus and navigation, and the JSON-list result. In `product/specs/roles.md`, add `question pick` to the `ask` grant list (nineteen becomes twenty) and update the native vocabulary counts (twenty-seven becomes twenty-eight, and `tell`'s twenty-six becomes twenty-seven). In `product/specs/application-commands.md`, add `question pick` to the per-form row list and update its native vocabulary count from twenty-seven to twenty-eight. In `product/specs/harness.md`, add `question pick` to the list of human-answer commands. Build command: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The feature extends the pending question panel (`web/src/shared/questions/QuestionPanel.tsx`) with a new form for the `pick` kind.
2. The closest existing component is the single-choice form `web/src/shared/questions/ChoiceQuestionForm.tsx`, which shows a radio per option, a "Type your own answer" row with a text field, and a fixed Submit/Cancel footer.
3. Layout, per the user's answer "Below the boxes": the scrolling body holds the question text, one checkbox row per option with its description beneath, and the "Type your own answer" row. These are followed by the "Choose up to <n>." hint (capped panels only) and the "Select all" and "Clear all" buttons as plain `modal-button`s. The pinned footer holds only Submit and Cancel, as in `choose`.
4. Custom row, per the user's answer "Checkbox + field": "Type your own answer" is a checkbox with its text field. Checking it or typing in the field unchecks every label. Checking a label unchecks it, while its typed text stays in the field. Space or a pointer click on that checkbox moves focus to the field, as in `choose`.
5. Focus on open, per the user's answer "Like choose": focus starts on Submit when any `--default` is checked, and on the first checkbox otherwise.
6. Tab switch, per the user's answer "Like choose": `useFocusOnTabSwitch` exempts `pick` as it exempts `choose`, so the form's own open-focus rule applies instead of focusing Cancel. A partial selection and typed text are not kept across the switch.
7. Keyboard, per the user's answer "Wrap like choose": Tab moves through each label checkbox, the custom checkbox, its text field, Select all (when shown), Clear all, Submit (when enabled), and Cancel, then wraps from Cancel to the first checkbox. Shift+Tab from the first checkbox wraps to Cancel. Space toggles a checkbox. Arrow keys add no behavior. Enter on a checkbox or the text field submits when Submit is enabled and does nothing otherwise. Escape cancels, outside an input-method composition, as in every panel. The form is marked `data-claims-shift-tab`.
8. Over-cap state, per the user's answer "Static hint": the "Choose up to <n>." hint stays in normal text and is linked to the checkbox group with `aria-describedby`. Over the cap, the only change is that Submit is disabled. There is no colour change and no live announcement.
9. Visual consistency, per the user's answer "Reuse choice classes": the form reuses `choice-question-fieldset`, `choice-question-legend--sr-only`, `choice-question-row`, `choice-question-label`, `choice-question-description`, and `choice-question-custom-field` from `web/src/theme.css:715`, with `modal-button` for Select all, Clear all, Submit, and Cancel. The hint uses `var(--muted)`, like descriptions, and at most one new hint rule is added.
10. Accessibility, following the `choose` precedent: the checkbox group is named by the question through the screen-reader-only legend, without showing a second copy. The custom text field's accessible name is "Type your own answer". Each checkbox is named by its label.
11. Overflow: a long option list or long labels use the existing panel fit and full-body scroll fallback from `useQuestionPanelFit`. Options, descriptions, the custom row, the hint, and Select all / Clear all scroll in the body, while Submit and Cancel stay pinned.
12. The panel adds no new global key bindings, so nothing in `help/keys.md` collides.

## Tests

- `src/shared/question-choice.test.ts`: `pick` request validation accepts a well-formed request and rejects each case in requirements 12–16 and 32–37. Answer validation accepts an empty list (10) and rejects undeclared, repeated, over-cap, and blank answers (21, 22, 24, 42). `formatQuestionAnswer` produces compact JSON for lists, `[]` for an empty list, and plain text for strings (54–56).
- `src/questions.test.ts`: a `pick` question projects `choices`, `defaultOptions`, and `max` through `pendingFor` and resolves with a list (7, 26, 27). A list answer to `ask`, `approve`, and `choose` is refused and the question stays open (23).
- `src/question-command.test.ts`: parsing `--max`, repeated `--default`, `--description`, and `--option` (25, 26, 29, 31). Usage for each flag-order and strict-value failure (17, 30, 32–36), and `--max` above the option count accepted (37).
- `src/question-command.test.ts`: the usage text includes the `pick` line (51). The primer teaches `pick` and its JSON result (57). A final-line `pick` command is extracted. `runQuestionCommand` returns JSON text for a list answer (54). The same option tail parses to identical ordered choices and descriptions for `choose` and `pick`, and both grammar lines remain in `QUESTION_USAGE`.
- `src/mcp/question-tool.test.ts`: a valid `pick` with object options, `defaultOptions`, and `max` is accepted (2, 47–49). Invalid `pick` requests return exactly `Invalid pick question.` (18, 38, 52). `defaultOptions` or `max` on another kind is refused (50). The kind error text is exact (53).
- `src/mcp/executor.test.ts`: a `pick` registers with its fields and returns JSON text for a list and plain text for a typed answer (54, 56).
- `src/plugins/roles/roles-file.test.ts` and `web/src/plugins/roles/RolesTab.test.tsx`: the native vocabulary length assertions become 28 (57). The existing `tell` assertion in `roles-file.test.ts`, which grants every native command except `tab`, then covers `question pick` being granted to `tell`.
- `src/client-params/core.test.ts`: `answerQuestion` accepts a string list and rejects a list holding a non-string.
- `web/src/shared/questions/pick-selection.test.ts`: label toggling clears the alternative and the alternative clears labels (4, 6). Select all and Clear all behave as specified, including Select all's hidden state under a cap (43–46). Submit is enabled with nothing checked (8) and disabled over the cap (39, 40). Blank typed text yields an empty list (19), typed text is trimmed (20), and labels come out in declaration order (11).
- `web/src/shared/questions/QuestionPanel.test.tsx`: a `pick` panel renders checkboxes, descriptions, the custom row, the hint, and Select all / Clear all (3, 5, 25, 28, 41). It sends a list and a typed string through `answerQuestion`, and preselects defaults (7, 26). It follows the focus-on-open, Tab wrap, and Enter rules in `UI design` 5 and 7.
- `web/src/useFocusOnTabSwitch.test.ts`: a pending `pick` question is exempt from the Cancel focus (`UI design` 6).

## Out of scope

- A minimum selection count, since the user chose "Zero allowed".
- Returning labels in click order, since the user chose "Option order".
- Disabling unchecked boxes at the cap, or replacing the oldest, since the user chose "Block Submit".
- Live-region announcements for cleared selections or the cap, which the user declined.
- Arrow-key roving between checkboxes.
- MCP `structuredContent` results. Answers stay text.
- Any change to the answer format or behavior of `ask`, `approve`, or `choose`.
- Asking several questions in one call, which is a separate backlog item.
- Telling typed text that looks like a JSON list apart from checked labels. Per the user's answer "Accept it", typed text is returned as is and is not escaped or prefixed. The primer states that a JSON list answer is the checked labels.
- No change to the `skills/ask-user/SKILL.md` project skill; user-facing documentation is a separate feature.

## Verification

`$janissary/scripts/run.mjs check-diff`

Manual end-to-end check: start the app, then on a shell tab's command line run `question pick "Which sections?" --max 2 --default Intro Intro Body --description "Main text" Conclusion`.

- The panel should show three checkboxes, with Intro checked and focus on Submit, "Main text" beneath Body, a "Type your own answer" row, the hint "Choose up to 2.", and only "Clear all" (Select all is hidden because the cap is below the option count).
- Check Body and Conclusion. Submit should be disabled.
- Uncheck Intro and submit. The command output should be exactly `["Body","Conclusion"]`.
- Run the command again, type `  something else  ` in the custom field (the labels should uncheck), and submit. The output should be `something else`.
- Run it a third time, click Clear all, and submit. The output should be `[]`.
- Run `question pick "Q" a --max 1`. It should print the usage text, including the `question pick` line, and open no panel.
- Run `question choose "Release?" --option --default --description "Flag label" stable --description "Stable release" beta`, then the same tail under `question pick`. Both panels should show `--default`, `stable`, and `beta` with their descriptions in that order. `question choose "Release?" --foo stable` should print usage text and open no panel.

A failure looks like any of the following: a panel with radios instead of checkboxes, a submitted list in click order or joined by commas, an enabled Submit over the cap, or a panel opening for the malformed command.
