# Add the shared phrase matcher to agent-lint

**Complexity: 4/10** — ~120 added lines in one new module, 8 requirements, 11 scenarios (p=5.105)

## Goal

agent-lint needs a shared way to find filler phrases and generic instructions in prose without reporting code, and without building regular expressions from phrase lists. This subplan adds that matcher as a standalone module with its own tests, before the two rules that consume it — `filler-phrase` in `add-5-agent-lint-rules-3-filler-phrase.md` and `generic-instruction` in `add-5-agent-lint-rules-4-generic-instruction.md` — land. The `duplicate-instruction` rule in `add-5-agent-lint-rules-2-duplicate-instruction.md` does not use the matcher and is independent of this subplan. It implements the matcher half of the canonical source plan at `./product/plans/complete/add-5-agent-lint-rules.md`, whose text stays unchanged there. Nothing registers a rule, changes the root config, or alters CLI output in this subplan, so the tree stays green while the shared contract exists for its consumers.

## Requirements

1. The matcher lives in a new module, `agent-lint/src/markdown/phrase-matches.ts`, and exports a function named `phraseMatches` that takes the masked text first and a phrase list second and returns, in text order, each match's offset — the index of its first character in the masked text handed in — and its as-written text (source requirements 13 and 14; source design decision on the shared matcher).
2. Matching is case-insensitive and whole-word: the characters just before and after a match are not letters, digits, or `_` (source requirement 13).
3. Between consecutive words of a match, the text between them may hold only spaces, tabs, and at most one line break (`\n`, `\r\n`, or a lone `\r`); any other character between them, such as punctuation the phrase does not contain, prevents the match. Punctuation that sits between words in the listed phrase itself (the comma in `write clean, maintainable code`) must appear in the text immediately after the previous word, followed by at least one whitespace character drawn from spaces, tabs, and at most one line break, so `write clean,maintainable code` and `write clean maintainable code` do not match that phrase (source requirement 13; source design decision, comma example `write clean, maintainable code`).
4. A straight apostrophe `'` and a curly apostrophe `’` match each other in either direction — a straight apostrophe in the phrase matches a curly one in the text, and a curly one in the phrase matches a straight one in the text (source requirement 13).
5. Where listed phrases overlap, the longest match starting at the earliest position is reported — longest among the phrases that match in full at that position, gap rules included — and scanning resumes at the first word after it, so `Please note that` matches once as `please note that` and not again as `note that`, and a further occurrence later in the text still matches (source requirement 14).
6. The returned as-written text is the matched slice of the input text from its first word's first character to its last word's last character, as written, except that each line break in it (`\n`, `\r\n`, or a lone `\r`) is shown as one space; other spacing is preserved as written, so consumers can form messages such as `Filler phrase: In order to` and `Generic instruction: Write clean code` (source requirements 15 and 20, text-formation half).
7. The caller supplies already-masked text; the matcher does not mask code itself, and callers pass the output of `maskCode(file.text)`, so text inside fenced code blocks and code spans never reaches matching (source requirement 6, matcher-consumer half).
8. Empty boundaries produce no matches: empty masked text and an empty phrase list return no matches, a phrase-list entry that is empty or holds no word-like segment never matches, and duplicate entries (including entries that differ only in case or apostrophe style) still yield a single match for an occurrence.

## Design decisions

- The matcher segments both the masked text and each phrase-list entry with `Intl.Segmenter` at `word` granularity, constructed with an undefined locale as the package's existing segmenter is (existing functionality 2), keeping the text's word-like segments (`isWordLike`) and their indexes. A candidate matches when the normalized word sequences are equal and every gap between consecutive matched words in the text passes requirement 3: only spaces, tabs, and at most one line break, preceded immediately by the between-word punctuation the phrase itself holds, when it holds any (source design decision; assumption 3).
- It is not a hand-written tokenizer and builds no regular expression from the phrase list, so the package's `security/detect-unsafe-regex` rule has nothing to flag (source design decision; assumption 5).
- The segmenter keeps an apostrophe between letters and `_` inside one word, so `it's`, `here’s`, and `my_var` are one word each; before comparing, a straight `'` in a word is replaced by `’` and the word is lowercased, on both the phrase side and the text side, so the apostrophe equivalence of requirement 4 holds in either direction (source design decision).
- Whitespace between words is spaces and tabs plus at most one line break, where `\r\n` and a lone `\r` each count as the one line break; a second line break — a blank line, with or without spaces or tabs between the breaks — ends the candidate (source design decision; requirements 3 and 6).
- The whole-word rule is a consequence of segmentation rather than a separate boundary check on raw characters: `orderly` is one word and never equals `order` (source design decision; source requirement 13 test `in orderly` and `xin order to`).
- A phrase entry matches by its word sequence and the punctuation between its words; punctuation before its first word or after its last word takes no part, and an entry with no word-like segment never matches (requirement 8), because neither consumer list in `add-5-agent-lint-rules-3-filler-phrase.md` nor `add-5-agent-lint-rules-4-generic-instruction.md` holds such an entry.
- `agent-lint/src/markdown/position.ts` already exports `positionAt` on the current tree, landed by the sibling plan, so this subplan does not add an export or touch `link-destinations.ts`; converting offsets to line and column is the consumers' job, not the matcher's (source design decision, stale branch resolved by current code; assumption 6).
- No runtime dependency is added; the matcher uses only the Node.js built-in `Intl.Segmenter`, typed by the package's ES2024 lib (source design decision; assumption 3).

## Preserved behavior

None found

## Assumptions

1. `maskCode` blanks fenced blocks and code spans to spaces and keeps newlines, so masked offsets equal raw offsets for later consumers: `agent-lint/src/markdown/mask-code.ts:161` `export function maskCode`, `:163` `maskFencedBlocks(text, chars)`, `:164` `maskCodeSpans(chars)`.
2. Masking blanks ranges with `blankRange`, which writes a space over every character except `\n`, keeping newlines — and so line structure and offsets — in place: `agent-lint/src/markdown/mask-code.ts:6` `function blankRange`.
3. The package compiles against the ES2024 library, which types `Intl.Segmenter`: `agent-lint/tsconfig.json:4` `"lib": ["ES2024", "DOM"]`.
4. agent-lint's ESLint config enforces a 200 non-blank, non-comment line limit per source file and exempts test files from it: `agent-lint/eslint.config.mjs:9` `'max-lines'`, `:47` `'max-lines': 'off'`.
5. The same config makes `security/detect-unsafe-regex` an error: `agent-lint/eslint.config.mjs:41` `'security/detect-unsafe-regex': 'error'`.
6. `positionAt` is already exported from its own module, moved there by the landed sibling plan: `agent-lint/src/markdown/position.ts:1` `export function positionAt`.
7. Existing rules import `positionAt` from that defining file rather than copying it: `agent-lint/src/markdown/link-destinations.ts:1` `import { positionAt } from './position.js'`, `agent-lint/src/rules/invisible-unicode.ts:1` `import { positionAt } from '../markdown/position.js'`.
8. The root check-diff does not lint, typecheck, or test the self-contained `agent-lint/` package; the package's own scripts do, so this subplan also runs them: `agent-lint/package.json:8` `"typecheck": "tsc --noEmit -p tsconfig.json"`, `:9` `"test": "vitest run"`, `:10` `"lint": "eslint ."`.

## Existing functionality

1. Code masking: `maskCode` at `agent-lint/src/markdown/mask-code.ts:161` in `export function maskCode`, passed in masked by later consumers and reused unchanged.
2. Word segmentation: `Intl.Segmenter` is already used in the package at `grapheme` granularity, constructed with an undefined locale, at `agent-lint/src/rules/invisible-unicode.ts:13` `new Intl.Segmenter(undefined, { granularity: 'grapheme' })`; no `word`-granularity segmentation or tokenizer exists today, so the matcher follows that construction with `word` granularity as its own mechanism.
3. Position computation: `positionAt` at `agent-lint/src/markdown/position.ts:1` in `export function positionAt`, deliberately not used here because the matcher returns offsets.

## Implementation steps

1. **Add the matcher module and its tests.** Add `agent-lint/src/markdown/phrase-matches.ts` implementing the contract in the Requirements above, with the segmenter, gap validation against requirement 3, apostrophe folding and lowercasing on both sides, the one-line-break whitespace rule, the longest-earliest overlap rule, and as-written text formation described in Design decisions, and add `agent-lint/src/markdown/phrase-matches.test.ts`, importing the matcher with the `.js` suffix as the neighbouring `mask-code.test.ts` does, covering the scenarios in Tests. This step edits no existing production file: `position.ts` already exports `positionAt`, no rule is registered, and `agent-lint.config.json`, `product/specs/agent-lint.md`, and `agent-lint/README.md` are untouched, because their rule entries belong to the later subplans named in the Goal. The module is complete and green on its own even though its first consumer lands in `add-5-agent-lint-rules-3-filler-phrase.md`. Build command: `$janissary/scripts/run.mjs check-diff`, and because the root check-diff does not cover the self-contained `agent-lint/` package (assumption 8), also `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint run test` after this step. No source file may exceed the 200-line limit; if the module would pass it, extract a cohesive piece into a sibling module rather than compacting.

## Tests

All tests are in agent-lint's own suite (`npm --prefix agent-lint run test`), colocated with the module they cover, in `agent-lint/src/markdown/phrase-matches.test.ts`:

- A phrase matches case-insensitively and returns its offset into the input text and its as-written text (requirements 1 and 2).
- A phrase does not match inside a longer word: `in orderly`, `xin order to`, and `in_order to` against `in order to` (requirement 2).
- A phrase does not match across punctuation it does not contain: `in order. To` against `in order to` (requirement 3).
- Punctuation inside the phrase matches when present and followed by whitespace: `write clean, maintainable code` in the text against that phrase (requirement 3).
- Punctuation inside the phrase missing, of the wrong kind, or not followed by whitespace does not match: `write clean maintainable code`, `write clean. maintainable code`, and `write clean,maintainable code` against `write clean, maintainable code` (requirement 3).
- A phrase matches across a run of spaces, a tab, and one line break (requirement 3).
- A phrase does not match across a blank line — two line breaks, with or without spaces or tabs between them (requirement 3).
- The returned text shows a line break as one space, including a `\r\n`, with other spacing preserved as written (requirement 6).
- Apostrophes match in either direction: a straight apostrophe in the phrase matches a curly one in the text, and a curly one in the phrase matches a straight one in the text (requirement 4).
- Overlapping phrases yield only the longest match at the earliest position, and scanning resumes after it to find a later occurrence (requirement 5).
- Empty masked text, an empty phrase list, and empty or word-less list entries yield no matches, and duplicate list entries yield a single match for an occurrence (requirement 8).

## Out of scope

- Any rule module, registry entry, root-config entry, spec section, or README section; those belong to `add-5-agent-lint-rules-2-duplicate-instruction.md`, `add-5-agent-lint-rules-3-filler-phrase.md`, and `add-5-agent-lint-rules-4-generic-instruction.md`.
- Masking code inside the matcher; masking is the caller's job with `maskCode` (requirement 7).
- Dropping qualified variants; the matcher returns every match and `generic-instruction` in `add-5-agent-lint-rules-4-generic-instruction.md` drops the ones its qualifier check spares.
- Offset-to-position conversion; consumers use `positionAt` from `agent-lint/src/markdown/position.ts`.
- Configurable phrase lists, fuzzy matching, and every other rule in `research/lint-rules.md`, including the dropped low-information-density rule.

## Verification

1. After the implementation step, `$janissary/scripts/run.mjs check-diff` passes, and so do `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint run test`, because the root check-diff does not cover the package (assumption 8).
2. `npm run lint:agents` from the repository root still exits 0 with no new output lines, since no rule or config entry was added.
3. The new `phrase-matches.test.ts` scenarios above pass, including the non-match across punctuation the phrase does not contain, the match and non-matches for punctuation inside the phrase, and the one-line-break match whose returned text contains a single space.
4. A failure shows as a failing agent-lint test, a typecheck or lint error in the package, or a lint:agents line from a rule this subplan was not supposed to touch.
5. `git status` after the step shows only the two new files — the matcher module and its test — added and no existing file modified, since this subplan edits no existing production file.
