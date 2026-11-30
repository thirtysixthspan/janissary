<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Share one step-input type between the batch component and the pure batch module.

Existing Issue: The commit adds BatchStepInput and a local ChooseInput to web/src/shared/questions/BatchStepFields.tsx while web/src/shared/questions/batch-steps.ts already defines the identical StepInput union, leaving two definitions of the same per-step input contract. Severity: 4/10

Existing Risk: 4/10 - The parent batch form must thread a value that satisfies both copies, so a field later added to one union drifts from the answer-assembly path and surfaces as a narrowing mismatch or a silently unhandled input shape at the component boundary.

Proposal Risk: 2/10 - A single exported domain type from the pure module becomes the one contract both the component and the answer helpers use, so a change reaches both paths together and the only remaining work is keeping the parent form on that type.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "share one step-input type between the batch component and the pure batch module". Export the existing StepInput union (and the ChooseInput member it needs) from web/src/shared/questions/batch-steps.ts, import it as a type in web/src/shared/questions/BatchStepFields.tsx, and use it for the input prop and onInputChange callback in place of the locally declared ChooseInput and BatchStepInput; if callers need the old name, re-export an alias from batch-steps.ts rather than redefining the union in the component. Keep web/src/shared/questions/BatchStepFields.tsx presentational and leave its rendered markup and callbacks unchanged, so web/src/shared/questions/BatchStepFields.test.tsx, web/src/shared/questions/batch-steps.test.ts and web/src/shared/questions/PickQuestionForm.test.tsx continue to pass untouched. Verify by reading both modules and confirming no second definition of the union remains. No later commit on the branch already makes this change.
