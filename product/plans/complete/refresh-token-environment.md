# Hand project provider tokens to the OpenCode model refresh

**Complexity: 3/10** — ~12 added lines, 2 files, 6 requirements (p=4.66)

## Goal

The model refresh runs `opencode models` with the Janissary process's own environment and never reads the token files under `.janissary/`. A Google key kept in `gemini-token` therefore reaches workspaced tabs but not the refresh, so Google models stay out of the catalog and the refresh line reports `google skipped: not configured in opencode.`. This change gives the OpenCode refresh the same provider credentials an agent outside a workspace receives, so a token file works for the refresh the same way it works for a tab. It matters because a user who keeps the key in a token file should not also have to export a variable in the shell that launches Janissary.

## Requirements

1. When `gemini-token` holds a value, the `opencode models` command runs with `GEMINI_API_KEY` and `GOOGLE_GENERATIVE_AI_API_KEY` both set to that value, the same two variables a workspaced tab receives.
2. When the same variable is also exported in the Janissary process's environment, the token file's value wins, as it does for a workspaced tab.
3. When `opencode-token` or `kilo-token` holds a value, the command runs with `OPENCODE_API_KEY` or `KILO_API_KEY` set to that value.
4. The command does not receive `GH_TOKEN`, even when `github-token` holds a value, and does not receive `TAVILY_API_KEY` or `TINYFISH_API_KEY`, even when those token files hold values.
5. When no token file holds a value, the command receives the Janissary process's environment unchanged, so variables exported in the launching shell keep working.
6. A Google key in `gemini-token` lets the refresh list `google/` models, so the refresh line no longer reports `google skipped: not configured in opencode.` on a machine where OpenCode reports Google models.

Requirement 6 depends on the OpenCode background service honoring the environment of the command that calls it, which is recorded as an assumption below and checked in Verification.

## Design decisions

- The refresh builds the command environment from the Janissary process's environment with the unconfined agent credential mapping laid over it, so the token files use the same variable names and the same row table as every other spawn (see Existing functionality). Establishes requirements 1 to 3 and follows from Assumption 1.
- The GitHub token is left out, which narrows the issue's wording of "every token file a workspace can see". The unconfined agent rule already keeps `GH_TOKEN` away from a process outside a workspace, and `opencode models` never runs `git` or `gh`, so the variable has no reader. The two search keys are excluded for the same reason the agent mapping excludes them: the Janissary process runs its own searches. Establishes requirement 4.
- The Claude refresh needs no change. `fetchAnthropicModels` already reads `claude-token` through `getProjectTokens` when no `ANTHROPIC_API_KEY` is set (see Existing functionality). Follows from Assumption 2.
- The Codex refresh is not touched. No token row names a variable that `codex debug models` reads.
- The OpenCode command keeps calling `opencode models` without `--standalone`. Whether the background service should be bypassed is a separate question and stays in the backlog. Follows from Assumption 4 and is recorded under Out of scope.
- The environment is built on each refresh rather than once at startup, so a token value loaded when the process started is the value the refresh uses. Establishes requirement 5 together with the inherited base environment.

## Preserved behavior

1. A missing `opencode` binary is still reported as `skipped`, with the reason `opencode is not installed`. The negative assertion is that a missing binary must not be reported as `failed`. Pinned by the test `skips a missing CLI and fails other process errors` in `src/models/providers/opencode.test.ts`.
2. A command that times out is still reported as `failed` with `timed out after 30 s`. The negative assertion is that a timeout must not be reported as `skipped`. Pinned by the test `turns timeouts and invalid command output into full failures` in `src/models/providers/opencode.test.ts`.
3. The Claude refresh still authenticates with `claude-token` when no `ANTHROPIC_API_KEY` is set, and must not skip while that token is loaded. Pinned by the test `uses the claude-token loaded at startup when no option is passed` in `src/models/providers/anthropic.test.ts`.

## Assumptions

1. The unconfined agent mapping returns one variable per configured spawned row, and omits the GitHub row and the two `spawn: false` search rows: `src/sandbox/environment.ts:68-70` (`agentCredentialEnv`, which calls `tokenVariables` with `name !== 'github'`) and `src/sandbox/environment.ts:53-61` (`tokenVariables`, which skips rows where `isSpawnedCredential` is false).
2. Tokens are loaded once at startup by `loadProjectTokens` and read back through `getProjectTokens`: `src/project/tokens.ts:123` and `src/project/tokens.ts:134`. The token file wins over the user's home copy because the project is consulted first: `src/project/tokens.ts:127`.
3. The gemini row names two variables, `GEMINI_API_KEY` and `GOOGLE_GENERATIVE_AI_API_KEY`, and the comment there explains why both are needed: `src/project/tokens.ts:58-68`.
4. Node's `execFile` uses the calling process's environment when no `env` option is given, and replaces it entirely when one is given: `src/models/providers/result.ts:23-26`. So the refresh must merge the Janissary environment into its `env` value rather than pass only the tokens.
5. The OpenCode background service may read its environment from the process that started it rather than from the calling client. This is not verified. On the dev machine `opencode models` without `--standalone` returned `UnexpectedStatus: 500` while `opencode models --standalone` listed 25 `google/` models with both variables set and 0 without them. Requirement 6 holds only if the background path honors the client's environment, which Verification checks.
6. Only `src/models/providers/opencode.ts` and `src/models/providers/result.ts` need edits. `src/models/manager.ts:40` wires the OpenCode fetcher and needs no change, because the environment is built inside the fetcher.

## Existing functionality

1. The unconfined agent credential mapping, `agentCredentialEnv(tokens)` in `src/sandbox/environment.ts:68`, which already returns the variables for every spawned token keyed by their names in `PROJECT_TOKENS`.
2. The token store, `getProjectTokens()` in `src/project/tokens.ts:134`, used by the Claude refresh at `src/models/providers/anthropic.ts:31` as `getProjectTokens().claude`. This is the precedent for a refresh reading a token.
3. The provider command runner, `runProviderCommand(command, args, options)` in `src/models/providers/result.ts:17`, and its `ProviderCommandOptions` type at `src/models/providers/result.ts:10`, which carry the abort signal and the timeout. The new environment option extends this type.
4. The injectable command seam, `fetchOpenCodeModels(signal, runCommand)` in `src/models/providers/opencode.ts:17-22`, which tests already replace with a fake.
5. The token test helpers, `mkdtempSync` directories and `loadProjectTokens(dir, home)`, in `src/project/tokens.test.ts:13-41`.

## Implementation steps

1. Extend `ProviderCommandOptions` in `src/models/providers/result.ts` with an optional environment. `runProviderCommand` passes it to `execFile`. When the option is absent the call behaves exactly as it does now. Build with `$janissary/scripts/run.mjs check-diff` after this step.
2. In `src/models/providers/opencode.ts`, add a function named `openCodeCommandEnvironment` that returns the Janissary process's environment with `agentCredentialEnv(getProjectTokens())` laid over it, so a token value replaces the same variable when one is exported. Import `agentCredentialEnv` from `src/sandbox/environment.ts` and `getProjectTokens` from `src/project/tokens.ts`, using the `.js` extension. Pass the result as the `env` option in the existing `runCommand('opencode', ['models'], ...)` call inside `fetchOpenCodeModels`. Keep the file under the 200-line limit; it is 33 lines now. Build with `check-diff` after this step.
3. Update the existing expectation in `src/models/providers/opencode.test.ts` that checks the call options so it accepts the added environment, and add the new cases listed under Tests. Build with `check-diff` after this step.
4. Update the spec and user documentation listed under Verification so they describe the behavior the code now has, without naming functions or files in the spec.
5. Remove the fixed entry from `product/backlog/issues.md`, which is the only entry in its `ready` list.

No step adds an application dependency. The import from `src/sandbox/environment.ts` into a provider module is the one new edge, and `check-diff` covers it.

## UI design

None. The Refresh button, the spinning icon, and the notification line keep their current shape. The only visible change is that a Google key in `gemini-token` makes the Google group appear on refresh, which the existing Models tab already renders.

## Tests

In `src/models/providers/opencode.test.ts`, following the style of the existing `describe('fetchOpenCodeModels')` block:

1. Requirement 1: with a `gemini-token` file loaded through `loadProjectTokens` into a temporary project directory and an empty home directory, the injected command receives `GEMINI_API_KEY` and `GOOGLE_GENERATIVE_AI_API_KEY` both equal to the file's value.
2. Requirement 2: with `GEMINI_API_KEY` set in the test's environment to a different value, the injected command receives the token file's value. Restore the environment in a `finally` block.
3. Requirement 3: with `opencode-token` and `kilo-token` files, the injected command receives `OPENCODE_API_KEY` and `KILO_API_KEY` with their values.
4. Requirement 4: with `github-token`, `tavily-token`, and `tinyfish-token` files present, the injected command's environment has no `GH_TOKEN`, `TAVILY_API_KEY`, or `TINYFISH_API_KEY` key.
5. Requirement 5: with no token files, the injected command's environment contains the Janissary process's environment values for a variable the test exports, and none of the token variables.
6. Requirement 6 is covered by requirement 1 at the fetcher level. The full refresh behavior is checked manually under Verification.

Each test that loads tokens uses a fresh temporary directory and an empty home directory, so the machine's real `.janissary/` files cannot leak in. The existing calls-the-CLI test keeps its signal and timeout assertions and checks the environment with `expect.objectContaining` rather than an exact object.

`src/models/providers/result.ts` has no test file. Its environment pass-through is exercised through the injected command in the tests above, and a direct `execFile` test is not added.

## Out of scope

- Switching the refresh to `opencode models --standalone` or otherwise bypassing the background service. The 500 response is recorded in Assumption 5 and is left for its own work item.
- Passing the GitHub token to the refresh.
- Changing the Codex refresh or the Claude refresh's token lookup.
- Changing how tokens reach workspaced tabs, the token table, or the sandbox environment.
- Any change to the `google skipped` wording in the status line.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm it passes with the new cases included.

Then, as a manual check against the running app: with no `GEMINI_API_KEY` or `GOOGLE_GENERATIVE_AI_API_KEY` exported in the shell that starts Janissary, put a valid Google key in `.janissary/gemini-token`, restart Janissary, open `models`, and press Refresh. The notification should list `opencode` with a visible count that includes Google models, and the Google heading should appear in the catalog. A failure looks like the old line, `google skipped: not configured in opencode.`, which means the background service did not see the environment (Assumption 5), or like `opencode failed: UnexpectedStatus: 500`, which means the service itself is failing and is not caused by this change.

For the standalone command, run `opencode models --standalone` once with the key exported and once without it, and confirm the count of `google/` lines differs. That confirms the variables do change what OpenCode lists, independent of the background service.

Documentation and spec changes to confirm by reading:

- `product/specs/models-tab.md`, the OpenCode bullet under Refresh, should say the command runs with the project's provider tokens, and that a token file's value wins over an exported variable. A reader should find no function or file names in it.
- `documentation/user-documentation/tab-types/models.md`, the Refresh paragraph that says OpenCode runs `opencode models`, should say the same thing for users.
- `help/models.md`, the Refresh paragraph that says OpenCode runs `opencode models`, should match.
- `documentation/user-documentation/advanced-agents/tokens.md`, the Gemini section, should say that model refresh also reads the file. Without that sentence the page would still say that Google is set only for workspaced tabs.

A reader who finds the OpenCode bullet still describing only the process environment, or the tokens page still limiting `gemini-token` to workspaces, has not confirmed the change.
