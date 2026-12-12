# Add the filler-phrase rule to agent-lint

**Complexity: 4/10** — ~60 production lines in one new module, 2 files edited, 8 requirements, 6 scenarios (p=5.234)

## Goal

Filler phrases in instruction files cost tokens and carry no instruction an agent can act on. This subplan adds the `filler-phrase` rule to agent-lint: it reports each listed filler phrase in prose, registered and enabled at `"warn"` in the root config so `npm run lint:agents` prints hits without failing and no instruction file is edited to land it. It is one of the three rules in the canonical source plan at `./product/plans/complete/add-5-agent-lint-rules.md`, whose text stays unchanged there, and it depends on `add-5-agent-lint-rules-1-phrase-matcher.md` for the shared `phraseMatches` matcher over masked text.

## Requirements

1. The rule id is `filler-phrase`, and the rule is registered in the rule registry under that id, so a config can enable it by id (source requirements 2 and 3).
2. The root `agent-lint.config.json` enables `filler-phrase` at `"warn"`, after the existing entries; `npm run lint:agents` prints its hits and still exits 0, the CI `agent-lint` job does not fail on them, and no instruction file is edited to land the rule (source requirement 4, this rule's share).
3. The rule's `explanation` is exactly `Instruction files should not contain filler phrases that add tokens without information.` (source requirement 5).
4. No report falls inside a fenced code block or code span: the rule scans `maskCode(file.text)` (source requirement 6).
5. It reports these phrases, in all six groups offered:

   - Noting preambles: `it's worth noting`, `it is worth noting`, `it's important to note`, `it is important to note`, `it's important to remember`, `it is important to remember`, `it should be noted that`, `please note that`, `keep in mind that`.
   - Throat-clearing: `it goes without saying`, `needless to say`, `let me be clear`, `here's the thing`, `as we can see`.
   - Recap closers: `in conclusion`, `in summary`, `to summarize`, `to sum up`.
   - Back-references: `as previously mentioned`, `as mentioned above`, `as noted above`.
   - Wordy connectors: `in order to`, `for the purpose of`, `in the event that`, `with respect to`, `in terms of`, `on a regular basis`, `at the end of the day`.
   - `note that`.

   (Source requirement 12.)
6. Phrase matching is case-insensitive and whole-word — the characters just before and after a match are not letters, digits, or `_` — with the gap between consecutive phrase words in the text holding only spaces and tabs plus at most one line break, where `\r\n` and a lone `\r` each count as that one line break and a second line break (a blank line, even with spaces or tabs between the breaks) ends the candidate, any other character between phrase words prevents a match, phrase-internal punctuation is handled as requirement 3 of `add-5-agent-lint-rules-1-phrase-matcher.md` defines it, straight and curly apostrophes are equivalent, and the longest-match-at-earliest-position overlap rule applies, all through `phraseMatches` from `add-5-agent-lint-rules-1-phrase-matcher.md`, which takes the masked text and this rule's phrase list and returns each match's offset and as-written text, with each line break in that text (`\n`, `\r\n`, or a lone `\r`) shown as one space (source requirements 13 and 14, and the text-formation half of source requirement 15; gap rule per requirements 3 and 6 of `add-5-agent-lint-rules-1-phrase-matcher.md`).
7. Each match is reported at its first character, with the line and column that `positionAt` computes for the match offset in the masked text, with the message `Filler phrase: <phrase>`, where `<phrase>` is the matched text as written in the file, any line break shown as one space: `Filler phrase: In order to` (source requirement 15).
8. A phrase inside quotation marks is reported like any other (source requirement 16).

## Design decisions

- The rule is its own module under `agent-lint/src/rules/`, implementing the `Rule` contract and registered in `ruleRegistry`, following `broken-relative-link` as the pattern (source design decision; assumptions 1 and 2).
- No runtime dependency is added; the rule and matcher use only Node.js built-ins at runtime (source design decision).
- The filler list lives as a constant in `filler-phrase.ts`; a module that would pass 200 lines moves its list into a sibling data module, `filler-phrase-list.ts`, rather than being compacted (source design decision; assumption 8).
- The rule scans the masked text with the shared matcher from `add-5-agent-lint-rules-1-phrase-matcher.md` over its list, and converts each match offset with `positionAt` imported from `agent-lint/src/markdown/position.ts`, which already exists on the current tree; no rule copies that function (source design decisions; assumptions 3 and 6).
- The phrase list is this project's own, seeded from MIT-licensed lists and reworded rather than copied, with no license notice added; seed sources are recorded in the source plan's Design decisions (source design decision, shared with `add-5-agent-lint-rules-4-generic-instruction.md`).
- Single words such as `just` and `simply` are not in the filler list, because the tree has legitimate uses of them (source design decision).
- The sibling plan `5-new-agent-lint-rules.md` has already landed, so the registry, root config, spec, and README already carry six rules in total (`broken-relative-link` plus the sibling's five); `add-5-agent-lint-rules-2-duplicate-instruction.md` lands before this subplan and raises each of them to seven, so this subplan appends its entries after those seven and keeps them (source design decision, updated for the landed sibling; assumptions 2, 7, and 11).

## Preserved behavior

1. Config semantics are unchanged: a rule absent from `rules` never runs, and an unknown rule id is a config error. Regression never allowed: this rule running without being listed, or the registry change letting an unknown id through. Pinning test: `agent-lint/src/config.test.ts` "reports an unknown rule id".
2. Each violation is one NDJSON line with exactly the fields `ruleId`, `explanation`, `file`, `line`, `column`, `severity`, `message`, in that order. Regression never allowed: this rule adding, dropping, or reordering a field. Pinning test: `agent-lint/src/lint.test.ts` "writes the exact NDJSON line and hands the stub the LintFile".
3. Warn-severity violations print but do not fail the run: the CLI exits 0 when every violation of this rule is a warning. Regression never allowed: a warn hit from this rule making `npm run lint:agents` or the CI `agent-lint` job exit 1. Pinning test: `agent-lint/src/run-cli.test.ts` "exits 0 with warn lines for the warn config".

## Assumptions

1. A rule is an object with `id`, `explanation`, and `check(file, report)`, and `report(line, column, message)` emits one violation: `agent-lint/src/rule.ts:12` `export interface Rule`, `agent-lint/src/rule.ts:8` `export type Report`.
2. Rules are looked up by id in the registry, and a config naming an absent id is a config error: `agent-lint/src/rule-registry.ts:9` `export const ruleRegistry`, `agent-lint/src/config.ts:70` ``unknown rule id "${id}"``.
3. `maskCode` blanks fenced blocks and code spans to spaces and keeps newlines, so masked offsets equal raw offsets for `positionAt`: `agent-lint/src/markdown/mask-code.ts:161` `export function maskCode`.
4. Only error-severity violations set the failing exit: `agent-lint/src/lint.ts:36` `if (severity === 'error')`.
5. The package compiles against the ES2024 library, which types `Intl.Segmenter` for the matcher: `agent-lint/tsconfig.json:4` `"lib": ["ES2024", "DOM"]`.
6. `positionAt` is already exported from its own module, moved there by the landed sibling plan: `agent-lint/src/markdown/position.ts:1` `export function positionAt`.
7. The root config lints `ai/**/*.md` and `AGENTS.md`, ignores `ai/AGENTS_TEMPLATE.md`, and enables the six existing rules at `"error"`: `agent-lint.config.json:2` `"files"`, `agent-lint.config.json:3` `"ignores"`, `agent-lint.config.json:6` `"unclosed-code-fence": "error"`.
8. agent-lint's ESLint config enforces 200 non-blank, non-comment lines per source file, `security/detect-unsafe-regex` as an error, and cognitive complexity 15 as a warning: `agent-lint/eslint.config.mjs:9` `'max-lines'`, `agent-lint/eslint.config.mjs:41` `'security/detect-unsafe-regex': 'error'`, `agent-lint/eslint.config.mjs:33` `'sonarjs/cognitive-complexity': ['warn', 15]`.
9. Enabled rules run in the order the config lists them, so the new entry goes after the existing ones: `agent-lint/src/run-cli.ts:57` `for (const [id, severity] of Object.entries(config.rules))`.
10. The root check-diff does not lint, typecheck, or test the self-contained `agent-lint/` package, whose own scripts do that: `agent-lint/package.json:9` `"test": "vitest run"`, `agent-lint/package.json:10` `"lint": "eslint ."`.
11. Current-tree filler hits are printed as warnings by design, including `ai/tasks/update-documentation.md:109`, which quotes filler as examples to avoid: `ai/tasks/update-documentation.md:109` `no filler phrases ("it's worth noting that", "in conclusion")` (source assumption 11, filler part).
12. The CI `agent-lint` job runs `npm run lint:agents` from the repository root, so warn-severity hits print there without failing it: `.github/workflows/ci.yml:72` `- run: npm run lint:agents`.

## Existing functionality

1. Code masking: `maskCode` at `agent-lint/src/markdown/mask-code.ts:161` `export function maskCode`, applied to `file.text` before matching.
2. The shared phrase matcher `phraseMatches` from `add-5-agent-lint-rules-1-phrase-matcher.md`, added by that subplan in `agent-lint/src/markdown/phrase-matches.ts` (it does not exist on the current tree): it takes masked text and a phrase list and returns match offsets and as-written text, with any line break shown as one space.
3. Position computation: `positionAt` at `agent-lint/src/markdown/position.ts:1` in `export function positionAt`, imported from its defining file.
4. NDJSON emission: `lintFiles` at `agent-lint/src/lint.ts:16` `export function lintFiles` writes the seven fields for each `report` call; this rule emits through it unchanged.
5. Rule test pattern: `agent-lint/src/rules/broken-relative-link.test.ts:23` `function runFixture` runs a fixture directory through `runCli` with recording I/O against the real `ruleRegistry`, and calls `check` directly on inline text.

## Implementation steps

1. **`filler-phrase` rule.** Add `agent-lint/src/rules/filler-phrase.ts` (with `filler-phrase-list.ts` only if the list would push the rule module past 200 lines) holding the list in requirement 5, scanning `maskCode(file.text)` with `phraseMatches` from `add-5-agent-lint-rules-1-phrase-matcher.md` and reporting each match's line and column through `positionAt` from `agent-lint/src/markdown/position.ts`, with relative imports written with `.js` specifiers as in `broken-relative-link.ts`. Register it in `agent-lint/src/rule-registry.ts` after the existing entries, enable it at `"warn"` in `agent-lint.config.json` after the existing entries, and add its spec section after the existing rule sections in `product/specs/agent-lint.md` and its README section after the existing rule sections in `agent-lint/README.md` in the same shape as `broken-relative-link`, including the root config example there. `add-5-agent-lint-rules-2-duplicate-instruction.md` lands before this subplan and leaves that README counting seven rules, with `duplicate-instruction` at `"warn"` in the example and its own section present; this step builds on that seven-rule state by adding `"filler-phrase": "warn"` to the example after the existing entries, raising the count from seven to eight, and adding `filler-phrase` to every remaining README enumeration of the rules — the intro list, the no-violation-lines expectations in the repository-run and stand-alone sections, and the `## Output format` construct list — so no enumeration still describes only the seven rules this subplan inherits. Add `agent-lint/src/rules/filler-phrase.test.ts` and the fixture directory `agent-lint/test-fixtures/filler-phrase/` described in Tests; the fixture run passes the real `ruleRegistry` with a config naming `filler-phrase` at `"warn"`, pinning registration under that id. This step is green on its own because the matcher it uses landed in `add-5-agent-lint-rules-1-phrase-matcher.md`, `duplicate-instruction` from `add-5-agent-lint-rules-2-duplicate-instruction.md` has already landed, and every other file it touches is edited in the same step. Build command: `$janissary/scripts/run.mjs check-diff`, plus `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, `npm --prefix agent-lint run test`, and `npm run lint:agents`, because the root check-diff does not cover the package (assumption 10). No source file may exceed the 200-line limit.

## UI design

1. **Command-line output.** The only user-facing surface is `npm run lint:agents` and agent-lint's NDJSON stdout lines, in a terminal or the CI log. This rule adds no option, prompt, colour, or progress display; it adds new `ruleId`, `explanation`, and `message` values (requirements 1, 3, and 7) in the existing seven-field line format, with `"severity":"warn"` under the root config. A run with only warnings exits 0. There are no key bindings or interactive states.

## Tests

All new tests are in agent-lint's own suite (`npm --prefix agent-lint run test`), colocated with the module they cover, in `agent-lint/src/rules/filler-phrase.test.ts`, following `broken-relative-link.test.ts`: one fixture run through `runCli` with recording I/O asserting the full seven-field line at `"warn"` and exit code 0, plus direct `check` calls on inline text. The fixture run pins registration under `filler-phrase`, the seven-field warn line, and exit code 0; the direct calls pin the per-phrase, overlap, quoted-or-code, and line-break cases below.

- One phrase from each group in requirement 5 is reported at its first character with `Filler phrase: <phrase>` as written (requirements 5 and 7).
- `Please note that` is reported once, as the longer listed phrase, and not again as `note that` (requirement 6).
- A quoted phrase is reported, and a phrase in a code span or fence is not (requirements 4 and 8).
- A phrase split by one line break is reported once, at its first character, with the break shown as one space: `Filler phrase: In order to` for `In order` at the end of one line and `to` at the start of the next (requirements 6 and 7).
- The explanation is verbatim (requirement 3).

## Out of scope

- Skipping phrases inside quotation marks; authors who want an example to pass write it as a code span.
- Single-word filler such as `just` and `simply`, configurable phrase lists, and inline disable comments.
- Copying third-party phrase lists verbatim, and any license notice for them.
- Every other rule in `research/lint-rules.md`, including the dropped low-information-density rule, and cleaning up the current-tree hits by editing instruction files.

## Verification

1. After the implementation step, `$janissary/scripts/run.mjs check-diff` passes, and so do `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint run test`, because the root check-diff does not cover the package.
2. `npm run lint:agents` from the repository root exits 0; its `filler-phrase` lines carry `"severity":"warn"`, including the quoted-example hits in `ai/tasks/update-documentation.md:109`.
3. The existing pinning tests in Preserved behavior pass unchanged: "reports an unknown rule id", "writes the exact NDJSON line and hands the stub the LintFile", and "exits 0 with warn lines for the warn config".
4. A failure shows as exit code 1 from a warn line, `Please note that` reported twice, a missing quoted-phrase hit, a non-JSON line, or a hit from code inside a fence or span.
