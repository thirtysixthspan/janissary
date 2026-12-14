# feat(agent-lint): add fence-only masking and a referenced-path extractor

**Complexity: 5/10** — ~120 added lines, 8 requirements, 23 scenarios (p=5.67)

## Goal

Source plan: `./product/plans/complete/add-a-missing-task-reference-rule-to-agent-lint-so-a-markdown-file-referenced-in-backticks-or-by-an-executereaddelegate-instruction-must-exist.md` (Complexity 7/10). This is subplan 2 of 6 and depends on no earlier subplan: it is a pure addition the later rule consumes. Add a fence-only masking export and a pure extractor that finds Markdown path tokens in fence-masked text, without wiring either into any rule yet. This carries source Implementation step 2 and extraction requirements 7–14.

## Requirements

1. Text inside fenced code blocks is not scanned, including a fenced example naming a nonexistent file, while inline code spans are scanned (source requirement 7). A new `maskFences` export in `agent-lint/src/markdown/mask-code.ts` blanks fenced blocks only, by running the existing private fence masking without span masking, leaves inline span characters including their backticks intact, and preserves length and line positions. `maskCode` itself is unchanged (see Preserved behavior 1).
2. A path token contains at least one `/`, where an optional `$janissary/`, `./`, `../`, or `/` prefix counts toward that slash, so `./sibling.md` is checked (source requirement 8). A bare filename with no `/` is skipped (source requirement 13); this is the same at-least-one-slash condition read from the other side.
3. A path token inside a code span that also carries arguments is found: `` `execute ai/tasks/fix-a-bug.md "<bug text>"` `` yields only `ai/tasks/fix-a-bug.md` (source requirement 9).
4. The token ends at its first qualifying `.md` — one that ends the run or is followed by a character other than a letter, digit, `_`, `-`, or `/` — so a trailing `:<line>` suffix, a `#fragment`, or sentence punctuation after `.md` is not part of the token, and a `.mdx` ending does not match (source requirement 10). A non-qualifying `.md` does not end the search of that run: if a later `.md` in the same run qualifies, the token extends through that later `.md`.
5. A token containing `<`, `>`, `*`, `?`, `{`, or `}` is skipped as a placeholder or glob (source requirement 11). This check applies to the token itself, not to run characters after the token's `.md`.
6. A token whose run starts with a URI scheme or with `//` is skipped (source requirement 12). The scheme and `//` checks apply at the start of the run the token comes from.
7. A Markdown link or reference-definition destination is skipped, so a missing link target is reported once, by `broken-relative-link`, while a backticked path in a link's text is not a destination and is yielded (source requirement 14). A run is a destination when scanning back from its start over limited whitespace — spaces, tabs, or CR, optionally one line break (`\n`), then spaces, tabs, or CR — reaches `](` or `]:`; a second line break is not limited whitespace, so such a run is not recognised as a destination.
8. The extractor yields at most one token per run — the run's prefix through its first qualifying `.md` — returning each yielded token's text with its start offset, in text order. The token starts at its run's start, so a later rule reports the column of the run's first character.

## Design decisions

- `maskCode` itself is unchanged: it blanks spans too, which is wrong for referenced paths because the paths worth checking usually sit inside code spans. `maskFences` is a new export beside it reusing the existing private fence walker: split the text into characters, run `maskFencedBlocks` without `maskCodeSpans`, and rejoin, per source Design decisions. This depends on Assumptions 1–2.
- The extractor is a pure exported function `referencedPaths` in a new `agent-lint/src/markdown/referenced-paths.ts`, beside a `ReferencedPath` type carrying the token text and its start offset. It takes fence-masked text and returns each token in text order. It splits the text into runs at whitespace, backtick, `(`, `)`, `[`, `]`, `"`, `'`, `,`, `;`, and `|`. In each run, the token is the run's prefix through the first `.md` that ends the run or is followed by a character other than a letter, digit, `_`, `-`, or `/`, continuing past non-qualifying `.md` occurrences; a run with no qualifying `.md` yields nothing, and a yielded token must contain at least one `/` (Requirement 2). The new file stays within the 200-line cap in Assumption 4.
- The placeholder skip (Requirement 5) applies to the token, and the scheme and `//` skips (Requirement 6) apply at the run's start, using the same `SCHEME` shape as in Existing functionality 2. A link destination is recognised locally: a run is a destination when scanning back from its start over limited whitespace reaches `](` or `]:`, where limited whitespace is spaces, tabs, or CR, then optionally one `\n`, then spaces, tabs, or CR, mirroring `skipLimitedWhitespace` in Assumption 3; a second `\n` fails this check. Angle-bracket destinations already contain `<` and are skipped by Requirement 5. This deliberately does not reuse `linkDestinations` offsets, because `LinkDestination` carries only the `[` position (Assumption 5) and `agent-lint/src/markdown/link-destinations.ts` currently has 198 non-blank, non-comment lines — only two lines under the cap in Assumption 4 — leaving no safe room to add and populate a destination-offset field there.
- No rule imports `referencedPaths` or `maskFences` in this subplan. Both ship as tested pure additions so `add-a-missing-task-reference-rule-to-agent-lint-so-a-markdown-file-referenced-in-backticks-or-by-an-executereaddelegate-instruction-must-exist-3-missing-task-reference-rule-core.md` can stay a wiring and resolution change.

## Preserved behavior

1. `maskCode` keeps blanking both fenced blocks and inline code spans, preserving length and line positions, and never stops masking spans. Pinned by `agent-lint/src/markdown/mask-code.test.ts` "preserves length and line positions and turns a tab inside code into one space".

## Assumptions

1. `maskFencedBlocks` is the existing private fence walker `maskFences` reuses — `agent-lint/src/markdown/mask-code.ts:112` "`function maskFencedBlocks(text: string, chars: string[]): void`".
2. `maskCode` currently runs fence masking and then span masking — `agent-lint/src/markdown/mask-code.ts:161` "`export function maskCode(text: string): string`", `:163` "`maskFencedBlocks(text, chars);`", `:164` "`maskCodeSpans(chars);`".
3. `linkDestinations` accepts limited whitespace between `](` or `]:` and its destination — spaces, tabs, or CR, optionally one `\n`, then spaces, tabs, or CR — and rejects a second `\n`, which the local destination check mirrors — `agent-lint/src/markdown/link-destinations.ts:32` "`function skipLimitedWhitespace(text: string, from: number): number`", `:21` "`return char === ' ' || char === '\t' || char === '\r';`", `:36` "`return text[index] === '\n' ? -1 : index;`".
4. Non-test agent-lint sources are held to 200 non-blank, non-comment lines, which is why the destination check is local to the extractor rather than added to `link-destinations.ts` — `agent-lint/eslint.config.mjs:9` "`'max-lines': ['error', { max: 200, skipBlankLines: true, skipComments: true }]`".
5. `LinkDestination` carries only the `[` position as its `line` and `column`, with no destination-token offset field to reuse — `agent-lint/src/markdown/link-destinations.ts:3` "`export interface LinkDestination {`", `:209` "`...positionAt(maskedText, index),`".

## Existing functionality

1. Fence walking, reused by `maskFences` — `agent-lint/src/markdown/mask-code.ts:112` "`function maskFencedBlocks(text: string, chars: string[]): void`".
2. URI-scheme shape the extractor copies for run starts — `agent-lint/src/rules/broken-relative-link/rule.ts:7` "`const SCHEME = /^[A-Za-z][A-Za-z0-9+.-]{1,31}:/;`". The extractor applies the same scheme test at a run's start.
3. Link-destination separation and immediacy the local destination check mirrors — `agent-lint/src/markdown/link-destinations.ts:32` "`function skipLimitedWhitespace(text: string, from: number): number`", `:186` "`if (text[close + 1] === '(') {`", `:189` "`if (text[close + 1] === ':') {`".

## Implementation steps

Install agent-lint's own dependencies first: audit with `$janissary/scripts/run.mjs check-malicious-package --audit ./agent-lint/package-lock.json`, then run `npm ci --prefix agent-lint --ignore-scripts`. Root `check-diff` does not cover `agent-lint/`, so every step also runs the agent-lint scripts. Build for every step: `$janissary/scripts/run.mjs check-diff` plus `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint test`, all green.

1. Export `maskFences` from `mask-code.ts` beside `maskCode`: split the text into characters, run the existing private `maskFencedBlocks` fence walker without span masking, and rejoin, leaving inline span characters intact and preserving length and newlines. Build: `$janissary/scripts/run.mjs check-diff` plus the agent-lint scripts above.
2. Add `agent-lint/src/markdown/referenced-paths.ts` exporting `referencedPaths` and the `ReferencedPath` token type per the extraction and skip design decisions: run splitting at the named delimiters, first qualifying `.md` end continuing past non-qualifying occurrences, at-least-one-slash condition, placeholder check on the token, scheme and `//` checks at the run start, and the local link-destination check mirroring limited whitespace, returning at most one token per run with its start offset in text order, within the 200-line cap. Add its unit tests. Build: `$janissary/scripts/run.mjs check-diff` plus the agent-lint scripts above.

## Tests

New `agent-lint/src/markdown/referenced-paths.test.ts`, calling the pure `referencedPaths` directly: each run delimiter (whitespace, backtick, `(`, `)`, `[`, `]`, `"`, `'`, `,`, `;`, `|`) bounds a run (Requirements 3 and 8); the token ends before `:<line>`, before `#fragment`, and before sentence punctuation (Requirement 4); a `.mdx` ending is not matched, and a later qualifying `.md` in the same run after a non-qualifying one yields the prefix through that later `.md` (Requirement 4); `./sibling.md` is kept, as are `../`, `/`, and `$janissary/` prefixed forms, and a bare filename is skipped (Requirement 2); a span carrying trailing arguments yields only the path (Requirement 3); tokens carry their start offsets in text order, starting at the run start (Requirement 8); an inline destination is skipped immediately after `](` and across one line break after `](`, a reference destination is skipped after `]:` and across one line break after `]:`, and two line breaks after the opener yield the token instead (Requirement 7); a backticked path in a link's text is yielded while that link's destination is skipped (Requirement 7); each placeholder character `<`, `>`, `*`, `?`, `{`, `}` in a token is skipped (Requirement 5); a scheme URL and a `//` path are skipped (Requirement 6); and combined with `maskFences`, a fenced example naming a nonexistent file yields nothing while an inline span path is yielded (Requirement 1). `agent-lint/src/markdown/mask-code.test.ts`: `maskFences` blanks fenced blocks, leaves inline spans intact, and preserves length and line positions, while the existing `maskCode` tests keep passing (Preserved behavior 1).

## Out of scope

- Resolving tokens against any directory, reporting findings, or registering a rule; `add-a-missing-task-reference-rule-to-agent-lint-so-a-markdown-file-referenced-in-backticks-or-by-an-executereaddelegate-instruction-must-exist-3-missing-task-reference-rule-core.md` wires the extractor into the `missing-task-reference` rule core.
- Changing `linkDestinations` or adding a destination offset to `LinkDestination`.
- Paths wrapped in `*` or `_` emphasis: the `*` form is skipped as a placeholder token (Requirement 5), and the `_` form yields no qualifying token because the trailing `_` disqualifies its `.md` (Requirement 4).
- `@path` import syntax and shell-expanded paths other than `$janissary/`, which get no special skip here.

## Verification

Run `$janissary/scripts/run.mjs check-diff`, then `npm --prefix agent-lint run build`, `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint test`, all green. Manual check: search `agent-lint/src` for `referenced-paths` and `maskFences` outside `referenced-paths.ts`, its test, `mask-code.ts`, and its test to confirm no rule imports either yet, and run `npm run lint:agents` from the repository root expecting exit 0 with no `missing-task-reference` line, since nothing consumes the new module.
