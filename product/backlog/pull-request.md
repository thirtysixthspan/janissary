<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Document the batch question panel in the key help and the question help, which still describe only the single question panels.

Existing Issue: The Escape and Shift+Tab rows in help/keys.md name only the free-text, approval, and choice panels, and the opening summary in help/question.md omits the batch panel, so a user reading either page would not learn that Escape cancels a whole batch or that Shift+Tab and Tab move through a batch step's controls. Severity: 3/10

Existing Risk: 3/10 - A user who expects Escape to dismiss only the current step, or who does not know Tab moves through a batch step, cancels a multi-question answer they meant to finish.

Proposal Risk: 1/10 - With the key and question help naming the batch panel beside the existing panels, the behavior is documented where users look for it.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "document the batch question panel in the key and question help pages". In help/keys.md, extend the Escape row so it names batch panels alongside free-text, approval, and choice panels and states that Escape cancels the whole batch, and extend the Shift+Tab row so its panel clause also covers a batch step's controls, Back, Next or Submit, and Cancel. In help/question.md, add batch to the opening summary sentence. Keep the rows' other wording unchanged, and leave product/specs and documentation/ alone for this change.
