<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request


* Pin the new choice help row in the command-table test's fixed-form list.

Existing Issue: The command-table test still lists only question ask and question approve in its fixed subcommand forms, so the new question choose row is not checked for having its own help-table row while the parent row omits it. Severity: 2/10

Existing Risk: 3/10 - A later change could drop the question choose help row without this test noticing, leaving the published command inventory and the help page out of step.

Proposal Risk: 1/10 - Adding one entry to an existing fixture cannot change runtime behavior and only widens what the test checks.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2257 "pin the question choose help row in the command-table test". In src/commands.test.ts, add question choose to the question entry of the fixed-subcommand-forms map used by the commands-table test, leaving every other parent's list unchanged. Confirm the assertion still passes against the help table in help/commands.md and that the parent question row still does not enumerate the new form. No other test or source file needs to change.
