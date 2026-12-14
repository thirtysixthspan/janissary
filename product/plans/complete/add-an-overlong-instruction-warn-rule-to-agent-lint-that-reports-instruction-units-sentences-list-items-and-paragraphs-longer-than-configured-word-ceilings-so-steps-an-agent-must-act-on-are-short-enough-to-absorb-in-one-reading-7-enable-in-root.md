# Overlong instruction 7 — enable the rule at warn in the root configuration

**Complexity: 2/10** — a six-line config entry with 5 requirements and 5 scenarios (p=4.22).

Source plan: `./product/plans/complete/add-an-overlong-instruction-warn-rule-to-agent-lint-that-reports-instruction-units-sentences-list-items-and-paragraphs-longer-than-configured-word-ceilings-so-steps-an-agent-must-act-on-are-short-enough-to-absorb-in-one-reading.md`. Depends on: `add-an-overlong-instruction-warn-rule-to-agent-lint-that-reports-instruction-units-sentences-list-items-and-paragraphs-longer-than-configured-word-ceilings-so-steps-an-agent-must-act-on-are-short-enough-to-absorb-in-one-reading-6-sentence-check.md`.

## Goal

Turn the rule on for the repository's own instruction files: add its entry to the root `agent-lint.config.json` with `"severity": "warn"` and the three thresholds at their defaults, then confirm the source plan's landing expectation: exit 0, no error line, and the expected 19 new warn findings (9 sentences, 9 list items, 1 paragraph). The count is an expectation to recheck against the tree, not a number to tune the rule toward.

## Requirements

1. The root `agent-lint.config.json` gains an `overlong-instruction` entry with exactly four keys: `"severity": "warn"`, `sentence_max_words: 100`, `list_item_max_words: 200`, and `paragraph_max_words: 400`; every other rule entry and the `files` and `ignores` lists stay unchanged in content and order (source Requirement 2, configuration half).
2. `npm run lint:agents` from the repository root exits 0, prints no line with `"severity":"error"`, and prints exactly 19 new `overlong-instruction` warn lines at the defaults: 9 `Overlong sentence`, 9 `Overlong list item`, and 1 `Overlong paragraph`. "New" means absent from the same command's output before the entry was added; this rule is the only new source of findings. The expected concentration is `ai/tasks/fix-agent-linter-warnings.md`'s opening sentences, `ai/tasks/feature/build-a-complex-feature.md`'s step items, and `ai/tasks/research-a-product-question.md`'s paragraphs (source Requirement 29).
3. If the observed count or breakdown differs from Requirement 2, recheck it against which long units remain using the rule's own word counting: verify each reported line against its unit's source text and the `<n>` in its message, and check each expected unit that no longer reports in the three files named above. Never change a threshold, the segmentation, or the config to reach 19; record the observed breakdown and the reason for the difference in the pull request description.
4. Enabling the rule adds only `overlong-instruction` lines: every line the run printed before the entry is still printed after it, in the same relative order, with the same `ruleId`, `file`, `line`, `column`, `severity`, and `message`.
5. `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint test` pass, and `$janissary/scripts/run.mjs check-diff` passes for the change; check-diff selects no typecheck or test check for `agent-lint/`, and the root ESLint config ignores it, so the package scripts are the real gate (source Requirement 30).

## Design decisions

- Place the entry after `duplicate-block-across-files` and before `filler-phrase`, matching the order the registry and the rest of the config already use and keeping the option-bearing rules together.
- Write the entry one key per line in the order `severity`, `sentence_max_words`, `list_item_max_words`, `paragraph_max_words`, like the `duplicate-block-across-files` entry: subplan 8 copies this exact shape into the README example, so the two can be compared by eye.
- Pin all three options at their defaults in the root config, as the source requires: the entry documents the ceilings in one place, so a later tuning changes the config, not a code default.
- Never encode the 19 in the rule, a test, or the config. The rule has no count constant, and the landing run with its recheck is the only place the number appears.
- Do not fix the 19 warns here. The source plan keeps them standing and hands cleanup to `ai/tasks/fix-agent-linter-warnings.md` under its new recipe; editing long units in this change would mix a rule landing with a mass prose rewrite and could hide a miscount.
- Add no script, summary line, or ignore entry. The NDJSON stream stays the only surface.

## Preserved behavior

None found.

## Assumptions

1. The root configuration is `agent-lint.config.json` at the repository root and points the linter at the instruction tree and `AGENTS.md` — `agent-lint.config.json:2` "`\"files\": [\"ai/**/*.md\", \"AGENTS.md\"],`".
2. With the root `agent-lint.config.json` present, the CLI runs only the rules listed in its `rules` map, each with that entry's severity and options, so adding one entry enables the rule at the root — `agent-lint/src/run-cli.ts:127` "`const defaultConfigPath = path.resolve(workingDirectory, 'agent-lint.config.json');`" and `agent-lint/src/run-cli.ts:100` "`const base = configured ? enabledFromRules(configured, registry) : enabledByDefault(registry);`".
3. The root `lint:agents` script builds agent-lint and then runs its CLI against that config, so the entry is exercised without a separate CLI invocation — `package.json:28` "`\"lint:agents\": \"npm run build:agent-lint && node agent-lint/dist/cli.js\"`".
4. The agent-lint package exposes `build`, `typecheck`, `test`, and `lint` scripts, run with `npm --prefix agent-lint run <script>` — `agent-lint/package.json:7` "`\"build\": \"tsc -p tsconfig.json\"`" through `agent-lint/package.json:10` "`\"lint\": \"eslint .\"`".
5. `check-diff` runs typecheck only for root `src/` and `web/` changes and tests only for `src/`, `scripts/`, and `web/` changes, so an `agent-lint/` edit gets neither from it — `scripts/diff-checks.mjs:48` "`const touchesSrc = files.some((f) => f.startsWith('src/'));`" and `scripts/diff-checks.mjs:52` "`const touchesScripts = files.some((f) => f.startsWith('scripts/'));`".
6. The root ESLint config ignores `agent-lint/`, so check-diff's lint pass does not lint it either — `eslint.config.mjs:210` "`ignores: ['dist/', 'temp/', 'web/dist/', 'node_modules/', '**/.janissary/', '**/coverage/', 'scripts/docs-screenshots/fixtures/', 'documentation/.vitepress/', 'chrome-extension/', 'agent-lint/'],`".
7. Subplan 4 registers the rule in `ruleRegistry` and `defaultRuleSeverities` at `warn` and pins the parity map (`add-an-overlong-instruction-warn-rule-to-agent-lint-that-reports-instruction-units-sentences-list-items-and-paragraphs-longer-than-configured-word-ceilings-so-steps-an-agent-must-act-on-are-short-enough-to-absorb-in-one-reading-4-rule-block-checks.md` Requirement 12), and subplan 6 completes its sentence check, so the root entry alone enables all three checks at `warn` — `agent-lint/src/rule-registry.ts:14` "`export const ruleRegistry: Record<string, Rule> = {`" and `agent-lint/src/rule-registry.ts:32` "`export const defaultRuleSeverities: Partial<Record<string, Exclude<Severity, 'off'>>> = {`".

## Existing functionality

1. The root configuration's rules map and its option-bearing entry shape, to extend in place — `agent-lint.config.json:4` "`\"rules\": {`" and `agent-lint.config.json:13` "`\"duplicate-block-across-files\": {`".
2. The `lint:agents` script that builds and runs the linter against the root config — `package.json:28` "`\"lint:agents\": \"npm run build:agent-lint && node agent-lint/dist/cli.js\"`".
3. The NDJSON finding shape with `ruleId`, `explanation`, `file`, `line`, `column`, `severity`, and `message` — `agent-lint/src/lint.ts:39` "`\`\${JSON.stringify({`".

## Implementation steps

Install agent-lint's own dependencies first when they are absent: audit with `$janissary/scripts/run.mjs check-malicious-package --audit ./agent-lint/package-lock.json`, then `npm ci --prefix agent-lint --ignore-scripts`. Root `check-diff` selects no typecheck or test check for `agent-lint/`, and the root ESLint config ignores that directory (Assumptions 5–6), so every step's build command is `$janissary/scripts/run.mjs check-diff` plus `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint test`, all green.

1. Run `npm run lint:agents` before the edit and keep its output as the baseline. Add the `overlong-instruction` entry with `warn` and the three defaults to `agent-lint.config.json` in the shape Design decisions fixes, and change nothing else in the file. Build with `$janissary/scripts/run.mjs check-diff` plus the agent-lint scripts above, then run `npm run lint:agents` again: confirm Requirement 2's exit 0, no error line, and 19-line breakdown, and Requirement 4's unchanged baseline lines. If the breakdown differs, follow Requirement 3 rather than adjusting anything to reach 19, and record the observed breakdown in the pull request description.

## Tests

No new automated test. The root configuration is exercised by the landing run in Requirement 2, and the rule's own behavior is covered by subplans 4–6. The entry's presence is deliberately not pinned by a test: its thresholds are meant to be tuned in the config, so a test duplicating them would need changing on every tuning, and a malformed entry already fails `lint:agents` in CI. `scripts/ci-workflow.test.mjs:44` "has an agent-lint job that installs its dependencies and runs lint:agents in order" keeps the CI invocation this entry runs under intact.

## Out of scope

- Splitting or editing the 19 warned instruction units; `ai/tasks/fix-agent-linter-warnings.md` is the cleanup vehicle.
- Companion documentation; the next subplan owns it.
- Changing any threshold away from its default.
- Adding `lint:agents` to `check-diff` or any root script; `scripts/ci-workflow.test.mjs` keeps agent-lint out of the root build, lint, test, check, and check:full scripts, and the package scripts stay the gate for this change.

## Verification

Run `$janissary/scripts/run.mjs check-diff`, then `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint test`, then `npm run lint:agents` from the repository root. Expect exit 0, no error-severity line, and exactly 19 `overlong-instruction` warns: 9 `Overlong sentence`, 9 `Overlong list item`, 1 `Overlong paragraph`. Any other count means a unit was miscounted or the tree moved; the lines name the file, line, and word count to check by hand, and Requirement 3 says how to recheck without forcing the number. An error line or exit 1 means the entry is malformed or a pre-existing error surfaced: compare with the baseline run taken before the entry.
