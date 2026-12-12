# Correct the pull request description's mislabeled CLI transcripts in #2529

**Complexity: 2/10** — 0 added production lines, 0 production files, 5 requirements, 5 scenarios (p=3.502)

## Goal

Make the pull request description's before-and-after examples demonstrate exactly the config modes they claim, so a reviewer can trust the central distinction of the change — implicit working-directory config versus built-in defaults when no config is present — from the transcripts themselves rather than from tests alone.

## Requirements

1. The before transcript uses only commands the old CLI accepted: a bare invocation in a directory without `agent-lint.config.json` fails with the config-read error and exit 2, and any retained positional example matches the old rejection exactly.
2. The after transcript that claims no config present actually runs in a directory containing no config, and its output lines and exit code match a live run there under built-in default severities.
3. The transcript run from the repository root is labeled as exercising the implicit root config, and the claim that a scratch config was the only route to linting one file is removed.
4. The verification step about repeated flags is titled for what its command actually repeats, so a reader following it sees the accumulation and deduplication behavior its Expect line promises.
5. The standalone README lead-in in `agent-lint/README.md` cannot be read as “no config is used” when a config sits in the current directory; CLI behavior, severities, and existing test expectations do not change.

## Design decisions

- Correct the description only, and only in the paragraphs the backlog entry names: the Behavior examples transcripts, the one verification-step title, and the README lead-in sentence. Every other paragraph of the description stays byte-for-byte as authored.
- Regenerate transcript outputs from live runs in the states each transcript describes, rather than editing the shown output by hand, so lines, severities, and exit codes are the ones the current code produces.
- Fix the repeated-flags step by retitling it to the repeated `--rule` behavior its command already verifies (the repeated `--file` case is already covered by the first verification step), avoiding a command change whose only purpose would be cosmetic symmetry.
- Apply the description correction through `gh pr edit --body-file` only after the branch push, per the work task's publish order, so the live description never claims work that is not yet on the branch.

## Preserved behavior

1. CLI behavior and severities are unchanged by this fix; in particular a `--file` run still uses the working-directory config when one is present and defaults when none is, pinned by `uses the config in the working directory for --file files when no --config is given` in `agent-lint/src/run-cli.test.ts`, guarding against this documentation fix drifting into a behavior change.
2. Error messages and exit codes for positional arguments and unknown flags are unchanged, pinned by the argument-error cases in `agent-lint/src/run-cli.test.ts` (including `a positional argument`), guarding against transcript wording being “fixed” by editing the messages instead of the examples.

## Assumptions

1. A bare invocation without a config in the directory fails in config loading before any linting, anchored at `agent-lint/src/config.ts:80` (`export function loadConfig`).
2. Implicit config pickup for `--file` runs is decided by the presence of `agent-lint.config.json` in the working directory, anchored at `agent-lint/src/run-cli.ts:124` (`existsSync(defaultConfigPath)`).
3. The description body for this pull request is maintained as a file passed to the create/edit tooling, anchored at `ai/tasks/workspace/open-feature-pull-request.md:11` (“Write it to `./temp/pr-body.md`”).

## Existing functionality

1. The apply-a-body-file workflow in `ai/tasks/feature/work-pull-request-issue.md:148` (Step 8.5, `gh pr edit <reference> --body-file ./temp/pr-body.md`) is reused unchanged for the description correction.
2. The existing argument-error and implicit-config tests in `agent-lint/src/run-cli.test.ts` pin the exact messages and severities the corrected transcripts must show, anchored at the `argumentErrors` table in that file.
3. The scratch-directory fixtures in the description's own Setup section (`temp/verify-noconfig`, `temp/verify-config`) already define the states the corrected no-config transcript needs; reuse them rather than inventing new fixtures.

## Implementation steps

1. Build agent-lint and regenerate each corrected transcript from the state it describes: bare invocation in a no-config scratch directory, `--file` in that same directory under defaults, and `--file` at the repository root under the implicit root config; record exact lines and exit codes. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Edit the body file's Behavior examples and the one verification-step title, preserving every other paragraph exactly, and clarify the standalone lead-in sentence in `agent-lint/README.md`. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Re-run every corrected command from its described state and compare output and exit code against the transcript text; run the diff check and fix any failure before publishing. Build command: `$janissary/scripts/run.mjs check-diff`.
4. Promote this plan to complete, remove the resolved backlog entry, commit and push the branch, then apply the corrected body with `gh pr edit --body-file` and confirm the pull request is still open at the pushed head. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

This is a documentation-only fix with no code changes, so no new automated tests are added; per testing practices it is verified by reading the corrected documents and regenerating the transcripts live. The existing pinned tests named under Preserved behavior must keep passing unchanged, and they cover the severities and error messages the transcripts display.

## Out of scope

- Any CLI behavior, severity, spec, or test-expectation change; `product/specs/agent-lint.md` already states the correct semantics and needs no edit.
- Other paragraphs of the pull request description, its title, and its Screenshots section, which already states the correct reason.
- Fixing the repository's remaining lint warnings in instruction files; that is the separate hygiene task's scope, not this correction.

## Verification

Run `$janissary/scripts/run.mjs check-diff`, then read the corrected Behavior examples and verification step in the body file and the standalone section of `agent-lint/README.md`, confirming each transcript's command, directory state, output lines, and exit code against the live runs from step 1. The edit is incomplete if any transcript still names a flag the old CLI did not accept, claims no config while running where one is picked up implicitly, or keeps a title its command does not exercise.
