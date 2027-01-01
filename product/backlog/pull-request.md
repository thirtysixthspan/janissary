<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* No test collapses a batch after advancing to a later step inside the panel, so the bar text could name the seeded step instead of the current one.
Severity: 4/10, Risk: 3/10
This misses *Rejects a wrong implementation*. In `web/src/shared/questions/QuestionPanel.test.tsx`, the case "shows the seeded batch step title and question in the collapsed bar only" covers only the seeded side of the step choice, with a draft step of 1 and no internally reported step, and `web/src/shared/questions/collapsed-bar-text.test.ts` calls `collapsedBarText` directly with explicit indexes. No case drives the panel's own step change — selecting an answer, clicking Next, then collapsing, which should show "Question 2 of 2 Notes?" for the batch in those helpers — so passing only `seedStepIndex(question)` instead of `reportedBatchStep ?? seedStepIndex(question)` to `collapsedBarText` in `web/src/shared/questions/QuestionPanel.tsx` passes every new case while naming the seeded step in the bar.
A user who advances a batch and collapses it before the seeded draft catches up would see the opening step's title and question in the bar, contradicting the step the panel was on until they expand it again.
