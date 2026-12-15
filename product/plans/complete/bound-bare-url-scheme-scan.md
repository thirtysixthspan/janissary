# Bound the bare-URL regex scheme scan

**Complexity: 2/10** — 1 production line, 1 file, 4 requirements, 5 scenarios (p=3.82)

## Goal

Keep a long scheme-like token in an instruction file from stalling the overlong-instructions lint, while leaving ordinary bare URLs masked exactly as they are today.

## Requirements

1. A bare URL whose scheme is at most 32 characters (a first letter plus up to 31 scheme characters) is still masked, including a period inside it.
2. A scheme longer than 32 characters is not treated as a bare URL, and a match may not start in the middle of such a token, so no suffix of an overlong scheme is masked as a URL.
3. A long run of scheme characters with no following `://` contributes its word unmasked and causes no sentence split, and the scan over it completes in linear time rather than quadratic backtracking time.
4. The trailing-punctuation rule in `maskBareUrls` is unchanged, so a period that ends both a URL and its sentence still ends the sentence.

## Design decisions

- Bound the scheme run in `BARE_URL` to a first letter plus `{0,31}` further scheme characters, giving the same 32-character ceiling as the scheme shape in `agent-lint/src/markdown/referenced-paths.ts` while preserving one-letter schemes that match today.
- Require the match to start at the beginning of a scheme-character run, by rejecting a preceding scheme character (`A-Za-z0-9+.-`), so an over-bound token cannot match from its middle.
- Change nothing else in `maskBareUrls`: the `\S` tail and the strip of trailing `.`, `!`, and `?` stay as they are.

## Preserved behavior

1. A period inside a bare URL neither ends a sentence nor adds words, pinned by `does not split at a period inside a bare URL` in `agent-lint/src/rules/overlong-instruction/sentence-units.test.ts`, which must keep passing unchanged.
2. The period after a sentence-ending URL still breaks, pinned by `still breaks at the period after a URL that ends a sentence` in the same file, which must keep passing unchanged.
3. A line holding only a bare URL still continues the block, pinned by `continues through a line holding only a bare URL` in the same file.

## Assumptions

1. `agent-lint/src/rules/overlong-instruction/protected-spans.ts:5` defines `BARE_URL` with an unbounded scheme run: `/[A-Za-z][A-Za-z0-9+.-]*:\/\//` plus a `\S+` tail.
2. `agent-lint/src/markdown/referenced-paths.ts:6` defines `SCHEME` as `/^[A-Za-z][A-Za-z0-9+.-]{1,31}:/`, whose longest scheme is 32 characters; the same shape appears at `agent-lint/src/rules/instruction-override/target-candidates.ts:18` and `agent-lint/src/rules/broken-relative-link/rule.ts:13`.
3. `agent-lint/src/rules/overlong-instruction/protected-spans.ts:69` holds `maskBareUrls`, the only consumer of `BARE_URL`, and it applies the trailing-punctuation strip after each match.

## Existing functionality

1. `maskProtectedSpans` in `agent-lint/src/rules/overlong-instruction/protected-spans.ts:93` masks code, link destinations, bare URLs, and decimals in that order, and `sentenceUnits` consumes its output, so bounding `BARE_URL` in place reuses the whole pipeline.
2. The masking-spans group in `agent-lint/src/rules/overlong-instruction/sentence-units.test.ts:9` already pins bare-URL masking and the sentence-ending URL case, so the regression case belongs beside them.

## Implementation steps

1. In `agent-lint/src/rules/overlong-instruction/protected-spans.ts`, bound the scheme portion of `BARE_URL` to a first letter plus at most 31 scheme characters and add a negative lookbehind for a preceding scheme character; leave `URL_TRAILERS` and the `maskBareUrls` loop untouched. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Add regression cases to the masking-spans group in `agent-lint/src/rules/overlong-instruction/sentence-units.test.ts` covering a long scheme-character token with no `://` and an over-bound scheme followed by `://` that must not match from its middle. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Extend the overlong-instructions paragraph in `product/specs/agent-lint.md` so the spec states that a bare URL has a bounded scheme and a longer scheme-like token is measured as ordinary words. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- Add one case in the masking-spans group of `agent-lint/src/rules/overlong-instruction/sentence-units.test.ts` for requirement 3: a long scheme-character token with no `://` keeps its word, yields no masked words, and causes no sentence split, and completes quickly enough that the unbounded scan's quadratic time on that input would exceed the test timeout.
- Add a second case in the same group for requirement 2: a scheme longer than the bound followed by `://` is not masked from its middle, so its parts count as ordinary words.
- Keep the existing bare-URL and sentence-ending-URL cases passing unchanged for requirements 1 and 4.
- Verify with the `agent-lint` package's `test`, `typecheck`, and `lint` scripts plus a root check-diff run.

## Out of scope

- Changing the scheme shape in `referenced-paths.ts` or its other copies.
- Changing how link destinations, code spans, or decimals are masked.
- Rewriting masked-span handling to a hand-written scanner.

## Verification

Run `$janissary/scripts/run.mjs check-diff` after each step, then the `agent-lint` package test, typecheck, and lint scripts. Manually confirm that a sentence containing a long scheme-character token with no `://` returns promptly with the token counted as one word and no extra sentence, and that the existing bare-URL cases still mask `https://example.com/one.two` whole while still breaking after `https://example.com.`
