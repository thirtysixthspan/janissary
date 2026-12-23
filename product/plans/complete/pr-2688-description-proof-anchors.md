# Name the proof behind each example and step in the #2688 description

**Complexity: 2/10** — 0 added production lines, 0 production files, 5 requirements, 5 scenarios (p=3.502)

## Goal

Resolve the recorded review finding on pull request 2688: "The pull request description's behavior examples and verification steps do not name the code or test assertion that proves them." After the correction, a reviewer can tell which claims a test holds and which rest on ESLint's or Vitest's own behavior and a manual run.

## Requirements

1. Each transcript under "Behavior examples" names the test case or code line that proves it ("state expected output without naming the code path and line or the test assertion behind it").
2. Each of the nine steps under "How to verify" names its proof in the same way.
3. The steps about exceeding, leaving over, and pruning baseline counts say that no repository test covers them ("the description does not say that no repository test covers them").
4. The steps that edit `src/remote/serve.test.ts` name the code that proves the result apart from the line to edit ("names the line to edit, not the code that proves the result").
5. The setup says the steps are written for macOS and that the Seatbelt tests are skipped on Linux ("already false on Linux").

## Design decisions

- Change the description only. The code, tests, and lint configuration already behave as described.
- Cite tests by file and title, because a title survives edits above it. Cite code by path and line.
- Say where a test pins only part of a claim. For example, the title case counts reports and doesn't check the message text.
- Keep the baseline steps rather than deleting them. ESLint's own code is their anchor, and the text says so with the installed ESLint version.
- Complete the quoted "suppressions left" message, which dropped its last sentence.

## Preserved behavior

1. The test-lint rules report the quoted messages. Regression to prevent: a message is reworded to suit the description. Pinned by `src/eslint-test-lint.test.ts` "rejects %s as a sleep".
2. Server and client tests must run an assertion. Regression to prevent: the setting is dropped from a project. Pinned by `scripts/vitest-config.test.mjs` "requires every %s test to run an assertion".

## Assumptions

1. ESLint reports every violation of a rule once a file exceeds its count: `node_modules/eslint/lib/services/suppressions-service.js:173` `if (violationsCount <= suppressionsCount)`.
2. ESLint exits 2 on leftover counts: `node_modules/eslint/lib/cli.js:507` `return 2;`.
3. Pruning lowers a count to the violations that remain: `node_modules/eslint/lib/services/suppressions-service.js:107` `suppressions[file][rule].count -= violationsCount;`.
4. The Seatbelt tests are skipped off macOS: `src/sandbox/confinement.ts:7` `process.platform === 'darwin'`.

## Existing functionality

1. The rule cases to cite: `src/eslint-test-lint.test.ts:40` `describe('test lint', () => {`.
2. The runtime setting's test: `scripts/vitest-config.test.mjs:5` `requires every %s test to run an assertion`.
3. The description is applied from a file after the push: `ai/tasks/feature/work-pull-request-issue.md:145` `gh pr edit <reference> --body-file ./temp/pr-body.md`.

## Implementation steps

1. Run the cited tests, and lint probe files holding the documented examples, to confirm that each anchor proves its claim. Remove the probes. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Remove the resolved entry from `product/backlog/pull-request.md`, promote this plan, then commit and push. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Add the proofs to the description and apply it with `gh pr edit --body-file`, leaving every other paragraph unchanged. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

No tests are added, because no code changes. The cited tests must pass as they are.

## Out of scope

- Adding repository tests for ESLint's suppression handling.
- The What and Screenshots sections and the title.
- `product/specs/testing.md`, which already describes this behavior.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read the live description and open each citation. The correction is incomplete if a transcript or step has no proof, a cited title or line doesn't exist, or a baseline step implies that a repository test covers it.
