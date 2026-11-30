<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Stop a Back or Next from sending an over-cap pick step in the saved draft, so the server does not refuse the whole draft update and the stored progress stays current.

Existing Issue: The batch form's advance function sends the current step's pick answer in the draft whenever stepAnswer returns a list, even when more labels are checked than the step's max allows, so the server's validateBatchDraft refuses the entire update and the answers saved before it stay stale, although the plan's design decision that an invalid step is left out of the draft says a draft never carries a value the server would refuse. Severity: 5/10

Existing Risk: 4/10 - Every later Next or Back resends the over-cap answer inside the whole answers record, so every draft update is refused until the human returns to that step and unchecks it, and any tab switch or page reload in between restores an older step with its answers lost.

Proposal Risk: 2/10 - The over-cap selection can still be checked on screen, but Next and Submit stay disabled for it and the draft no longer carries it, so the stored progress matches what the human can actually submit.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "omit an over-cap pick step from the saved draft". In web/src/shared/questions/BatchQuestionForm.tsx, make advance compute its answer as undefined whenever isStepSubmitEnabled(question, input) is false, not only when stepAnswer returns undefined, so an over-cap pick is omitted by the same branch that already removes an emptied step's id from state.answers; keep stepAnswer for every other case so a blank ask and an empty pick list are still sent. Add a test to web/src/shared/questions/BatchQuestionForm.test.tsx that mounts a pick step with max 1 from a draft, checks two labels, presses Back, and expects the updateQuestionDraft params to omit that step's id while keeping earlier answers; add a second assertion that an unchecked pick step is still sent as an empty list. Keep the existing tests "sends one draft on Next and one on Back, none while typing" and "saves a blank ask as an empty string in the draft" passing unchanged. Leave web/src/shared/questions/batch-steps.ts and the server validator unchanged.


* Keep an approve segment's option label spelled as a value flag from swallowing the next question's --id marker in a question batch, so two questions stay two questions.

Existing Issue: The batch splitter in src/question-batch-command.ts arms its value-flag escape for --option, --description, --default, and --max at any segment position from the sixth token on regardless of the segment's kind, so in an approve segment a bare option labelled --option swallows the following unescaped --id and merges two questions into one approve step whose options include the second question's text, while an ask segment with a trailing --option is refused instead of split. Severity: 5/10

Existing Risk: 4/10 - The human sees one wrong approve step with odd options and answers it, and the agent receives an answer to a question it never meant to ask, with no refusal to signal the mistake.

Proposal Risk: 2/10 - The escape then applies only where the kind takes that flag, so approve labels and ask text are read literally and an unescaped --id always starts the next segment; only a choose or pick segment can still carry a literal --id after one of its flags, which the spec already describes.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "arm the batch escape only for kinds that take the flag". In src/question-batch-command.ts, in parseQuestionBatchCommand's token loop, arm isFlagValue only when the flag sits at segment index five or later and the segment's kind token (current[3], lowercased) is choose or pick, or is ask with the flag --default; an approve segment never arms it, and the ask --default prefill path in parseSegment is unchanged. Leave parseSegment, validateBatchShape, and QUESTION_VALUE_FLAGS in src/shared/question-single.ts untouched, because the single-question dispatcher reads that shared set. Add cases to src/question-batch-command.test.ts: a batch whose approve segment ends with a bare option labelled --option followed by --id b --header B ask "R" parses as two questions, and an ask segment ending with --option followed by an --id marker still returns the shared usage text. Keep the existing escape cases for choose and pick and the unescaped --id after an escaped label passing unchanged. Extend the batch paragraph of product/specs/agent-questions.md with one sentence saying a flag-shaped approve option does not change where a segment ends.


* Correct the pull request description's malformed-batch transcript, which omits the question pick line that the shared usage text prints.

Existing Issue: The Behavior examples transcript for the malformed batch shows four usage lines and omits the question pick grammar line, although the same description calls the output the shared usage text verbatim, How to verify step 6 expects the five-line text, and the anchor cites the five-line QUESTION_USAGE in src/shared/question-single.ts. Severity: 2/10

Existing Risk: 3/10 - A reader who compares the transcript with the usage text finds a line missing and may conclude the pick form is undocumented in the shared usage, or stop trusting the other examples.

Proposal Risk: 1/10 - With the transcript matching the printed text, a reader can compare the two directly and what remains is the ordinary risk that a usage text changes later.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "add the question pick line to the malformed-batch usage transcript in the description". Read the pull request body with gh pr view 2279 --json body, insert the line starting with question pick and its grammar between the question choose and question batch lines of the malformed-batch transcript under Behavior examples, copying the text of QUESTION_USAGE in src/shared/question-single.ts exactly, and change no other line; write the body back with gh pr edit 2279 using a body file in the scratch directory. Verify by comparing the transcript with lines 5 to 11 of that module.


* Correct the pull request description's cancellation verification step so a verifier can perform it on a centre tab.

Existing Issue: How to verify step 10 says to open a batch on a background tab and press Cancel in its panel, but the spec says a centre tab's question or batch appears only on its own tab, so no panel with a Cancel button exists on the background tab to press and the step cannot be performed as written. Severity: 2/10

Existing Risk: 3/10 - A verifier who follows the step literally cannot exercise cancellation or the needs-you tier and may report a path that works as failing.

Proposal Risk: 1/10 - The corrected step matches how the panel is shown, so a verifier performs the same actions the spec describes.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "rewrite how-to-verify step 10 so the batch is cancelled on its own tab". Read the body with gh pr view 2279 --json body and rewrite step 10 of the How to verify section so the batch opens on the test tab, the verifier switches to another tab and confirms the launcher ranks the test tab in needs you, switches back, presses Cancel on the first step, and expects Question cancelled. with the panel closing. Keep the step's anchor lines and change no other paragraph; write the body back with gh pr edit 2279 using a body file in the scratch directory.


* Make the question-batch command-line predicate test exercise the real predicate instead of the mock's own branch.

Existing Issue: The test "recognizes a question batch line in the command-line predicate" in src/acp/tool-table.test.ts asserts against a vi.mock of src/question-command.js that this diff extended with a question batch branch, so it checks the mock's logic and would stay green if isQuestionCommandLine in src/question-command.ts dropped batch. Severity: 3/10

Existing Risk: 3/10 - A later change that drops the batch form from the production command-line predicate would leave this test green, so a batch typed in a tool block could stop being recognized without any failing test in this file.

Proposal Risk: 1/10 - The test would fail on that regression, so the gap is closed by the same test that already covers the production predicate.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "make the tool-table predicate test use the real question command predicate". In src/acp/tool-table.test.ts, remove the question batch branch from the vi.mock of ../question-command.js so the mock returns only the original behavior, and change the test "recognizes a question batch line in the command-line predicate" to assert the batch line through the production isQuestionCommandLine from src/question-command.ts, or delete it if src/question-command.test.ts already asserts the same line. Keep every other test in the file unchanged.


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
