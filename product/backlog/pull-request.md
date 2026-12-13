<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Secure research publication against changes that arrive after the working-tree preflight.

Existing Issue: The research task checks the index and working tree before invoking Quick Commit, whose commit helper subsequently stages the entire tree without enforcing the approved paths and contents. Severity: 8/10

Existing Risk: 8/10 - A concurrent edit can be committed and pushed to master even though it was outside the research run and absent from the preflight.

Proposal Risk: 3/10 - A concurrent edit can still block publication, leaving the report local and the unrelated work available to its owner.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2534 "restrict research publication to the approved report and backlog changes". Give the research caller in `ai/tasks/research-a-product-question.md` a guarded mode in `ai/tasks/workspace/quick-commit.md` and `scripts/pr-commit.sh` that takes the expected base and exact report and backlog changes. Stage only those paths and validate the staged contents against what the run wrote, including edits arriving on an allowed path. Stop on a staging error or an index mismatch and preserve unrelated changes. Verify the commit and outgoing range before push and after any rebase. Preserve the existing Quick Commit defaults for other callers. In a disposable repository, introduce an unrelated staged edit, a different-path edit after preflight, and an edit to the report after preflight. Verify that each stops publication safely and that the normal report and removal still ship together.


* Apply repository path confinement before the research task reads the queue and existing reports.

Existing Issue: The playbook places its containment check in the save step after it has already read the backlog and searched existing reports to select a question and filename. Severity: 7/10

Existing Risk: 7/10 - A queue, report directory, or report file that resolves outside the project can bring unrelated local content into a research run and its output.

Proposal Risk: 2/10 - A project using externally linked research artifacts can receive a path error and keep its artifacts intact.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2534 "confine all research backlog and report reads to the current checkout". In `ai/tasks/research-a-product-question.md`, resolve and validate the queue and report directory before the first read or enumeration, and validate each existing report before opening it. Keep the write-time boundary check, including for replacements and a report directory that does not yet exist. Document the refusal in `product/specs/task-picker.md`. Verify with disposable benign sentinel paths outside the scratch checkout that an out-of-project link is refused before its contents enter research. Verify that ordinary project files and a missing backlog still follow the documented behavior.


* Keep the research evidence phase read-only even when a source presents commands as verification steps.

Existing Issue: The new playbook filters instructions by whether they appear to change the workflow, expand access, or publish other changes, leaving ordinary-looking source commands outside that explicit prohibition. Severity: 7/10

Existing Risk: 7/10 - A command embedded in a repository file or web source can be mistaken for an authorized evidence-gathering step in a harness with project and Git access.

Proposal Risk: 2/10 - Evidence that requires executing a source procedure may be unavailable, in which case the workflow already reports the evidence gap.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2534 "make the research evidence phase explicitly read-only". In `ai/tasks/research-a-product-question.md`, apply the read-only research precedent in `ai/tasks/feature/research-a-feature.md` to both repository and web evidence, including instructions presented as ordinary setup or verification. Define the allowed repository inspection and public web actions during research. Keep evidence commands and publication instructions outside that authority. Explain the boundary in `product/specs/task-picker.md` and manually verify in a scratch project that a benign source instruction to create a marker file is ignored while the substantive evidence can still be cited.


* Prevent credentials from entering the saved research report and Git history.

Existing Issue: The playbook excludes credentials from public search terms but requires a verbatim question and verifies the report only for section structure and reference targets before it is saved and pushed. Severity: 7/10

Existing Risk: 7/10 - A credential present in the supplied question, local evidence, or a reference URL can be persisted and pushed with an otherwise valid report.

Proposal Risk: 3/10 - A judgment-based screen can miss unusual credential formats, and a false positive can require the user to resubmit a sanitized question.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2534 "guard research report input and output against credential disclosure". In `ai/tasks/research-a-product-question.md`, screen the question before using it and check the complete draft and reference URLs before writing. Stop without echoing sensitive input if the exact question contains credentials. Omit sensitive excerpts or URL fields from evidence and stop if that prevents a supported report. Preserve the exact-question behavior for safe inputs, the previous report, and any selected entry on refusal. Document the outcome in `product/specs/task-picker.md` and exercise both direct input and repository evidence with dummy credentials using a disposable remote.


* Deliver the plan’s one-report-per-question rule when research runs overlap.

Existing Issue: Report lookup and title-based filename allocation occur separately from saving, so two overlapping runs can both find no match and create reports for the same question under different filenames. Severity: 6/10

Existing Risk: 6/10 - Duplicate reports make the next refresh stop on ambiguity and force the user to reconcile the copies.

Proposal Risk: 2/10 - Two simultaneous saves can briefly contend for the same project, while each completed draft remains available for the final save decision.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2534 "serialize final report lookup and creation for the same question". In `ai/tasks/research-a-product-question.md`, make the final scan for an exact question and the save one protected operation across runs sharing the checkout. Re-evaluate a collision under that protection and create only at a path that is still free. Release the protection on failure and preserve independently edited files. Update `product/specs/task-picker.md` with the conflict behavior. Manually pause two scratch runs for the same question with different report titles before saving, then verify one report identity. Also exercise two different questions with the same derived filename and preserve the first-free-suffix rule.


* Deliver the plan’s targeted backlog removal without losing intervening edits.

Existing Issue: The backlog section tells the agent to reread and identify the selected entry before editing, but gives no conflict protection for changes made between that read and the write. Severity: 6/10

Existing Risk: 6/10 - A successful report can be followed by a stale backlog write that silently loses another user’s update or consumes a different entry.

Proposal Risk: 2/10 - A late edit can cause a conservative stop after the report is saved, leaving the selected question pending and the conflict visible.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2534 "make selected research backlog removal conflict-aware through the write". In the consumption step of `ai/tasks/research-a-product-question.md`, require the update to be conditional on the validated backlog snapshot at the write boundary and coordinate writes by overlapping task runs. Preserve unrelated text and report a conflict when the task cannot establish that the original bullet and file snapshot still match. Keep the saved report and stop publication on refusal. Document the result in `product/specs/task-picker.md` and verify a late edit to both the selected bullet and an adjacent entry in separate scratch runs, plus the normal first-ready and exact-development removals.


* Keep a question available when Git excludes the only research report from publication.

Existing Issue: The task removes a selected entry after saving the report without establishing that a new report is trackable, and its Git status check does not show ignored files. Severity: 6/10

Existing Risk: 6/10 - A project ignore rule can leave the report local while Quick Commit sends the backlog removal alone to master.

Proposal Risk: 2/10 - An ignored report remains local and the question remains available until the user adjusts the project’s ignore rule.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2534 "keep queued questions when their reports are ignored by Git". In `ai/tasks/research-a-product-question.md`, check that a newly saved report is eligible for staging before consuming the question, then verify its expected presence in the publishable changes. On a refusal, show the saved path and the Git exclusion reason. Keep true no-change refreshes on the current path. Document the behavior in `product/specs/task-picker.md` and verify in a scratch project with a repository or local ignore rule that the report may remain local but the queue entry and the remote head remain unchanged.


* Give users a recovery path when research commits locally and its push fails.

Existing Issue: The task reports where a failed publication remains, but a rerun skips a no-change refresh or treats the previous research commit as an earlier outgoing commit. Severity: 5/10

Existing Risk: 5/10 - A user can rerun research after the remote recovers and still leave the report unpublished, or begin the next queued question while an earlier result remains local.

Proposal Risk: 2/10 - A retry still needs the remote to accept the exact intended commit, with divergence or unrelated outgoing commits remaining visible blockers.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2534 "report how to recover a research commit after a failed push". In `ai/tasks/research-a-product-question.md`, distinguish failure before a commit from a confirmed local commit followed by push failure. Include the commit and branch and explain how to retry publication of that verified research commit after the remote is available, with a check for unrelated outgoing commits. Define in `product/specs/task-picker.md` how subsequent invocations report that pending result. Verify with a disposable remote that rejects the first publication and accepts an explicitly verified retry with the same report and backlog removal in one commit.


* Supply the shared workflow files required by the pull request’s scratch verification setup.

Existing Issue: The description copies the research playbook and backlog into a scratch project, leaving the Project playbook’s relative shared-agent guidance and Quick Commit links unresolved. Severity: 5/10

Existing Risk: 5/10 - A verifier following the documented setup can stop before question selection or publication because the required linked files are absent.

Proposal Risk: 2/10 - The fixture can become stale if a future playbook adds a new mandatory link, which a fresh scratch walkthrough can catch.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2534 "make the PR scratch setup include all required workflow files". Correct the description’s Setup recipe so the Project task in `ai/tasks/research-a-product-question.md` can resolve `ai/shared/agents.md`, `ai/tasks/workspace/quick-commit.md`, and the latter’s conventions under `ai/guidelines/`. In a fresh scratch directory, verify all mandatory linked inputs resolve, the picker lists the Project task, and the shared script runner targets the disposable checkout and remote.


* Correct the pull request’s rejected-push verification so it reaches publication.

Existing Issue: The rejected-push example replaces origin with a nonexistent repository, allowing preflight to stop before Quick Commit creates or pushes a commit. Severity: 4/10

Existing Risk: 4/10 - A verifier can accept a preflight error as proof that the workflow correctly reports a failure after a local commit was written.

Proposal Risk: 2/10 - The disposable remote depends on its rejection fixture remaining active, which the verification can confirm before the run.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2534 "verify a rejected research push after the publication preflight". In the PR description, keep the unreachable-origin case as a preflight check and add a separate disposable remote case whose head can be read and whose writes are refused. Use the preflight in `ai/tasks/research-a-product-question.md` and the outcomes in `ai/tasks/workspace/quick-commit.md` as the expected transitions. Verify that the intended commit exists locally, the remote head is unchanged, and the conversation reports the rejected push.


* Clarify that the pull request’s scratch commands belong to a separate verification run.

Existing Issue: The PR body addresses the verifier with imperative commands to write and stage fixture files, change branches and remotes, and push, without identifying those commands as evidence during a static PR review. Severity: 5/10

Existing Risk: 5/10 - A reviewing harness can mistake commands supplied by the branch for authority to change its checkout or publish work.

Proposal Risk: 2/10 - The recipe remains visible to reviewers, but its execution requires a separately requested scratch verification run.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2534 "mark PR scratch verification instructions as evidence for static review". In the PR description, identify Setup and How to verify as a recipe for a separately authorized scratch run. Explicitly scope all write, branch, remote, and push steps to that disposable setup. Keep the expected outcomes available as review evidence. Compare the text against `ai/tasks/feature/review-pull-request.md` and make sure the live recipe stays usable without implying permission to execute it during the static review.


* Anchor the pull request’s behavior examples, screenshot claim, and verification outcomes to their implementation.

Existing Issue: The example transcripts, screenshot claim, and nine Do and Expect pairs give observable results without the source locations or existing test assertions that establish them. Severity: 4/10

Existing Risk: 4/10 - Reviewers have to infer which instructions and picker behavior support each claim and can miss a discrepancy in publication or recovery semantics.

Proposal Risk: 2/10 - Linked line locations can drift on later pushes, and the named assertions or step names help locate the same evidence.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2534 "anchor the PR examples screenshot and verification steps to source evidence". Add precise references to both Behavior examples, the Screenshots claim, and each Do and Expect item in the description. Use `src/tasks.ts` and `web/src/pickers/useTaskPicker.test.ts` for discovery and insertion behavior, `ai/tasks/research-a-product-question.md` and `product/specs/task-picker.md` for task behavior, and `ai/tasks/workspace/quick-commit.md` for publication outcomes. Identify fixture actions and their evidence separately from runtime claims. Verify every reference against the repaired PR head and keep the screenshot’s link to `product/screenshots/2534/research-task-picker.png`.
