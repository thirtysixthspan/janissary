<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Correct the pick verification step that tells the reader to leave Conclusion unchecked while expecting it in the answer

Existing Issue: Description step D2 says to check Body, uncheck Intro and leave Conclusion unchecked but expects the output ["Body","Conclusion"], which cannot follow from those actions. Severity: 4/10

Existing Risk: 4/10 - A reader following the published step checks one label fewer than the expected output implies and sees an answer that does not match the step, making a correct feature look broken.

Proposal Risk: 1/10 - The correction changes only two words of a verification sentence, and the answer serialization is already pinned by the pick selection tests.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2273 "Correct pick verification step 2 to check Conclusion". The wrong step is D2 in the description's How to verify, verbatim: "Check Body, uncheck Intro, leave Conclusion unchecked, and press Submit", run after "question pick \"Which sections?\" --max 2 --default Intro Intro Body --description \"Main text\" Conclusion", which starts with Intro checked. Following it leaves only Body checked, so pickAnswer in web/src/shared/questions/pick-selection.ts returns ["Body"] and cannot produce the step's expected ["Body","Conclusion"]. The true value is anchored in product/plans/complete/add-a-multi-select-checkbox-question-to-the-question-tool.md Verification, "Check Body and Conclusion. Submit should be disabled. Uncheck Intro and submit. The command output should be exactly [\"Body\",\"Conclusion\"]", and in the description's Behavior examples, "check Body and Conclusion ... uncheck Intro and press Submit -> [\"Body\",\"Conclusion\"]". The failure is a wrong testing step, not app code: the panel state observed before submit had Body and Conclusion checked and Intro unchecked, matching the plan. Fix: edit only that step in the description's How to verify to read "Check Body, check Conclusion, uncheck Intro, and press Submit", leaving its anchors, expected result and every other paragraph byte-for-byte. A regression check is a reader following the corrected step and seeing ["Body","Conclusion"] returned to the waiting caller.
