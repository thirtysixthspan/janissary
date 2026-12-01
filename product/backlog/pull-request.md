<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Handle the functionality gap where a query word with no letter or digit silently empties every AND query it joins.

Existing Issue: The translator quotes a word such as `-` or `*` into an FTS5 phrase that carries no token, and FTS5 matches no row for it, so `alpha - beta` and `"exact phrase"*` (which becomes `"exact phrase" AND "*"`) return nothing with no error. Severity: 5/10

Existing Risk: 5/10 - A user or agent who types a stray symbol or a prefix after a quoted phrase gets an empty memory search that reads as nothing stored, and the empty result raises no error to prompt a retry.

Proposal Risk: 2/10 - Such a word is either dropped or refused with a named problem, so the query narrows or fails visibly, though a dropped `*` still means the user loses the prefix they asked for.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2291 "stop a punctuation-only query word from zeroing an AND query". In `src/memory/query-tokens.ts`, `wordToken` decides each word's token and `runTokens` calls it for every word; make a word with no letter or digit produce no `word` or `prefix` token, either by dropping it or by returning a new problem name added to `MemoryQueryProblem` in the same file, and state the chosen behavior in a doc comment on `wordToken`. Also make a `*` run that directly follows a closing quote attach to that phrase as a prefix, or be refused, instead of becoming a standalone `"*"` word, which `tokenizeMemoryQuery` produces today. Carry any new problem name through `src/memory/query.ts`, where `parsePrimary` turns tokens into quoted text and `MemoryQueryResult` reports problems. Update `src/memory/query.test.ts`: the `['*', '"*"']` row of the `translates` table pins the current behavior and must change, and rows for `-`, `a - b`, and `"exact phrase"*` belong beside it. Extend the `parseMemoryQuery against FTS5` case so it asserts the matched rowids and not only that nothing throws, using a fixture row that a lone `"-"` phrase must not match. The translations for `foo*`, `"exact phrase" OR prefix* AND NOT term`, and `src/mcp/handler.ts` must keep their current output, and the parser has no caller at HEAD, so this lands before any search path wires it in.


* Handle the functionality gap where identifiers that begin with a digit lose their leading characters in the identifier splitter.

Existing Issue: The identifier run pattern requires a letter or underscore first, so `2fa` is indexed as `fa` and `404Handler` loses its whole form, and the identifier test file pins the `2fa` result as intended. Severity: 3/10

Existing Risk: 3/10 - A search for a digit-led term such as `2fa` finds nothing through the identifier channel, and the pinned expectation makes the truncation look deliberate to the next reader.

Proposal Risk: 2/10 - Digit-led runs stay whole and split at their own boundaries, so the channel recalls them, though a purely numeric run such as `123` still produces nothing, as the `123 -- ()` case requires.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2291 "keep identifiers that begin with a digit whole in the identifier splitter". In `src/memory/identifiers.ts`, the pattern `IDENTIFIER_RUN` is currently `/[A-Za-z_]\w*/g`; change it to allow a leading run of ASCII digits before the first letter or underscore, for example `/\d*[A-Za-z_]\w*/g`, so a run still has to contain a letter to match. `splitRun` and `startsPart` need no change for these runs, but verify by reading them that a digit prefix stays with the first part when a camelCase boundary follows it, so `404Handler` yields `404handler 404 handler`. In `src/memory/identifiers.test.ts`, change the `2fa` expectation from `fa` to `2fa` and add a `404Handler` case with that output. The `123 -- ()` case, the `parseV2Frame` case, and the `src/mcp/handler.ts` case must keep their current outputs and pass unchanged.


* Handle the functionality gap where identifiers containing non-ASCII letters are split into fragments or dropped by the identifier splitter.

Existing Issue: The identifier run pattern reads only ASCII letters, digits, and underscores, so `café` is indexed as `caf`, `naïve` as `na` and `ve`, and a word written only in a non-Latin script yields the empty string, and the identifier test file pins the ASCII-only reading as intended. Severity: 4/10

Existing Risk: 4/10 - Memories written in non-English languages, or naming identifiers with accented letters, become unfindable through the identifier channel, and nothing signals the loss because the function still returns a plausible-looking string.

Proposal Risk: 2/10 - Unicode letters stay inside identifier runs, so recall stops depending on the script, though the camelCase boundary checks must still be verified for accented capitals and for scripts with no case at all.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2291 "read Unicode letters as part of identifier runs in the identifier splitter". In `src/memory/identifiers.ts`, replace the ASCII-only run pattern with one built on Unicode property escapes and the `u` flag, such as `[\p{L}\p{N}_]`, keeping the leading-digit rule from the digit-led identifier entry in the same pattern, and switch `isUpper`, `isLower`, and `isDigit` to `\p{Lu}`, `\p{Ll}`, and `\p{Nd}` checks so `startsPart` still splits `ÉcoleNormale` at the capital. In `src/memory/identifiers.test.ts`, replace the test named for reading runs as ASCII letters, digits, and underscores with cases for `café` and a non-Latin word, each expecting the whole word and its lowercase form, and compute each expected string from the splitter's rules before writing it. The `validateQuestionArgs`, `snake_case_name`, `HTTPServer`, `handler Handler`, and empty-input cases must keep their outputs and pass unchanged.


* Handle the security gap where a deeply nested memory query overflows the call stack and throws instead of returning a refusal.

Existing Issue: The recursive parser has no nesting limit, so a query with thousands of open parentheses overflows the call stack, and `parseMemoryQuery` rethrows that `RangeError` rather than returning `{ error }`, breaking the refusal contract its test describes. Severity: 6/10

Existing Risk: 5/10 - Untrusted query text that reaches the search path can raise an uncaught exception, which a caller that handles only returned refusals treats as a server fault, so one crafted query can fail the request every time it is sent.

Proposal Risk: 2/10 - The parser refuses past a fixed nesting depth with a named problem before the recursion grows, though a legitimate query nested past that depth is refused too.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2291 "refuse memory queries nested past a fixed depth instead of overflowing the call stack". In `src/memory/query.ts`, `group` increments `cursor.depth` and calls `parseOr`, which recurses through `parseAnd`, `parseNot`, and `parsePrimary` before `group` runs again; check the depth before each recursive call into `group`, and when it reaches a named maximum constant throw `QueryProblem` with a new problem name, for example `'nested too deeply'`. Add that name to the `MemoryQueryProblem` union in `src/memory/query-tokens.ts`, which declares it. Add two cases to the `parseMemoryQuery refusals` block in `src/memory/query.test.ts`: a query of several thousand `(` characters that must return `{ error: '<the new name>' }` without throwing, and a modest nesting such as `((a OR b))` that must still translate to its current output. The existing `translates` and `refusals` cases must keep passing unchanged. The parser has no caller at HEAD, so this lands before any search path wires it in.


* Handle the security gap where a long run of closing parentheses makes memory query tokenizing quadratic in the run's length.

Existing Issue: The trailing-close loop in `runTokens` recounts `(` and `)` over the whole remaining run with array spreads on every pass, so a run of n closing parentheses costs on the order of n squared work, and `tokenizeMemoryQuery` applies no length bound before doing so. Severity: 5/10

Existing Risk: 6/10 - A query of tens of thousands of closing parentheses holds the synchronous Node event loop for seconds, so one crafted search stalls every other request the server is handling.

Proposal Risk: 2/10 - Tokenizing takes time linear in the query length and the length is capped, so a long query costs bounded time, though a legitimately long query is refused.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2291 "make memory query tokenizing linear in query length and cap the query length". In `src/memory/query-tokens.ts`, `runTokens` strips trailing `)` in a loop that calls `countOf` on the shrinking string twice per pass; replace it with one count of `(` and `)` for the run and an index walk from the end that decrements a balance, so each character is visited once. Add a maximum query length checked at the top of `tokenizeMemoryQuery`, returning a new problem name that is added to the `TokenizeResult` error union and to `MemoryQueryProblem`, both in the same file. Add a case to `src/memory/query.test.ts` that feeds a run of several tens of thousands of `)` characters and asserts a refusal returned promptly, and keep the `b)`, `(foo())`, and `foo()` translations passing unchanged. The recursion on nested `(` is a separate defect with its own entry, so this change does not touch `group` in `src/memory/query.ts`.


* Correct the technical debt where the FTS5 test in the memory query suite checks only that translations do not throw, leaving the boolean matching semantics unverified.

Existing Issue: The `parseMemoryQuery against FTS5` case in `src/memory/query.test.ts` runs representative translations and asserts only that each call does not throw, so the AND, OR, and NOT precedence the translations encode is never checked against the rows FTS5 actually returns. Severity: 3/10

Existing Risk: 4/10 - A precedence mistake in the translator returns the wrong memories while every test stays green, and this parser is the one path every memory search will use.

Proposal Risk: 2/10 - Row-level assertions pin the precedence against FTS5 itself, so a grammar regression fails a test, though the fixture rows must be kept in step with the translation table.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2291 "assert FTS5 row matches for the translated boolean operators". In `src/memory/query.test.ts`, extend the `parseMemoryQuery against FTS5` case so it inserts fixture rows whose words separate the readings of each operator combination, for example one row holding only `alpha`, one only `beta`, one `alpha` and `gamma`, and one `beta` and `gamma`, then asserts the exact `rowid` list that each translated query returns for `alpha OR beta AND gamma`, `alpha OR beta NOT gamma`, `alpha AND NOT beta`, and `alpha beta`. Choose the fixtures so that the two plausible groupings of each query return different row sets, and compute each expected list from those groupings before writing it. The `translates` table stays as it is, and the case's name changes to describe row matching rather than only the absence of a syntax error.
