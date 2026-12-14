<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Cover the self-exclusion branch in target-resolution tests with a caller fixture that exists on disk.

Existing Issue: The self-exclusion test resolves a bare candidate naming the caller without ever writing that caller file into its temporary configuration directory, so the candidate is dropped as unresolved and the equality guard that excludes a target resolving to the caller itself is never exercised. Severity: 3/10

Existing Risk: 3/10 - A later edit that drops or breaks the self-exclusion guard passes the suite undetected, and a file that references itself could then be treated as its own override target.

Proposal Risk: 1/10 - The change is a test-fixture arrangement in the same style as neighbouring cases, and a wrong fixture path would fail the test loudly instead of passing silently.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2546 "cover the target-resolution self-exclusion branch". In agent-lint/src/rules/instruction-override/targets.test.ts, in the resolveTargetCandidates test asserting that a candidate resolving to the caller itself is excluded and unresolved targets are skipped, write the caller file into the temporary configuration directory at the caller's relative path with the existing writeText helper before resolving the bare caller candidate, leaving the missing-target and scratch-file assertions unchanged. The bare candidate then resolves as found to the caller's own absolute path and only the equality guard in resolveTargetCandidates can drop it, so removing that guard would turn the expectation red. Keep the neighbouring resolution, case-sensitivity, deduplication, leading-slash and environment-root cases in the same file passing unchanged, and verify by running the agent-lint targets test file.


* Clean up the temporary directories created by the declared-variation tests.

Existing Issue: The declared-variation tests create a fresh temporary directory for every loaded target through the shared helper, but that describe block registers no cleanup hook, unlike the two resolution and loading describe blocks in the same file that remove their tracked directories after each test. Severity: 2/10

Existing Risk: 2/10 - Every test run leaves its declared-variation fixture directories behind in the shared system temporary directory, slowly accumulating small stale trees on developer machines and CI runners.

Proposal Risk: 1/10 - The change copies the cleanup hook already used twice in the same file, and a mistake would show up as a failing or erroring test rather than silent misbehaviour.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2546 "clean up declared-variation test temporary directories". In agent-lint/src/rules/instruction-override/targets.test.ts, add an afterEach cleanup inside the declaresVariation describe block that splices the shared tempDirs list and removes each directory recursively with force, mirroring the cleanup hooks already present in the resolveTargetCandidates and target loading describe blocks in the same file, so directories created by the loadedFromText helper during those tests are removed after each test. No environment stubbing cleanup is needed there because those tests do not stub the environment. Keep every existing resolution, loading and declaration assertion unchanged, and verify by running the agent-lint targets test file.

