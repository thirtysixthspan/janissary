# fix(ai): fix broken task references and enable missing-task-reference at the root

**Complexity: 2/10** — 1 production line added, 1 production file edited, 7 requirements, 2 verification scenarios (p=3.90)

## Goal

Source plan: `./product/plans/complete/add-a-missing-task-reference-rule-to-agent-lint-so-a-markdown-file-referenced-in-backticks-or-by-an-executereaddelegate-instruction-must-exist.md` (Complexity 7/10). This is subplan 5 of 6 and depends on `add-a-missing-task-reference-rule-to-agent-lint-so-a-markdown-file-referenced-in-backticks-or-by-an-executereaddelegate-instruction-must-exist-4-case-hints-janissary-root-and-git-ignore.md`. Fix the genuinely broken references the new rule finds in `ai/` today and enable the rule at `error` in the root config, so `npm run lint:agents` still exits 0 on the tree with the rule active. This carries source Implementation step 4 and requirements 2 (root-config half), 23, 24, and 25.

## Requirements

1. The root `agent-lint.config.json` gains `"missing-task-reference": { "severity": "error" }`, placed after `broken-relative-link` (source requirement 2, root-config half, completing subplan 3's defaults half).
2. In `ai/tasks/research/find-feature-gaps.md` and `ai/tasks/research/find-feature-ideas.md`, the backticked `feature/build-a-feature.md` and `feature/plan-a-new-feature.md` become `ai/tasks/feature/build-a-feature.md` and `ai/tasks/feature/plan-a-new-feature.md` (source requirement 24).
3. In `ai/tasks/hygiene/improve-namespacing.md`, the backticked link text `../guidelines/imports-and-barrel-files.md` becomes `../../guidelines/imports-and-barrel-files.md`, matching the link's own destination, which is unchanged (source requirement 24).
4. The example argument `product/plans/ready/example.md` in `ai/tasks/feature/create-a-feature-map.md` becomes the placeholder `product/plans/ready/<plan>.md` (source requirement 24).
5. `./product/plans/ready/sql-path.md` in `ai/tasks/feature/plan-a-new-feature.md` becomes `./product/plans/complete/sql-path.md`, and the sentence calls it a completed plan rather than "the plan currently in `ready/`" (source requirement 24).
6. `ai/tasks/fix-agent-linter-warnings.md` gains no recipe for this rule and is not edited, so it still acts only on warn findings and stops on errors (source requirement 23).
7. The `agent-lint` package builds, typechecks, lints, and tests green on its own scripts, and `npm run lint:agents` from the repository root exits 0 with the rule enabled. Any further hit found then is fixed in the referring file when it is a genuine broken reference, or, when it is a proven example or placeholder, rewritten into a form the rule's skip rules already cover, never by narrowing the rule to `ai/` paths (source requirement 25).

## Design decisions

- The five text fixes land before the config entry within this subplan, so every checkpoint is green: with the fixes in and the rule still root-disabled, `lint:agents` passes trivially; adding the config entry last makes the same run pass because no genuine broken reference remains.
- Fixes are made in the referring files, never in the rule: the rule's extraction, skip, and resolution behavior settled by subplans 2–4 must not be narrowed, given an ignore list, or taught example wording such as "e.g." or "create" to make the tree pass. The one example hit (requirement 4) is rewritten as a placeholder the existing skip rules already cover, namely a token containing `<` and `>`.
- `ai/tasks/fix-agent-linter-warnings.md` is left untouched even though the new rule produces error findings: that playbook acts only on warn findings by design, and error findings are a different job. Recording no recipe is the settled answer, not an oversight.

## Preserved behavior

None found. No behavior that must continue is pinned by an existing test, and none may be added for `ai/` text: `ai/guidelines/testing-practices.md` forbids automated coverage of files under `ai/`. Per the plan template, a behavior with no existing test is omitted here rather than listed without a pinning test; the behaviors this subplan must not break — the warnings playbook still acting only on warn findings (requirement 6) and the meaning of the five edited `ai/` passages (requirements 2–5) — are therefore carried as requirements above and verified by reading, and no requirement to write an `ai/` test is added because that coverage is forbidden. Enabling the rule is new behavior (requirements 1 and 7), not preserved behavior.

## Assumptions

1. The warnings playbook acts only on warn findings and lists errors without fixing them — `ai/tasks/fix-agent-linter-warnings.md:51` "Act only on findings with `\"severity\":\"warn\"`".
2. The find-feature-gaps playbook names `feature/build-a-feature.md` and `feature/plan-a-new-feature.md` in backticks without the `ai/tasks/` prefix — `ai/tasks/research/find-feature-gaps.md:3` "(`feature/build-a-feature.md`, `feature/plan-a-new-feature.md`)".
3. The find-feature-ideas playbook names the same pair in backticks without the `ai/tasks/` prefix — `ai/tasks/research/find-feature-ideas.md:3` "(`feature/build-a-feature.md`, `feature/plan-a-new-feature.md`)".
4. The namespacing playbook's backticked link text is one `../` short of its own link destination — `ai/tasks/hygiene/improve-namespacing.md:128` "[`../guidelines/imports-and-barrel-files.md`](../../guidelines/imports-and-barrel-files.md)".
5. The feature-map playbook's standalone example passes `product/plans/ready/example.md` as an argument — `ai/tasks/feature/create-a-feature-map.md:7` "`execute ./ai/tasks/feature/create-a-feature-map.md product/plans/ready/example.md`".
6. The plan-a-new-feature playbook presents `./product/plans/ready/sql-path.md` as the plan currently in `ready/` — `ai/tasks/feature/plan-a-new-feature.md:91` "`./product/plans/ready/sql-path.md` is the plan currently in `ready/`".
7. CI runs agent-lint only through `npm run lint:agents` after installing agent-lint's dependencies — `.github/workflows/ci.yml:71` "`npm ci --prefix agent-lint`", so a green root run is the acceptance gate that matters.
8. The root config's first rule is `broken-relative-link` at `error`, so the new entry goes immediately after it — `agent-lint.config.json:5` "`"broken-relative-link": { "severity": "error" }`".

## Existing functionality

1. The completed rule from subplans 3–4 (created by `add-a-missing-task-reference-rule-to-agent-lint-so-a-markdown-file-referenced-in-backticks-or-by-an-executereaddelegate-instruction-must-exist-3-missing-task-reference-rule-core.md`), whose skip rules (placeholder characters, link destinations, gitignored scratch paths) define the only forms a rewritten example may take — `agent-lint/src/rules/missing-task-reference/rule.ts`.
2. The root lint entry point that builds agent-lint and runs it against `agent-lint.config.json` — `package.json:28` "`"lint:agents": "npm run build:agent-lint && node agent-lint/dist/cli.js"`", exercised by every build check below.

## Implementation steps

Install agent-lint's own dependencies first: audit with `$janissary/scripts/run.mjs check-malicious-package --audit ./agent-lint/package-lock.json`, then run `npm ci --prefix agent-lint --ignore-scripts`. Root `check-diff` does not cover `agent-lint/`, and this subplan changes no agent-lint source, so each step's build check is `$janissary/scripts/run.mjs check-diff` plus `npm run lint:agents` exiting 0; Verification additionally runs the agent-lint package's own scripts once, as requirement 7's first clause requires.

1. Apply the five `ai/` text fixes (requirements 2–5), in the referring files only: in `ai/tasks/research/find-feature-gaps.md` and `ai/tasks/research/find-feature-ideas.md`, `feature/build-a-feature.md` and `feature/plan-a-new-feature.md` become `ai/tasks/feature/build-a-feature.md` and `ai/tasks/feature/plan-a-new-feature.md`; in `ai/tasks/hygiene/improve-namespacing.md`, the backticked link text `../guidelines/imports-and-barrel-files.md` becomes `../../guidelines/imports-and-barrel-files.md`, matching the link's own destination, which is unchanged; in `ai/tasks/feature/create-a-feature-map.md`, the example argument becomes `product/plans/ready/<plan>.md`; in `ai/tasks/feature/plan-a-new-feature.md`, `./product/plans/ready/sql-path.md` becomes `./product/plans/complete/sql-path.md` and the sentence calls it a completed plan rather than the plan currently in `ready/`, with the rest of that sentence unchanged. Build: `$janissary/scripts/run.mjs check-diff` plus `npm run lint:agents` exiting 0 (the rule is not root-enabled yet, so this proves the text edits broke nothing else).
2. Add `"missing-task-reference": { "severity": "error" }` to the root `agent-lint.config.json` after `broken-relative-link`, run `npm run lint:agents`, and resolve any further hit per requirement 7. Build: `$janissary/scripts/run.mjs check-diff` plus `npm run lint:agents` exiting 0 with no `missing-task-reference` line.

## UI design

1. **Command line.** Enabling the rule at the root changes observable behavior of `npm run lint:agents` only for files with missing references: each missing reference becomes one NDJSON `error` line and the run exits 1 instead of 0. On the fixed tree the run prints no such line and exits 0, and the manual rename check under Verification shows the failure shape. No flag, prompt, or colour is added.

## Tests

No automated test covers files under `ai/`, per `ai/guidelines/testing-practices.md`, and this subplan adds no `ai/` test because that coverage is forbidden. It changes no agent-lint source, so the agent-lint suite is unaffected except that it must remain green; because root `check-diff` does not cover `agent-lint/`, Verification runs the agent-lint package's own scripts explicitly rather than claiming the build check covers them. The five text fixes (requirements 2–5) and the unchanged warnings playbook (requirement 6) are verified by `npm run lint:agents` (requirement 7) and by reading the five referring files. The two scenarios Verification must demonstrate are the fixed tree exiting 0 with no `missing-task-reference` line, and the temporarily renamed `ai/shared/agents.md` exiting 1 with one such line per reference to it.

## Out of scope

- Any change to the rule, extractor, masking, resolution, registration, or defaults from subplans 1–4, including narrowing the rule to `ai/` paths, adding options or ignore lists, or skipping lines by example or creation wording.
- Editing `ai/tasks/fix-agent-linter-warnings.md`.
- Spec and README documentation; subplan 6.
- Adding agent-lint's own tests to CI.

## Verification

Run `$janissary/scripts/run.mjs check-diff`, then `npm --prefix agent-lint run build`, `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint test`, all green, then `npm run lint:agents` from the repository root. Expect exit 0 and no `missing-task-reference` line; a line naming one of the five fixed files means a text fix is incomplete. Manual check: temporarily rename `ai/shared/agents.md` to `ai/shared/agents-x.md` and rerun `npm run lint:agents`. Expect exit 1 and one `missing-task-reference` error line per backticked or prose reference to `ai/shared/agents.md`, each with `Referenced file not found: ai/shared/agents.md` (or the reference's own spelling, such as `./ai/shared/agents.md`), alongside `broken-relative-link` lines for any Markdown link to it. Rename it back and rerun to confirm exit 0. Then read `ai/tasks/fix-agent-linter-warnings.md` and confirm it is unchanged and still stops on error-severity findings.
