# Add duplicate, filler, and generic-instruction rules to agent-lint

**Complexity: 7/10** — ~270 added lines across four new modules, 20 requirements, ~27 test scenarios (p=6.83)

## Goal

agent-lint already ships six rules at `"error"`: `broken-relative-link` and the five defect rules from `5-new-agent-lint-rules.md`, which landed first. This feature adds three rules after them that catch wasted tokens in agent instruction files: an instruction repeated in the same file, filler phrases, and generic instructions that restate default agent behavior. An agent pays to read each of these and gains nothing from it, and each report points at text the author can delete or rewrite. The rules are heuristics, so the repository enables them as warnings: they show up in `npm run lint:agents` without failing it. Feature text: "add 5 agent-lint rules", listing duplicate instruction within a file (`research/lint-rules.md:450`), filler phrases and padded prose (`:71`), redundant generic or default-restating instruction (`:527`), and low information density (`:92`).

## Requirements

Each requirement quotes the feature text or a settled user answer.

General

1. The plan adds exactly three rules. The feature title says 5 and lists four. The user chose the four listed (user answer: "The four listed") and then dropped low information density (user answer: "drop this rule, it needs more research").
2. The rule ids are `duplicate-instruction`, `filler-phrase`, and `generic-instruction` (user answer).
3. Each new rule is registered in the rule registry, so a config can enable it by id.
4. The root `agent-lint.config.json` enables all three at `"warn"`, after the six existing `"error"` entries. `npm run lint:agents` prints their hits and still exits 0, and the CI `agent-lint` job does not fail on them. No instruction file is edited to land the rules (user answer: "All four at warn", applied to the three that remain).
5. Each rule's `explanation` is exactly (user answer: "Short 'must not' sentences"):
   - `duplicate-instruction`: `An instruction should appear only once in a file.`
   - `filler-phrase`: `Instruction files should not contain filler phrases that add tokens without information.`
   - `generic-instruction`: `Instruction files should not restate generic advice the agent already follows.`
6. No rule reports text inside a fenced code block or code span. `filler-phrase` and `generic-instruction` scan `maskCode(file.text)`. `duplicate-instruction` uses the masked text only to skip lines, and builds keys from the raw text (requirement 9).

`duplicate-instruction`

7. It reports an instruction line that repeats an earlier one in the same file, matching exactly after case, list-marker, and emphasis normalization. Feature text: "exact repeats after case/marker/emphasis normalization … exact-only is the safe v1."
8. It compares only prose lines whose key holds 5 or more words. It skips lines that are blank in the masked text, which includes every line of a fenced code block and its fence lines and any line consisting only of a code span; a skipped line neither reports nor seeds the first occurrence of a key. "Blank" in the masked-line, heading, table-row, trailing-`:`, and first-non-blank checks means a space or a tab. It also skips ATX heading lines (up to three spaces, then one to six `#`, then a space, tab, or end of line), table rows (first non-blank character `|`), and lines whose last non-blank character is `:` (user answer: "Prose lines of 5+ words; skip headings, table rows, lines ending in ':'").
9. A line's key is built from the raw line, not the masked one, so code-span contents stay in the key: `` Run `npm test` before every push. `` and `` Run `npm run lint` before every push. `` have different keys and are not duplicates. A trailing `\r` is dropped. The key is what remains after removing, at the line's start and in this order, any blockquote markers (`>`), then one list marker (`-`, `*`, or `+`, or one to nine digits followed by `.` or `)`, followed by a space), then one task checkbox (`[ ]`, `[x]`, or `[X]`). Stripping happens literally at the start of the raw line with no leading whitespace skipped first, so an indented numbered marker or checkbox keeps its digits or `x` in the key, and a ten-digit marker is not stripped. The rest is NFKC-normalized, lowercased, and reduced to its runs of Unicode letters and digits joined by single spaces. So `- **Run the tests** first, always.`, `1. run the tests first always`, and `> Run *the* tests first, always!` share one key.
10. A line whose key equals the key of an earlier compared line in the same file is reported at the line's first non-blank character (a space or tab is blank), with the message `Duplicate of line <N>`, where `<N>` is the 1-based line number of the first line with that key. A third copy also names the first line. The first line is not reported (user answer).
11. Lines in different files are never compared. Feature text: "Duplicate instruction within a file."

`filler-phrase`

12. It reports these phrases (user answer: all six groups offered):
    - Noting preambles: `it's worth noting`, `it is worth noting`, `it's important to note`, `it is important to note`, `it's important to remember`, `it is important to remember`, `it should be noted that`, `please note that`, `keep in mind that`.
    - Throat-clearing: `it goes without saying`, `needless to say`, `let me be clear`, `here's the thing`, `as we can see`.
    - Recap closers: `in conclusion`, `in summary`, `to summarize`, `to sum up`.
    - Back-references: `as previously mentioned`, `as mentioned above`, `as noted above`.
    - Wordy connectors: `in order to`, `for the purpose of`, `in the event that`, `with respect to`, `in terms of`, `on a regular basis`, `at the end of the day`.
    - `note that`.
13. Phrase matching is case-insensitive and whole-word: the characters just before and after a match are not letters, digits, or `_`. A straight `'` and a curly `’` match each other in either direction. The words of a phrase may be separated in the text by any run of spaces and tabs and at most one line break, where `\n`, `\r\n`, and a lone `\r` each count as that one line break and a second line break (a blank line) prevents the match. Any other character between them prevents the match, except punctuation that belongs to the listed phrase itself: that punctuation must appear in the text immediately after the previous word, followed by at least one whitespace character (spaces, tabs, or the one allowed line break), as with the comma in `write clean, maintainable code`. So punctuation counts inside a phrase when present and followed by whitespace, and does not count when missing, of the wrong kind, or not followed by whitespace.
14. Where listed phrases overlap, the longest match starting at the earliest position is reported, and scanning resumes at the first word after it. So `Please note that` is reported once, as `please note that`, and not again as `note that`, and a further occurrence later in the text still matches. Empty masked text, an empty phrase list, and empty or word-less list entries produce no matches, and duplicate entries (including entries that differ only in case or apostrophe style) still yield a single match for an occurrence.
15. Each match is reported at its first character with the message `Filler phrase: <phrase>`, where `<phrase>` is the matched text as written in the file, any line break in it shown as one space and other spacing preserved as written: `Filler phrase: In order to` (user answer).
16. A phrase inside quotation marks is reported like any other (user answer: "Yes: report quoted phrases too").

`generic-instruction`

17. It reports generic or default-restating instructions from a phrase dictionary and does not report project-specific qualified variants. Feature text: ""write clean code", "follow best practices", "read this carefully": phrase dictionary, with project-specific qualified variants excluded." The dictionary is (user answer: all four groups offered):
    - Code-quality platitudes: `write clean code`, `write clean and maintainable code`, `write clean, maintainable code`, `follow best practices`, `keep it simple`, `be consistent`, `use proper indentation`, `document your code`.
    - Assistant-behavior defaults: `be helpful`, `be accurate`, `be thorough`, `do your best`, `use proper syntax`, `write valid code`.
    - Meta-instructions: `read this carefully`, `read these instructions carefully`, `follow these instructions`, `follow the instructions`.
    - Qualified-only phrases (requirement 18): `handle errors`, `write tests`, `follow the style guide`, `use descriptive names`, `use descriptive naming`, `use descriptive variable names`.
18. A qualified-only phrase is not reported when a qualifier follows it, because that makes it project-specific. A qualifier word counts only as the next whole word after the match or, for `handle errors` only, as the whole word after one other whole word. The gap between the match and that next word, and for `handle errors` the gap between the intervening word and the qualifier word, may hold only spaces and tabs and at most one line break (`\n`, `\r\n`, or a lone `\r` each counting as the one break, as in requirement 13); a blank line or any other character in the gap does not count. After `handle errors`, a qualifier is `with`, `using`, `via`, or `by`, either next or after one other word (`handle errors with Result`, `handle errors early with Result`). After `write tests`, it is the next word `for`, `that`, `using`, `with`, or `in`. After `follow the style guide`, it is the next word `at`, `in`, or `from`, or a following `:`, `(`, or `[` preceded only by optional spaces and tabs and at most one line break, so such punctuation after a blank line does not spare the phrase. The `use descriptive` phrases have no qualifier and are always reported. So `Write tests that cover the parser.` passes, and `Write tests.` is reported.
19. Matching, overlap, and quoting follow requirements 13, 14, and 16.
20. Each match is reported at its first character with the message `Generic instruction: <phrase>`, with `<phrase>` formed as in requirement 15: `Generic instruction: Write clean code` (user answer). Two phrases on one line are two reports.

## Design decisions

- Each rule is its own module under `agent-lint/src/rules/`, implementing the `Rule` contract ([assumption 1](#assumptions)) and registered in `ruleRegistry` ([assumption 2](#assumptions)), following `broken-relative-link`.
- No runtime dependency is added. The package uses only Node.js built-ins at runtime (`agent-lint/README.md`).
- The duplicate key (requirement 9) is NFKC-normalized, lowercased runs of `\p{L}` and `\p{N}`. That one pass drops emphasis, backticks, and punctuation. Leading markers are stripped first because a numbered marker's digits would otherwise stay in the key, and the stripping follows requirement 9 literally and in order at the start of the raw line, with no leading whitespace skipped first and static patterns, none built from file text. A word minimum keeps short labels such as `Done.` from matching. Sources: https://asitis.app/rules/duplicate-rule ; https://github.com/YusufBeratZengin/prompt-lint/blob/main/src/rules/pl002-duplicate-content.js ; https://raw.githubusercontent.com/YusufBeratZengin/prompt-lint/main/docs/rules.md ; https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/String/normalize
- The duplicate rule splits the raw text and `maskCode(file.text)` on `\n` and walks the two line lists in step. That works because masking keeps every newline in place ([assumption 3](#assumptions)). It knows each line number directly and needs no offset-to-position function. The column is the 1-based index of the raw line's first character that is not a space or tab, counted in UTF-16 code units like `positionAt`. A trailing `\r` is dropped, as `maskFencedBlocks` does ([assumption 3](#assumptions)). The heading, table-row, and trailing-`:` checks look at the raw line.
- The phrase lists live as constants in their rule modules: the filler list in `filler-phrase.ts`, and the dictionary with each entry's qualifier set in `generic-instruction.ts`. Neither module passes 200 lines, so no sibling data module (`filler-phrase-list.ts`, `generic-instruction-list.ts`) was needed.
- The sibling plan `5-new-agent-lint-rules.md` landed first, so this feature's entries go after its six rules in `rule-registry.ts`, `agent-lint.config.json`, `product/specs/agent-lint.md`, and `agent-lint/README.md`, keeping both sets. Rules run in config order ([assumption 9](#assumptions)).
- `filler-phrase` and `generic-instruction` share one phrase matcher in `agent-lint/src/markdown/phrase-matches.ts`. It takes already-masked text (masking is the caller's job) and a phrase list and returns each match's offset — the index of its first character in the masked text handed in — and its as-written text under requirements 13 and 14, in text order. It splits the text into words with `Intl.Segmenter` at `word` granularity, keeping the word-like segments and their indexes, and compares phrase word sequences against that stream. The segmenter keeps an apostrophe between letters and `_` inside one word, so `it's`, `here’s`, and `my_var` are one word each. Before comparing, a straight `'` in a word is replaced by `’`, and the word is lowercased, on both the phrase side and the text side. Whitespace between words is spaces and tabs plus at most one line break, where `\r\n` and a lone `\r` each count as the one break and a second break ends the candidate. The whole-word rule of requirement 13 falls out of segmentation: `orderly` is one word and never equals `order`. It builds no regex from the phrase list, so `security/detect-unsafe-regex` has nothing to flag ([assumption 8](#assumptions)). Punctuation inside a phrase, such as the comma in `write clean, maintainable code`, must appear in the text immediately after the previous word, followed by whitespace. The module also exports its `wordSegments` helper, its `WordSegment` type, and its whitespace-gap validation (`isWhitespaceGap`), because the matcher is the existing owner of segmentation, normalization, and gap rules and both phrase rules already import `phraseMatches` from it; the generic-instruction qualifier check reuses that exported gap validation with no whitespace requirement for gaps before a qualifier word.
- The phrase lists are this project's own. Every entry was written for this plan, seeded from MIT-licensed lists and reworded rather than copied, so no license notice is added (user answer: "Own list seeded from the MIT lists, reworded"). Seed sources: https://github.com/lukasmetzler/agenteval/blob/main/src/lint/bloatScorer.ts ; https://github.com/jdkato/voices/blob/main/Voices/styles/Voices/ThroatClearing.yml ; https://github.com/kcotias/agentlint/blob/main/src/rules/categories/prompt.ts ; `ai/guidelines/human-writing-guidelines.md:7`.
- The qualifier check for requirement 18 lives in `generic-instruction.ts`. The generic rule segments the masked text once with the shared `wordSegments` and passes that segment list into the qualifier check instead of re-segmenting for every qualified match. Each dictionary entry carries a word count precomputed once from its phrase (`wordSegments(phrase).length`), because the number of word-like segments in an entry equals the number in any text that phrase matched. For a qualified-only match, the check finds the match's first word segment by its offset, uses the entry's word count to locate the last matched word — never adding the break-normalized as-written text's length to the offset, since a `\r\n` inside the matched slice is shown as one space — and then reads the next word segment (and, for `handle errors`, the one after a single intervening word) across gaps validated by the shared gap rule in requirement 18; for `follow the style guide` it also scans the masked text after the last matched word for a `:`, `(`, or `[` across such a gap, which may be empty. Qualifier words compare case-insensitively because segments are already normalized. Each qualified-only entry carries its own qualifier set, and the other entries carry none. Sharing the segmentation changed nothing user-visible: no dictionary phrase, qualifier set, message, registry entry, or config entry differs, and the rule stays within the 200-line limit.
- Filler and generic phrase positions come from `positionAt`, imported from `agent-lint/src/markdown/position.ts`, where the landed sibling plan had already moved and exported it; no rule copies it, and the matcher itself returns offsets only. `duplicate-instruction` does not import it.
- `duplicate-instruction` compares single lines. An instruction that wraps across lines differently in its two copies is missed. The repository writes one instruction per line with no hard wraps (`AGENTS.md`, "Plan and task formatting"), so this is rare here. Joining wrapped paragraph lines before keying is the upgrade path if it ever matters.
- Single words such as `just` and `simply` are not in the filler list, because the tree has 63 and 6 legitimate uses of them (measured during planning).

## Preserved behavior

1. Config semantics are unchanged: a rule absent from `rules` never runs, and an unknown rule id is a config error. Regression never allowed: a new rule running without being listed, or the registry change letting an unknown id through. Pinning test: `agent-lint/src/config.test.ts` "reports an unknown rule id".
2. Each violation is one NDJSON line with exactly the fields `ruleId`, `explanation`, `file`, `line`, `column`, `severity`, `message`, in that order. Regression never allowed: a new rule adding, dropping, or reordering a field. Pinning test: `agent-lint/src/lint.test.ts` "writes the exact NDJSON line and hands the stub the LintFile".
3. Warn-severity violations print but do not fail the run: the CLI exits 0 when every violation is a warning. Regression never allowed: a warn hit from a new rule making `npm run lint:agents` or the CI `agent-lint` job exit 1. Pinning test: `agent-lint/src/run-cli.test.ts` "exits 0 with warn lines for the warn config".
4. Sharing word segmentation between the phrase matcher and the generic-instruction qualifier check changed no matching, reporting, or sparing: the same phrases are reported or spared with the same messages, including the comma phrase and the qualifier gap limits. Regression never allowed: a filler match changing offset or text, or a qualified variant being reported or wrongly spared. Pinning tests: the existing `phrase-matches`, `filler-phrase`, and `generic-instruction` suites, which needed no new cases for the refactor.

## Assumptions

1. A rule is an object with `id`, `explanation`, and `check(file, report)`, and `report(line, column, message)` emits one violation: `agent-lint/src/rule.ts:12` `export interface Rule`, `:8` `export type Report`.
2. Rules are looked up by id in `agent-lint/src/rule-registry.ts:12` `export const ruleRegistry`, and a config naming an absent id is a config error: `agent-lint/src/config.ts:70` `` `unknown rule id "${id}"` ``.
3. `maskCode` blanks fenced blocks and code spans to spaces and keeps newlines, so masked offsets equal raw offsets. `maskFencedBlocks` strips a trailing `\r` from each line before matching: `agent-lint/src/markdown/mask-code.ts:161` `export function maskCode`, `:6` `function blankRange`, `:86` `if (line.endsWith('\r'))`.
4. Only error-severity violations set the failing exit: `agent-lint/src/lint.ts:36` `if (severity === 'error')`.
5. The root config lints `ai/**/*.md` and `AGENTS.md`, ignores `ai/AGENTS_TEMPLATE.md`, and enables the six sibling rules at `"error"` and the three new rules at `"warn"`: `agent-lint.config.json:5` `"broken-relative-link": "error"`, `:11` `"duplicate-instruction": "warn"`. The CI `agent-lint` job runs `npm run lint:agents`: `.github/workflows/ci.yml:72`.
6. The root `check-diff` does not lint, typecheck, or test the self-contained `agent-lint/` package. Its own scripts do that: `agent-lint/package.json:8` `"typecheck"`, `:9` `"test": "vitest run"`, `:10` `"lint": "eslint ."`.
7. Offsets become 1-based line and column in `agent-lint/src/markdown/position.ts:1` `export function positionAt`, exported from its defining file where the sibling plan moved it.
8. agent-lint's ESLint config enforces 200 non-blank, non-comment lines per source file, `security/detect-unsafe-regex`, and `sonarjs/cognitive-complexity` 15, and exempts tests from the line limit: `agent-lint/eslint.config.mjs:9` `'max-lines'`, `:41` `'security/detect-unsafe-regex': 'error'`, `:47` `'max-lines': 'off'` for tests.
9. Enabled rules run in the order the config lists them: `agent-lint/src/run-cli.ts:57` `for (const [id, severity] of Object.entries(config.rules))`.
10. The package compiles against the ES2024 library, which types `Intl.Segmenter`: `agent-lint/tsconfig.json:4` `"lib": ["ES2024", "DOM"]`.
11. Current-tree hits, measured during planning in the files the root config lints. No exact duplicate line of 4 or more words exists outside code, headings, and table rows. `generic-instruction` matches "Write clean code; let it speak for itself." in five files: `ai/tasks/fix-a-bug.md:100`, `ai/tasks/resolve-technical-debt.md:117`, `ai/tasks/work-an-issue.md:77`, `ai/tasks/feature/build-a-feature.md:97`, `ai/tasks/feature/work-pull-request-issue.md:91`, and `"handle errors"` at `ai/tasks/planning/improve-plan.md:60`. `filler-phrase` matches about a dozen lines, among them `ai/tasks/update-documentation.md:109`, which quotes filler as examples to avoid. All of these print as warnings.

## Existing functionality

1. Code masking: `agent-lint/src/markdown/mask-code.ts:161` `export function maskCode`, used by all three rules.
2. Position computation: `agent-lint/src/markdown/position.ts:1` `export function positionAt`, imported by `filler-phrase` and `generic-instruction` from its defining file.
3. Word segmentation: `wordSegments` and `isWhitespaceGap` in `agent-lint/src/markdown/phrase-matches.ts:23` and `:63`, built on the built-in `Intl.Segmenter` with `granularity: 'word'`, used by `phraseMatches` and shared with the generic-instruction qualifier check in place of a hand-written tokenizer or a duplicated segmenter.
4. NDJSON emission: `agent-lint/src/lint.ts:16` `export function lintFiles` writes the seven fields for each `report` call. New rules emit through it unchanged.
5. Rule test pattern: `agent-lint/src/rules/broken-relative-link.test.ts:23` `function runFixture` runs a fixture directory under `agent-lint/test-fixtures/broken-relative-link/` through `runCli` with recording I/O against the real `ruleRegistry`, and calls `check` directly on inline text.

## Implementation steps

Each step after the first lands one rule with its registry entry, root-config entry at `"warn"`, tests, fixture, spec section, and README section. So every commit is green, and the root config never names an unregistered rule. For every step the build command is `$janissary/scripts/run.mjs check-diff`, plus `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, `npm --prefix agent-lint run test`, and `npm run lint:agents`, because the root check-diff does not cover the package ([assumption 6](#assumptions)). No source file exceeds the 200-line limit.

1. **Phrase matcher.** Add `agent-lint/src/markdown/phrase-matches.ts` with its tests (`agent-lint/src/markdown/phrase-matches.test.ts`), exporting `phraseMatches` over caller-masked text. `positionAt` already lives exported in `agent-lint/src/markdown/position.ts`, so this step edits no existing production file: nothing is registered, and `agent-lint.config.json`, `product/specs/agent-lint.md`, and `agent-lint/README.md` are untouched, because their rule entries belong to the rule steps.
2. **`duplicate-instruction`.** Add `agent-lint/src/rules/duplicate-instruction.ts`. Register it, enable it at `"warn"` in `agent-lint.config.json`, and add its spec and README sections. Example line for a file `main.md` whose line 9 repeats line 3: `{"ruleId":"duplicate-instruction","explanation":"An instruction should appear only once in a file.","file":"main.md","line":9,"column":3,"severity":"warn","message":"Duplicate of line 3"}`.
3. **`filler-phrase`.** Add `agent-lint/src/rules/filler-phrase.ts` with the phrase list over `phraseMatches(maskCode(text), …)`. Register it, enable it at `"warn"`, and add its spec and README sections.
4. **`generic-instruction`.** Add `agent-lint/src/rules/generic-instruction.ts` with the dictionary and the qualifier check. Register it, enable it at `"warn"`, and add its spec and README sections; the spec's Generic instructions matching sentence excepts punctuation that belongs to the listed phrase itself, which must appear in the text followed by whitespace, while any other character between a phrase's words still prevents a match. After this step, `npm run lint:agents` prints the warnings in [assumption 11](#assumptions) and exits 0.

In each rule step, `product/specs/agent-lint.md` gains one section for the rule, stating what it reports and does not report. `agent-lint/README.md`'s `## Rules` section documents the rule in the same shape as `broken-relative-link`, its root config example lists the rule, and each step adds the rule to every other enumeration of the rules in that README — the intro list, the no-violation-lines expectations in the repository-run and stand-alone sections, the stated rule count, and the `## Output format` construct list — so no enumeration still describes only the earlier rules and the stated count ends at nine.

## UI design

1. **Command-line output.** The only user-facing surface is `npm run lint:agents` and agent-lint's NDJSON stdout lines, in a terminal or the CI log. The three rules add no option, prompt, colour, or progress display. They add new `ruleId`, `explanation`, and `message` values (requirements 2, 5, 10, 15, 20) in the existing seven-field line format, with `"severity":"warn"` under the root config. A run with only warnings exits 0. There are no key bindings or interactive states.

## Tests

All new tests are in agent-lint's own suite (`npm --prefix agent-lint run test`), colocated with the modules they cover. Each rule test file follows `broken-relative-link.test.ts`: one fixture run through `runCli` with recording I/O, which asserts the full seven-field line at `"warn"` and exit code 0, plus direct `check` calls on inline text. The `runCli` case passes the real `ruleRegistry` with a config naming the rule id, so it pins registration under that id (requirements 2, 3). The shared-segmentation refactor and the spec gap-wording correction added no new tests and changed no code behavior; the existing suites below are their regression check.

- `agent-lint/src/markdown/phrase-matches.test.ts`:
  - A phrase matches case-insensitively and returns its offset and as-written text (requirement 13).
  - A phrase does not match inside a longer word (`in orderly`, `xin order to`, `in_order to`) or across punctuation the phrase does not contain (`in order. To`) (requirement 13).
  - Punctuation inside the phrase matches when present and followed by whitespace (`write clean, maintainable code`), and does not match when missing, of the wrong kind, or not followed by whitespace (requirement 13).
  - A phrase matches across spaces, a tab, and one line break (`\n`, `\r\n`, or a lone `\r`), but not across a blank line, and the returned text shows the break as one space while preserving other spacing (requirements 13, 15).
  - `'` in a phrase matches `’` in the text, and a curly apostrophe in the phrase matches a straight one in the text (requirement 13).
  - Overlapping phrases yield only the longest match at the earliest position, and scanning resumes after it to find a later occurrence (requirement 14).
  - Empty masked text, an empty phrase list, and empty or word-less list entries yield no matches, and duplicate entries (including case and apostrophe variants) yield a single match (requirement 14).
  - Only the prose occurrence matches when the caller masks code first (requirement 6).
- `agent-lint/src/rules/duplicate-instruction.test.ts`, fixture `agent-lint/test-fixtures/duplicate-instruction/`:
  - A repeated line is reported at its first non-blank character with `Duplicate of line <N>`, and a third copy names the first line (requirement 10).
  - Lines that differ only in case, emphasis, list marker, numbered marker, checkbox, blockquote marker, punctuation, or a trailing `\r` are reported (requirements 7, 9).
  - Markers are not stripped after leading whitespace, and a ten-digit marker is not stripped (requirement 9).
  - Two lines that differ only inside a code span are not reported, but identical ones are (requirement 9).
  - Repeated headings, table rows, lines ending in `:`, lines of 4 words, repeated lines inside a fence, and repeated lines consisting only of a code span are not reported; a repeated line of exactly 5 words and a seven-hash line are (requirements 6, 8).
  - A fenced copy does not seed the first occurrence reported for a later prose copy (requirement 8).
  - The same line in two files is not reported (requirement 11).
  - The explanation is verbatim (requirement 5).
- `agent-lint/src/rules/filler-phrase.test.ts`, fixture `agent-lint/test-fixtures/filler-phrase/`:
  - One phrase from each group is reported at its first character with `Filler phrase: <phrase>` as written (requirements 12, 15).
  - `Please note that` is reported once (requirement 14).
  - A quoted phrase is reported, and a phrase in a code span or fence is not (requirements 6, 16).
  - A phrase split by one line break, including `\r\n`, is reported once at its first character with the break shown as one space (requirements 13, 15).
  - The explanation is verbatim (requirement 5).
- `agent-lint/src/rules/generic-instruction.test.ts`, fixture `agent-lint/test-fixtures/generic-instruction/`:
  - One phrase from each group is reported with `Generic instruction: <phrase>` as written (requirements 17, 20).
  - `handle errors with Result`, `handle errors early with Result`, `write tests that cover the parser`, `follow the style guide at docs/style.md`, and `follow the style guide: …` are not reported. `Handle errors.`, `Write tests.`, and `Follow the style guide.` are (requirement 18).
  - A qualified variant whose phrase words are split by a `\r\n` break and followed by its qualifier is not reported, a qualifier word after one line break (including after the one intervening word for `handle errors`) spares the phrase, and a qualifier after a blank line does not (requirement 18).
  - The qualifier gap and intervening-word limits hold: a qualifier after punctuation in the gap does not spare, `write tests` with an intervening word before its qualifier word is still reported, `handle errors` with two intervening words is still reported, `follow the style guide (` spares, and style-guide punctuation after a blank line does not (requirement 18).
  - `use descriptive names for variables` is reported (requirement 18).
  - Two phrases on one line give two reports, a phrase in quotation marks is reported, and a phrase in a code span or fence is not (requirements 6, 16, 20).
  - A phrase split by one line break, including `\r\n`, is reported at its first character with the break shown as one space (requirements 13, 20).
  - The explanation is verbatim (requirement 5).

## Out of scope

- Every other rule in `research/lint-rules.md`.
- The low-information-density rule (`research/lint-rules.md:92`). The user dropped it because its scoring needs more research. Planning measured the 618 sections of 50 or more words in the linted tree: the raw unique-word ratio ran from 0.28 to 0.93 and fell with section length, MATTR over 50-word windows ran from 0.61 to 0.94, and the stop-word ratio ran from 0.10 to 0.55.
- Fuzzy (Jaccard) duplicate matching. Feature text: "exact-only is the safe v1."
- Skipping phrases inside quotation marks (user answer: "Yes: report quoted phrases too"). Authors who want an example to pass write it as a code span.
- Configurable phrase lists or word minimum, inline disable comments, leading-article stripping for duplicates, and cleaning up the current-tree hits (scope extras the user declined).
- Copying third-party phrase lists verbatim, and a license notice for them (user answer: "Own list seeded from the MIT lists, reworded").
- Masking code inside the phrase matcher (callers pass `maskCode` output), dropping qualified variants inside the matcher (the generic rule drops them), and offset-to-position conversion inside the matcher (consumers use `positionAt`).
- Sparing qualified variants beyond the qualifier sets in requirement 18, and sparing the `use descriptive` phrases.
- Joining wrapped paragraph lines before duplicate keying.

## Verification

1. After each step, `$janissary/scripts/run.mjs check-diff` passes, and so do `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint run test`.
2. `npm run lint:agents` from the repository root exits 0 (`echo $?` prints `0`). Every stdout line has `"severity":"warn"` and a `ruleId` of `duplicate-instruction`, `filler-phrase`, or `generic-instruction`. The lines include `generic-instruction` with message `Generic instruction: Write clean code` at `ai/tasks/fix-a-bug.md` line 100.
3. Temporarily append to `AGENTS.md` the line `In order to ship, run the full suite before pushing.` twice. Rerun `npm run lint:agents`. Expect a `duplicate-instruction` line for the second copy, with message `Duplicate of line <N>` naming the first, and two `filler-phrase` lines with message `Filler phrase: In order to`. The exit code is still 0. Revert the change.
4. The Generic instructions section of `product/specs/agent-lint.md`, read side by side with the generic-instruction matching bullet in `agent-lint/README.md`, excepts phrase-internal punctuation followed by whitespace and still bars any other character between a phrase's words and any blank line; the existing `phraseMatches` punctuation cases and the generic-instruction comma-phrase case pass unchanged.
5. A failure shows as exit code 1, a missing expected line, a non-JSON line, or a hit from code inside a fence.
