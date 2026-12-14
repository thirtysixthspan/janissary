# Fix the sentence-unit block range so a line blank only after protected-span masking does not end it

**Complexity: 3/10** — ~3 added lines in one file, 4 requirements, 3 test scenarios (p=3.82).

## Goal

`sentenceUnits` re-derives a block's last line from the protected-span-masked text, so a line holding only a bare URL or only a version number looks blank and ends the block, even though `segmentBlocks` opened that block from the code-masked text and still includes the lines after it. Every sentence after such a line in the same block is therefore never counted or reported. Derive the range's blank test from the code-masked lines, matching the segmentation that opened the block, while keeping protected-span masking for the joined text and the word counts, so the rest of the block's sentences are still returned.

## Requirements

1. The block range's blank-line test uses the code-masked lines, `maskCode(text).split('\n')`, the same view `segmentBlocks` uses: a line that is blank only after link-destination, bare-URL, or decimal masking no longer ends the range.
2. `joinRange` and the word counts keep using `maskProtectedSpans`, so a masked span still contributes no words and its width still keeps later columns exact.
3. A line that is blank in the code-masked text still ends the range, as do heading, table-row, and list-item lines, so a truly blank line and a code-span-only line behave as before.
4. Tests in `sentence-units.test.ts` cover a block continuing through a bare-URL-only line and a block continuing through a version-only line, asserting the sentences after each are returned; the existing code-span-only range case stays unchanged.

## Design decisions

- Compute the code-masked lines once in `sentenceUnits` and pass them to `blockLastLine`, renaming that parameter to `codeMaskedLines` so the two masking views cannot be confused.
- Keep `maskProtectedSpans` for the join only: the URL or version text must not become words, and blanking it length-preservingly keeps the columns of later sentences exact.
- Change neither mask: the defect is which text the range test reads, not how either mask works.

## Preserved behavior

1. A line consisting only of a code span still ends the range, because `maskCode` blanks it too. The regression to guard against is dropping that stop while fixing the URL and version stops. Pinned by `agent-lint/src/rules/overlong-instruction/sentence-units.test.ts` "stops before a blank line, a heading, a table row, a list item, an indented list item, or a code-span-only line", whose `'`code`'` case must keep passing.
2. A masked span inside a sentence still contributes no words and still keeps positions exact. The regression to guard against is counting masked URL or version text as words, or shifting a later column left. Pinned by "does not count a masked span inside a sentence" and "keeps the width of a masked code span at a line start".

## Assumptions

1. `segmentBlocks` masks only code when it decides block boundaries: `agent-lint/src/markdown/segment-blocks.ts:44` "`const maskedLines = maskCode(text).split('\\n');`".
2. `maskProtectedSpans` adds bare-URL and decimal blanking on top of code masking: `agent-lint/src/rules/overlong-instruction/protected-spans.ts:5` "`const BARE_URL = /[A-Za-z][A-Za-z0-9+.-]*:\/\/[^\s]+/g;`", `:6` "`const DECIMAL_CANDIDATE = /\d[\d.]*\d/g;`", and `:93` "`export function maskProtectedSpans(text: string): string {`".
3. `maskCode` blanks fenced blocks and inline code spans length-preservingly: `agent-lint/src/markdown/mask-code.ts` exports `maskCode`.
4. The range predicates `isBlankLine`, `isHeadingLine`, `isTableRow`, and `isListItemLine` are the ones `segmentBlocks` uses, at `agent-lint/src/markdown/line-normalization.ts:19`, `:23`, `:42`, and `:85`.
5. No spec section covers the overlong-instruction rule yet; `product/specs/agent-lint.md` has no "Overlong instructions" subsection on this branch, and the feature's companion-docs subplan owns adding it.

## Existing functionality

1. Length-preserving code masking, reused as the range test's input: `agent-lint/src/markdown/mask-code.ts` "`maskCode`".
2. Protected-span masking, reused for the joined text and word counts: `agent-lint/src/rules/overlong-instruction/protected-spans.ts:93` "`maskProtectedSpans`".
3. The line predicates that define blank, heading, table, and list lines, reused unchanged by the range test: `agent-lint/src/markdown/line-normalization.ts:19` "`isBlankLine`", `:23` "`isHeadingLine`", `:42` "`isTableRow`", and `:85` "`isListItemLine`".
4. The existing range test in `sentence-units.test.ts`, extended rather than replaced.

## Implementation steps

Each step's build command is `$janissary/scripts/run.mjs check-diff`, plus `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint test`, because root check-diff does not cover `agent-lint/`. Install agent-lint's dependencies first when absent: audit with `$janissary/scripts/run.mjs check-malicious-package --audit ./agent-lint/package-lock.json`, then `npm ci --prefix agent-lint --ignore-scripts`.

1. In `agent-lint/src/rules/overlong-instruction/sentence-units.ts`, import `maskCode`, compute `const codeMaskedLines = maskCode(text).split('\n');` in `sentenceUnits`, pass it to `blockLastLine`, and rename that parameter from `maskedLines` to `codeMaskedLines`. Build as above.
2. In `agent-lint/src/rules/overlong-instruction/sentence-units.test.ts`, add the bare-URL-only and version-only range cases. Build as above.

## Tests

- `agent-lint/src/rules/overlong-instruction/sentence-units.test.ts`, under `range`:
  - A block whose middle line holds only a bare URL returns the sentence after it as well as the one before it (Requirement 1).
  - A block whose middle line holds only a version number returns the sentence after it as well as the one before it (Requirement 1).
  - The existing loop keeps the code-span-only line stopping the range (Requirement 3, Preserved behavior 1).

## Out of scope

- Changing `maskCode`, `maskProtectedSpans`, or `segmentBlocks`.
- Wiring the rule, its thresholds, or its messages; the later subplans own those.
- The "Overlong instructions" spec section, README rule section, and fix-task recipe; the companion-docs subplan owns those.

## Verification

Run `npm --silent run check:diff -- --quiet`, then `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint test`, all green. Then run `npm --prefix agent-lint test -- sentence-units`: both new cases must be listed by name and pass. A visible failure is either new case returning only the sentence before the URL or version line, or the code-span-only case no longer stopping the range. Reverting the range test to the protected-span-masked lines in a scratch copy must make both new cases fail, which shows they pin the fix.
