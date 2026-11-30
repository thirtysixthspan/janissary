<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Update the in-app help and the questions spec so the added batch form is reflected in the command and role inventories.

Existing Issue: The question spec still says the human can issue the same four commands on a command line and three in-app help pages still enumerate the role's question forms and native-command counts as if `question batch` did not exist. Severity: 3/10

Existing Risk: 3/10 - A reader checking whether an agent can grant or type the new form reads a stale inventory, and the description's claim that the in-app help supports the feature end to end cannot be verified against it.

Proposal Risk: 1/10 - The change is text-only and the existing role and command inventory tests pin the real counts, so a wording slip is caught by the next review rather than by a behavior regression.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "refresh help and spec inventories for the batch question form". In product/specs/agent-questions.md, replace the four-command phrasing in the command-line paragraph with the five question forms including question batch, keeping the existing note that a batch settles as one id-keyed object. In help/tell.md update the native-command totals to the current inventory and add question batch to the enumerated question forms; in help/ask.md and help/roles.md add question batch to the default-role command lists. Leave documentation/user-documentation/ and documentation/developer-documentation/ untouched. Verify against the real counts and grants in src/plugins/roles/shared.ts and src/plugins/roles/default-roles.ts, whose assertions in src/plugins/roles/roles-file.test.ts and web/src/plugins/roles/RolesTab.test.tsx must keep passing unchanged.
