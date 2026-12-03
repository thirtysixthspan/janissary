# Switch remaining agent playbook routine checks to quiet command spellings

**Complexity: 2/10** — guidance-only change with zero production-code lines or files edited; 14 requirements and 9 test scenarios give p=4.34.

## Goal

The plan and the pull request description promise quiet as the default for agents' routine diff checks and pass/fail gates, yet several agent playbooks still send agents to the detailed runner, production build, and hard gate. Align those playbooks with the promised contract so a subagent following them receives one status line per check rather than full tool output, while the detailed commands used by people and CI stay exactly as they are.

## Requirements

1. "AGENTS.md's AI-workflow prose and summary table ... still direct agents to the detailed runner": both the prose sentence that names the runner and the Summary table row name `npm --silent run check:diff -- --quiet`.
2. "ai/tasks/feature/build-a-complex-feature.md's subplan checks" name `npm --silent run check:diff -- --quiet` for the diff-scoped checks a subplan must pass.
3. "ai/tasks/feature/build-a-feature.md" names `npm --silent run check:diff -- --quiet` everywhere it currently names the detailed runner — the allowed-edit prose, the `npm run check` prohibition, the test-skipping prohibition, the implementation step, and the test step.
4. "ai/tasks/feature/work-pull-request-issue.md" names `npm --silent run check:diff -- --quiet` in its allowed-edit prose, the `npm run check` prohibition, the test-skipping prohibition, the implementation step, the test step, and the push-retry step.
5. "ai/tasks/work-an-issue.md" names `npm --silent run check:diff -- --quiet` in the same six places.
6. "ai/tasks/fix-a-bug.md" names `npm --silent run check:diff -- --quiet` in the same places, including the final verification step.
7. "ai/tasks/resolve-technical-debt.md" names `npm --silent run check:diff -- --quiet` in its allowed-edit prose, prohibitions, hygiene handoff, implementation, tests, and verification steps.
8. "ai/tasks/feature/remove-an-existing-feature.md" names `npm --silent run check:diff -- --quiet` in its allowed-edit prose and in the fast-check selection sentence.
9. "ai/tasks/update-documentation.md" names `npm --silent run check:diff -- --quiet` in the Step 4b DOM-tagging verification paragraph.
10. "the intro, evidence, and report-template lines of ai/tasks/workspace/fix-build.md" name `npm --silent run check:diff -- --quiet`, `npm --silent run build:quiet`, and `$janissary/scripts/run.mjs pr-check-gate --quiet` in place of the detailed runner, build, and gate.
11. "the intro, evidence, and report-template lines of ai/tasks/workspace/resolve-conflicts.md" name `npm --silent run check:diff -- --quiet` and `$janissary/scripts/run.mjs pr-check-gate --quiet` in place of the detailed runner and gate, including the push-retry paragraph.
12. "in ai/tasks/hygiene/improve-modularity.md and ai/tasks/hygiene/reduce-complexity.md make the Step 6 'TypeScript is clean' text name the quiet typecheck alias the step actually runs": item 1 of each Step 6 names `npm --silent run typecheck:diff:quiet`.
13. "Extend scripts/agent-guidance.test.mjs to assert the quiet spellings in the named guidance files while keeping its assertions that the runner documentation and CI workflow stay detailed."
14. "Keep the generic script-runner examples in AGENTS.md's Running scripts section, the detailed Step 1 diagnostic commands and the Step 6 detailed `npm run lint:diff` in the two hygiene playbooks, and every .github/workflows/ci.yml job command unchanged."

## Design decisions

- The three quiet spellings are fixed by the feature text and by `product/specs/testing.md`: `npm --silent run check:diff -- --quiet`, `npm --silent run build:quiet`, and `$janissary/scripts/run.mjs pr-check-gate --quiet`. Each replaces only a routine check in agent guidance.
- The two hygiene "TypeScript is clean" sentences name `npm --silent run typecheck:diff:quiet`, the alias their Step 6 command block already runs; the block itself is untouched.
- This is a guidance-only repair. No application behavior, script implementation, test of application behavior, or help page changes; the regression test already guards the guidance contract and is extended in place rather than newly introduced.
- Detailed commands outside the named routine checks stay where the feature text places them: the generic runner section of AGENTS.md, the hygiene Step 1 diagnostics, the hygiene Step 6 `npm run lint:diff`, and all four CI jobs.

## Preserved behavior

1. AGENTS.md's Running scripts section still documents `$janissary/scripts/run.mjs check-diff` as the generic runner, without the verbose form disappearing from the documentation of the runner itself; the `keeps the detailed runner command and the full CI commands intact` test pins this.
2. The hygiene playbooks' Step 1 diagnostic block still prints full `npm run typecheck 2>&1`, `npm run lint 2>&1`, `npm run test 2>&1`, and `npm run quality 2>&1` output for baseline counts; the `keeps diagnostic-consuming commands detailed in the hygiene playbooks` test pins this.
3. The hygiene playbooks' Step 6 still run `npm run lint:diff 2>&1` so the `✖ … problems (… errors, … warnings)` counts remain available; the `keeps the hygiene verification lint output countable` test pins this.
4. Every `.github/workflows/ci.yml` job still runs its full `npm run typecheck`, `npm run lint`, `npm run test`, and `npm run build` commands with no `:quiet` spelling; the `keeps the detailed runner command and the full CI commands intact` test pins this.

## Assumptions

1. `package.json:59` defines `"check:diff": "node scripts/check-diff.mjs"`, the script the quiet diff alias wraps.
2. `package.json:10` defines `"build:quiet": "node scripts/quiet-npm.mjs build"`, the production build alias.
3. `package.json:50` defines `"typecheck:diff:quiet": "node scripts/quiet-npm.mjs typecheck:diff"`, the alias the hygiene Step 6 blocks run.
4. `ai/tasks/workspace/fix-build.md:86` already uses `npm --silent run check:diff -- --quiet`, so that spelling is the repository's established quiet diff form.
5. `product/specs/testing.md:71` states that `check:diff` is invoked through `npm --silent run check:diff -- --quiet` and `pr-check-gate` through `$janissary/scripts/run.mjs pr-check-gate --quiet`, making those spellings the documented contract rather than a new proposal.

## Existing functionality

1. `scripts/agent-guidance.test.mjs:7` defines `readProjectFile`, the existing helper for reading project guidance files in regression tests.
2. `scripts/agent-guidance.test.mjs:84` already asserts the quiet spellings in AGENTS.md's workflow block and in the fix-build, start-application, and resolve-conflicts playbooks.
3. `scripts/agent-guidance.test.mjs:114` already asserts `$janissary/scripts/run.mjs pr-check-gate --quiet` across the named gate playbooks.
4. `scripts/agent-guidance.test.mjs:174` already asserts the detailed runner documentation and the full CI job commands stay intact; it is the pattern to extend, not replace.
5. `product/specs/testing.md:67` already owns the "Quiet checks in agent playbooks" behavior contract this repair aligns the playbooks with.

## Implementation steps

1. Align the three build playbooks. In `ai/tasks/feature/build-a-feature.md` and `ai/tasks/feature/work-pull-request-issue.md`, replace every detailed runner spelling in the allowed-edit prose, the `npm run check` prohibition, the test-skipping prohibition, the implementation step, and the test step; in `ai/tasks/feature/work-pull-request-issue.md` also replace the push-retry spelling. In `ai/tasks/feature/build-a-complex-feature.md`, replace the two subplan-check spellings. Leave the gate and every other sentence untouched. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Align the issue, bug, debt, removal, and documentation playbooks. Replace the detailed runner spellings in `ai/tasks/work-an-issue.md`, `ai/tasks/fix-a-bug.md`, `ai/tasks/resolve-technical-debt.md`, `ai/tasks/feature/remove-an-existing-feature.md`, and `ai/tasks/update-documentation.md` at the locations named in Requirements 5 through 9. Leave `remove-an-existing-feature.md`'s baseline check table and `update-documentation.md`'s docs-build and web-build commands alone. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Align `ai/tasks/workspace/fix-build.md` and `ai/tasks/workspace/resolve-conflicts.md`. In fix-build replace the allowed-edit runner, build, and gate, the Step 2 evidence gate, and the report-template build; its Step 4, Step 5, and Step 7 code blocks stay as they are. In resolve-conflicts replace the allowed-edit runner and gate, the `npm run check` prohibition, and the push-retry gate; its Step 6 and Step 7 code blocks stay as they are. Build command: `$janissary/scripts/run.mjs check-diff`.
4. Align `AGENTS.md`. Replace the detailed runner in the AI-workflow prose sentence immediately after the quiet command block and in the Summary table row. Do not touch the "Running scripts" section or the "Capturing command output" examples. Build command: `$janissary/scripts/run.mjs check-diff`.
5. Align the two hygiene playbooks' Step 6 item 1 sentences only. In `ai/tasks/hygiene/improve-modularity.md` and `ai/tasks/hygiene/reduce-complexity.md`, change "**TypeScript is clean.** `npm run typecheck:diff` must have no errors." to name `npm --silent run typecheck:diff:quiet`. Retain the Step 1 diagnostic commands and the Step 6 command block, including `npm run lint:diff 2>&1`. Build command: `$janissary/scripts/run.mjs check-diff`.
6. Extend `scripts/agent-guidance.test.mjs` with new cases that assert the quiet diff spelling in each named playbook, the quiet build and gate spellings in fix-build and resolve-conflicts, and the quiet typecheck alias in both hygiene Step 6 items, while preserving the existing detailed-runner, CI, Step 1 diagnostic, and Step 6 lint assertions unchanged. Build command: `$janissary/scripts/run.mjs check-diff`.

## User interface

1. No user interface surface is modified. This change touches agent guidance prose, its regression test, and one functional-spec sentence; it adds no command, flag, key binding, screen, or interactive state.

## Tests

1. Requirement 1: assert AGENTS.md's AI-workflow prose and Summary table row name the quiet diff spelling, while the Running scripts section keeps the detailed runner.
2. Requirements 2 and 3: assert build-a-complex-feature.md and build-a-feature.md contain the quiet diff spelling and no detailed runner spelling.
3. Requirements 4 through 7: assert work-pull-request-issue.md, work-an-issue.md, fix-a-bug.md, and resolve-technical-debt.md contain the quiet diff spelling and no detailed runner spelling.
4. Requirements 8 and 9: assert remove-an-existing-feature.md and update-documentation.md contain the quiet diff spelling and no detailed runner spelling.
5. Requirement 10: assert fix-build.md names the quiet diff, build, and gate spellings in its intro, evidence, and report-template lines.
6. Requirement 11: assert resolve-conflicts.md names the quiet diff and gate spellings in its intro, evidence, and push-retry lines.
7. Requirement 12: assert both hygiene Step 6 "TypeScript is clean" items name `npm --silent run typecheck:diff:quiet`.
8. Requirement 13: keep the existing `agent-guidance` cases green, including the gate-forwarding and retained-log-search cases.
9. Requirement 14: keep the existing assertions that the runner documentation, the hygiene Step 1 diagnostics, the hygiene Step 6 `npm run lint:diff`, and all four CI job commands stay detailed.

## Out of scope

- No implementation code, script behavior, or CLI output changes.
- No changes to the generic script-runner examples in AGENTS.md's Running scripts section.
- No changes to the Step 1 diagnostic commands or the Step 6 `npm run lint:diff` in either hygiene playbook.
- No changes to any `.github/workflows/ci.yml` job command.
- No changes under `documentation/user-documentation/`, `documentation/developer-documentation/`, or `help/`.
- No change to the pull request title or description.

## Verification

Run `$janissary/scripts/run.mjs check-diff`; it must pass. Then read the named playbooks straight through: no routine check in the named files names `$janissary/scripts/run.mjs check-diff`, `npm run build`, or `$janissary/scripts/run.mjs pr-check-gate` without `--quiet`, while the AGENTS.md Running scripts section, the hygiene Step 1 and Step 6 detailed commands, and every CI job command still read as before. Run `npm --silent run test:diff:server -- scripts/agent-guidance.test.mjs` and confirm the extended guidance cases pass alongside the existing detailed-command cases.
