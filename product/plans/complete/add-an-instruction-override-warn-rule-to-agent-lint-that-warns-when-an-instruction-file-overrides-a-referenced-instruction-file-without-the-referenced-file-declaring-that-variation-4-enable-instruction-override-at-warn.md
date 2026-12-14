# feat(agent-lint): enable instruction-override at warn in the root config with its seven current-tree hits standing

**Complexity: 1/10** — 1 added production line in 1 existing file, 2 requirements, 2 verification scenarios (p=3.21)

## Goal

Turn the registered `instruction-override` rule on for the repository tree by adding it to the root `agent-lint.config.json` at `warn`, and prove by the repository's own lint run that exactly the seven genuine hits the source plan names appear as warnings with no other change. Source plan: `./product/plans/complete/add-an-instruction-override-warn-rule-to-agent-lint-that-warns-when-an-instruction-file-overrides-a-referenced-instruction-file-without-the-referenced-file-declaring-that-variation.md`. This subplan depends on `add-an-instruction-override-warn-rule-to-agent-lint-that-warns-when-an-instruction-file-overrides-a-referenced-instruction-file-without-the-referenced-file-declaring-that-variation-3-instruction-override-rule-and-registration.md` (and, through it, on the matcher and target subplans), using the rule exactly as that subplan delivered it.

## Requirements

1. Root-config enablement (source requirement 2, root half): the rule runs at `warn` in the root `agent-lint.config.json` as an entry object, alongside the other warn rules. The no-config default half is owned by the preceding subplan.
2. Landing state (source requirement 28): the rule lands at warn with no cleanup pass: `npm run lint:agents` exits 0 with exactly seven `instruction-override` warn lines on the current tree — `ai/tasks/planning/decompose-plan.md:69` "skipping its `Step 0 — Prepare the workspace`" (attributed to `ai/tasks/planning/improve-plan.md` named earlier in the same sentence), `ai/tasks/feature/build-a-feature.md:157` "override only its complexity-7 cutoff", `ai/tasks/feature/build-a-complex-feature.md:134` "override only its complexity-7 cutoff", `ai/tasks/research/find-bugs.md:11` "This overrides the repository's output-capture convention for this task" over `ai/shared/agents.md` (read at the start of the same paragraph), `ai/tasks/feature/build-a-complex-feature.md:98` "This overrides `build-a-feature.md` Forbidden 1", `ai/shared/agents.md:23` "This overrides AGENTS.md's "Capturing command output" guidance", and `ai/tasks/take-documentation-screenshots.md:13` "This overrides AGENTS.md's "Capturing command output" guidance" — alongside the other warn rules' existing hits, and parameterizing those targets is follow-up cleanup through the fix recipe in the final subplan.

## Design decisions

- The root config gains exactly one entry, `"instruction-override": { "severity": "warn" }`, as the last entry in `rules`, immediately after `"generic-instruction": { "severity": "warn" }` at `agent-lint.config.json:22`, and carrying no options, matching requirement 3 of the preceding subplan (the rule accepts none). The last placement is decided here, not left to taste, because enabled order follows config-entry order (`agent-lint/src/run-cli.ts:71` "`for (const [id, setting] of Object.entries(rules)) {`"), so it fixes this rule's whole-run findings after `duplicate-block-across-files`' (Assumption 1).
- Any count other than exactly seven, or any line outside the seven named sites, is a rule defect to fix in the `instruction-override` rule folder delivered by the earlier subplans, never a reason to edit the seven sites or narrow the constructions beyond the source plan. Such a contingent fix is bounded to that folder — its modules `blocks.ts`, `vocabulary.ts`, `constructions.ts`, `candidates.ts`, `targets.ts`, and `rule.ts`, plus `declarations.ts` and `reporting.ts` if those contingency extractions were taken, and their colocated tests and fixtures — correcting them to the source plan's and the earlier subplans' definitions, with a test in that folder pinning the corrected case; it touches no site file, no other rule, `segmentBlocks`, or the root config beyond the single entry above. The fix and its test land in this subplan's own commit together with the config entry, so that commit is green by itself rather than depending on a later cleanup. If reaching exactly seven would require anything outside that bound, stop and report the defect instead of widening it.
- No site on the current tree is parameterized in this subplan: the seven warnings stand so reviewers see the rule's real first run, and cleanup follows the fix recipe added by the final subplan.
- The seven added warn lines are this subplan's intentional output change (requirement 2), not a preserved-behavior regression: this subplan changes no rule code in the expected path, so the existing rules keeping their exact reports where the new rule adds findings stays owned by the preceding subplan's Preserved behavior 1, and a contingent fix under the bound above must conform to that same entry. The warn-only exit 0 contract is Assumption 2.

## Preserved behavior

None found

## Assumptions

1. The root configuration sets seven rules to error and four to warn today, with no `instruction-override` entry — `agent-lint.config.json:5` "`\"broken-relative-link\": { \"severity\": \"error\" }`" through `:22`.
2. A warn finding never fails the run: exit codes are driven by error-severity findings and config errors, as every existing warn rule's hits already demonstrate on this tree — `agent-lint/README.md:130` "`0`: no error-severity violation was found. This includes runs with warnings only." through `:132` "`2`: a config error or an internal failure."

## Existing functionality

1. The root configuration's warn entries, beside which the new entry sits — `agent-lint.config.json:12` "`\"duplicate-instruction\": { \"severity\": \"warn\" }`" through `:22`.
2. The `lint:agents` script, which builds agent-lint through `build:agent-lint` and runs the built CLI against the root config, reused unchanged as this subplan's verification run — `package.json:28` "`\"lint:agents\": \"npm run build:agent-lint && node agent-lint/dist/cli.js\"`".
3. Enabled order following config-entry order, with whole-run rules running after the per-file loop in that order, reused for the placement decided above — `agent-lint/src/run-cli.ts:71` "`for (const [id, setting] of Object.entries(rules)) {`" building the enabled list and `agent-lint/src/lint.ts:70` "`for (const { rule, severity, options } of enabled) {`" running each `checkAll` after the loop.

## Implementation steps

Install agent-lint's own dependencies first: audit with `$janissary/scripts/run.mjs check-malicious-package --audit ./agent-lint/package-lock.json`, then `npm ci --prefix agent-lint --ignore-scripts`. Every step's build command is `$janissary/scripts/run.mjs check-diff` plus `npm --prefix agent-lint run build`, `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint test`, all green.

1. **Enable the rule at warn and verify the seven hits.** Add `"instruction-override": { "severity": "warn" }` to the root `agent-lint.config.json` as the last `rules` entry, immediately after `generic-instruction` (Design decisions). Run `npm --prefix agent-lint run build`, `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint test`, then `npm run lint:agents` and expect exit 0 with exactly the seven warn lines of requirement 2 — their `file` fields exactly the seven site files named there — alongside the other warn rules' existing hits and no new line kinds and no error-severity line. Any other count is a rule defect: fix it only within the bound in the Design decisions, in the `instruction-override` rule folder with a pinning test there, never by editing the seven sites or narrowing the constructions, and rerun until the count is exactly seven, all within this step's commit so the commit passes by itself. Build: `$janissary/scripts/run.mjs check-diff` plus the agent-lint scripts.

## UI design

1. **Command line.** Enabling the rule changes the repository run's NDJSON stream only by adding its seven warn lines after the per-file findings and after `duplicate-block-across-files`' whole-run findings (the last-entry placement of the Design decisions puts this rule last in enabled order among the whole-run rules), in linted file order then text order within a file, each with the same seven fields as every other rule. The run still exits 0, and no flag, prompt, colour, or summary line is added. This is the user-visible surface of the whole feature; it is delivered here, at the root-config level, after the preceding subplan delivered the rule behind its fixture config and defaults.

## Tests

No new automated test file for the config entry itself: the rule's behavior is fully pinned by the preceding subplans' tests, and testing practices forbid automated coverage of files under `ai/`, so the seven real hits on the current tree (requirement 2) are verified by the two manual `lint:agents` scenarios in Verification rather than by a test asserting on `ai/` content. The package test suite still runs green as part of every build command above; it re-pins the earlier subplans' behaviors through their fixture configs and the no-config defaults — including `agent-lint/src/run-cli.test.ts:80` "exits 0 with warn lines for the warn config", the existing pin for Assumption 2's warn-only exit 0 — but it does not by itself pin the root-config seven, which only the manual runs pin. The one exception is a contingent rule-folder fix under the Design decisions bound: that fix adds or adjusts its pinning test in the `instruction-override` folder in the same commit, rather than a new test file here.

## Out of scope

- Parameterizing the seven genuine sites on the current tree in this change: the rule lands at warn with those hits standing, and the cleanup runs later through the fix task's new recipe.
- The spec, README, and fix-recipe documents, including the corrected rule counts the enablement makes true: the final subplan owns those.
- Any change to severities, options, or file selection for the existing rules in the root config.
- Correcting a wrong hit count by editing any of the seven site files, any other rule, `segmentBlocks`, or by narrowing or widening the constructions beyond the source plan: a contingent correction stays inside the `instruction-override` folder bound of the Design decisions, and anything beyond it is reported as a blocker, not landed here.
- Landing the temporary Step 0 declaration of Verification check 2: it is a verification-only edit to `ai/tasks/planning/improve-plan.md`, reverted before this subplan's commit.

## Verification

Run `$janissary/scripts/run.mjs check-diff`, then `npm --prefix agent-lint run build`, `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint test`, all green.

Manual check, from the repository root:

1. Run `npm run lint:agents`. Expect exit 0, no error-severity line, and exactly seven `instruction-override` warn lines whose `file` fields are exactly the seven site files named in requirement 2 (a count of seven naming any other file also fails), alongside the other warn rules' existing hits and no new line kinds. Any other count means a construction, resolution base, or exemption diverged from the source plan, and the lines name the file and matched text to check by hand.
2. Temporarily add one plain-prose sentence (outside any code span or fence) to `ai/tasks/planning/improve-plan.md` that itself declares the variation in the shape the exemption reads: an input marker ("called by another"), a variation marker ("skip"), and the tokens "Step" and "0" all in that one sentence, so the target's own text now declares a Step 0 skip. Rerun `npm run lint:agents`. Expect the decompose-plan `instruction-override` line to disappear and the count to drop to six, proving the exemption reads the target's own text; then revert the temporary sentence, confirm the count returns to seven, and leave the reverted file out of this subplan's commit.
