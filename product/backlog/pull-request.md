<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Enforce the pick question's advertised selection limit and offered labels when a list answer arrives.

Existing Issue: A pick answer reaches Questions.answer as any string array, while PendingQuestionView advertises max as the maximum number of labels that may be selected and defaultOptions as the labels offered, so neither constraint is checked at the answer boundary. Severity: 6/10

Existing Risk: 5/10 - A client that bypasses the panel, or an older panel, can resolve a pick question with more selections than max or with labels never offered, and the harness or MCP consumer receives that answer as valid, producing a result the question's own limits forbid.

Proposal Risk: 2/10 - Validation moves to the same method that already enforces approve option membership and choose nonblank answers, so the resolved value matches the constraints shown in the panel; the only residual risk is that an omitted max stays unbounded, which is today's behavior and needs an explicit decision rather than a silent cap.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2273 "enforce max and offered-label constraints on pick answers". In src/questions.ts, extend refusesAnswer so an array answer for a pick entry is refused when entry.max is a number and the array length exceeds it, and when entry.defaultOptions is present and any selected label is absent from it; leave the non-array path and the existing approve and choose checks unchanged. Keep semantic validation in Questions.answer rather than the websocket decoder in src/client-params/core.ts, whose isStringArray already checks element types and which mirrors how approve membership and choose blank answers are handled. In src/questions.test.ts, add colocated cases beside 'projects defaultOptions and max for a pick question and resolves its list verbatim': an answer longer than max must return false and leave the question pending, an answer containing a label outside defaultOptions must return false, and an answer of exactly max offered labels must still resolve verbatim. Keep the existing 'refuses a list answer to ask, approve, and choose and keeps the question open' test and the caller formatting in src/question-command.ts and src/mcp/executor.ts untouched.
