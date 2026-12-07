<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Pin the lease-release error path of the far-side launch with a test.

Existing Issue: `RemoteRunLaunch.spawnChild` in src/remote/serve-delegation-launch.ts releases the run clone when the child spawn rejects, but no test exercises that path, so a regression that drops the release would leak a clone silently; the new tests cover only the normal exit, teardown, and cancelled-before-start paths. Severity: 2/10

Existing Risk: 2/10 - a future edit to the spawn error handling could strand a run clone until server shutdown with nothing failing.

Proposal Risk: 1/10 - the test pins existing behavior and changes no code.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "cover the far-side launch lease release when the child spawn fails". In the run-host lease suite in src/remote/serve-processes.test.ts, add a case where the child spawn rejects (make the mocked spawnPty throw for the delegated child) and assert `runClones.release` is called once for the run's label, no clone stays tracked, and the run settles failed. Keep the existing release-once, teardown, and never-started cases as they are.
