# Anchor PR 2464's behavior examples and verification steps to the code and tests that prove them

**Complexity: 1/10** — no production code lines or files, 7 requirements, 0 test scenarios (p=3.04)

## Goal

The description of pull request #2464 gives three "Behavior examples" blocks and seven "How to verify" steps, and none of them names the code path or test that proves it, so a reviewer can't check a claim against the branch without hunting for it. Two of the example transcripts also claim to show an `env | grep JANISSARY_` result while printing only part of it: a default launch also has `JANISSARY_MEMORY`, the browser variables, and in a workspaced tab `JANISSARY_NODE`, so a tester who reproduces the `--no-mcp` example sees extra lines and may record a false failure. This fix edits only the pull request body: it follows each example and each verification step with its anchors, and narrows the transcripts' filters so each shows the complete output of the command it prints.

## Requirements

1. The environment example block is followed by the code and tests that prove it: `harnessSpawnEnv` in `src/harness/scratch-dir.ts`, the "harnessSpawnEnv harness identity" cases in `src/harness/scratch-dir.test.ts`, and `src/pty.test.ts` "gives a harness launched without a model or effort neither of its parent's". From the backlog entry: "For the environment block, cite `harnessSpawnEnv` … and src/pty.test.ts".
2. Every `env | grep` command in the environment block uses a filter whose complete output is what the block prints, so no `JANISSARY_` line a real launch adds is missing from a transcript. From the backlog entry: "Change both `env | grep JANISSARY_` commands to `env | grep -E 'JANISSARY_(HARNESS|MODEL|EFFORT)='`, or show the complete real output."
3. The `--no-mcp` transcript's filter covers the MCP variables as well as the identity variables, so its single output line demonstrates the block's "nothing MCP-related" claim rather than merely not showing MCP lines.
4. The OpenCode example block is followed by `checkEffort` in `src/harness/delegation/admission.ts` and the `src/harness/delegation/run.test.ts` cases "admits an OpenCode effort with a model without consulting a variant list", "OpenCode effort conversion", and "refuses an OpenCode effort without a model, with or without capabilities". From the backlog entry: "For the OpenCode block, cite `checkEffort` … and the 'OpenCode effort conversion' case."
5. The playbook example block is followed by its source, `ai/tasks/feature/build-a-complex-feature.md` Step 6 item 1. From the backlog entry: "For the playbook block, cite ai/tasks/feature/build-a-complex-feature.md Step 6 item 1."
6. Each of the seven "How to verify" steps carries its anchor after its Expect line, as the backlog entry lists them: steps 1 and 2 `finishSpawn` and the "HarnessTabSpawn harness identity" cases; step 3 "names %s with and without MCP or a browser"; step 4 `HARNESS_DESCRIPTION` and the `src/mcp/handler.test.ts` case; step 5 the `withoutHarnessIdentity` call in `spawnPty`; step 6 `checkEffort` and its run.test.ts refusal case; step 7 `opencodeEffortRefusal` and its `src/harness/manager.test.ts` case.
7. Every other paragraph of the body, and the title, stay exactly as written. From the task: "Correct only paragraphs the resolved work item names, preserving everything else exactly."

## Design decisions

- Edit the pull request body only and change no code, tests, specs, or help, as the backlog entry's proposal says ("Edit the pull request body only … Change no code or tests").
- Narrow the filters rather than paste the full output: the full `env | grep JANISSARY_` output depends on workspace, browser, and memory choices (Assumption 6, Assumption 7) and would bury the three variables the example is about. Anchor the pattern with `^…=` so a value containing a variable name can't match, and pipe through `sort` so the printed order is the command's real order rather than an environment order the reader can't predict.
- For the `--no-mcp` block, widen the filter to the four MCP variable names beside the three identity names (Assumption 5), so a single `JANISSARY_HARNESS=claude` line is the whole output and shows the absence the comment claims.
- Show the "Before" environment transcript as producing no output under the narrowed filter, which is the accurate before-state: nothing set the identity variables before this change.
- Anchor each block and step with a short "Proof:" line naming function and test names, not line numbers, so a later commit that moves lines doesn't stale the anchors. Add the closest test that pins a step's specific claim when the proposal's anchor proves only part of it: step 2 and step 3 also cite the `scratch-dir.test.ts` cases that pin the absent model, effort, and MCP variables (Assumption 3), and step 5 also cites the `pty.test.ts` case that pins the stripping (Assumption 4).
- Say in one sentence after the environment block which other `JANISSARY_` variables an unfiltered `grep` would print and why they're filtered out, so a tester who runs the broad command isn't surprised.

## Preserved behavior

None found

## Assumptions

1. `harnessSpawnEnv` adds the identity variables outside the MCP block. `src/harness/scratch-dir.ts:54` "export function harnessSpawnEnv(" and `src/harness/scratch-dir.ts:63` "const base = { ...harnessEnv(options.name, options.cwd), ...harnessIdentityEnv(options.name, options.model, options.effort) };".
2. `finishSpawn` passes the launch's model and effort to the spawn environment. `src/harness/tab-spawn.ts:136` "protected finishSpawn(" and `src/harness/tab-spawn.ts:152` "name, cwd, label, browser, model, effort,"; the tests are `src/harness/tab-spawn.test.ts:656` "describe('HarnessTabSpawn harness identity'".
3. The identity and no-MCP cases are pinned in `src/harness/scratch-dir.test.ts:191` "describe('harnessSpawnEnv harness identity'", `:198` "'names %s with and without MCP or a browser'", `:205` "'carries the launch model and effort when given'", `:222` "'omits the model and effort when the launch names neither'", and `:170` "'adds no MCP variables or claude timeout overrides without the option'".
4. `spawnPty` strips inherited identity for a harness. `src/pty.ts:63` "withoutHarnessIdentity(withoutMcpEnvironment(process.env))"; pinned by `src/pty.test.ts:351` "gives a harness launched without a model or effort neither of its parent\'s".
5. The MCP variable names are `JANISSARY_TAB`, `JANISSARY_MCP_URL`, `JANISSARY_MCP_TOKEN`, and `JANISSARY_MEMORY`. `src/mcp/environment.ts:1` "export const MCP_ENV = {".
6. A default launch has MCP, memory, a browser, and a workspace. `src/harness/command-parse.ts:119` "const workspace = remote !== undefined || !noWorkspace;", `:121` "const browser = tokens.every((t) => t.toLowerCase() !== '--no-browser');", `:123` "const memory = tokens.every(…'--no-memory')"; `src/harness/tab-spawn.ts:47` "if (memory && options.remote === undefined) scoped.memory = options.memoryId ?? randomUUID();".
7. A browser launch adds `JANISSARY_BROWSER_WS_ENDPOINT` and `JANISSARY_PLAYWRIGHT` (`src/browser/e2e-server.ts:78` "JANISSARY_PLAYWRIGHT: playwrightPackagePaths().entry,"), and a sandboxed workspace adds `JANISSARY_NODE` (`src/sandbox/harness-spawn.ts:175` "scrubbed.JANISSARY_NODE = process.execPath;").
8. Delegated OpenCode effort admission is `checkEffort`, `src/harness/delegation/admission.ts:127`; its cases are `src/harness/delegation/run.test.ts:689` "admits an OpenCode effort with a model without consulting a variant list", `:704` "refuses an OpenCode effort without a model, with or without capabilities", and `:1846` "describe('OpenCode effort conversion'". The "Before" refusal is master's `checkEffort` line "if (variants === undefined) return invalidLaunch(`The installed ${harness} cannot enumerate variants.`);".
9. The playbook block's "After" is `ai/tasks/feature/build-a-complex-feature.md:130` "1. Launch `ai/tasks/feature/review-pull-request.md` as a harness child on the PR branch at its current remote head SHA"; its "Before" is master's Step 6 item 1, "Delegate `ai/tasks/feature/review-pull-request.md` to a fresh subagent with the recorded PR number".
10. The tool description sentence is in `HARNESS_DESCRIPTION`, `src/harness/delegation/tool.ts:21`, pinned by `src/mcp/handler.test.ts:506` "tells the caller to launch with its own harness, model, and effort right after the launch line".
11. The interactive refusal is `opencodeEffortRefusal`, `src/harness/opencode-config.ts:26`, pinned by `src/harness/manager.test.ts:947` "refuses an opencode --effort without --model before spawning".

## Existing functionality

1. `gh pr edit --body-file` with a body written to `./temp/pr-body.md`, as `ai/tasks/feature/work-pull-request-issue.md` Step 8 item 5 prescribes, replaces the body wholesale, so the revised body is built from the current one read with `gh pr view --json body`.

## Implementation steps

No repository file other than this plan and the branch backlog changes; build command: `$janissary/scripts/run.mjs check-diff`.

1. After the fix commit is pushed, read the current body with `gh pr view 2464 --json body`.
2. In "Behavior examples", rewrite the environment block's three commands: both "Before" and "After" use `env | grep -E '^JANISSARY_(HARNESS|MODEL|EFFORT)=' | sort`, with the "Before" printing `(no output)` and the "After" printing `JANISSARY_EFFORT=high`, `JANISSARY_HARNESS=claude`, `JANISSARY_MODEL=claude-opus-5-5`; the `--no-mcp` block uses `env | grep -E '^JANISSARY_(HARNESS|MODEL|EFFORT|TAB|MCP_URL|MCP_TOKEN|MEMORY)=' | sort` and prints `JANISSARY_HARNESS=claude`. Follow the block with one sentence on the filtered-out variables and a "Proof:" line per Requirement 1.
3. Follow the OpenCode block and the playbook block with their "Proof:" lines per Requirements 4 and 5.
4. Add a "Proof:" line after each "How to verify" step's Expect line, per Requirement 6, indented like the Do and Expect lines.
5. Write the full body to `./temp/pr-body.md`, apply it with `gh pr edit 2464 --body-file ./temp/pr-body.md`, and diff the applied body against the original to confirm only the named blocks and steps changed.

## Tests

Description-only plan with no code changes: no automated tests apply. Verify by reading the applied body and checking each anchor resolves in the branch with `git grep`.

## Out of scope

- The second branch-backlog entry, the OpenCode read-back refusal text.
- Any code, test, spec, help, or documentation change.
- The description's other sections, including "What", "Screenshots", and the remote-host note after the verification steps.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read the PR body with `gh pr view 2464 --json body` and confirm: each of the three example blocks and seven verification steps is followed by a "Proof:" line; every function and test name it cites is found by `git grep -n` on the branch; neither environment transcript uses the bare `grep JANISSARY_`; and every paragraph outside those blocks and steps matches the original body exactly. A block or step without an anchor, an anchor `git grep` can't find, or a changed unrelated paragraph shows the edit is incomplete.
