# Add the duplicate-instruction rule to agent-lint

**Complexity: 5/10** — ~140 added lines, 2 files edited, 9 requirements, 8 scenarios (p=5.589)

## Goal

Instruction files repeat themselves, and an agent pays tokens to re-read a line it already read in the same file. This subplan adds the `duplicate-instruction` rule to agent-lint: it reports a prose line that exactly repeats an earlier line in the same file after case, list-marker, and emphasis normalization, registered and enabled at `"warn"` in the root config so `npm run lint:agents` prints hits without failing. It is one of the three rules in the canonical source plan at `./product/plans/complete/add-5-agent-lint-rules.md`, whose text stays unchanged there. It does not depend on any earlier subplan for its implementation: it uses only the existing `maskCode`, is independent of `add-5-agent-lint-rules-1-phrase-matcher.md`, and lands after it only because that is the source plan's order.

## Requirements

1. The rule id is `duplicate-instruction`, and the rule is registered in the rule registry under that id, so a config can enable it by id (source requirements 2 and 3).
2. The root `agent-lint.config.json` enables `duplicate-instruction` at `"warn"`, after the existing entries; `npm run lint:agents` prints its hits and still exits 0, the CI `agent-lint` job does not fail on them, and no instruction file is edited to land the rule (source requirement 4, this rule's share).
3. The rule's `explanation` is exactly `An instruction should appear only once in a file.` (source requirement 5).
4. No report falls inside a fenced code block or code span: the rule uses the masked text only to skip lines, while keys are built from the raw text (source requirement 6).
5. It reports an instruction line that repeats an earlier one in the same file, matching exactly after case, list-marker, and emphasis normalization; exact-only is the safe version (source requirement 7).
6. It compares only prose lines whose key holds 5 or more words. It skips lines that are blank in the masked text, which includes every line of a fenced code block and its fence lines. It also skips ATX heading lines (up to three spaces, then one to six `#`, then a space, tab, or end of line), table rows (first non-blank character `|`), and lines whose last non-blank character is `:` (source requirement 8).
7. A line's key is built from the raw line, not the masked one, so code-span contents stay in the key: `` Run `npm test` before every push. `` and `` Run `npm run lint` before every push. `` have different keys and are not duplicates. A trailing `\r` is dropped. The key is what remains after removing, at the line's start, any blockquote markers (`>`), then one list marker (`-`, `*`, or `+`, or one to nine digits followed by `.` or `)`, followed by a space), then one task checkbox (`[ ]`, `[x]`, or `[X]`). The rest is NFKC-normalized, lowercased, and reduced to its runs of Unicode letters and digits joined by single spaces. So `- **Run the tests** first, always.`, `1. run the tests first always`, and `> Run *the* tests first, always!` share one key (source requirement 9).
8. A line whose key equals the key of an earlier compared line in the same file is reported at the line's first non-blank character, with the message `Duplicate of line <N>`, where `<N>` is the 1-based line number of the first line with that key. A third copy also names the first line. The first line is not reported (source requirement 10).
9. Lines in different files are never compared (source requirement 11).

## Design decisions

- The rule is its own module under `agent-lint/src/rules/`, implementing the `Rule` contract and registered in `ruleRegistry`, following `broken-relative-link` as the pattern (source design decision; assumptions 1 and 2).
- No runtime dependency is added; the rule uses only Node.js built-ins at runtime (source design decision).
- The duplicate key is NFKC-normalized, lowercased runs of Unicode letters and digits. That one pass drops emphasis, backticks, and punctuation. Leading markers are stripped first because a numbered marker's digits would otherwise stay in the key. A word minimum keeps short labels such as `Done.` from matching. Marker stripping follows requirement 7 literally and in order at the start of the raw line, with no leading whitespace skipped first, so an indented numbered marker or checkbox keeps its digits or `x` in the key, and the patterns used are static literals, none built from file text (source design decision; requirement 7).
- The rule splits the raw text and `maskCode(file.text)` on `\n` and walks the two line lists in step. That works because masking keeps every newline in place (assumption 3). It knows each line number directly and needs no offset-to-position function, so it does not import `positionAt` (`agent-lint/src/markdown/position.ts:1` `export function positionAt`). The column is the 1-based index of the raw line's first character that is not a space or tab, counted in UTF-16 code units like `positionAt`; blank in the table-row, trailing-`:` (after the `\r` drop), and first-non-blank checks likewise means a space or a tab. A trailing `\r` is dropped, as the fence walker in `mask-code.ts` does (assumption 4). The heading, table-row, and trailing-`:` checks look at the raw line (source design decision).
- This rule does not use the shared phrase matcher from `add-5-agent-lint-rules-1-phrase-matcher.md`; it compares whole lines, not phrases (source design decision; requirement 5).
- The sibling plan `5-new-agent-lint-rules.md` has already landed, so the registry, root config, spec, and README already carry its six rules (`agent-lint/README.md:107` `This release has six rules.`); this subplan adds its entries after the existing ones and keeps both sets (source design decision, updated for the landed sibling; assumptions 2, 6, and 7).
- The rule compares single lines. An instruction that wraps across lines differently in its two copies is missed; joining wrapped paragraph lines before keying is the upgrade path if it ever matters (source design decision).

## Preserved behavior

1. Config semantics are unchanged: a rule absent from `rules` never runs, and an unknown rule id is a config error. Regression never allowed: this rule running without being listed, or the registry change letting an unknown id through. Pinning test: `agent-lint/src/config.test.ts` "reports an unknown rule id".
2. Each violation is one NDJSON line with exactly the fields `ruleId`, `explanation`, `file`, `line`, `column`, `severity`, `message`, in that order. Regression never allowed: this rule adding, dropping, or reordering a field. Pinning test: `agent-lint/src/lint.test.ts` "writes the exact NDJSON line and hands the stub the LintFile".
3. Warn-severity violations print but do not fail the run: the CLI exits 0 when every violation of this rule is a warning. Regression never allowed: a warn hit from this rule making `npm run lint:agents` or the CI `agent-lint` job exit 1. Pinning test: `agent-lint/src/run-cli.test.ts` "exits 0 with warn lines for the warn config".

## Assumptions

1. A rule is an object with `id`, `explanation`, and `check(file, report)`, and `report(line, column, message)` emits one violation: `agent-lint/src/rule.ts:12` `export interface Rule`, `agent-lint/src/rule.ts:8` `export type Report`.
2. Rules are looked up by id in the registry, and a config naming an absent id is a config error: `agent-lint/src/rule-registry.ts:9` `export const ruleRegistry`, `agent-lint/src/config.ts:70` ``unknown rule id "${id}"``.
3. `maskCode` blanks fenced blocks and code spans to spaces and keeps newlines, so the raw and masked line lists stay in step: `agent-lint/src/markdown/mask-code.ts:161` `export function maskCode`, `agent-lint/src/markdown/mask-code.ts:6` `function blankRange`, `agent-lint/src/markdown/mask-code.ts:8` `chars[index] !== '\n'`.
4. The fence walker strips a trailing `\r` from each line before matching: `agent-lint/src/markdown/mask-code.ts:86` `if (line.endsWith('\r'))`.
5. Only error-severity violations set the failing exit: `agent-lint/src/lint.ts:36` `if (severity === 'error')`.
6. The root config lints `ai/**/*.md` and `AGENTS.md`, ignores `ai/AGENTS_TEMPLATE.md`, and enables six sibling rules at `"error"`: `agent-lint.config.json:2` `"files"`, `agent-lint.config.json:3` `"ignores"`, `agent-lint.config.json:6` `"unclosed-code-fence": "error"`, `agent-lint.config.json:10` `"hardcoded-secret": "error"`.
7. The registry currently lists exactly those six rules: `agent-lint/src/rule-registry.ts:10` `'broken-relative-link': brokenRelativeLink`, `agent-lint/src/rule-registry.ts:15` `'hardcoded-secret': hardcodedSecret`.
8. Enabled rules run in the order the config lists them, so the new entry goes after the existing ones: `agent-lint/src/run-cli.ts:57` `for (const [id, severity] of Object.entries(config.rules))`.
9. The root check-diff does not lint, typecheck, or test the self-contained `agent-lint/` package, whose own scripts do that: `agent-lint/package.json:8` `"typecheck": "tsc --noEmit -p tsconfig.json"`, `agent-lint/package.json:9` `"test": "vitest run"`, `agent-lint/package.json:10` `"lint": "eslint ."`.
10. agent-lint's ESLint config enforces 200 non-blank, non-comment lines per source file, cognitive complexity 15 (warning), and `security/detect-unsafe-regex` as an error: `agent-lint/eslint.config.mjs:9` `'max-lines'`, `agent-lint/eslint.config.mjs:33` `'sonarjs/cognitive-complexity': ['warn', 15]`, `agent-lint/eslint.config.mjs:41` `'security/detect-unsafe-regex': 'error'`.
11. No exact duplicate line of 5 or more words exists on the measured current tree outside code, headings, and table rows, so enabling the rule at `"warn"` adds no surprise output by itself (source assumption 11, rule-relevant part); the measured file set is the one named at `agent-lint.config.json:2` `"files"`, minus the ignore at `agent-lint.config.json:3` `"ignores"`.

## Existing functionality

1. Code masking: `maskCode` at `agent-lint/src/markdown/mask-code.ts:161` `export function maskCode`, used to skip code lines while keys come from raw lines.
2. NDJSON emission: `lintFiles` at `agent-lint/src/lint.ts:16` `export function lintFiles` writes the seven fields for each `report` call; this rule emits through it unchanged.
3. Rule test pattern: `agent-lint/src/rules/broken-relative-link.test.ts:23` `function runFixture` runs a fixture directory through `runCli` with recording I/O against the real `ruleRegistry`, and `agent-lint/src/rules/broken-relative-link.test.ts:50` `function runRuleDirectly` calls `check` directly on inline text.
4. Rule shape to follow: `brokenRelativeLink` at `agent-lint/src/rules/broken-relative-link.ts:168` `export const brokenRelativeLink: Rule`.

## Implementation steps

1. **`duplicate-instruction` rule.** Add `agent-lint/src/rules/duplicate-instruction.ts` implementing requirements 4 to 9 over the raw and masked line lists, register it in `agent-lint/src/rule-registry.ts` after the existing six entries, enable it at `"warn"` in `agent-lint.config.json` after the existing entries, and add its spec section to `product/specs/agent-lint.md` and its README section to `agent-lint/README.md` in the same shape as `broken-relative-link`, add `"duplicate-instruction": "warn"` to the root-config example in that README's Configuration section, and update that README's stated rule count from six to seven. Add `agent-lint/src/rules/duplicate-instruction.test.ts` and the fixture directory `agent-lint/test-fixtures/duplicate-instruction/` described in Tests; the fixture run passes the real `ruleRegistry` with a config naming `duplicate-instruction` at `"warn"`, pinning registration under that id. Observable example: for a file `main.md` whose line 9 repeats line 3, the emitted line is `{"ruleId":"duplicate-instruction","explanation":"An instruction should appear only once in a file.","file":"main.md","line":9,"column":3,"severity":"warn","message":"Duplicate of line 3"}`. This step is green on its own: the root config names only registered rules, and the rule needs nothing from `add-5-agent-lint-rules-1-phrase-matcher.md`. Build command: `$janissary/scripts/run.mjs check-diff`, plus `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, `npm --prefix agent-lint run test`, and `npm run lint:agents`, because the root check-diff does not cover the package (assumption 9). No source file may exceed the 200-line limit; if the rule module would pass it, extract a cohesive piece into a sibling module rather than compacting.

## UI design

1. **Command-line output.** The only user-facing surface is `npm run lint:agents` and agent-lint's NDJSON stdout lines, in a terminal or the CI log. This rule adds no option, prompt, colour, or progress display; it adds a new `ruleId`, `explanation`, and `message` values (requirements 1, 3, and 8) in the existing seven-field line format, with `"severity":"warn"` under the root config. A run with only warnings exits 0. There are no key bindings or interactive states.

## Tests

All new tests are in agent-lint's own suite (`npm --prefix agent-lint run test`), colocated with the module they cover, in `agent-lint/src/rules/duplicate-instruction.test.ts`, following `broken-relative-link.test.ts`: one fixture run through `runCli` with recording I/O asserting the full seven-field line at `"warn"` and exit code 0, plus direct `check` calls on inline text.

- A repeated line is reported at its first non-blank character with `Duplicate of line <N>`, and a third copy names the first line (requirement 8).
- Lines that differ only in case, emphasis, list marker, numbered marker, checkbox, blockquote marker, punctuation, or a trailing `\r` are reported (requirements 5 and 7).
- Two lines that differ only inside a code span are not reported (requirement 7).
- Repeated headings, table rows, lines ending in `:`, lines of 4 words, repeated lines inside a fence, and repeated lines consisting only of a code span (blank in the masked text) are not reported; a repeated line of exactly 5 words is reported (requirements 4 and 6).
- The same line in two files is not reported (requirement 9).
- The explanation is verbatim (requirement 3).

## Out of scope

- Fuzzy (Jaccard) duplicate matching; exact-only is the safe version.
- Joining wrapped paragraph lines before keying, and stripping a leading article.
- Every other rule in `research/lint-rules.md`, including the dropped low-information-density rule, and the `filler-phrase` and `generic-instruction` rules of the later subplans.
- Configurable word minimum, inline disable comments, and cleaning up any current-tree hits by editing instruction files.

## Verification

1. After the implementation step, `$janissary/scripts/run.mjs check-diff` passes, and so do `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint run test`, because the root check-diff does not cover the package.
2. `npm run lint:agents` from the repository root exits 0 (`echo $?` prints `0`); any `duplicate-instruction` lines it prints carry `"severity":"warn"`.
3. Temporarily append to `AGENTS.md` the line `In order to ship, run the full suite before pushing.` twice. Rerun `npm run lint:agents`. Expect a `duplicate-instruction` line for the second copy carrying `"severity":"warn"` and the message `Duplicate of line <N>` naming the first copy, with the exit code still 0; revert the temporary change.
4. The existing pinning tests in Preserved behavior pass unchanged: "reports an unknown rule id", "writes the exact NDJSON line and hands the stub the LintFile", and "exits 0 with warn lines for the warn config".
5. A failure shows as exit code 1 from a warn line, a missing expected `Duplicate of line <N>`, a non-JSON line, or a hit from code inside a fence.
