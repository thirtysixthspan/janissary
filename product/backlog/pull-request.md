<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* No case checks that expand focus restoration happens only once, so a later snapshot or step change could steal focus back.
Severity: 5/10, Risk: 4/10
This misses *Rejects a wrong implementation*. `restoreQuestionFocusAfterExpand` in `web/src/shared/questions/focus-question-tab.ts` clears `expandRestoreFor.current` after restoring, and that consumption is the only thing stopping the layout effect in `web/src/shared/questions/QuestionPanel.tsx` — whose dependencies include the question and the reported batch step — from restoring again on the next snapshot or step change. Every new case in `web/src/shared/questions/QuestionPanel.test.tsx` ends at the assertion right after expanding, and `web/src/shared/questions/focus-question-tab.test.ts` has no case for the restore helper at all, so deleting the consumption line passes all of them: the older snapshot-repeat case never expands through `expandPanel`, so it never arms the ref it would fail to clear.
After a user expands a panel and moves focus to another control, the next server snapshot would yank focus back to the recorded control, interrupting typing or keyboard navigation in normal use.
