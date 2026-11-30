<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Make the batch draft-update test prove that a background tab receives no notification or unread badge.

Existing Issue: The test "records no notification and no unread badge when a batch draft is updated" in src/controller/create-managers.test.ts makes the batch's tab the active tab before calling updateDraft, so its assertions hold whether or not a background-tab draft update notifies, and the Requirement 34 behavior is not pinned. Severity: 3/10

Existing Risk: 3/10 - A later change that notifies or marks unread on each draft update for a background tab would badge the human on every Next or Back and still pass this test.

Proposal Risk: 1/10 - A background-tab test fails on that regression, so the change is caught before the human sees it.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "test batch draft updates on a background tab". In src/controller/create-managers.test.ts, in the test "records no notification and no unread badge when a batch draft is updated", make a different tab active before the batch registers on bob so bob is a background tab; record the feed text after registration, then call updateDraft, and expect the feed text and bob's hasUnread state to be unchanged from that recorded state. Keep the other tests in the file unchanged.


* Add question batch to the question form list that the command table test asserts.

Existing Issue: The question form list in the command table test in src/commands.test.ts still names only the four single forms, although COMMAND_FORMS in src/commands/forms.ts now also carries question batch, so the test does not pin the batch form the plan's inventory step required it to pin. Severity: 2/10

Existing Risk: 3/10 - Removing question batch from COMMAND_FORMS or from the command table would leave this test green, so the batch form could drop out of the command table without a failing test.

Proposal Risk: 1/10 - The list asserts the batch form, so removing it fails the test.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "add question batch to the question forms asserted by the commands table test". In src/commands.test.ts, add 'question batch' after 'question pick' in the question forms expectation of the command table test near line 303, so it matches COMMAND_FORMS in src/commands/forms.ts, and change no other assertion.
