<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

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
