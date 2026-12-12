# Add the unclosed-code-fence rule to agent-lint

**Complexity: 3/10** — ~25 added production lines, 2 existing files edited, 4 requirements, 6 scenarios (p=4.63)

Source plan: `./product/plans/complete/5-new-agent-lint-rules.md`. This is subplan 2 of 6; it depends on `5-new-agent-lint-rules-1-shared-position-and-fence-scan.md`, whose exported `unclosedFenceOffset` helper in `agent-lint/src/markdown/mask-code.ts` and exported `positionAt` from `agent-lint/src/markdown/position.ts` it uses.

## Goal

Add the `unclosed-code-fence` rule so an unclosed fenced code block is reported instead of silently swallowing the rest of the rendered file and hiding it from every masked rule. This is step 2 of the source plan: one new rule module following `broken-relative-link`, its registry entry, its root-config entry at `"error"`, its tests and fixture, and its spec and README sections, landing green on its own.

## Requirements

1. A rule with id `unclosed-code-fence` (source requirement 6 slice) reports a top-level fence still open at end of file once, at the line and column of the fence's first backtick or tilde, with exactly the message `Code fence is never closed; the rest of the file is treated as code` (source requirements 3 and 17). It takes its fence state from `unclosedFenceOffset` in `agent-lint/src/markdown/mask-code.ts`, delivered by `5-new-agent-lint-rules-1-shared-position-and-fence-scan.md`, which takes the full text and returns the 0-based string index of the first fence character still open at end of file as a number, or `null` when no fence is open (never `undefined` or `-1`); it reports nothing on `null` and otherwise converts the returned number via `positionAt(text, index)` exported from `agent-lint/src/markdown/position.ts` by that same subplan, so the column points past any up-to-three-space indent to the first fence character.
2. A closing fence may be followed by spaces or tabs, so a fence whose closing line ends in a tab is closed and is not reported (source requirement 18 slice, delivered by subplan 1 and pinned here end to end).
3. The rule is registered in `ruleRegistry` under its id with its explanation (source requirements 7 and 27 slice, see Design decisions for the exact explanation text owned by this subplan). A rule absent from a config's `rules` does not run, per existing config semantics.
4. The root `agent-lint.config.json` enables `unclosed-code-fence` at `"error"` together with `broken-relative-link`, the previously enabled rule (source requirement 8 slice). `npm run lint:agents` from the repository root, with every rule enabled so far, prints nothing and exits 0 on the current tree (source requirement 9 slice); the CI `agent-lint` job is the check that must pass.
5. `product/specs/agent-lint.md` gains one section for this rule stating what it reports and does not report, and `agent-lint/README.md`'s `## Rules` section documents it in the same shape as `broken-relative-link` — a `### \`unclosed-code-fence\`` heading, an `Explanation:` line, and `It reports:` / `It does not report:` bullets (source requirement 28 slice). The README stops claiming this release has exactly one rule, and its root-config example lists every rule registered so far, `broken-relative-link` and `unclosed-code-fence`, each at `"error"`; later subplans extend that example to all six.
6. An unclosed fence still masks the rest of the file for `broken-relative-link` and for the masked rules added later, matching the spec's "An unclosed fence covers the rest of the file"; this subplan does not unmask text after an unclosed fence.

## Design decisions

- The rule is its own module `agent-lint/src/rules/unclosed-code-fence.ts` implementing the existing `Rule` contract, following `broken-relative-link`, per the source plan's design decisions. Rules do not coordinate: one defect may be reported by more than one rule, and `broken-relative-link` is not changed by this subplan. It consumes subplan 1's exported `unclosedFenceOffset` in `agent-lint/src/markdown/mask-code.ts`, which takes the full text and returns the 0-based string index of the first fence character still open at end of file as a number, or `null` when no fence is open (never `undefined` or `-1`); it reports nothing on `null` and otherwise converts the returned number via `positionAt(text, index)` exported from `agent-lint/src/markdown/position.ts` by `5-new-agent-lint-rules-1-shared-position-and-fence-scan.md`. Its relative imports carry the `.js` extension, as in `agent-lint/src/rules/broken-relative-link.ts:4` `from '../markdown/mask-code.js'`.
- No runtime dependency is added; the package uses only Node.js built-ins at runtime.
- The explanation is exactly `Every fenced code block must be closed.` (source requirement 27 slice).
- The observable line for a file `main.md` whose line 5 is an unclosed fence is: `{"ruleId":"unclosed-code-fence","explanation":"Every fenced code block must be closed.","file":"main.md","line":5,"column":1,"severity":"error","message":"Code fence is never closed; the rest of the file is treated as code"}`.

## Preserved behavior

1. `maskCode` output is unchanged except that a closing fence followed by a tab now closes (source Preserved behavior 1, shared with subplan 1 which delivers the change; this subplan pins it through the new rule). An unclosed fence still masks to end of file for the other rules. Regression never allowed: a fence-scan change that makes `broken-relative-link` start or stop checking a link, except that a tab-trailed closer now closes. Pinning tests: `agent-lint/src/markdown/mask-code.test.ts` "masks to end of file for an unclosed fence" and "does not close on a closing line with extra text".
2. Config semantics are unchanged: a rule absent from `rules` never runs, and an unknown rule id is a config error (source Preserved behavior 4, shared with subplans 3 to 6, which each add one registry entry the same way). Regression never allowed: this rule running when absent from `rules`, or the registry change letting an unknown id through as valid. Pinning test: `agent-lint/src/config.test.ts` "reports an unknown rule id".
3. Each violation is one NDJSON line with exactly the fields `ruleId`, `explanation`, `file`, `line`, `column`, `severity`, `message`, in that order (source Preserved behavior 5, shared with subplans 3 to 6). Regression never allowed: a new field added, a field dropped, or the field order changed. Pinning test: `agent-lint/src/lint.test.ts` "writes the exact NDJSON line and hands the stub the LintFile".

## Assumptions

1. A rule is an object with `id`, `explanation`, and `check(file, report)`, and `report(line, column, message)` emits one violation: `agent-lint/src/rule.ts:12` `export interface Rule`, `:8` `export type Report`.
2. Rules are looked up by id in `agent-lint/src/rule-registry.ts:4` `export const ruleRegistry: Record<string, Rule>`, and a config naming an absent id is a config error at `agent-lint/src/config.ts:70` `` `unknown rule id "${id}"` ``.
3. Enabled rules run in the order the config lists them: `agent-lint/src/run-cli.ts:57` `for (const [id, severity] of Object.entries(config.rules))`.
4. Subplan `5-new-agent-lint-rules-1-shared-position-and-fence-scan.md` has delivered the exported `unclosedFenceOffset` in `agent-lint/src/markdown/mask-code.ts`, taking the full text and returning the 0-based string index of the first fence character still open at end of file as a number, or `null` when no fence is open (never `undefined` or `-1`), `positionAt(text, index)` exported from `agent-lint/src/markdown/position.ts`, and tab-trailed closing fences.
5. The root config today enables only `broken-relative-link` at `agent-lint.config.json:5` `"broken-relative-link": "error"`, and the CI `agent-lint` job runs `npm run lint:agents` at `.github/workflows/ci.yml:72`.
6. The root `check-diff` does not lint, typecheck, or test the self-contained `agent-lint/` package; its own scripts do: `agent-lint/package.json:8` `"typecheck"`, `:9` `"test"`, `:10` `"lint"`.
7. The current tree has zero hits for this rule in the files the root config lints — `"files": ["ai/**/*.md", "AGENTS.md"]` at `agent-lint.config.json:2` (source plan Assumption 13).

## Existing functionality

1. `unclosedFenceOffset` in `agent-lint/src/markdown/mask-code.ts` and `positionAt(text, index)` in `agent-lint/src/markdown/position.ts`, both delivered by `5-new-agent-lint-rules-1-shared-position-and-fence-scan.md`, which this rule consumes; it does not re-walk fences itself. `unclosedFenceOffset` takes the full text and returns the 0-based string index of the first fence character still open at end of file as a number, or `null` when no fence is open (never `undefined` or `-1`); the rule reports nothing on `null` and otherwise converts the returned number via `positionAt`. Today that logic is `agent-lint/src/markdown/mask-code.ts:14` `function fenceRun` and `:40` `function isClosingFence`, with the position computation at `agent-lint/src/markdown/link-destinations.ts:194` `function positionAt` before its move to `agent-lint/src/markdown/position.ts`.
2. The rule contract and registry: `agent-lint/src/rule.ts:12` `Rule` and `agent-lint/src/rule-registry.ts:4` `ruleRegistry`, following `agent-lint/src/rules/broken-relative-link.ts:168` `brokenRelativeLink`.
3. NDJSON emission: `agent-lint/src/lint.ts:16` `export function lintFiles` writes the seven fields, in order from `:41` `ruleId: rule.id` through `:47` `message`, for each `report` call; this rule emits through it unchanged.
4. The rule test pattern: `agent-lint/src/rules/broken-relative-link.test.ts:23` `function runFixture` runs a fixture directory through `runCli` with recording I/O, and `:50` `function runRuleDirectly` calls `check` directly on inline text.

## Implementation steps

1. Add `agent-lint/src/rules/unclosed-code-fence.ts` using `unclosedFenceOffset` in `agent-lint/src/markdown/mask-code.ts` and `positionAt` in `agent-lint/src/markdown/position.ts`, both delivered by `5-new-agent-lint-rules-1-shared-position-and-fence-scan.md`: when `unclosedFenceOffset` returns `null` it reports nothing, and when it returns a number (the 0-based string index of the first fence character still open at end of file) it converts that number via `positionAt(text, index)` and reports at most once per file with the exact message in Requirement 1. Register it in `ruleRegistry` under `unclosed-code-fence`, and add `agent-lint/src/rules/unclosed-code-fence.test.ts` with its fixture (see Tests) in the same step, so the module, registry entry, and tests land together. Build command: `$janissary/scripts/run.mjs check-diff`, plus the agent-lint package commands in Verification. This step alone is green because the root config does not yet name the rule.
2. Enable `unclosed-code-fence` at `"error"` in `agent-lint.config.json` in the same change, so the root config never names an unregistered rule, and add the spec section and the README `## Rules` entry in the same change, removing the "exactly one rule" claim and listing every rule registered so far in the root-config example. Build command: `$janissary/scripts/run.mjs check-diff`, plus the agent-lint package commands, `npm run lint:agents`, in Verification. This subplan is green on its own; no later subplan is needed for it to compile or pass.

## UI design

1. Command-line output only: `npm run lint:agents` and agent-lint's NDJSON stdout lines gain a new `ruleId`, `explanation`, and `message` value in the existing seven-field format, written as each file is linted in the order the config lists the rules. No new option, prompt, colour, or progress display is added. A clean run still prints nothing and exits 0; any error-severity hit exits 1.
2. The existing CI `agent-lint` check fails when this rule reports a hit, because the root config enables it at `"error"` (Requirement 4).

## Tests

All new tests are in agent-lint's own suite (`npm --prefix agent-lint run test`), colocated with the modules they cover, following the `broken-relative-link.test.ts` pattern: one fixture run through `runCli` with recording I/O asserting the full seven-field line and exit code 1, plus direct `check` calls on inline text. That `runCli` case passes the real `ruleRegistry` with a config naming the rule id, which pins registration under the right id (source requirements 6 and 7 slice); no separate registry test is added.

- `agent-lint/src/rules/unclosed-code-fence.test.ts`, fixture `agent-lint/test-fixtures/unclosed-code-fence/`: an unclosed fence is reported once at its first fence character, including one indented three spaces (Requirement 1); closed fences, a fence closed by a tab-trailed line, and a three-backtick one-line code span are not reported (Requirements 1 and 2); the message and explanation are verbatim (Requirements 1 and 3).

## Out of scope

- The other four rules, the `label` field on link destinations, and any change to `broken-relative-link`; those are subplans 3 to 6 or unchanged behavior.
- Recognising fences inside block quotes and list items, unmasking text after an unclosed fence, and coordinating rules to avoid overlapping reports, all excluded by the source plan.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes, and so do `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint run test`, because the root check-diff does not cover this package. No source file exceeds the 200-line limit at `agent-lint/eslint.config.mjs:9` `'max-lines'`.
2. `npm run lint:agents` from the repository root prints nothing and `echo $?` prints `0` (Requirement 4).
3. Temporarily append a final line holding only ```` ``` ```` to `AGENTS.md` and rerun `npm run lint:agents`: expect exactly one stdout line with `ruleId` `unclosed-code-fence` at that line and column 1, and exit code 1. Revert the change.
4. A failure shows as extra or missing stdout lines, any non-JSON line, or a different exit code.
