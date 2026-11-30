<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Deliver the plan's batch step layout, with each step's question text above its controls rather than beneath them.

Existing Issue: In every batch step the question text is rendered after the step's fieldset, so it sits below the radio rows, checkboxes, or answer field it asks about, although the plan's UI design calls for the header, then the question text, then the controls. Severity: 4/10

Existing Risk: 4/10 - A human reads the options before the question they belong to and can pick an answer for the wrong question, and on a long pick list the question text is pushed furthest from view just when it is most needed.

Proposal Risk: 1/10 - The question text sits above its controls with the header still leading, so the question is read before any option is chosen.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "render each batch step's question text above its controls". In web/src/shared/questions/BatchStepFields.tsx the body currently returns the controls first and the question text second; change it so the header and progress legend lead, the question text follows, and the controls come last, keeping the legend as the first child of the step's fieldset so the fieldset still carries its header. Give ChoiceFieldset and PickFieldset in web/src/shared/questions/ an optional leading slot rendered between the legend and the first option, which BatchStepFields fills with the question text for the choose and pick steps, and render the ask step's question text in the same position; ChoiceQuestionForm and PickQuestionForm keep their question text outside the fieldset and pass no slot, so they render unchanged. Update the test named shows the step header and progress in a visible legend followed by the question in web/src/shared/questions/BatchStepFields.test.tsx to also assert that the question text precedes the first radio, checkbox, or answer field, and leave every other assertion in that file and in web/src/shared/questions/BatchQuestionForm.test.tsx unchanged. Run $janissary/scripts/run.mjs check-diff, and confirm by reading that the pick step's Select all and Clear all buttons still follow the checkboxes.


* Handle a choose or pick step that arrives with a selection not yet valid by keeping keyboard focus on a usable control.

Existing Issue: When Next or Back shows a choose or pick step whose selection is not valid, such as a selected custom alternative with its text cleared or more checkboxes than the cap, the focus rule in the batch form targets the footer's Next or Submit button, which is disabled, so focus is not moved to any control the human can use. Severity: 3/10

Existing Risk: 3/10 - The human's keyboard position is lost on arrival, so a keyboard or screen-reader user must Tab through the step to find a control again.

Proposal Risk: 1/10 - Focus always lands on a control that works, so arrival on an invalid step is recoverable at once.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "fall back to the step's first control when Next is disabled on arrival". In web/src/shared/questions/BatchQuestionForm.tsx the focus effect that runs on each step change chooses the Next or Submit button whenever the step has any selection; change it to choose that button only when it is enabled, using the submit-enabled value the form already computes for the step, and otherwise focus the step's first radio or checkbox with the selector the effect already uses for those kinds. Leave the ask and approve branches unchanged. Add a case to the keyboard and focus describe block in web/src/shared/questions/BatchQuestionForm.test.tsx: a two-step batch whose first step is an ask and whose second step is a choose with choices One and Two; press Next, select the custom alternative without typing, press Back, press Next again, and expect the first radio to have focus. Run $janissary/scripts/run.mjs check-diff.


* Bring the roles, application-commands, and human-answer specs up to the twenty-nine native commands and the question batch form the implementation delivers.

Existing Issue: product/specs/roles.md still gives the pre-batch totals, twenty-seven of twenty-eight for tell, twenty-eight native entries, and twenty-eight commands in the picker sentence, and its ask grant list omits question batch and counts twenty; product/specs/application-commands.md still says the native vocabulary has twenty-eight commands and leaves question batch out of the forms that get their own help row; and product/specs/harness.md names only four question commands as the human-answer channel. Severity: 3/10

Existing Risk: 3/10 - A reader who checks a role's grants or the native vocabulary against these specs concludes that ask cannot run question batch, or counts the vocabulary wrongly and stops trusting the inventory tests.

Proposal Risk: 1/10 - The specs then state the same totals and grants that the pinned inventory tests assert.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "update the native-command totals and question-form lists in three specs". In product/specs/roles.md, add question batch to the list of ask grants in the sentence that begins with the ask role, change the ask count phrase from those twenty to those twenty-one, change the tell sentence to twenty-eight of the twenty-nine native commands, change the published vocabulary sentence from twenty-eight entries to twenty-nine, and change the picker sentence from all twenty-eight native commands to twenty-nine. In product/specs/application-commands.md, change the sentence that says the native vocabulary has twenty-eight commands to twenty-nine, and add question batch to the list of question forms in the help sentence that gives one row per form. In product/specs/harness.md, add question batch to the list of question commands that open the human-answer panel. Check the new totals against NATIVE_ACP_COMMANDS in src/plugins/roles/shared.ts and the ask and tell grants in src/plugins/roles/default-roles.ts, which the roles-file and RolesTab tests already pin, and change no other sentence.


* Correct the description's and the specs' claim that a batch pick value is always a JSON array, when a typed alternative is a plain string.

Existing Issue: The agent-questions spec, the help page for question, and the pull request description each state that a pick value inside a batch answer is always a JSON array, although a pick answered with a typed alternative is a plain string inside that same object. Severity: 3/10

Existing Risk: 3/10 - An agent that trusts the documented shape and reads every pick value as a list fails on any batch whose pick step was answered with typed text.

Proposal Risk: 1/10 - The documented shape then matches the formatter, which keeps a checked-label pick as an array and a typed alternative as a string.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "state that a batch pick value is a JSON array of labels or a plain string". In product/specs/agent-questions.md, in the paragraph on the submitted batch answer, replace the sentence that says a pick value stays a JSON array with one saying that a pick value is a JSON array of checked labels, or the plain trimmed text when a typed alternative is used, and that every other kind is a string. In help/question.md, make the matching change to the sentence that says pick values are arrays and every other kind is a string. In the pull request body, change only the How to verify step 3 expectation that names a pick value as a JSON array so it names the same two shapes. No code changes: the formatter in src/shared/question-choice.ts already produces both shapes.


* Correct the pull request description's code anchors, which point at the wrong lines after later repairs.

Existing Issue: Several code anchors in the description cite line numbers that no longer land on the code they name, including the typed-command parser, the render site of the batch form, the draft-sending advance function, the tabbable Tab wrap, the custom-answer focus handoff, the focus rule after Next, and the Submit call in How to verify step 2, so the claims those anchors support cannot be checked from the anchors as written. Severity: 2/10

Existing Risk: 3/10 - A reviewer who follows an anchor lands on unrelated code, may conclude the claim is unsupported, and either rejects a correct behavior or approves an unverified one.

Proposal Risk: 1/10 - Each anchor then names the code it proves, and the named identifiers stay findable after later line shifts.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "re-point the description's stale code anchors at the code they name". Read the pull request body and, for each anchor that cites a line, search for the identifier the sentence names: parseQuestionBatchCommand in the batch command module, the BatchQuestionForm element inside the question panel module, the advance function, the tabbable call, the onCustomLabelClick prop, the focus effect keyed on the step key, and the assembleBatchAnswer call in the submit function of the batch form. Replace each stale number with the line that holds that identifier, leave the anchor's wording and every other sentence unchanged, and write the edited body to a file under ./temp for gh pr edit 2279 --body-file.


* Remove the technical debt of the command module's re-export aliases and the lint suppressions that keep them alive.

Existing Issue: The question command module re-exports QUESTION_USAGE, dispatchQuestionTokens, and ParsedSingleQuestion from the new question-single module by constant assignment, with two eslint-disable comments that silence the rule against re-exports, so the importers never move to the defining module that the imports guideline requires in the same change. Severity: 3/10

Existing Risk: 3/10 - The command module becomes a second public path for the same symbols, the guideline's enforced rule is defeated by suppression, and later callers keep copying the shortcut.

Proposal Risk: 1/10 - One defining module serves every importer and the rule stays enforced without a suppression.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "import the question-single symbols from their defining module and delete the command module's aliases". Repoint the importers of QUESTION_USAGE that reach it through the command module: src/question-command.test.ts, src/question-batch-command.test.ts, web/src/shared/transcript/markdown.test.ts (which imports it through the shared alias of the command module), and src/shared/question-single.test.ts (which imports the command entry as entryUsage). In the command module, import QUESTION_USAGE and dispatchQuestionTokens from the question-single module, delete the two aliased exports, their eslint-disable comments, and the ParsedSingleQuestion alias, and use the imported names. Replace the parity test named is the same string the command entry exposes in the question-single test with a check that the usage text it asserts is the neutral module's own, or delete it, since a single definition makes parity trivially true. Run $janissary/scripts/run.mjs check-diff.


* Remove the technical debt of a duplicated optional-field mapping that the batch serializer adds to the MCP question tool.

Existing Issue: The MCP question tool builds a single question's wire arguments in questionArguments and, through the new batchArguments, repeats the same optional-field mapping for each batch item, so a field added to one serializer can be missed in the other. Severity: 2/10

Existing Risk: 3/10 - A field added to single questions but not to batch items is silently dropped when a call is relayed to a remote host, and nothing else in the relay path would flag it.

Proposal Risk: 1/10 - One mapping serves both shapes, so a new field is carried for single questions and batch items together.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "share the optional-field mapping used by the single and batch argument serializers". In the MCP question tool module, extract one helper that takes the kind-specific fields of a question, namely options or choices, defaultOption, defaultOptions, and max, and returns the optional entries; call it from questionArguments for the single shape and from batchArguments for each item, which keeps id, header, kind, and question on the item. Keep the output of every single call and every batch call byte-for-byte the same, and confirm the round-trip assertion in the question tool test that validates questionArguments output and the relay test in the serve-mcp test still pass unchanged.


* Close the security exposure of adding tabbable as a production dependency by hand-writing the batch form's Tab wrap.

Existing Issue: The pull request moves tabbable from a development-only transitive entry to a direct runtime dependency at 6.5.0, so it ships in the browser bundle, and the batch form uses it for one Tab wrap that the single question forms implement by hand. Severity: 3/10

Existing Risk: 3/10 - Every runtime dependency is code that runs in the page beside the session's connection token, and a later release or a compromised maintainer account reaches the browser without a fresh review of this decision.

Proposal Risk: 1/10 - Without the dependency the browser ships no new code, and the Tab wrap is a small handler of the kind the other question forms already carry.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "replace the batch form's tabbable Tab wrap with a hand-written wrap and drop the dependency". In web/src/shared/questions/BatchQuestionForm.tsx, remove the tabbable import and replace its call in the form keydown handler with a hand-written query of the form's enabled, focusable controls, keeping the first and last stops and the Shift+Tab behavior the handler already has. Remove tabbable from the dependencies in package.json and from the root dependency list in package-lock.json, and restore the lockfile entry to development-only as it is on master. Confirm by reading that the Tab tests named wraps Tab and Shift+Tab through the step and the enabled footer controls and wraps through Back once it is enabled on a later step in web/src/shared/questions/BatchQuestionForm.test.tsx still pass without edits, then run $janissary/scripts/run.mjs check-diff.
