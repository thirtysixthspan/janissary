# Precompute sentence masking once per file for the overlong-instruction check

**Complexity: 4/10** — ~30 added production lines, 2 files edited, 6 requirements, 7 test scenarios, 3 new units (p=4.97)

## Goal

Remove the technical debt of re-masking the whole file for every block in the sentence check, so lint cost for the overlong-instruction rule grows with file size plus block sizes instead of blocks times file size on a large instruction file, while every reported finding stays byte-identical.

## Requirements

1. The raw lines, code-masked lines, and protected-span masked lines for a file are computed once per rule check that has at least one segmented block, instead of once per block.
2. The exported `sentenceUnits` signature and behavior for its existing direct callers and tests are unchanged.
3. The sentence walk still runs for every segmented block in the same order after that block's list-item or paragraph report, whether or not the block reported, so a sentence over its ceiling inside an under-ceiling paragraph still reports.
4. Findings are unchanged in message, word count, line, column, and reporting order, including the fixture run whose paragraph-then-sentence order and columns must be byte-identical.
5. Masking no longer scales with block count for a fixed file, shown by a large multi-block benchmark note recorded for the change description.
6. `protected-spans.ts` and `mask-code.ts` keep their current behavior; no masking rule changes.

## Design decisions

- Add an internal-but-exported prepared-lines path in `sentence-units.ts`: a `PreparedSentenceLines` value holding the three line arrays, a `prepareSentenceLines(text)` constructor that computes them once, and a `sentenceUnitsFromLines(prepared, firstLine)` reader that `blockLastLine` and `joinRange` already consume.
- Keep `sentenceUnits(text, firstLine)` as a thin delegate that prepares lines and then reads from them, so existing direct tests keep exercising the same signature and behavior.
- In `rule.ts`, read `sentence_max_words` once as today, segment blocks as today, prepare the sentence lines once when at least one block exists, reuse the prepared raw lines for the block first-line lookup, and call the prepared-lines reader once per block in the existing walk order.
- Do not gate the sentence walk on the block having reported.

## Preserved behavior

1. A sentence over its ceiling inside a paragraph under the paragraph ceiling is still reported on its own; the regression that must never occur is the sentence walk being skipped for an unreported block, pinned by the existing test `reports a sentence over its ceiling in a paragraph under the paragraph ceiling alone` in `agent-lint/src/rules/overlong-instruction/rule.test.ts`.
2. A block finding still prints before a sentence finding at the same position, and findings from two blocks still print in text order; the regressions that must never occur are reordering or dropping either finding, pinned by `prints the block finding before a sentence finding at the same position` and `prints findings from two blocks in text order` in `agent-lint/src/rules/overlong-instruction/rule.test.ts`.
3. Masked spans still neither split sentences nor add words, and a sentence after a masked span still reports at its true column; the regression that must never occur is a shifted sentence position from a seam mistake in the shared lines, pinned by `reports a sentence after a masked span at its true column` in `agent-lint/src/rules/overlong-instruction/rule.test.ts` and `reports the true line and column of a sentence after a masked span` in `agent-lint/src/rules/overlong-instruction/sentence-units.test.ts`.
4. The fixture run through the registry still emits the same violations in the same order; the regression that must never occur is any fixture position or order change, pinned by `reports fixture paragraphs and list items through the registry at warn with the seven NDJSON fields` in `agent-lint/src/rules/overlong-instruction/rule.test.ts`.
5. Direct `sentenceUnits` calls still return the same units for the same text and first line; the regression that must never occur is a changed exported signature or split behavior, pinned by `does not split at a period inside a code span` in `agent-lint/src/rules/overlong-instruction/sentence-units.test.ts`.

## Assumptions

1. The sentence walk is called once per block today: `agent-lint/src/rules/overlong-instruction/rule.ts:62` — `sentenceUnits(file.text, block.firstLine)`.
2. Each call today recomputes all three line arrays over the whole file: `agent-lint/src/rules/overlong-instruction/sentence-units.ts:160` — `const rawLines = text.split('\n');`, with `maskCode` and `maskProtectedSpans` on the following lines.
3. `maskProtectedSpans` itself runs `maskCode` internally: `agent-lint/src/rules/overlong-instruction/protected-spans.ts:94` — `const masked = maskCode(text);`, so preparing the three arrays once keeps that internal pass at once per file with no behavior change to either masking module.

## Existing functionality

1. `blockLastLine` and `joinRange` in `agent-lint/src/rules/overlong-instruction/sentence-units.ts` already take the raw, code-masked, and protected-span masked line arrays as parameters, so the reader path can reuse them unchanged by passing the shared arrays.
2. `maskCode` in `agent-lint/src/markdown/mask-code.ts:161` and `maskProtectedSpans` in `agent-lint/src/rules/overlong-instruction/protected-spans.ts:93` already return whole-file masked text; splitting each result on `\n` once matches the current per-call derivation.
3. `segmentBlocks` in `agent-lint/src/markdown/segment-blocks.ts:37` already returns the block list before the rule walks it, so the rule can prepare sentence lines only when at least one block exists.

## Implementation steps

1. Capture the baseline: run the existing `rule.test.ts` and `sentence-units.test.ts` suites green, and time the rule check on a large multi-block generated file with the current code, recording blocks, file size, and elapsed time for the benchmark note. Build command: `$janissary/scripts/run.mjs check-diff`, plus the agent-lint gate `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint run test`.
2. In `agent-lint/src/rules/overlong-instruction/sentence-units.ts`, add the `PreparedSentenceLines` type, `prepareSentenceLines`, and `sentenceUnitsFromLines`, and make `sentenceUnits` delegate to them while keeping its signature and behavior. Build command: `$janissary/scripts/run.mjs check-diff`, plus the agent-lint gate above.
3. In `agent-lint/src/rules/overlong-instruction/rule.ts`, prepare the sentence lines once per check when blocks exist, reuse the prepared raw lines for the first-line lookup, and replace the per-block `sentenceUnits(file.text, block.firstLine)` call with the prepared-lines reader, keeping the walk after each block report and in the same order. Build command: `$janissary/scripts/run.mjs check-diff`, plus the agent-lint gate above.
4. Add the new tests named under Tests, then rerun the large multi-block timing with the new code and record the before-and-after note for the change description. Build command: `$janissary/scripts/run.mjs check-diff`, plus the agent-lint gate above.

## Tests

1. `agent-lint/src/rules/overlong-instruction/sentence-units.test.ts`: a new test that `sentenceUnitsFromLines` over lines from `prepareSentenceLines` returns the same units as `sentenceUnits` for two different block first lines of one multi-block text, including a masked span before the reported sentence, covering Requirements 1, 2, and 4.
2. `agent-lint/src/rules/overlong-instruction/rule.test.ts`: a new test with many blocks separated by blank lines, each carrying an over-ceiling sentence and a later block carrying a masked span before its over-ceiling sentence, asserting the exact findings in text order with true columns, covering Requirements 1, 3, 4, and 5.
3. The existing `rule.test.ts` and `sentence-units.test.ts` suites unchanged and passing, including the registry fixture run, covering Requirements 2, 3, 4, and 6.

## Out of scope

- Any change to masking behavior in `protected-spans.ts` or `mask-code.ts`.
- Any change to block segmentation, ceilings, option validation, messages, or report ordering.
- Any user or developer documentation change; this refactor changes no described behavior.
- Optimizing `segmentBlocks`, which already masks once per file.

## Verification

- `$janissary/scripts/run.mjs check-diff` passes, and the agent-lint gate from `agent-lint/package.json` passes: `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint run test`, since the root diff check does not cover agent-lint.
- Manual check: run the registry fixture through the existing fixture test and confirm the paragraph-then-sentence violations for `sentences.md` are byte-identical to the recorded expectation; a shifted column, reordered finding, or missing sentence in an under-ceiling paragraph is the visible failure.
- Manual check: compare the large multi-block timing recorded before the change with the timing after it on the same generated file, and confirm the masking passes no longer repeat per block; the note with both timings goes into the change description.
