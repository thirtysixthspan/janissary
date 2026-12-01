# Read Unicode letters as part of identifier runs in the identifier splitter

**Complexity: 3/10** — ~4 added production lines, 1 file, 6 requirements, 7 scenarios (p=4.36)

## Goal

The identifier splitter in `src/memory/identifiers.ts` reads identifier runs with an ASCII-only pattern, so a word containing an accented letter is cut into fragments and a word written entirely in a non-Latin script yields nothing. Memories written in other languages, or naming identifiers with accented letters, become unfindable through the identifier channel while the function still returns a plausible string. This plan makes Unicode letters part of identifier runs and extends the camelCase boundary checks to Unicode uppercase and lowercase letters, so recall no longer depends on the script of the word. Behavior for ASCII input stays exactly as it is.

## Requirements

1. An identifier run contains every Unicode letter, so `café` yields `café` and not `caf`, and a word written only in a non-Latin script such as `Привет` yields its lowercase form `привет` and not the empty string.
2. A letter that carries a combining mark stays in its run, so a decomposed `cafe` followed by U+0301 yields the decomposed word unchanged rather than `cafe`.
3. A run may start with ASCII-style leading digits followed by a letter or underscore, so `2fa` still yields `2fa` and `404Handler` still yields `404handler 404 handler`.
4. A capital Unicode letter starts a new part when it follows a lowercase Unicode letter, so `ÉcoleNormale` yields `écolenormale école normale`.
5. A caseless letter never starts a part, so `漢字` yields `漢字` as a single word and is not split into characters.
6. Every ASCII behavior pinned by the current test file keeps its exact output, including `validateQuestionArgs`, `snake_case_name`, `HTTPServer`, `handler Handler`, and the empty, blank, and identifier-free inputs.

## Design decisions

- The run pattern uses Unicode property escapes with the `u` flag, not a hand-written alphabet range, so the reading follows the Unicode letter categories. Decision based on the feature text, which asks for Unicode property escapes such as `[\p{L}\p{N}_]`.
- The continuation class of a run is letters, marks, numbers, and underscore (`\p{L}`, `\p{M}`, `\p{N}`, `_`). The mark category is added beyond the feature's suggested class so that scripts whose words contain combining vowel signs or accents stay whole and are not fragmented. Decision based on Requirement 2.
- The leading-digit rule keeps the existing shape: a run may begin with decimal digits (`\p{Nd}`) before its first letter or underscore. Decision based on the digit-led identifier entry already merged in `src/memory/identifiers.ts`.
- The three character predicates `isUpper`, `isLower`, and `isDigit` read the Unicode categories `\p{Lu}`, `\p{Ll}`, and `\p{Nd}`. Decision based on the feature text, which asks for the same switch to decide the camelCase boundary.
- A combining mark directly before a capital does not count as a lowercase letter for the boundary, so no part boundary is created there. This is recorded as a known limit in Out of scope and is not handled by this plan.
- No new module is added. The change stays in the existing splitter file, which is far below the 200-line limit.

## Preserved behavior

1. ASCII camelCase splitting keeps its exact output. Negative assertion: no ASCII identifier gains or loses a part. Test that pins it: `yields the whole camelCase identifier followed by its parts` in `src/memory/identifiers.test.ts`.
2. Underscore handling keeps its exact output. Negative assertion: underscores are never dropped from the whole form and never kept as a part. Test that pins it: `keeps underscores in the whole form and splits on them` in `src/memory/identifiers.test.ts`.
3. Acronym splitting keeps its exact output. Negative assertion: `HTTPServer` never splits inside the acronym. Test that pins it: `splits an acronym from the word that follows it` in `src/memory/identifiers.test.ts`.
4. Duplicate words are kept once at their first appearance. Negative assertion: a word never appears twice in the output. Test that pins it: `keeps each word once, at its first appearance` in `src/memory/identifiers.test.ts`.
5. Input with no letter yields the empty string. Negative assertion: digits, punctuation, and whitespace alone never produce a word. Test that pins it: `yields the empty string for empty, blank, or identifier-free input` in `src/memory/identifiers.test.ts`.
6. A digit-led identifier keeps its whole form and splits at its camelCase boundary. Negative assertion: `404Handler` never yields `404` as a part without `404handler`. Test that pins it: `keeps a leading digit run whole and splits it at a camelCase boundary` in `src/memory/identifiers.test.ts`.

Punctuation splitting of path-like text (`src/mcp/handler.ts`) is not pinned by a test that survives this change, because the test that holds it is renamed under Tests. It is carried there as Requirement 3's companion assertion and is not a Preserved behavior entry.

## Assumptions

1. `src/memory/identifiers.ts:1` declares `const IDENTIFIER_RUN = /\d*[A-Za-z_]\w*/g`, the ASCII-only run pattern this plan replaces.
2. `src/memory/identifiers.ts` `isUpper`, `isLower`, and `isDigit` compare single characters against ASCII bounds, so they read only ASCII letters and digits, as `char >= 'A' && char <= 'Z'` shows.
3. Node's regular expression engine supports `\p{L}`, `\p{M}`, `\p{N}`, `\p{Lu}`, `\p{Ll}`, and `\p{Nd}` with the `u` flag, as `/\p{Lu}/u.test('É')` returns `true` in the project's Node runtime. Decomposed words such as `café` only stay whole if the mark class is included.
4. `splitRun` iterates `[...run]`, so each element is one code point and an astral character is never split across two elements.
5. `splitIdentifiers` has no caller outside its own test file at HEAD, as `src/memory/identifiers.test.ts` is its only importer, so changing its output for non-ASCII input affects no other behavior today.

## Existing functionality

1. The splitter's `splitRun` and `startsPart` functions in `src/memory/identifiers.ts`, anchored by `function startsPart(chars: string[], index: number)`, already decide part boundaries from the three predicates. The plan changes only the predicates and the run pattern.
2. The existing test file `src/memory/identifiers.test.ts` already uses `describe('splitIdentifiers', ...)` and `expect(...).toBe(...)` assertions that this plan extends.

## Implementation steps

1. In `src/memory/identifiers.ts`, replace the `IDENTIFIER_RUN` pattern with `/\p{Nd}*[\p{L}_][\p{L}\p{M}\p{N}_]*/gu`. This keeps the leading-digit rule and reads letters, marks, numbers, and underscores. Run `$janissary/scripts/run.mjs check-diff` after this change.
2. In the same file, make `isUpper`, `isLower`, and `isDigit` return the result of testing the character against `\p{Lu}`, `\p{Ll}`, and `\p{Nd}` with the `u` flag, held in module-level constants. No other logic in `splitRun` or `startsPart` changes. Run `$janissary/scripts/run.mjs check-diff` after this change.
3. In `src/memory/identifiers.test.ts`, replace the test `reads an identifier run as ASCII letters, digits, and underscores` with a test that keeps its two existing assertions (`src/mcp/handler.ts` and `2fa`) under a name describing punctuation splitting and a digit-led token, and add the new cases listed under Tests. Run `$janissary/scripts/run.mjs check-diff` after this change.

The build command for every step is `$janissary/scripts/run.mjs check-diff`, and each step leaves the tree green.

## User interface

None. The splitter has no user-visible surface at HEAD, and the memory feature's command output does not render identifier words directly.

## Tests

All tests go in `src/memory/identifiers.test.ts`, following its `it(...)` and `expect(...).toBe(...)` style.

1. Requirement 1: `splitIdentifiers('café')` yields `café`, and `splitIdentifiers('naïve')` yields `naïve`. Expected values are computed from the rules: the run is the whole word, its lowercase form is the same word, and no boundary exists in a lowercase-only word.
2. Requirement 1: `splitIdentifiers('Привет')` yields `привет`. The initial capital is the first character, so it starts no part, and the run lowercases to the one word.
3. Requirement 2: `splitIdentifiers('café')` yields `café`, the decomposed word unchanged.
4. Requirement 4: `splitIdentifiers('ÉcoleNormale')` yields `écolenormale école normale`. The run lowercases to `écolenormale`, the `N` follows lowercase `e` and starts the second part, and the parts are `école` and `normale`.
5. Requirement 5: `splitIdentifiers('漢字')` yields `漢字`, a single word.
6. Requirement 3: the retained assertions `splitIdentifiers('src/mcp/handler.ts')` yields `src mcp handler ts` and `splitIdentifiers('2fa')` yields `2fa`, under the renamed test.
7. Preserved behavior 1 through 5 are pinned by the existing tests named under Preserved behavior, which must pass unchanged.

No new test file is added.

## Out of scope

- Boundaries for a capital letter that directly follows a combining mark, such as `caféLatte`, are not split. Recognizing them would need the boundary check to skip marks, which this plan does not do.
- Caseless scripts do not start parts from ASCII capitals in the same run, such as `漢字Handler`, which keeps the current rule that a boundary needs a cased letter before it.
- The query parser, the FTS5 translation, and the search path in `src/memory/query.ts` and `src/memory/query-tokens.ts` are unchanged. Their own backlog entries cover them.
- Locale-specific case mapping (for example Turkish dotted I) is not changed; `toLowerCase` keeps its current behavior.
- No specification under `product/specs/` changes, because the splitter has no user-visible behavior described there at HEAD.

## Verification

Run `$janissary/scripts/run.mjs check-diff`, which must be green.

Then run the concrete manual check: `node_modules/.bin/tsx -e "import('./src/memory/identifiers.ts').then((m) => console.log(m.splitIdentifiers('café naïve ÉcoleNormale Привет 漢字 validateQuestionArgs')))"`. The reader should see the output `café naïve écolenormale école normale привет 漢字 validatequestionargs validate question args` (the words appear in run order, each once). A failure looks like a fragment such as `caf` or `na ve`, the empty string for `Привет`, or `école normale` missing its `écolenormale` whole form.
