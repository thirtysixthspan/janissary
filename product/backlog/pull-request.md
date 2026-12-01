<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Cover the batch pick Select all, Clear all, and Enter on those buttons with tests, a functionality gap in the batch form's pick step.

Existing Issue: No test in the batch form or batch step-fields test files clicks Select all or Clear all in a batch pick step, or presses Enter on them, so the bulk wiring in web/src/shared/questions/BatchStepFields.tsx and the button early return in web/src/shared/questions/BatchQuestionForm.tsx are unexercised, and the step-fields test only checks that the buttons render. Severity: 5/10

Existing Risk: 5/10 - A swapped bulk handler or a removed button guard would silently change the pick selection or advance the step on a button press.

Proposal Risk: 2/10 - The bulk buttons' effect on the draft and the Enter guard would fail a test on regression.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "Cover batch pick Select all, Clear all, and Enter on those buttons with tests". In web/src/shared/questions/BatchQuestionForm.test.tsx add tests in the keyboard and submit blocks for a two-step batch whose second step is a pick with a visible Select all button (see isPickSelectAllVisible in web/src/shared/questions/pick-selection.ts): clicking Select all checks every checkbox and Next sends updateQuestionDraft with the full list; clicking Clear all after a check leaves the list empty; a keyDown Enter on Select all with the step enabled leaves the step at Question 1 of 2 with nothing sent. Each must fail if the onSelectAll or onClearAll wiring is swapped or if the closest('button') early return in the batch form's step key handler is removed.


* Pin the single pick panel's Escape and Cancel at panel level, a functionality gap in the pick form's cancel path.

Existing Issue: The Escape table in web/src/shared/questions/QuestionPanel.test.tsx covers ask, approve and choose only, and no case presses Escape on, or clicks Cancel for, a single pick panel, although this PR changed both PickQuestionForm.tsx and QuestionPanel.tsx; the pick Escape cases in web/src/shared/questions/PickQuestionForm.test.tsx call a test-local copy of the guard rather than the production handler. Severity: 5/10

Existing Risk: 5/10 - If the pick form stopped forwarding Escape or wired Cancel to the wrong answer, a single pick question would not cancel and no test would fail.

Proposal Risk: 2/10 - The production key and cancel wiring for pick panels would fail a panel-level test on regression.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "Pin single pick panel Escape and Cancel at panel level". In web/src/shared/questions/QuestionPanel.test.tsx add a pick case to the existing it.each named "Escape on a $kind question sends answer: null and stops propagation", using the pickQuestion helper with the checkbox named Intro as the target; add a test that clicking Cancel on a pickQuestion sends answerQuestion with answer null for tab build and id question-pick; add a composing-Escape case for pick to the existing composition table in the same file, reusing its globalThis keydown listener pattern. Each new case must fail if the onKeyDown prop that QuestionPanel.tsx passes to PickQuestionForm is removed or if PickQuestionForm stops forwarding Escape.


* Ignore auto-repeated Enter in the batch form so a held key cannot advance or submit several steps, a functionality gap in keyboard handling.

Existing Issue: The step-level Enter handler in web/src/shared/questions/BatchQuestionForm.tsx advances on every Enter keydown without checking the repeat flag, and the Next or Submit button in the same file is activated by native click, so holding Enter walks through already-valid steps and can submit the whole batch. Severity: 4/10

Existing Risk: 3/10 - A held Enter could send a batch the human did not finish, and a submitted answer cannot be recalled.

Proposal Risk: 1/10 - Only auto-repeat keydowns are ignored, and a first press still advances.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "Ignore auto-repeated Enter in the batch form so a held key cannot advance or submit several steps". In web/src/shared/questions/BatchQuestionForm.tsx make the onStepKeyDown handler return early when the event's repeat flag is set, and make onFormKeyDown call preventDefault on any Enter keydown whose repeat flag is set, which suppresses the native click on Next or Submit and implicit submission. Add cases to web/src/shared/questions/BatchQuestionForm.test.tsx that fire a repeated Enter keydown on a valid text step and on the Next button and assert that neither updateQuestionDraft nor answerQuestion is sent, plus a first-press Enter that still advances. A first-press Enter on Next must still click, so gate the preventDefault on the repeat flag alone; no existing test covers the repeat flag, so the new cases are the only guard.


* Pin the pick escape arm of the batch splitter with one parser test, a plan-fidelity gap in the approve escape requirement.

Existing Issue: The approve plan's Requirement 4 says a pick option flag at or after the sixth token keeps an escaped --id as a label, and src/question-batch-command.ts arms the escape for pick, but no case in src/question-batch-command.test.ts parses a pick segment with an escaped --id, so removing the pick arm would leave every test green. Severity: 4/10

Existing Risk: 4/10 - A later edit to the escape helper could drop the pick arm, so a pick option with an escaped --id would split and be refused with the usage text, and no test would fail.

Proposal Risk: 2/10 - Once the case pins the arm, the only residual risk is a wrong expected pick object in the new test, which a single run of the file would expose.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "Pin the pick escape arm with one parser test". In src/question-batch-command.test.ts, inside the describe for parseQuestionBatchCommand, add one case after "keeps a --id description value inside a batch segment" that parses `question batch --id a --header A pick "Q" stable --description --id --id b --header B ask "R"` through parseQuestionCommand and expects a pick question with id a, header A, question Q, and choices [{ label: 'stable', description: '--id' }], followed by an ask question with id b and question R. Before writing the pick expectation, read the existing pick case "parses a pick segment with a cap and a default" in the same file and match how unset defaultOptions and max appear. No production file changes and no existing case changes. Run that test file once after adding the case and confirm any failure is about the object shape, not the splitting.


* Cover trimming and whitespace refusal of a custom answer on a batch choose step, a functionality gap in the batch step's answer path.

Existing Issue: The choose cases in web/src/shared/questions/batch-steps.test.ts pass bare strings to isStepSubmitEnabled, while the batch form always passes a choose input object with a selection and customText, and no batch-level test submits a padded or whitespace-only custom answer, so the trim in chooseAnswer in web/src/shared/questions/batch-steps.ts is unpinned for batch steps. Severity: 4/10

Existing Risk: 4/10 - If the trim or the blank refusal broke for a batch choose step, padded or blank custom text would reach the agent in the record with no failing test.

Proposal Risk: 1/10 - The trimmed value and the blank refusal would be pinned on the path production uses.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "Pin batch choose custom answer trimming and blank refusal". In web/src/shared/questions/batch-steps.test.ts add isStepSubmitEnabled and stepAnswer cases that pass a choose input object with selection set to CUSTOM_ANSWER_LABEL and customText of three spaces (expect disabled and undefined) and of two spaces around a word (expect the trimmed word from stepAnswer). In web/src/shared/questions/BatchQuestionForm.test.tsx add a test that types padded text into a choose step's custom field, advances, and asserts the answerQuestion record holds the trimmed string. Each case must fail if the trim call in chooseAnswer is removed.


* Add the question batch usage line to the markdown usage test, a functionality gap in the rendered usage reply.

Existing Issue: The test "renders the full multi-line question usage with its pick line and placeholders literal" in web/src/shared/transcript/markdown.test.ts asserts the ask, approve, choose and pick lines of the usage text but not the final question batch line this PR added, whose <id>, <text> and <kind> placeholders are what the escaping exists to keep visible. Severity: 4/10

Existing Risk: 4/10 - A regression that dropped the batch line's placeholders would show a misleading usage reply with no failing test.

Proposal Risk: 1/10 - The batch usage line's rendered text would be pinned alongside the other usage lines.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "Add the question batch usage line to the markdown usage test". In web/src/shared/transcript/markdown.test.ts add to the test named "renders the full multi-line question usage with its pick line and placeholders literal" an expectation that the rendered text contains the question batch line exactly as QUESTION_USAGE prints it, including its leading seven spaces, and rename the test so its name covers the batch line. Verify that the expectation would fail if the escaping in web/src/shared/transcript/markdown.ts stopped covering that line.


* Name pick panels in the Escape-cancel sentences of the key help and the agent-questions spec, a documentation accuracy gap in text this PR rewrote.

Existing Issue: The question panel passes its Escape handler to the pick form, so Escape cancels pick panels, but the Escape row for pending question panels in help/keys.md and the Escape paragraph under Cancellation in product/specs/agent-questions.md name only free-text, approval, choice, and batch questions, leaving pick out. Severity: 3/10

Existing Risk: 3/10 - A reader of the docs would expect Escape to do nothing on a pick panel and may leave a pick question open or misjudge how to dismiss it.

Proposal Risk: 1/10 - After both sentences name pick, the documentation matches the code.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "Name pick panels in the Escape-cancel documentation". In help/keys.md add pick to the kinds in the Escape row for pending question panels, keeping its composition clause unchanged; in product/specs/agent-questions.md add pick to the kinds in the Cancellation Escape sentence, leaving its composition exception unchanged. Do not add pick to the Shift+Tab sentence in help/keys.md, since pick's Shift+Tab behaviour differs from the choice panel. Check other spec and help sentences that say "choice" so the word is not stretched to cover pick. Verify by reading web/src/shared/questions/QuestionPanel.tsx (onContentKeyDown cancels on Escape outside an input-method composition and is passed as onKeyDown to the pick form) and web/src/shared/questions/PickQuestionForm.tsx. No code or test change.


* Pin the choose and pick refusal texts for a non-string single question, a test gap against the MCP refusal plan.

Existing Issue: The MCP refusal plan requires a non-string single question on choose and pick to return the choose and pick refusal texts, but the tests in src/mcp/question-tool.test.ts and src/mcp/tools.test.ts pin only the ask case, so the choose and pick branches of readSingle in src/mcp/question-tool.ts run with no test. Severity: 3/10

Existing Risk: 3/10 - A future edit to the choose or pick branch could send a non-string question to a different text or to the wrong branch while every test still passes.

Proposal Risk: 1/10 - Pinning both branches makes any change to their refusal texts fail a test.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "Pin the choose and pick refusal texts for a non-string single question". In src/mcp/question-tool.test.ts add two cases beside "returns the exact empty-question text for a single call whose question is not a string": one with kind choose, labelled-object options, and a numeric question expecting QUESTION_ERROR.invalidChoice; one with kind pick, labelled-object options, and a numeric question expecting QUESTION_ERROR.invalidPick. No production change: readSingle already returns these texts. The ask and approve non-string tests and the malformed-batch tables stay as they are. If a new case fails, readSingle has drifted from the refusal plan, and that failure is the finding.


* Derive the batch splitter's value-flag rule per kind from the dispatcher's grammar, a technical-debt fix for the escape plan's one-vocabulary requirement.

Existing Issue: The escape plan asks the batch splitter and the per-kind dispatcher to read one vocabulary; the shared set QUESTION_VALUE_FLAGS in src/shared/question-single.ts covers flag names, but src/question-batch-command.ts adds a hand-written per-kind rule, armsValueEscape, that decides which flags protect the next token and reads the current segment's kind and length, and the dispatcher does not share that rule. Severity: 3/10

Existing Risk: 3/10 - A future value flag added to one kind's parser would not update the splitter, so a value spelled --id would split into a new segment, and the current tests pin only today's flag set per kind.

Proposal Risk: 1/10 - With the per-kind rule derived from one exported helper beside the dispatcher and a table test, a grammar change updates both parsers together.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "Derive the batch splitter's value-flag rule per kind from the dispatcher". In src/shared/question-single.ts export a helper beside dispatchQuestionTokens that returns the value-taking flags for a kind, built from the flags parseChooseCommand, parsePickCommand, and the ask prefill consume (choose: --option, --description, --default; pick: --max, --default, --option, --description; ask: --default; approve: none). In src/question-batch-command.ts make armsValueEscape call that helper and keep its segment-length guard, because a question text spelled as a flag must not arm the splitter; "starts the next segment after a question quoted as %s" pins that guard. Add a table test in src/question-batch-command.test.ts that, for each kind and each QUESTION_VALUE_FLAGS member, places --id right after the flag and checks the segment stays joined exactly when the dispatcher consumes that flag as a value. Behaviour that must not move: "keeps an escaped --id option label inside a batch segment", "keeps a --id description value inside a batch segment", "keeps a --id default label inside a batch segment", "keeps an escaped --id prefill inside an ask segment and starts the next segment", and the approve table "starts the next segment after an approve option labelled %s". Choose's --max is armed today but the dispatcher refuses it, so the helper drops it and the segment splits, yet the result stays a usage refusal either way.


* Report a batch draft save with the tab's pending batch view, so the change callback's pending argument keeps one meaning on every path (technical debt).

Existing Issue: The updateDraft method in src/questions.ts reports a draft save to the change callback with no pending view while the batch is still pending, so that argument means "cleared" on the finish path and "still pending" on the draft path. Severity: 3/10

Existing Risk: 3/10 - A future subscriber that treats an undefined pending as "answered" would dismiss a live batch panel.

Proposal Risk: 1/10 - Only one test expectation changes, and the draft early return in src/controller/create-managers.ts stays as it is.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "Pass the tab's current pending batch view to the change callback on draft saves in Questions.updateDraft". In src/questions.ts, updateDraft passes this.pendingFor(tab) as the second argument on the 'draft' notification instead of undefined, keeping the 'draft' reason; the ChangeCallback type already admits a batch view. In src/controller/create-managers.ts the callback keeps its early return for reason 'draft', so notifications, unread badges, and the dirty emit do not change. The test "projects a saved batch draft and reports it with the draft reason" in src/questions.test.ts changes its expectation from undefined to the batch view with the draft attached. "records no notification and no unread badge when a batch draft is updated on a background tab" in src/controller/create-managers.test.ts keeps covering the no-notification behaviour.


* Move the batch form's pure step logic into the pure batch module so the component keeps only state, focus, and markup (technical debt).

Existing Issue: web/src/shared/questions/BatchQuestionForm.tsx holds pure seeding (seedState's step clamp and per-question seed), the hasSelectedAnswer predicate, and the answers-record update inside advance, although web/src/shared/questions/batch-steps.ts is the designated pure module for seeding from a draft and the layering rule in ai/guidelines/react-code-organization.md keeps pure computation out of components. Severity: 3/10

Existing Risk: 3/10 - The seed clamp and draft bookkeeping are reachable only through full renders, so a change there can break resume or drop a saved answer without a unit test catching it.

Proposal Risk: 1/10 - Pure functions moved with their own unit tests leave the component's behaviour unchanged.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "Move the batch form's pure seeding, selection check, and draft answer update out of the component into batch-steps". In web/src/shared/questions/batch-steps.ts add exported pure functions such as seedFormState(batch), hasStepSelection(question, input), and withStepAnswer(answers, question, input), where withStepAnswer drops the question id when the step is invalid and sets it otherwise. In web/src/shared/questions/BatchQuestionForm.tsx replace seedState, hasSelectedAnswer, and the answers computation in advance with calls to them, leaving useState, the focus effect, the key handlers, and the JSX in the component. Add unit cases to web/src/shared/questions/batch-steps.test.ts for the step clamp, a seed from a saved step, and the drop-when-invalid rule. The existing BatchQuestionForm.test.tsx render cases (Back keeps answers, resume from draft, Tab wraps within the step, per-kind focus) must pass unchanged; the step to watch is the Back path that clears an invalid answer, which must keep dropping the key, since the server refuses invalid draft values.


* Re-point the malformed typed-batch transcript's anchor to the test that refuses an over-long header, a description-fidelity gap.

Existing Issue: The malformed-batch transcript in the Behavior examples section and the matching edge-case step in How to verify use a header longer than twelve characters, but the anchor named for them, the test "returns usage without registering a malformed batch" in src/question-batch-command.test.ts, runs a blank choose option instead, and the over-long-header input is covered only by the table test "returns the shared usage text for a malformed batch" in that file, which the description does not cite. Severity: 3/10

Existing Risk: 3/10 - A reviewer who follows the anchor cannot see that the transcript's exact input is refused, and may distrust the transcript.

Proposal Risk: 1/10 - Once the anchor names the table row, the transcript's input is pinned by a test that runs the same refusal.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "Re-point the malformed typed-batch anchor to the test row that refuses an over-long header". In the Behavior examples malformed-batch block and the How to verify malformed typed batch step, keep "returns usage without registering a malformed batch" as the anchor for the no-panel claim and add "returns the shared usage text for a malformed batch" in src/question-batch-command.test.ts as the anchor for the thirteen-character header input the transcript shows. Verify both test names at HEAD and confirm the table row for an over-long header. The proposal edits the description by the work task, not by this review.


* Anchor the choose-step panel transcript to the choose-step rendering test, a description-fidelity gap.

Existing Issue: The first-step transcript in the Behavior examples section and the How to verify happy-path step 1 expect radios, a Type your own answer row and a choose-step legend, but their anchors are the approve-step tests "presents one step at a time with its header and progress" and "disables Back on the first step and Next until the step is valid" in web/src/shared/questions/BatchQuestionForm.test.tsx, while the choose-step assertion "renders a choose step with descriptions and the typed-answer row" in web/src/shared/questions/BatchStepFields.test.tsx goes uncited. Severity: 3/10

Existing Risk: 3/10 - A reviewer checking the choose-step panel against the cited tests finds no proof of its radios or custom row and may treat the transcript as unverified.

Proposal Risk: 1/10 - Once the choose-step test is cited, every visible element of the transcript has a test that renders it.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "Anchor the choose-step panel transcript to the choose-step rendering test". In the Behavior examples first-step block and the How to verify happy-path step 1 Expect line, add "renders a choose step with descriptions and the typed-answer row" in web/src/shared/questions/BatchStepFields.test.tsx as the anchor for the radios and the Type your own answer row, and keep the approve-step tests only for the header, progress, and Back and Next gating. Verify the test name at HEAD. The proposal edits the description by the work task, not by this review.


* Anchor the in-memory batch draft sentence to the draft-projection and panel-remount tests, a description-fidelity gap.

Existing Issue: The Intro paragraph about src/questions.ts says a batch draft is held in memory, so a saved step survives a page reload but not a server restart, but the anchors for that sentence are the queue tests "queues a batch behind a single question and a single question behind a batch" and "resolves a batch with Question cancelled. from cancelTab and closeAll", which exercise neither the draft nor a restart. Severity: 3/10

Existing Risk: 3/10 - A maintainer relying on the description for the restart behaviour finds an anchor that does not prove it and may assume a test guards it.

Proposal Risk: 1/10 - The restart loss follows from the in-memory draft, which the cited draft and panel tests pin, and what remains is a documented limit.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "Anchor the in-memory batch draft sentence to the draft projection and panel remount tests". In the Intro paragraph about src/questions.ts, replace the two queue anchors with "projects a saved batch draft and reports it with the draft reason" in src/questions.test.ts and "seeds the saved step and answers when a remounted panel reads a batch snapshot" in web/src/shared/questions/QuestionPanel.test.tsx, and state that restart loss is a consequence of the draft living only in memory. Verify both names at HEAD. The proposal edits the description by the work task, not by this review.


* Amend the complete plan's MCP schema, missing-question refusal, test-invariant, and verification text to match the shipped behaviour, a plan-fidelity documentation gap.

Existing Issue: The complete plan at product/plans/complete/let-one-question-call-ask-several-questions-at-once.md says a single call missing a choose or pick question gets the empty-question text, says the MCP schema only makes fields optional with the kind enum unchanged, says the two existing command test files stay byte-for-byte unchanged, and says verification step 6 keeps every original tools test assertion, while the shipped code and spec return the choose and pick refusal texts, relax kind, question, and questions through a lenient helper with the kind enum under anyOf, and edit the command test files and the kind enum assertion. Severity: 3/10

Existing Risk: 3/10 - A reader who trusts the complete plan would expect refusal texts and a verification result the code does not produce, and could mistake the deliberate edits for drift.

Proposal Risk: 1/10 - Once the plan matches the shipped behaviour, only a documentation-level mismatch in a finished plan remains.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "Amend the complete plan's MCP schema, missing-question refusal, test-invariant, and verification text to match the shipped behaviour". Edit only product/plans/complete/let-one-question-call-ask-several-questions-at-once.md. In the bullet that makes the top-level kind and question optional, state that kind, question, and questions use the lenient helper in src/mcp/tools.ts and that the kind enum is advertised under anyOf. In that bullet and the single-call design bullet, replace the claim that a missing question returns question must not be empty. with the shipped split: ask and approve return it, while choose and pick return Invalid choice question. and Invalid pick question., as product/specs/mcp-server.md documents. In the shared-test bullet, drop the byte-for-byte claim for src/question-command.test.ts and src/commands/question.test.ts, which the Tests section extends. In verification step 6, state that every original assertion remains except the kind enum check in src/mcp/tools.test.ts, which now reads through the anyOf branch. The relaxed schema is a known decision and stays.


* Correct the verification grep in the alias amend plan so a correct run does not print a match, a plan-fidelity gap.

Existing Issue: The amend plan keeps the superseded test title "is the same string the command entry exposes" in the verify-malformed plan on purpose, yet its manual check greps for that phrase and expects no output, so a correct run prints a match, and the quoted test does not exist in src/shared/question-single.test.ts. Severity: 3/10

Existing Risk: 3/10 - A reviewer running the check would read the match as an incomplete amendment, and the stale pointer sends a reader to a test name that is not in the repository.

Proposal Risk: 1/10 - After the check is corrected, the only leftover is a historical pointer that the plan states on purpose.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "Correct the verification grep in the alias amend plan". In product/plans/complete/amend-question-command-alias-promises.md change the Verification paragraph's negative grep to search only "through named aliases", "public aliases", and "remain on the command entry", dropping "same string the command entry exposes", and add one sentence saying the quoted title in product/plans/complete/verify-malformed-batch-transcript-in-pr-description.md is a superseded pointer to a test that no longer exists. Change no src or web file.


* Cover the out-of-range saved draft step clamp with tests, a functionality gap in the batch form's seeding.

Existing Issue: The step clamp in seedState in web/src/shared/questions/BatchQuestionForm.tsx is untested, since no test in the slice seeds a draft step outside the question range, so a stale out-of-range step is never checked. Severity: 3/10

Existing Risk: 3/10 - An unclamped stale step would render nothing and leave the batch panel empty with no failing test.

Proposal Risk: 1/10 - The clamp would fail a test if either bound were dropped.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "Cover an out-of-range saved draft step with clamp tests". In web/src/shared/questions/BatchQuestionForm.test.tsx add a two-question batch whose draft step is 5 and assert it shows Question 2 of 2, and a case with draft step -1 that shows Question 1 of 2. Each must fail if the clamp in seedState is removed or if either Math bound is dropped.


* Correct the batch refusal scope in the MCP and agent-question specs so it matches the schema's typed fields, a description-fidelity gap in the spec contract.

Existing Issue: The batch refusal paragraphs in product/specs/mcp-server.md and product/specs/agent-questions.md say a batch that gives top-level options, defaultOption, defaultOptions, or max with any value returns exactly Invalid question batch. on both paths, but the advertised schema types those four fields, so an ill-typed one is refused earlier by the SDK with its input-validation text, as the reconcile plan's layer split records. Severity: 3/10

Existing Risk: 3/10 - A client that keys its error handling on the exact Invalid question batch. text will misread an input-validation refusal for a batch, although no panel opens either way.

Proposal Risk: 1/10 - Once the spec names which top-level fields reach the batch refusal on each path, the documented text will match what each call shape returns.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "Correct the batch refusal scope in the MCP and agent-question specs to match the MCP input schema". In product/specs/mcp-server.md, under "The `question` tool", the paragraph beginning "A batch is refused with exactly" needs its "whatever its value" scope and its "The MCP layer does not refuse these shapes itself" claim corrected. In product/specs/agent-questions.md, under "Commands", the paragraph beginning "The same tool accepts a `questions` list" needs the same correction. The corrected text should say kind, question, and questions reach the shared validator whatever their type, so a batch giving them gets Invalid question batch. on both paths, while options, defaultOption, defaultOptions, and max are typed in the advertised schema, so an ill-typed one is refused first by the MCP layer with its input-validation text. Verify by reading src/mcp/tools.ts (questionInputSchema), src/mcp/handler.ts (inputSchema passed to registerTool), and src/mcp/question-tool.ts (BATCH_REFUSED_TOP_LEVEL_FIELDS and readBatch).


* State in help/question.md that a batch call omits kind and question, a documented-contract gap an agent could copy wrongly.

Existing Issue: The batch paragraph in help/question.md, beginning "Supply questions instead of", says that on a batch call both top-level fields are optional, and never says that a batch call which also gives kind or question is refused with Invalid question batch. Severity: 3/10

Existing Risk: 3/10 - An agent that keeps kind alongside questions, a natural carry-over from single calls, gets a refusal it was not told to expect and must retry.

Proposal Risk: 1/10 - A sentence saying the batch call omits both fields, and what a call that includes either returns, leaves an agent nothing to guess.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "State in help/question.md that a batch call omits kind and question". In help/question.md the paragraph beginning "Supply questions instead of" should replace "on a batch call both top-level fields are optional" with a statement that a batch call omits kind and question and that a batch giving either one is refused with Invalid question batch. Verify by reading src/mcp/question-tool.ts (readBatch refuses any batch giving kind or question through BATCH_REFUSED_TOP_LEVEL_FIELDS) and src/mcp/tools.ts (the kind field's description says a batch omits it).


* Drop hand-counted native totals and repeated default grant lists from the help and spec pages, a technical-debt fix so the next native command does not leave them stale.

Existing Issue: The totals "twenty-eight of the twenty-nine" and "twenty-nine" are hand-written in help/tell.md, product/specs/roles.md, and product/specs/application-commands.md, and the default ask and tell grant lists are re-enumerated in help/ask.md, help/roles.md, help/tell.md, and product/specs/roles.md, with no test that checks any of them against the vocabulary in src/plugins/roles/shared.ts. Severity: 3/10

Existing Risk: 3/10 - The next native command added will leave some of these copies stale, and nothing in the test suite will catch it.

Proposal Risk: 1/10 - With no prose totals and one enumerated default-grant list, a new command changes one place, and a count check fails until the list is updated.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "Drop hand-counted native totals from the help and spec pages and check the default grant counts". In help/tell.md remove "twenty-eight of the twenty-nine" from the first Notes bullet. In product/specs/roles.md remove the "(twenty-eight of the twenty-nine)" and "twenty-nine entries" phrasing from the default-grants paragraph, and replace "all twenty-nine native commands" in the Add command paragraph with "every native command". In product/specs/application-commands.md drop "The native vocabulary has twenty-nine commands," from the paragraph about subagent, notify, and tab. Keep one enumerated default grant list in product/specs/roles.md, and have help/ask.md, help/roles.md, and help/tell.md describe only the behaviour a user needs, pointing to the roles tab for the full grants. Verify by reading src/plugins/roles/shared.ts (NATIVE_ACP_COMMANDS) and src/plugins/roles/default-roles.ts (the ask and tell lists).


* Name the kinds that focus their own control in one predicate instead of a hand-kept list in the tab-switch hook, a technical-debt fix.

Existing Issue: The condition in web/src/useFocusOnTabSwitch.ts compares the pending kind against choose, pick, and batch by hand, so each new question kind must be added to that list or the tab-switch hook calls focusCancel on it, and the list has no shared name. Severity: 2/10

Existing Risk: 3/10 - A future pending kind missing from the hand-written list would pull focus to Cancel on tab switch, which the per-kind focus rule forbids.

Proposal Risk: 1/10 - A named predicate is covered by the existing tab-switch cases for each kind.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "Name the kinds that focus their own control in one predicate instead of a hand-kept list in the tab-switch hook". Export a predicate such as formOwnsFocus(kind) from a module in web/src/shared/questions/ beside the question kinds, returning true for choose, pick, and batch, and use it in the pending-question branch of useFocusOnTabSwitch in web/src/useFocusOnTabSwitch.ts. The existing cases in web/src/useFocusOnTabSwitch.test.ts (the batch tab does not focus Cancel, choose and pick do not, approve and ask do) guard the predicate's result.


* Share the composition case table and step fixtures across the batch test files, a technical-debt fix to test duplication.

Existing Issue: The same isComposing and keyCode 229 case table is copied three times in web/src/shared/questions/BatchQuestionForm.test.tsx and once more in web/src/shared/questions/QuestionPanel.test.tsx; the diff adds makeStep helpers with three different signatures in BatchQuestionForm.test.tsx, BatchStepFields.test.tsx and batch-steps.test.ts; and web/src/useQuestionFocusReturn.test.tsx adds a tabWithPending helper that only aliases harnessTab. Severity: 2/10

Existing Risk: 2/10 - Drift between the copies means a future composition case or fixture change lands in one file and not the others.

Proposal Risk: 1/10 - One shared table and one fixture module would keep the copies in step.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "Share the composition case table and step fixtures across the batch test files". Move the composition case table into a small shared test helper under web/src/shared/questions/ and import it in BatchQuestionForm.test.tsx and QuestionPanel.test.tsx; move makeStep into one shared fixture module used by the three batch test files; and inline tabWithPending as harnessTab in web/src/useQuestionFocusReturn.test.tsx. Verify that test names and the test count are unchanged and that the moved tests still pass.


* Rename the QuestionPanel test whose name describes a repeated snapshot that it does not perform, a test-naming fix.

Existing Issue: The test "keeps current-step typing on a repeated snapshot but discards it on remount" in web/src/shared/questions/QuestionPanel.test.tsx rerenders with a snapshot whose draft step differs from the first render, so the name describes a repeat the body does not do. Severity: 2/10

Existing Risk: 2/10 - A reader may misread what the rerender covers and weaken the test later.

Proposal Risk: 1/10 - A name that matches the changed-draft rerender removes the mismatch.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "Rename the batch snapshot test whose name describes a repeat". Rename the test in web/src/shared/questions/QuestionPanel.test.tsx to say that a snapshot with a different draft step keeps the typed text while a remount discards it, leaving the body unchanged, and check the new name against the draft argument of the rerender.
