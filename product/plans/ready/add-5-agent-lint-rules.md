# Add duplicate, filler, and generic-instruction rules to agent-lint

**Complexity: 7/10** — ~270 added lines across four new modules, 20 requirements, ~27 test scenarios (p=6.83)

## Goal

agent-lint ships one rule, `broken-relative-link`, and the ready plan `5-new-agent-lint-rules.md` adds five defect rules. This feature adds three rules that catch wasted tokens in agent instruction files: an instruction repeated in the same file, filler phrases, and generic instructions that restate default agent behavior. An agent pays to read each of these and gains nothing from it, and each report points at text the author can delete or rewrite. The rules are heuristics, so the repository enables them as warnings: they show up in `npm run lint:agents` without failing it. Feature text: "add 5 agent-lint rules", listing duplicate instruction within a file (`research/lint-rules.md:450`), filler phrases and padded prose (`:71`), redundant generic or default-restating instruction (`:527`), and low information density (`:92`).

## Requirements

Each requirement quotes the feature text or a settled user answer.

General

1. The plan adds exactly three rules. The feature title says 5 and lists four. The user chose the four listed (user answer: "The four listed") and then dropped low information density (user answer: "drop this rule, it needs more research").
2. The rule ids are `duplicate-instruction`, `filler-phrase`, and `generic-instruction` (user answer).
3. Each new rule is registered in the rule registry, so a config can enable it by id.
4. The root `agent-lint.config.json` enables all three at `"warn"`. `npm run lint:agents` prints their hits and still exits 0, and the CI `agent-lint` job does not fail on them. No instruction file is edited to land the rules (user answer: "All four at warn", applied to the three that remain).
5. Each rule's `explanation` is exactly (user answer: "Short 'must not' sentences"):
   - `duplicate-instruction`: `An instruction should appear only once in a file.`
   - `filler-phrase`: `Instruction files should not contain filler phrases that add tokens without information.`
   - `generic-instruction`: `Instruction files should not restate generic advice the agent already follows.`
6. No rule reports text inside a fenced code block or code span. `filler-phrase` and `generic-instruction` scan `maskCode(file.text)`. `duplicate-instruction` uses the masked text only to skip lines, and builds keys from the raw text (requirement 9).

`duplicate-instruction`

7. It reports an instruction line that repeats an earlier one in the same file, matching exactly after case, list-marker, and emphasis normalization. Feature text: "exact repeats after case/marker/emphasis normalization … exact-only is the safe v1."
8. It compares only prose lines whose key holds 5 or more words. It skips lines that are blank in the masked text, which includes every line of a fenced code block and its fence lines. It also skips ATX heading lines (up to three spaces, then one to six `#`, then a space, tab, or end of line), table rows (first non-blank character `|`), and lines whose last non-blank character is `:` (user answer: "Prose lines of 5+ words; skip headings, table rows, lines ending in ':'").
9. A line's key is built from the raw line, not the masked one, so code-span contents stay in the key: `` Run `npm test` before every push. `` and `` Run `npm run lint` before every push. `` have different keys and are not duplicates. A trailing `\r` is dropped. The key is what remains after removing, at the line's start, any blockquote markers (`>`), then one list marker (`-`, `*`, or `+`, or one to nine digits followed by `.` or `)`, followed by a space), then one task checkbox (`[ ]`, `[x]`, or `[X]`). The rest is NFKC-normalized, lowercased, and reduced to its runs of Unicode letters and digits joined by single spaces. So `- **Run the tests** first, always.`, `1. run the tests first always`, and `> Run *the* tests first, always!` share one key.
10. A line whose key equals the key of an earlier compared line in the same file is reported at the line's first non-blank character, with the message `Duplicate of line <N>`, where `<N>` is the 1-based line number of the first line with that key. A third copy also names the first line. The first line is not reported (user answer).
11. Lines in different files are never compared. Feature text: "Duplicate instruction within a file."

`filler-phrase`

12. It reports these phrases (user answer: all six groups offered):
    - Noting preambles: `it's worth noting`, `it is worth noting`, `it's important to note`, `it is important to note`, `it's important to remember`, `it is important to remember`, `it should be noted that`, `please note that`, `keep in mind that`.
    - Throat-clearing: `it goes without saying`, `needless to say`, `let me be clear`, `here's the thing`, `as we can see`.
    - Recap closers: `in conclusion`, `in summary`, `to summarize`, `to sum up`.
    - Back-references: `as previously mentioned`, `as mentioned above`, `as noted above`.
    - Wordy connectors: `in order to`, `for the purpose of`, `in the event that`, `with respect to`, `in terms of`, `on a regular basis`, `at the end of the day`.
    - `note that`.
13. Phrase matching is case-insensitive and whole-word: the characters just before and after a match are not letters, digits, or `_`. A straight `'` and a curly `’` match each other. The words of a phrase may be separated in the text by any run of spaces, tabs, and at most one line break. Any other character between them, such as punctuation, prevents the match.
14. Where listed phrases overlap, the longest match starting at the earliest position is reported, and scanning resumes after it. So `Please note that` is reported once, as `please note that`, and not again as `note that`.
15. Each match is reported at its first character with the message `Filler phrase: <phrase>`, where `<phrase>` is the matched text as written in the file, any line break in it shown as one space: `Filler phrase: In order to` (user answer).
16. A phrase inside quotation marks is reported like any other (user answer: "Yes: report quoted phrases too").

`generic-instruction`

17. It reports generic or default-restating instructions from a phrase dictionary and does not report project-specific qualified variants. Feature text: ""write clean code", "follow best practices", "read this carefully": phrase dictionary, with project-specific qualified variants excluded." The dictionary is (user answer: all four groups offered):
    - Code-quality platitudes: `write clean code`, `write clean and maintainable code`, `write clean, maintainable code`, `follow best practices`, `keep it simple`, `be consistent`, `use proper indentation`, `document your code`.
    - Assistant-behavior defaults: `be helpful`, `be accurate`, `be thorough`, `do your best`, `use proper syntax`, `write valid code`.
    - Meta-instructions: `read this carefully`, `read these instructions carefully`, `follow these instructions`, `follow the instructions`.
    - Qualified-only phrases (requirement 18): `handle errors`, `write tests`, `follow the style guide`, `use descriptive names`, `use descriptive naming`, `use descriptive variable names`.
18. A qualified-only phrase is not reported when a qualifier follows it, because that makes it project-specific. After `handle errors`, a qualifier is `with`, `using`, `via`, or `by`, either next or after one other word (`handle errors with Result`, `handle errors early with Result`). After `write tests`, it is the next word `for`, `that`, `using`, `with`, or `in`. After `follow the style guide`, it is the next word `at`, `in`, or `from`, or a following `:`, `(`, or `[` with optional spaces before it. The `use descriptive` phrases have no qualifier and are always reported. So `Write tests that cover the parser.` passes, and `Write tests.` is reported.
19. Matching, overlap, and quoting follow requirements 13, 14, and 16.
20. Each match is reported at its first character with the message `Generic instruction: <phrase>`, with `<phrase>` formed as in requirement 15: `Generic instruction: Write clean code` (user answer). Two phrases on one line are two reports.

## Design decisions

- Each rule is its own module under `agent-lint/src/rules/`, implementing the `Rule` contract ([assumption 1](#assumptions)) and registered in `ruleRegistry` ([assumption 2](#assumptions)), following `broken-relative-link`.
- No runtime dependency is added. The package uses only Node.js built-ins at runtime (`agent-lint/README.md`).
- The duplicate key (requirement 9) is NFKC-normalized, lowercased runs of `\p{L}` and `\p{N}`. That one pass drops emphasis, backticks, and punctuation. Leading markers are stripped first because a numbered marker's digits would otherwise stay in the key. A word minimum keeps short labels such as `Done.` from matching. Sources: https://asitis.app/rules/duplicate-rule ; https://github.com/YusufBeratZengin/prompt-lint/blob/main/src/rules/pl002-duplicate-content.js ; https://raw.githubusercontent.com/YusufBeratZengin/prompt-lint/main/docs/rules.md ; https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/String/normalize
- The duplicate rule splits the raw text and `maskCode(file.text)` on `\n` and walks the two line lists in step. That works because masking keeps every newline in place ([assumption 3](#assumptions)). It knows each line number directly and needs no offset-to-position function. The column is the 1-based index of the raw line's first non-blank character, counted in UTF-16 code units like `positionAt`. A trailing `\r` is dropped, as `maskFencedBlocks` does ([assumption 3](#assumptions)). The heading, table-row, and trailing-`:` checks look at the raw line.
- The phrase lists live as constants in their rule modules: the filler list in `filler-phrase.ts`, and the dictionary with each entry's qualifier set in `generic-instruction.ts`. A module that would pass 200 lines moves its list into a sibling data module (`filler-phrase-list.ts`, `generic-instruction-list.ts`) rather than being compacted.
- This plan does not depend on `5-new-agent-lint-rules.md`, and either can land first. Both edit `rule-registry.ts`, `agent-lint.config.json`, `product/specs/agent-lint.md`, and `agent-lint/README.md`, so the plan that lands second rebases and keeps both sets of entries. Rules run in config order ([assumption 9](#assumptions)), so new entries go after the existing ones.
- `filler-phrase` and `generic-instruction` share one phrase matcher in a new module, `agent-lint/src/markdown/phrase-matches.ts`. It takes masked text and a phrase list and returns each match's offset and as-written text under requirements 13 and 14. It splits the text into words with `Intl.Segmenter` at `word` granularity, keeping the word-like segments and their indexes, and compares phrase word sequences against that stream. The segmenter keeps an apostrophe between letters and `_` inside one word, so `it's`, `here’s`, and `my_var` are one word each (checked during planning). The package's `ES2024` lib already types it ([assumption 10](#assumptions)). Before comparing, a straight `'` in a word is replaced by `’`, and the word is lowercased. Whitespace between words is spaces, tabs, `\r`, and at most one `\n`. The whole-word rule of requirement 13 falls out of segmentation: `orderly` is one word and never equals `order`. It builds no regex from the phrase list, so `security/detect-unsafe-regex` has nothing to flag ([assumption 8](#assumptions)). Punctuation inside a phrase, such as the comma in `write clean, maintainable code`, must appear in the text, followed by whitespace.
- The phrase lists are this project's own. Every entry was written for this plan, seeded from MIT-licensed lists and reworded rather than copied, so no license notice is added (user answer: "Own list seeded from the MIT lists, reworded"). Seed sources: https://github.com/lukasmetzler/agenteval/blob/main/src/lint/bloatScorer.ts ; https://github.com/jdkato/voices/blob/main/Voices/styles/Voices/ThroatClearing.yml ; https://github.com/kcotias/agentlint/blob/main/src/rules/categories/prompt.ts ; `ai/guidelines/human-writing-guidelines.md:7`.
- The qualifier check for requirement 18 lives in `generic-instruction.ts`. After a match, it reads the masked text that follows, with words and whitespace as the phrase matcher defines them, and drops the match if a qualifier is there. Qualifier words compare case-insensitively. Each qualified-only entry carries its own qualifier set, and the other entries carry none.
- Filler and generic phrase positions come from `positionAt` ([assumption 7](#assumptions)), imported from the file that defines it when this plan lands. If `5-new-agent-lint-rules.md` has already moved it to `agent-lint/src/markdown/position.ts`, import it from there. Otherwise add `export` to it in `link-destinations.ts` and import it from there. If that plan lands later, its move updates these importers, as the [import rules](../../../ai/guidelines/imports-and-barrel-files.md) require. No rule copies it.
- `duplicate-instruction` compares single lines. An instruction that wraps across lines differently in its two copies is missed. The repository writes one instruction per line with no hard wraps (`AGENTS.md`, "Plan and task formatting"), so this is rare here. Joining wrapped paragraph lines before keying is the upgrade path if it ever matters.
- Single words such as `just` and `simply` are not in the filler list, because the tree has 63 and 6 legitimate uses of them (measured during planning).

## Preserved behavior

1. Config semantics are unchanged: a rule absent from `rules` never runs, and an unknown rule id is a config error. Regression never allowed: a new rule running without being listed, or the registry change letting an unknown id through. Pinning test: `agent-lint/src/config.test.ts` "reports an unknown rule id".
2. Each violation is one NDJSON line with exactly the fields `ruleId`, `explanation`, `file`, `line`, `column`, `severity`, `message`, in that order. Regression never allowed: a new rule adding, dropping, or reordering a field. Pinning test: `agent-lint/src/lint.test.ts` "writes the exact NDJSON line and hands the stub the LintFile".
3. Warn-severity violations print but do not fail the run: the CLI exits 0 when every violation is a warning. Regression never allowed: a warn hit from a new rule making `npm run lint:agents` or the CI `agent-lint` job exit 1. Pinning test: `agent-lint/src/run-cli.test.ts` "exits 0 with warn lines for the warn config".

## Assumptions

1. A rule is an object with `id`, `explanation`, and `check(file, report)`, and `report(line, column, message)` emits one violation: `agent-lint/src/rule.ts:12` `export interface Rule`, `:8` `export type Report`.
2. Rules are looked up by id in `agent-lint/src/rule-registry.ts:4` `export const ruleRegistry: Record<string, Rule>`, and a config naming an absent id is a config error: `agent-lint/src/config.ts:70` `` `unknown rule id "${id}"` ``.
3. `maskCode` blanks fenced blocks and code spans to spaces and keeps newlines, so masked offsets equal raw offsets. `maskFencedBlocks` strips a trailing `\r` from each line before matching: `agent-lint/src/markdown/mask-code.ts:129` `export function maskCode`, `:6` `function blankRange`, `:78` `if (line.endsWith('\r'))`.
4. Only error-severity violations set the failing exit: `agent-lint/src/lint.ts:36` `if (severity === 'error')`.
5. The root config lints `ai/**/*.md` and `AGENTS.md` and enables only `broken-relative-link`: `agent-lint.config.json` `"broken-relative-link": "error"`. The CI `agent-lint` job runs `npm run lint:agents`: `.github/workflows/ci.yml:72`.
6. The root `check-diff` does not lint, typecheck, or test the self-contained `agent-lint/` package. Its own scripts do that: `agent-lint/package.json` `"test": "vitest run"`, `"typecheck"`, `"lint"`.
7. Offsets become 1-based line and column in `agent-lint/src/markdown/link-destinations.ts:194` `function positionAt`. `5-new-agent-lint-rules.md` (Design decisions, last bullet) moves it to `agent-lint/src/markdown/position.ts`. That plan is not implemented yet: `agent-lint/src/markdown/` holds only `link-destinations.ts` and `mask-code.ts` and their tests.
8. agent-lint's ESLint config enforces 200 non-blank, non-comment lines per source file, `security/detect-unsafe-regex`, and `sonarjs/cognitive-complexity` 15, and exempts tests from the line limit: `agent-lint/eslint.config.mjs:9` `'max-lines'`, `:41` `'security/detect-unsafe-regex': 'error'`.
9. Enabled rules run in the order the config lists them: `agent-lint/src/run-cli.ts:57` `for (const [id, severity] of Object.entries(config.rules))`.
10. The package compiles against the ES2024 library, which types `Intl.Segmenter`: `agent-lint/tsconfig.json:4` `"lib": ["ES2024", "DOM"]`.
11. Current-tree hits, measured during planning in the files the root config lints. No exact duplicate line of 4 or more words exists outside code, headings, and table rows. `generic-instruction` matches "Write clean code; let it speak for itself." in five files: `ai/tasks/fix-a-bug.md:100`, `ai/tasks/resolve-technical-debt.md:117`, `ai/tasks/work-an-issue.md:77`, `ai/tasks/feature/build-a-feature.md:97`, `ai/tasks/feature/work-pull-request-issue.md:91`, and `"handle errors"` at `ai/tasks/planning/improve-plan.md:60`. `filler-phrase` matches about a dozen lines, among them `ai/tasks/update-documentation.md:109`, which quotes filler as examples to avoid. All of these print as warnings.

## Existing functionality

1. Code masking: `agent-lint/src/markdown/mask-code.ts:129` `maskCode`, used by all three rules.
2. Position computation: `agent-lint/src/markdown/link-destinations.ts:194` `function positionAt`, used by `filler-phrase` and `generic-instruction` once it is exported.
3. Word segmentation: the built-in `Intl.Segmenter` with `granularity: 'word'`, used by `phrase-matches.ts` in place of a hand-written tokenizer.
4. NDJSON emission: `agent-lint/src/lint.ts:16` `export function lintFiles` writes the seven fields for each `report` call. New rules emit through it unchanged.
5. Rule test pattern: `agent-lint/src/rules/broken-relative-link.test.ts` runs a fixture directory under `agent-lint/test-fixtures/broken-relative-link/` through `runCli` with recording I/O (`function runFixture`), and calls `check` directly on inline text.

## Implementation steps

Each step after the first lands one rule with its registry entry, root-config entry at `"warn"`, tests, fixture, spec section, and README section. So every commit is green, and the root config never names an unregistered rule. For every step the build command is `$janissary/scripts/run.mjs check-diff`, plus `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, `npm --prefix agent-lint run test`, and `npm run lint:agents`, because the root check-diff does not cover the package ([assumption 6](#assumptions)). No source file may exceed the 200-line limit.

1. **Phrase matcher.** If `agent-lint/src/markdown/position.ts` does not exist, add `export` to `positionAt` in `link-destinations.ts`. Add `agent-lint/src/markdown/phrase-matches.ts` with its tests.
2. **`duplicate-instruction`.** Add `agent-lint/src/rules/duplicate-instruction.ts`. Register it, enable it at `"warn"` in `agent-lint.config.json`, and add its spec and README sections. Example line for a file `main.md` whose line 9 repeats line 3: `{"ruleId":"duplicate-instruction","explanation":"An instruction should appear only once in a file.","file":"main.md","line":9,"column":3,"severity":"warn","message":"Duplicate of line 3"}`.
3. **`filler-phrase`.** Add `agent-lint/src/rules/filler-phrase.ts` with the phrase list over `phraseMatches(maskCode(text), …)`. Register it, enable it at `"warn"`, and add its spec and README sections.
4. **`generic-instruction`.** Add `agent-lint/src/rules/generic-instruction.ts` with the dictionary and the qualifier check. Register it, enable it at `"warn"`, and add its spec and README sections. After this step, `npm run lint:agents` prints the warnings in [assumption 11](#assumptions) and exits 0.

In each rule step, `product/specs/agent-lint.md` gains one section for the rule, stating what it reports and does not report. `agent-lint/README.md`'s `## Rules` section documents the rule in the same shape as `broken-relative-link`, and its root config example lists the rule.

## UI design

1. **Command-line output.** The only user-facing surface is `npm run lint:agents` and agent-lint's NDJSON stdout lines, in a terminal or the CI log. The three rules add no option, prompt, colour, or progress display. They add new `ruleId`, `explanation`, and `message` values (requirements 2, 5, 10, 15, 20) in the existing seven-field line format, with `"severity":"warn"` under the root config. A run with only warnings exits 0. There are no key bindings or interactive states.

## Tests

All new tests are in agent-lint's own suite (`npm --prefix agent-lint run test`), colocated with the modules they cover. Each rule test file follows `broken-relative-link.test.ts`: one fixture run through `runCli` with recording I/O, which asserts the full seven-field line at `"warn"` and exit code 0, plus direct `check` calls on inline text. The `runCli` case passes the real `ruleRegistry` with a config naming the rule id, so it pins registration under that id (requirements 2, 3).

- `agent-lint/src/markdown/phrase-matches.test.ts`:
  - A phrase matches case-insensitively and returns its offset and as-written text (requirement 13).
  - A phrase does not match inside a longer word (`in orderly`, `xin order to`) or across punctuation (`in order. To`) (requirement 13).
  - A phrase matches across spaces, a tab, and one line break, but not across a blank line, and the returned text shows the break as one space (requirements 13, 15).
  - `'` in a phrase matches `’` in the text (requirement 13).
  - Overlapping phrases yield only the longest match at the earliest position (requirement 14).
- `agent-lint/src/rules/duplicate-instruction.test.ts`, fixture `agent-lint/test-fixtures/duplicate-instruction/`:
  - A repeated line is reported at its first non-blank character with `Duplicate of line <N>`, and a third copy names the first line (requirement 10).
  - Lines that differ only in case, emphasis, list marker, numbered marker, checkbox, blockquote marker, punctuation, or a trailing `\r` are reported (requirements 7, 9).
  - Two lines that differ only inside a code span are not reported (requirement 9).
  - Repeated headings, table rows, lines ending in `:`, lines of 4 words, and repeated lines inside a fence are not reported (requirements 6, 8).
  - The same line in two files is not reported (requirement 11).
  - The explanation is verbatim (requirement 5).
- `agent-lint/src/rules/filler-phrase.test.ts`, fixture `agent-lint/test-fixtures/filler-phrase/`:
  - One phrase from each group is reported at its first character with `Filler phrase: <phrase>` as written (requirements 12, 15).
  - `Please note that` is reported once (requirement 14).
  - A quoted phrase is reported, and a phrase in a code span or fence is not (requirements 6, 16).
  - The explanation is verbatim (requirement 5).
- `agent-lint/src/rules/generic-instruction.test.ts`, fixture `agent-lint/test-fixtures/generic-instruction/`:
  - One phrase from each group is reported with `Generic instruction: <phrase>` as written (requirements 17, 20).
  - `handle errors with Result`, `handle errors early with Result`, `write tests that cover the parser`, `follow the style guide at docs/style.md`, and `follow the style guide: …` are not reported. `Handle errors.`, `Write tests.`, and `Follow the style guide.` are (requirement 18).
  - `use descriptive names for variables` is reported (requirement 18).
  - Two phrases on one line give two reports, and a phrase in code is not reported (requirements 6, 20).
  - The explanation is verbatim (requirement 5).

## Out of scope

- Every other rule in `research/lint-rules.md`.
- The low-information-density rule (`research/lint-rules.md:92`). The user dropped it because its scoring needs more research. Planning measured the 618 sections of 50 or more words in the linted tree: the raw unique-word ratio ran from 0.28 to 0.93 and fell with section length, MATTR over 50-word windows ran from 0.61 to 0.94, and the stop-word ratio ran from 0.10 to 0.55.
- Fuzzy (Jaccard) duplicate matching. Feature text: "exact-only is the safe v1."
- Skipping phrases inside quotation marks (user answer: "Yes: report quoted phrases too"). Authors who want an example to pass write it as a code span.
- Configurable phrase lists or word minimum, inline disable comments, leading-article stripping for duplicates, and cleaning up the current-tree hits (scope extras the user declined).
- Copying third-party phrase lists verbatim, and a license notice for them (user answer: "Own list seeded from the MIT lists, reworded").

## Verification

1. After each step, `$janissary/scripts/run.mjs check-diff` passes, and so do `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint run test`.
2. `npm run lint:agents` from the repository root exits 0 (`echo $?` prints `0`). Every stdout line has `"severity":"warn"` and a `ruleId` of `duplicate-instruction`, `filler-phrase`, or `generic-instruction`. The lines include `generic-instruction` with message `Generic instruction: Write clean code` at `ai/tasks/fix-a-bug.md` line 100.
3. Temporarily append to `AGENTS.md` the line `In order to ship, run the full suite before pushing.` twice. Rerun `npm run lint:agents`. Expect a `duplicate-instruction` line for the second copy, with message `Duplicate of line <N>` naming the first, and two `filler-phrase` lines with message `Filler phrase: In order to`. The exit code is still 0. Revert the change.
4. A failure shows as exit code 1, a missing expected line, a non-JSON line, or a hit from code inside a fence.
