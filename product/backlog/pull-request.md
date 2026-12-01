<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Handle the security gap where a long run of decimal digits makes the identifier splitter's regex take quadratic time.

Existing Issue: The identifier run pattern `/\p{Nd}*[\p{L}_][\p{L}\p{M}\p{N}_]*/gu` in `src/memory/identifiers.ts` lets a run open with any number of digits, so a run of n digits with no letter costs the engine about n squared steps, because it retries from every start position and backtracks through every digit at each one, and `splitIdentifiers` applies no length bound. Severity: 7/10

Existing Risk: 7/10 - Once the memory store passes record and update content through the splitter, one stored memory holding a long unbroken digit run stalls the synchronous Node event loop for every tab and agent, and the lint gate passes the pattern because it has no nested quantifier for `security/detect-unsafe-regex` to flag.

Proposal Risk: 2/10 - A single linear scan cannot retry from each start position, though a digit-only run is then removed by a filter instead of by the pattern, so that filter must keep its letter-or-underscore test.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2291 "make the identifier splitter linear in the length of a digit run". In `src/memory/identifiers.ts`, replace `IDENTIFIER_RUN` with a pattern matching each maximal run of `[\p{L}\p{M}\p{N}_]+`, drop the leading `\p{Nd}*` alternative, and keep only the runs containing a `\p{L}` or `_` character, checked with a plain test rather than a second quantified pattern, so `2fa` and `404Handler` stay whole, `123` and `123 -- ()` still yield nothing, and the existing `splitIdentifiers` cases in `src/memory/identifiers.test.ts` keep their outputs. Read the change for a run that opens with a combining mark or a non-decimal number, which the current pattern does not start a run on, and pin the chosen result in a test if it differs. Add a case to `src/memory/identifiers.test.ts` that splits a run of 100000 decimal digits and expects the empty string, a case the current quadratic pattern would not finish within the test timeout. No caller exists at HEAD, so this lands before the store wires the splitter in.


* Handle the functionality gap where a quoted phrase holding no letter or digit still empties every AND query it joins.

Existing Issue: The phrase branch of `tokenizeMemoryQuery` in `src/memory/query-tokens.ts` keeps any quoted text, so `alpha "&"` translates to `"alpha" AND "&"`, and FTS5 matches no row for a phrase that carries no token, so the whole query returns nothing with no error, although bare words with no letter or digit are already dropped. Severity: 4/10

Existing Risk: 4/10 - An agent that quotes a symbol to search for it gets an empty memory search that reads as nothing stored, and the empty result raises no error to prompt a retry.

Proposal Risk: 2/10 - A punctuation-only phrase is dropped the way a bare word is, so the query narrows instead of emptying, though a user who quoted a symbol on purpose loses that term.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2291 "drop a quoted search phrase that holds no letter or digit, as a bare word is dropped". In `src/memory/query-tokens.ts`, the phrase branch of `tokenizeMemoryQuery` skips the `phrase` token when its text is non-empty and `TERM_CHARACTER` finds no letter or number in it, still moving `index` past the closing quote and any trailing `*`, and the doc comment on `wordToken` states the same rule for phrases. An empty `""` keeps its refusal as `empty query` through `phrase()` in `src/memory/query.ts`, which the refusals block in `src/memory/query.test.ts` pins. Add to the `translates` table in `src/memory/query.test.ts` a row for `alpha "&"` whose output is `"alpha"`, add `"&"` alone to the refusals block as `empty query`, and leave the `foo*`, `"exact phrase"*`, and `"a"*b` rows unchanged. Update the dropped-words paragraph in `product/specs/agent-memory.md` to name quoted phrases, because that spec describes this behavior.


* Handle the functionality regression where a capital that follows a caseless-script letter is no longer split, so the Latin part of a mixed-script identifier stops matching.

Existing Issue: The run pattern now reads Unicode letters, so `漢字Handler` is one run, and `startsPart` in `src/memory/identifiers.ts` splits a capital only after a lowercase letter, a digit, or the end of an acronym, so the run yields `漢字handler` alone where the ASCII-only reading yielded `handler`. Severity: 4/10

Existing Risk: 3/10 - A memory whose identifiers mix a non-Latin word with a camelCase name stops matching a search for the Latin part, and nothing signals the loss because the splitter still returns a plausible string.

Proposal Risk: 2/10 - The Latin part splits again, though a capital after a caseless letter now starts a part, so an identifier such as `漢字Handler` also gains a `漢字` part it did not have before.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2291 "split a capital that follows a caseless letter so a Latin camelCase part of a mixed-script identifier stays searchable". In `src/memory/identifiers.ts`, `startsPart` returns true for a capital whose preceding character is a letter that is not uppercase, which includes caseless scripts, alongside the digit and acronym cases it already handles, so `漢字Handler` yields `漢字handler 漢字 handler`, while `HTTPServer`, `validateQuestionArgs`, `ÉcoleNormale`, and `404Handler` keep their current outputs. Add the `漢字Handler` case to `src/memory/identifiers.test.ts` with that expected output, and state the new boundary in the doc comment on `startsPart`. The completed plan `product/plans/complete/shared-orchestration-scoped-agent-memory.md` records the old `漢字Handler` rule as a decision, so leave it as the record and name the change in the commit body.


* Handle the functionality gap where a search word written with a leading minus, the usual exclusion form, is searched as an inclusion.

Existing Issue: The translator quotes `-beta` as the word `"-beta"`, which FTS5 tokenizes to `beta`, so `alpha -beta` returns the rows holding `beta`, and the search spec says nothing about a minus written before a word. Severity: 3/10

Existing Risk: 4/10 - An agent that writes `-term` to drop a topic gets the topic back with no error, so the search returns the rows it meant to remove and nothing signals the inversion.

Proposal Risk: 2/10 - The minus becomes an exclusion or a named refusal, so the query either removes what it says or fails visibly, though a user who meant a literal hyphen before a word loses that reading.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2291 "read a minus written before a search word as NOT rather than as part of the word". In `src/memory/query-tokens.ts`, `runTokens` splits one leading `-` off a word that still holds a letter or number and emits an `operator` token named `NOT` before the word's own token, leaving a lone `-` dropped as now, so `alpha -beta` tokenizes to `alpha NOT beta` and `parseNot` in `src/memory/query.ts` translates it to `"alpha" NOT "beta"` without a change there. A minus at the start of a query then reaches `parsePrimary` with no left operand and is refused as `dangling operator`, the same as a leading `NOT`. Add `alpha -beta` to the `translates` table in `src/memory/query.test.ts` with output `"alpha" NOT "beta"`, add `-beta` to the refusals block as `dangling operator`, and keep `alpha - beta` as `"alpha" AND "beta"`. Update the query section of `product/specs/agent-memory.md` to define the minus, since that spec states the query language.


* Correct the technical debt where the lone quoted-punctuation assertion in the memory FTS5 test passes a raw MATCH string, so the translator is never run for it.

Existing Issue: The `parseMemoryQuery against FTS5` case in `src/memory/query.test.ts` checks `rowids('"-"')` with the raw string instead of the translator's output, so its empty result comes from FTS5 alone and would still pass if the translator changed how it handles `"-"`. Severity: 3/10

Existing Risk: 3/10 - A translator change that gives a punctuation-only phrase a matching term would leave the suite green while the drop rule the spec describes is broken.

Proposal Risk: 1/10 - The assertion then runs the translator's own output, so the rule is pinned where it is implemented, though its expected value depends on how quoted punctuation-only phrases are handled.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2291 "run the lone quoted-punctuation assertion through the translator instead of the raw FTS5 string". In the `parseMemoryQuery against FTS5` case of `src/memory/query.test.ts`, replace `expect(rowids('"-"')).toEqual([])` with an assertion over `parseMemoryQuery('"-"')` and an assertion that the rows of `translate('alpha "-"')` equal the rows of `translate('alpha')`. Under the current code the phrase is kept, so `alpha "-"` returns no rows and the second assertion fails, which is why this lands after the quoted-phrase entry above, so the expected values match the chosen rule. Keep the other translated-query assertions in that case unchanged.


* Correct the technical debt where the combining-mark identifier test relies on an invisible decomposed character in its source.

Existing Issue: The test named "keeps a combining mark inside its run" in `src/memory/identifiers.test.ts` spells its input with a literal U+0301 that the source shows as a plain `café`, so it reads as a duplicate of the precomposed accented-letter case two tests above. Severity: 2/10

Existing Risk: 3/10 - An editor or formatter that normalises the file to precomposed form silently turns this test into a copy of the accented-letter case, and the `\p{M}` class in the run pattern then has no coverage with no failure to show it.

Proposal Risk: 1/10 - An explicit escape keeps the decomposed input visible in the source and stable under normalisation, though a reader still has to know what the escape means.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2291 "spell the combining-mark identifier test's input with an explicit escape". In `src/memory/identifiers.test.ts`, change the input and expected string of the test named "keeps a combining mark inside its run" to `'café'`, so the source shows a plain `e` followed by the combining acute accent, and leave the precomposed `'café'` expectations in the accented-letter test unchanged. Confirm by reading `IDENTIFIER_RUN` in `src/memory/identifiers.ts` that its `\p{M}` class keeps the mark inside the run, which is the behavior this test guards. No other file changes.
