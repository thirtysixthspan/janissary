<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Clean up the temporary directories created by the declared-variation tests.

Existing Issue: The declared-variation tests create a fresh temporary directory for every loaded target through the shared helper, but that describe block registers no cleanup hook, unlike the two resolution and loading describe blocks in the same file that remove their tracked directories after each test. Severity: 2/10

Existing Risk: 2/10 - Every test run leaves its declared-variation fixture directories behind in the shared system temporary directory, slowly accumulating small stale trees on developer machines and CI runners.

Proposal Risk: 1/10 - The change copies the cleanup hook already used twice in the same file, and a mistake would show up as a failing or erroring test rather than silent misbehaviour.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2546 "clean up declared-variation test temporary directories". In agent-lint/src/rules/instruction-override/targets.test.ts, add an afterEach cleanup inside the declaresVariation describe block that splices the shared tempDirs list and removes each directory recursively with force, mirroring the cleanup hooks already present in the resolveTargetCandidates and target loading describe blocks in the same file, so directories created by the loadedFromText helper during those tests are removed after each test. No environment stubbing cleanup is needed there because those tests do not stub the environment. Keep every existing resolution, loading and declaration assertion unchanged, and verify by running the agent-lint targets test file.

