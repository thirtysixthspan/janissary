<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Add question batch to the question form list that the command table test asserts.

Existing Issue: The question form list in the command table test in src/commands.test.ts still names only the four single forms, although COMMAND_FORMS in src/commands/forms.ts now also carries question batch, so the test does not pin the batch form the plan's inventory step required it to pin. Severity: 2/10

Existing Risk: 3/10 - Removing question batch from COMMAND_FORMS or from the command table would leave this test green, so the batch form could drop out of the command table without a failing test.

Proposal Risk: 1/10 - The list asserts the batch form, so removing it fails the test.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "add question batch to the question forms asserted by the commands table test". In src/commands.test.ts, add 'question batch' after 'question pick' in the question forms expectation of the command table test near line 303, so it matches COMMAND_FORMS in src/commands/forms.ts, and change no other assertion.
