# Move agent playbooks to quiet checks and document the contracts

**Complexity: 2/10** — no added production lines, 10 requirements, 5 test scenarios (p=3.93)

## Goal

The quiet commands only help agents if the playbooks actually call them. This is one of six subplans decomposed from `./product/plans/complete/reduce-verbose-logs-from-ai-tasks.md`. This subplan switches routine pass/fail calls in `AGENTS.md` and the named agent playbooks to `npm --silent run <script>:quiet`, keeps direct diagnostic calls where a task consumes warnings or compares counts, teaches failure steps to search the reported log, and records the exact command and output contracts in the two product specs.

## Requirements

1. "Reduce 'verbose logs (for example vitest, tsc, eslint) called from ai tasks dumping unnecessary content into context on every run'." Routine calls in agent guidance use the quiet commands instead.
2. "Make the quiet variants the default versions called bu ai agents." The migrated playbooks name `:quiet` commands for their routine checks.
3. "Keep 'the more verbose calls currently used for users'." Human-facing instructions and the original npm entries keep the detailed commands.
4. "Keep 'the more verbose calls currently used for … ci jobs' visible in CI job output." `.github/workflows/ci.yml` keeps all four full commands.
5. "Make quiet output the default for agent playbooks' routine diff checks and full pass/fail gates such as the local PR gate." Direct diff invocations in the named playbooks use `npm --silent run check:diff -- --quiet` and gate calls use `$janissary/scripts/run.mjs pr-check-gate --quiet`.
6. "Tasks that inspect warning details keep requesting those details." Playbooks that consume `sonarjs/cognitive-complexity` or compare diagnostic counts keep their detailed calls.
7. "On an error, allow agents to grep the output." Failure steps say to search the reported path with `rg -n` or read the original log rather than pasting an excerpt.
8. "Make the routine production build quiet for agent tasks." Playbooks that build for verification use `build:quiet`.
9. "For agent PR rebases, forward an explicit --quiet flag to the selected gate." Rebase playbooks pass `--quiet` through `pr-rebase`.
10. "Use `npm --silent run <script>:quiet` so npm's launch banner stays out of the task response." Every migrated npm-alias call uses this exact spelling; the gate and rebase calls go through `$janissary/scripts/run.mjs` with `--quiet` and have no npm banner of their own.

## Design decisions

- Migrate only pass/fail calls. A call that consumes warning text or diagnostic counts stays detailed, because the quiet result deliberately withholds that text. (Assumptions 2, 6)
- The literal `$janissary/scripts/run.mjs check-diff` stays in the Running scripts section of `AGENTS.md` (`AGENTS.md:221`), so `scripts/agent-guidance.test.mjs:20` keeps passing. Only the AI workflow block at `AGENTS.md:26-30` moves to quiet aliases.
- The Step 1 and Step 6 full commands in the two hygiene playbooks stay detailed. `npm run typecheck`, `npm run lint`, `npm run test`, and `npm run quality` at `ai/tasks/hygiene/reduce-complexity.md:79` and `ai/tasks/hygiene/improve-modularity.md:62` feed the before-and-after warning counts and FTA scores; only the final `typecheck:diff`, `test:diff`, and `lint:diff` checks move. (Assumptions 2, 6)
- The quiet aliases and flags are already delivered by `reduce-verbose-logs-from-ai-tasks-2-quiet-npm-aliases.md`, `reduce-verbose-logs-from-ai-tasks-3-lint-files-wrapper.md`, `reduce-verbose-logs-from-ai-tasks-4-check-diff-quiet.md`, and `reduce-verbose-logs-from-ai-tasks-5-gate-and-rebase-quiet.md`. This subplan changes calls and specs only, not command implementations.
- CI jobs stay on the full npm commands; changing them would remove the detailed output people and CI rely on. (Assumptions 1, 3, 4, 5)
- Commands discovered for projects other than Janissary stay as each playbook describes them; the `:quiet` aliases and runner flags ship with Janissary and don't apply elsewhere.
- Failure instructions name the saved path and `rg -n`, matching the behavior of every quiet command.
- Specs describe the command and output contracts verbatim, including the compact status-line forms, so a reader can predict what a quiet run prints without reading the scripts.

## Preserved behavior

1. "CI keeps its current full npm commands. Replacing their job steps with quiet variants is a regression. Keep `scripts/ci-workflow.test.mjs`'s 'has a %s job that installs dependencies and runs %s' cases passing." Negative assertion: none of the four `.github/workflows/ci.yml` jobs may switch `npm run typecheck`, `npm run lint`, `npm run test`, or `npm run build` to a `:quiet` variant.

## Assumptions

1. "CI typechecks through the standard command. See `.github/workflows/ci.yml:23` (`npm run typecheck`)."
2. "Some task calls use the full diagnostic output as input. See `ai/tasks/hygiene/reduce-complexity.md:88` (`sonarjs/cognitive-complexity`)."
3. "CI lints through the standard command. See `.github/workflows/ci.yml:35` (`npm run lint`)."
4. "CI tests through the standard command. See `.github/workflows/ci.yml:47` (`npm run test`)."
5. "CI builds through the standard command. See `.github/workflows/ci.yml:59` (`npm run build`)."
6. "The other hygiene playbook compares warning counts before and after. See `ai/tasks/hygiene/improve-modularity.md:71` (`✖ 16 problems (0 errors, 16 warnings)`)."

## Existing functionality

1. "`scripts/agent-guidance.test.mjs:17` (`readProjectFile('AGENTS.md')`) reads the repository guide; line 20 (`toContain('$janissary/scripts/run.mjs check-diff')`) pins the literal detailed runner command that must survive the migration."
2. "`scripts/agent-guidance.test.mjs:70` (`'gives every complex-feature subagent the memory handoff and a completion count'`) reads `ai/tasks/feature/build-a-complex-feature.md`; the added log-search assertions belong in this file."
3. "`scripts/ci-workflow.test.mjs:30` (`'has a %s job that installs dependencies and runs %s'`) pins the four full CI commands."

## Implementation steps

Migrate the pass/fail calls in `AGENTS.md` and the named playbooks. In the AI workflow block at `AGENTS.md:26-30`, switch `lint-files` to `npm --silent run lint:diff:quiet`, `typecheck:diff` to `npm --silent run typecheck:diff:quiet`, `test:diff:server` and `test:diff:web` to their `:quiet` aliases, and `check-diff` to `npm --silent run check:diff -- --quiet`. In `ai/tasks/hygiene/improve-modularity.md` and `ai/tasks/hygiene/reduce-complexity.md`, migrate only the Step 6 diff checks at lines 164-166 and 184-186 to `typecheck:diff:quiet`, `test:diff:quiet`, and `lint:diff:quiet`. Keep the detailed Step 1 commands and every `npm run quality` call, because those feed the before-and-after warning counts and FTA scores. Build and verify with `$janissary/scripts/run.mjs check-diff`.

In `ai/tasks/workspace/fix-build.md`, switch the `check-diff` call at line 86 to `npm --silent run check:diff -- --quiet`, the `npm run build` proof at line 96 to `npm --silent run build:quiet`, and the hard gate at line 97 to `$janissary/scripts/run.mjs pr-check-gate --quiet`. In `ai/tasks/workspace/start-application.md`, switch the Step 3 `npm run build` at line 101 to `npm --silent run build:quiet`. In `ai/tasks/workspace/open-feature-pull-request.md`, `ai/tasks/workspace/open-plan-pull-request.md`, `ai/tasks/feature/build-a-complex-feature.md`, and `ai/tasks/workspace/resolve-conflicts.md`, add `--quiet` to each `$janissary/scripts/run.mjs pr-check-gate` call. In `ai/tasks/workspace/merge-change-to-master.md` and `ai/tasks/workspace/resolve-conflicts.md`, add `--quiet` to the `pr-rebase` calls, keeping `--check-diff` where it is, and switch the `check-diff` call at `resolve-conflicts.md:125` to `npm --silent run check:diff -- --quiet`. Keep commands discovered for other projects as written. Build and verify with `$janissary/scripts/run.mjs check-diff`.

Update the failure steps in those files to search the reported path with `rg -n` or read the original log instead of quoting a tool excerpt. Cover the "report exactly what failed" steps at `ai/tasks/workspace/open-feature-pull-request.md:88`, `ai/tasks/workspace/open-plan-pull-request.md:47`, and `ai/tasks/workspace/resolve-conflicts.md:134`, the failing-gate branch at `ai/tasks/feature/build-a-complex-feature.md:138`, `ai/tasks/hygiene/improve-modularity.md:172` (`restore the original code and report`), and `ai/tasks/hygiene/reduce-complexity.md:192` (`restore your backup`). Keep the statement that a red gate or build stops the workflow. Build and verify with `$janissary/scripts/run.mjs check-diff`.

Update `product/specs/testing.md` and `product/specs/script-runner.md` with the exact quiet command and output contracts: the `:quiet` aliases, `--quiet` on `lint-files`, `check-diff`, and `pr-check-gate`, `pr-rebase --quiet`, the minimal reporter on quiet tests, the single status-line forms, the retained log location, and the failure-path search instruction. Leave the existing detailed-runner and CI sections intact. Build and verify with `$janissary/scripts/run.mjs check-diff`.

Extend `scripts/agent-guidance.test.mjs` to assert that `AGENTS.md` and every playbook named above carry the exact quiet spellings from these steps and that the guidance mentions searching an existing log. Keep the `toContain('$janissary/scripts/run.mjs check-diff')` assertion at line 20 and the four full-command cases in `scripts/ci-workflow.test.mjs` passing unchanged. Build and verify with `$janissary/scripts/run.mjs check-diff`.

Guidance, specs, and their tests land in one checkpoint. No command referenced here is missing at this commit, because the implementations are complete in the earlier subplans. Build and verify with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The surface is terminal command output and the instructions that tell an agent what to run. A migrated routine call now yields one status line per check and a log path on failure.
2. Direct calls that produce a single status line are shown with `npm --silent run <script>:quiet`, so no npm banner appears in the task response.
3. A failed call is described as a search of the retained log with `rg -n`, not as pasted tool output.
4. Detailed calls that feed warning-consuming tasks keep printing their full diagnostics.

## Tests

1. `scripts/agent-guidance.test.mjs`: read `AGENTS.md` and every playbook named in Implementation steps and assert the exact quiet spellings appear where the detailed forms used to (`npm --silent run ...:quiet`, `npm --silent run check:diff -- --quiet`, `$janissary/scripts/run.mjs pr-check-gate --quiet`, and `pr-rebase ... --quiet`), and that a failure step mentions searching the retained log with `rg -n`. Ties to requirements 1–2 and 5–10.
2. `scripts/agent-guidance.test.mjs`: confirm the warning-consuming calls in `ai/tasks/hygiene/reduce-complexity.md` and `ai/tasks/hygiene/improve-modularity.md` remain detailed. Ties to requirement 6 and assumptions 2 and 6.
3. `scripts/ci-workflow.test.mjs` keeps its four `has a %s job that installs dependencies and runs %s` cases passing, and `scripts/agent-guidance.test.mjs` keeps the `toContain('$janissary/scripts/run.mjs check-diff')` assertion, pinning preserved behavior 1 and requirement 4.

## Out of scope

- No change to full human or CI commands; the ESLint warning-suppression spelling change is the single compatibility change in the feature and is owned by `reduce-verbose-logs-from-ai-tasks-3-lint-files-wrapper.md`.
- No warning summaries on successful lint runs, no quiet coverage or quality commands, and no quiet web-only builds in screenshot tasks.
- No user or developer documentation page is added; only `AGENTS.md`, `ai/tasks/`, and `product/specs/` change here.

## Verification

`$janissary/scripts/run.mjs check-diff`

Read `AGENTS.md`, `ai/tasks/hygiene/improve-modularity.md`, `ai/tasks/hygiene/reduce-complexity.md`, `ai/tasks/workspace/fix-build.md`, `ai/tasks/workspace/start-application.md`, `ai/tasks/workspace/open-feature-pull-request.md`, `ai/tasks/workspace/open-plan-pull-request.md`, `ai/tasks/feature/build-a-complex-feature.md`, `ai/tasks/workspace/merge-change-to-master.md`, and `ai/tasks/workspace/resolve-conflicts.md`. Confirm every routine pass/fail call uses the exact quiet spelling from Implementation steps, that the Step 1 diagnostic commands and `npm run quality` in the two hygiene playbooks stay detailed, that the `sonarjs/cognitive-complexity` consumer at `ai/tasks/hygiene/reduce-complexity.md:88` still reads full lint output, that failure steps name `rg -n` against the reported log path, and that the literal `$janissary/scripts/run.mjs check-diff` still appears in the Running scripts section. Then read `.github/workflows/ci.yml` and `scripts/ci-workflow.test.mjs` and confirm all four jobs still install with `npm ci` and run the full `npm run typecheck`, `npm run lint`, `npm run test`, and `npm run build` commands. Finally read `product/specs/testing.md` and `product/specs/script-runner.md` and confirm both describe the quiet status lines, retained logs, and log-search instruction without removing the detailed-runner sections. A quiet command in CI, a missing log-search instruction, a warning-consuming call switched to quiet, or a missing spec contract fails the check.
