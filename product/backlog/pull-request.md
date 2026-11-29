<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Deliver the multi-select checkbox panel that the help credits to `question pick`.

Existing Issue: help/question.md says `question pick` opens a multi-select checkbox panel with preselected defaults and a cap, and its example claims intro is checked with a cap of two, but web/src/shared/questions/QuestionPanel.tsx has no `pick` branch and ChoiceQuestionForm is single-select, so a pick request renders a panel with no selectable labels. Severity: 8/10

Existing Risk: 7/10 - An agent following the help issues `question pick`, the human sees a question with only a Cancel button and cannot check any option, so the turn ends in cancellation and the advertised interaction cannot complete.

Proposal Risk: 2/10 - Once a pick form is dispatched and colocated tests pin preselection and the cap, the help's example matches the rendered panel; the residual risk is that the new checkbox and limit logic must mirror the care the single-select form already has.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2273 "deliver the multi-select checkbox panel that question pick help advertises". In web/src/shared/questions/QuestionPanel.tsx add a `question.kind === 'pick'` branch beside the existing `choose` branch that renders a new PickQuestionForm and sends its string[] answer through the existing respond callback. In web/src/shared/questions/PickQuestionForm.tsx render one checkbox per entry in question.choices, preselect the labels named in question.defaultOptions, stop further checking once question.max is reached, keep the "Type your own answer" custom path that ChoiceQuestionForm uses, and send checked labels as an array through the answerQuestion RPC whose answer type already accepts string[] in src/protocol/core-rpc.ts and src/controller.ts. Add cases in web/src/shared/questions/QuestionPanel.test.tsx covering the help's example (intro preselected, max 2 refusing a third check) and cancellation. Leave src/questions.ts, src/shared/question-choice.ts, and ChoiceQuestionForm unchanged: the server already validates the cap and offered labels in Questions.answer, so no server change belongs in this work.

* Deliver the MCP `question` tool's `pick` kind that the help documents.

Existing Issue: help/question.md tells harnesses to call the local MCP `question` tool with `kind: "pick"`, `defaultOptions`, and `max` and lists the error texts `kind must be "ask", "approve", "choose", or "pick".` and `Invalid pick question.`, while src/mcp/question-tool.ts still rejects every kind except ask/approve/choose with `kind must be "ask", "approve", or "choose".` and src/mcp/tools.ts publishes neither `defaultOptions`/`max` in its schema nor any pick description. Severity: 8/10

Existing Risk: 7/10 - An agent that follows the help sends a pick call, receives an error result with an unexpected message, and either abandons the question or retries with a wrong shape, leaving the documented agent path unusable.

Proposal Risk: 2/10 - After the validator, schema, and tool description accept and describe pick, the help's parameters and error texts match what a caller actually receives; the residual risk is that the new validation branch could regress the untouched ask, approve, and choose paths without colocated cases.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2273 "deliver MCP question tool pick support described in the help". In src/mcp/question-tool.ts extend QuestionArgs with `defaultOptions?: string[]` and `max?: number`, accept `kind === 'pick'` in validateQuestionArgs, parse its `options` with readChoices the way `choose` does, run defaultOptions and max through validatePickRequest from src/shared/question-choice.ts, and add QUESTION_ERROR values for `Invalid pick question.` and the four-kind text `kind must be "ask", "approve", "choose", or "pick".`. In src/mcp/tools.ts add `defaultOptions` and `max` to questionInputSchema and describe kind "pick" in the tool description. Keep src/mcp/executor.ts's formatQuestionAnswer call, which already returns compact JSON array text for checked labels, and keep the ask, approve, and choose branches untouched. Add cases in src/mcp/executor.test.ts for a pick call carrying defaultOptions and max, for the two help-advertised error texts, and for a checked-labels array returning as compact JSON text.
