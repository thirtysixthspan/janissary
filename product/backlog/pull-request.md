<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Handle the functionality gap where a minus before an opening parenthesis and a quoted phrase makes a valid query refuse as unbalanced parentheses.

Existing Issue: In `alpha -("beta")` the run `-(` holds no letter or number, so `wordTokens` in `src/memory/query-tokens.ts` drops it and takes its open parenthesis with it, while the closing parenthesis still tokenizes, so the query is refused as `unbalanced parentheses` instead of translating to a negated group. Severity: 5/10

Existing Risk: 3/10 - An agent that wraps a negated phrase in a group gets an error that names the wrong problem, so it may drop the parentheses and retry with a query whose meaning has changed.

Proposal Risk: 1/10 - The negated group then translates and only genuinely unbalanced input is refused, though a later change to how a punctuation-only run is dropped must keep its open parenthesis.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2291 "keep the open parenthesis of a punctuation-only run before a quoted phrase, so a minus before it negates the group". In `src/memory/query-tokens.ts`, the run handling in `runTokens` and `wordTokens` must keep each `(` of a run whose word is dropped as an OPEN token, and a run that begins with `-` and carries a `(` must read its minus as NOT, so `alpha -("beta")` tokenizes to a word, NOT, OPEN, a phrase, and CLOSE. Add `['alpha -("beta")', '"alpha" NOT ("beta")']` to the `translates` table in `src/memory/query.test.ts`, add `'-("beta")'` to the refusals block as `dangling operator`, and add `alpha -("beta" OR "gamma")` with output `"alpha" NOT ("beta" OR "gamma")`. The word form `alpha -(beta OR gamma)` goes through the same run path and is refused as `unbalanced parentheses` today, so the change must cover it too, while `alpha -(beta)` keeps its current translation. The existing rows `alpha (-"beta")` and `"x"-"beta"` must keep passing untouched.


* Handle the functionality gap where a doubled minus before a quoted phrase includes the phrase, although a doubled minus before a word excludes it.

Existing Issue: In `alpha --"beta"` the run `--` holds no letter or number, so `wordTokens` in `src/memory/query-tokens.ts` drops it, and `opensNegation` accepts only a single minus before the quote, so the query translates to `"alpha" AND "beta"` and returns the rows holding `beta`, while `alpha --beta` translates to `"alpha" NOT "-beta"` and excludes them. Severity: 3/10

Existing Risk: 4/10 - An agent that writes `--"term"` to drop a phrase gets back the rows it meant to remove, and the query raises no error that would reveal the inversion.

Proposal Risk: 1/10 - Both forms then exclude the phrase and the translation no longer depends on how many minus characters precede a quote, though the run made only of minus characters needs its own row beside the single-minus case.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2291 "read a run of minus characters before a quoted phrase as NOT, as a run of minus characters before a word already does". In `src/memory/query-tokens.ts`, `opensNegation` should treat the segment from the run start to the quote, with leading `(` characters removed, as opening a negation when it is non-empty and holds only `-` characters, so `--"beta"` tokenizes to NOT then the phrase. A segment that holds a letter, such as `-x"beta"`, stays unchanged. Add `['alpha --"beta"', '"alpha" NOT "beta"']` to the `translates` table in `src/memory/query.test.ts`, and add to the FTS5 case a row check that `alpha --"beta"` returns the rows of `alpha AND NOT beta`. The existing rows `alpha - "beta"`, `"x"-"beta"`, and `alpha-"beta"` must keep passing untouched.


* Consolidate the technical debt where the quoted-phrase path re-derives the minus-opens-a-run rule beside the word path instead of sharing it.

Existing Issue: `opensNegation` in `src/memory/query-tokens.ts` decides whether a minus opens a run before a quoted phrase by stripping `(` characters with its own `replaceAll` and checking the character before the quote, while `runTokens` and `wordTokens` in the same module decide the same question for words, so two copies of one rule must agree and the agreement is held only by a comment. Severity: 3/10

Existing Risk: 3/10 - The next change to how `runTokens` strips parentheses or how `wordTokens` reads a minus can leave the quoted-phrase path reading a different run, and only the table rows that happen to cover that run shape would reveal it.

Proposal Risk: 1/10 - One predicate then decides both paths, though the run shapes the tests cover must keep covering each case the predicate handles.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2291 "share one predicate for whether a minus opens a run between the word and quoted-phrase paths". In `src/memory/query-tokens.ts`, extract the decision that `runTokens` makes when it strips leading `(` characters and that `wordTokens` makes when it reads a leading `-` into one helper, and have `opensNegation` call that helper on the slice from the run start to the quote instead of its own `replaceAll('(', '')`. Make no change to the tokens produced. The existing rows `alpha -"beta"`, `alpha -beta`, `alpha-"beta"`, `alpha (-"beta")`, and `"x"-"beta"` in `src/memory/query.test.ts`, with their FTS5 row checks, must keep passing untouched, and `src/memory/query-tokens.ts` must stay under the 200-line limit.


* Correct the rewritten doc comment on the capital-splitting rule so it names titlecase letters, which the code also splits after.

Existing Issue: The doc comment above `startsPart` in `src/memory/identifiers.ts` says a capital starts a part after "a lowercase letter or a caseless letter such as Han", but `isNotUpperLetter` accepts every letter that is not uppercase, so a titlecase letter such as `ǅ` (U+01C5), which is neither lowercase nor caseless, also starts a part and the comment misclassifies it. Severity: 2/10

Existing Risk: 3/10 - A maintainer who narrows `isNotUpperLetter` to the two classes the comment names would stop splitting after titlecase letters, a change the comment appears to license and no test pins.

Proposal Risk: 1/10 - The comment then names all three classes the rule accepts, though a future change to the rule still depends on the comment being kept in step.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2291 "name titlecase letters in the startsPart doc comment as a class the capital splits after". In `src/memory/identifiers.ts`, rewrite the first sentence of the doc comment above `startsPart` so it says a capital starts a part after any letter that is not uppercase, namely a lowercase, titlecase, or caseless letter such as Han, and keep the digit and acronym sentence unchanged. Make no change to `startsPart` or `isNotUpperLetter`. Add one case to `src/memory/identifiers.test.ts` that splits a capital after `ǅ` and asserts the words `splitIdentifiers` returns for it, and leave the existing case `splits a capital that follows a caseless letter` untouched.
