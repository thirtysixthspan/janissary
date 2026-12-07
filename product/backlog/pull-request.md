<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Share the caller-question wait between the local and far-side adapters instead of copying it.

Existing Issue: `askCaller` in src/remote/serve-delegation.ts is a near-verbatim copy of the local `askCaller` in src/harness/delegation/caller-question.ts with only the delivery step swapped, and the copy has already lost the local abort guard, so a fix applied to one no longer reaches the other. Severity: 3/10

Existing Risk: 3/10 - every future change to the question lifecycle has to be made twice, and the two paths drift further apart with each one.

Proposal Risk: 1/10 - extracting the shared core touches a tested local path, but both existing suites keep covering it.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "extract the shared caller-question wait used by the local and far-side adapters". Move the common part of `askCaller` (target lookup, `beginClarification`, the answer promise, the abort listener with its guard, `endClarification` on abort, and the finally cleanup) into src/harness/delegation/caller-question.ts as a helper taking the record, the request, the signal, and a deliver callback that writes the prompt and reports reachability. The local `askCaller` passes its managers-based delivery and the remote one in src/remote/serve-delegation.ts passes its process-table delivery, each formatting its own result. While moving it, drop the copied `unicorn/prefer-promise-with-resolvers` disable and its stale comment, since Promise.withResolvers is used elsewhere in the codebase without one. The caller-question, delivery, and serve-mcp suites cover both callers and must keep passing.


* Pin the lease-release error path of the far-side launch with a test.

Existing Issue: `RemoteRunLaunch.spawnChild` in src/remote/serve-delegation-launch.ts releases the run clone when the child spawn rejects, but no test exercises that path, so a regression that drops the release would leak a clone silently; the new tests cover only the normal exit, teardown, and cancelled-before-start paths. Severity: 2/10

Existing Risk: 2/10 - a future edit to the spawn error handling could strand a run clone until server shutdown with nothing failing.

Proposal Risk: 1/10 - the test pins existing behavior and changes no code.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "cover the far-side launch lease release when the child spawn fails". In the run-host lease suite in src/remote/serve-processes.test.ts, add a case where the child spawn rejects (make the mocked spawnPty throw for the delegated child) and assert `runClones.release` is called once for the run's label, no clone stays tracked, and the run settles failed. Keep the existing release-once, teardown, and never-started cases as they are.
