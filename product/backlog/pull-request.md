<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* The new runtime assertion check fails six sandbox browser spawning tests on any host without macOS Seatbelt, so the pull request's own CI tests job is red.

Severity: 9/10, Risk: 9/10

`vitest.config.ts` now sets `expect: { requireAssertions: true }` on the `server` project, which includes `src/sandbox/browser/spawn.test.ts`. Six tests in that file open with `if (!sandboxAvailable()) return;` before any `expect`: "gives a spawn with no browser the same band-denying profile as any other", "binds the Playwright params to real directories for every sandboxed spawn", "selects the browser profile and its own short param list", "wraps a browser spawn when no harness workspace is in play", "injects no credentials into a browser spawn", and "hands a confined browser no provider keys either". `sandboxAvailable` in `src/sandbox/confinement.ts` is true only on `darwin` with `/usr/bin/sandbox-exec` present, so on Linux each test returns without asserting and now fails with "expected any number of assertion, but got none". The `tests` job in `.github/workflows/ci.yml` runs on `ubuntu-latest`, and its run for this pull request failed on exactly these six tests and no others. The plan's requirement 16 says every existing test that fails once the option is enabled is given a real assertion so `npm run test` passes, and the description's first "How to verify" step expects `npm run test` to exit 0. The file is not changed by the pull request, and a run on macOS does not show the failure.

The pull request cannot merge with a green test job, and if it merges anyway every later pull request inherits a failing `tests` check that hides real regressions. Contributors on Linux also lose a passing local suite.


* The existing `lint:fix` script now rewrites the bare call assertions across the test suite into assertions that the mock was called with no arguments.

Severity: 5/10, Risk: 5/10

`eslint.test-lint.mjs` enables `vitest/prefer-called-with`, whose autofix turns `toHaveBeenCalled()` into `toHaveBeenCalledWith()`. The description and the "Test lint baseline" section of `product/specs/testing.md` both state that the fix also applies to violations recorded in the baseline. `eslint-suppressions.json` records violations of this rule in several hundred test files. `package.json` still defines `lint:fix` as `eslint . --fix`, and `lint-files --fix` in `scripts/lint-files.mjs` forwards the same flag for the files it is given, so neither command leaves the rule's fix out. Before this pull request both were safe to run on test files. The spec's only mitigation is to tell the reader to fill in the expected arguments afterward, which is not practical for a whole-tree run. `src/eslint-test-lint.test.ts` checks that the rule reports, and no test covers what the fix commands do to a baselined test file.

Anyone who runs the documented fix command for an unrelated formatting or import problem gets a large unwanted diff of changed assertions. Most of them fail because the mock was called with arguments, and the run also leaves baseline entries that make lint exit 2 until they are pruned. An assertion that still passes after the rewrite now claims something its author never meant.


* The pull request description's behavior examples and verification steps do not name the code or test assertion that proves them.

Severity: 2/10, Risk: 2/10

The three transcripts under "Behavior examples" and the nine Do/Expect steps under "How to verify" state expected output without naming the code path and line or the test assertion behind it. `ai/tasks/feature/update-pull-request.md` requires that anchor for every such statement. Most of them have one available: the sleep, randomness, network, snapshot, title, and re-export messages are pinned by cases in `src/eslint-test-lint.test.ts`, and the `requireAssertions` setting is pinned by `scripts/vitest-config.test.mjs`. The steps about exceeding, leaving over, and pruning baseline counts rest on ESLint's own suppression handling and on `eslint-suppressions.json`, and the description does not say that no repository test covers them. The step that names a line in `src/remote/serve.test.ts` names the line to edit, not the code that proves the result.

A reviewer cannot tell which claims are held by a test and which rest on a manual run, so a claim that stops being true is harder to notice. The first step's expectation that the suite passes is already false on Linux.
