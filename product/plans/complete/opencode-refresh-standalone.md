# Run the OpenCode model refresh through a standalone instance

**Complexity: 2/10** — 1 added line, 1 file, 6 requirements, 4 scenarios (p=3.99)

## Goal

The Models-tab refresh lists OpenCode models with `opencode models`, which asks OpenCode's background service for the list. On the dev machine that call fails with `UnexpectedStatus: 500` whatever credentials are present, so the refresh reports `opencode failed` and no OpenCode providers are reached. Where the service does answer, it can still omit providers whose keys reach the command, so Google, OpenCode Go and Kilo models can stay out of the catalog and the line reads `google skipped: not configured in opencode.`. This change makes the refresh run `opencode models --standalone`, which starts a private OpenCode instance for the call and lists the providers configured by the environment it is given. It matters because the refresh should report what the user's keys make available, not what a shared background service happens to answer.

## Requirements

1. The OpenCode refresh runs the command `opencode` with the arguments `models` and `--standalone`.
2. When the `opencode models --standalone` call returns one `<provider>/<model>` id per line, the refresh reports those ids as an `ok` outcome, as it does today.
3. When the standalone call fails with a process error other than a missing binary, the refresh reports `failed` with the first line of the error, as it does today.
4. When the `opencode` binary is missing, the refresh reports `skipped` with `opencode is not installed`, as it does today.
5. The command keeps the same environment as before: the Janissary process's environment with the project's and home directory's provider tokens laid over it.
6. With a Google key in `gemini-token`, `opencode-token` or `kilo-token` set, the standalone listing includes `google/`, `opencode-go/` and `kilo/` models, so the refresh no longer reports those prefixes as not configured.

## Design decisions

- The refresh switches to `--standalone` for every call, not only when the background service fails. A fallback would need a second code path and a second failure mode, and the standalone call already succeeds where the background call fails. Establishes requirements 1 and 2.
- The flag is passed unconditionally rather than probed from `opencode --help`. The repository already launches `opencode --standalone acp` unconditionally (`src/acp/launch.ts:24`), so every supported OpenCode CLI is expected to accept the flag. Follows from Assumption 2.
- The token environment is unchanged. The previous plan's mapping (`openCodeCommandEnvironment`) already supplies the keys, and the standalone instance reads them from its own environment. Establishes requirement 5.
- The timeout stays at 30 seconds. The standalone call took about 0.85 seconds on the dev machine, so no change is needed. Establishes requirement 3.

## Preserved behavior

1. A missing `opencode` binary is still reported as `skipped`, with the reason `opencode is not installed`. The negative assertion is that a missing binary must not be reported as `failed`. Pinned by the test `skips a missing CLI and fails other process errors` in `src/models/providers/opencode.test.ts`.
2. A command that times out is still reported as `failed` with `timed out after 30 s`. The negative assertion is that a timeout must not be reported as `skipped`. Pinned by the test `turns timeouts and invalid command output into full failures` in `src/models/providers/opencode.test.ts`.
3. The OpenCode command still receives the token-file keys over the Janissary environment. The negative assertion is that a token file's value must not be replaced by an exported variable. Pinned by the test `lets a token file override the same variable exported in the Janissary environment` in `src/models/providers/opencode.test.ts`.

## Assumptions

1. `opencode models --standalone` lists the providers configured by the environment it is started with. Verified on the dev machine on 2026-11-30: with dummy `GEMINI_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY`, `KILO_API_KEY` and `OPENCODE_API_KEY` values, the standalone listing returned 25 `google/`, 444 `kilo/`, 85 `opencode/` and 32 `opencode-go/` lines.
2. Every supported OpenCode CLI accepts `--standalone`, because `src/acp/launch.ts:24` already passes `['--standalone', 'acp']` without a probe: `args: ['--standalone', 'acp']`.
3. The unchanged `opencode models` call fails on the dev machine with `UnexpectedStatus: 500` whether or not a key is in the environment. This is the replicated faulty behavior, observed 2026-11-30 with `opencode models`.

## Existing functionality

1. The OpenCode command call in `runCommand('opencode', ['models'], ...)` at `src/models/providers/opencode.ts:28`, which this change edits.
2. The environment builder `openCodeCommandEnvironment()` at `src/models/providers/opencode.ts:9`, which already passes the token keys to the command.
3. The injectable command seam `fetchOpenCodeModels(signal, runCommand)` at `src/models/providers/opencode.ts:17`, which the tests replace with a fake that records the arguments.
4. Existing standalone precedent: `args: ['--standalone', 'acp']` at `src/acp/launch.ts:24`.

## Implementation steps

1. In `src/models/providers/opencode.ts`, change the arguments of the existing `runCommand('opencode', ...)` call from `['models']` to `['models', '--standalone']`. Nothing else in the function changes. Build with `$janissary/scripts/run.mjs check-diff` after this step.
2. In `src/models/providers/opencode.test.ts`, update the call-argument expectation in the test `calls the injected CLI with a signal and deadline` to expect `['models', '--standalone']`, and rename the test to say so. Build with `check-diff` after this step.
3. Update `product/specs/models-tab.md`, `product/specs/harness.md`, `help/models.md`, and `documentation/user-documentation/tab-types/models.md` so the OpenCode refresh is described as a standalone listing. Build with `check-diff` after this step.
4. Remove the fixed entry from the `## ready` group of `product/backlog/bugs.md`.

## UI design

None. The Refresh control and the notification lines keep their shape. The visible change is that the OpenCode line reports a count instead of `opencode failed: UnexpectedStatus: 500`, and the Google, OpenCode Go and Kilo groups appear when their keys are configured.

## Tests

In `src/models/providers/opencode.test.ts`, inside `describe('fetchOpenCodeModels')`:

1. Requirement 1: the existing call-expectation test, updated to expect `['models', '--standalone']` with the signal and timeout. This test fails against the unchanged code, which is the regression test for this change.

No new test file is added. Requirements 2 to 5 are already pinned by the existing tests listed under Preserved behavior and the command-environment block. Requirement 6 is checked live under Verification, because it depends on the OpenCode CLI, not on code in this repository.

## Out of scope

- A fallback from `--standalone` to the background service. The standalone call succeeds on the dev machine, and a fallback would need its own failure rules.
- Probing `opencode --help` for the flag, as `src/harness/index.ts:33-39` does for harness launches.
- Changing the timeout, the Codex refresh, or the Claude refresh.
- Changing the `opencode`-prefixed group headings or the `skipped: not configured in opencode` wording.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm it passes, including the updated call-expectation test.

Then, as a manual check outside the app: run `opencode models` and `opencode models --standalone` with `GEMINI_API_KEY` and `GOOGLE_GENERATIVE_AI_API_KEY` set to the same dummy value. The plain command should fail with `UnexpectedStatus: 500`, and the standalone command should list at least one `google/` line. A failure looks like the standalone command printing no `google/` lines or an error, which would mean the CLI does not honor the environment in standalone mode.

Then, if the Models tab is reachable through a browser attached to a scratch instance, press Refresh with the dummy key exported and confirm the notification no longer reads `opencode failed: UnexpectedStatus: 500`. If no browser is attached, record that live check as not possible in the PR.

Documentation check by reading: `product/specs/models-tab.md`, `product/specs/harness.md`, `help/models.md` and `documentation/user-documentation/tab-types/models.md` should describe the OpenCode refresh as a standalone listing and should no longer say `opencode models` without the flag. A reader who finds the old wording still present has not confirmed the change.
