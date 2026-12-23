<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* The pull request description's behavior examples and verification steps do not name the code or test assertion that proves them.

Severity: 2/10, Risk: 2/10

The three transcripts under "Behavior examples" and the nine Do/Expect steps under "How to verify" state expected output without naming the code path and line or the test assertion behind it. `ai/tasks/feature/update-pull-request.md` requires that anchor for every such statement. Most of them have one available: the sleep, randomness, network, snapshot, title, and re-export messages are pinned by cases in `src/eslint-test-lint.test.ts`, and the `requireAssertions` setting is pinned by `scripts/vitest-config.test.mjs`. The steps about exceeding, leaving over, and pruning baseline counts rest on ESLint's own suppression handling and on `eslint-suppressions.json`, and the description does not say that no repository test covers them. The step that names a line in `src/remote/serve.test.ts` names the line to edit, not the code that proves the result.

A reviewer cannot tell which claims are held by a test and which rest on a manual run, so a claim that stops being true is harder to notice. The first step's expectation that the suite passes is already false on Linux.
