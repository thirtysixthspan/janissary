<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Handle the functionality gap where a minus written directly before a quoted phrase is still searched as an inclusion, although a minus before a word now excludes it.

Existing Issue: A minus written directly before a quoted phrase is dropped as punctuation, so `alpha -"beta"` translates to `"alpha" AND "beta"` and returns the rows holding `beta`, while the same minus before a word, as in `alpha -beta`, excludes those rows. Severity: 5/10

Existing Risk: 5/10 - An agent that writes `-"term"` to drop a phrase gets back the rows it meant to remove, and the query raises no error that would reveal the inversion.

Proposal Risk: 2/10 - A minus before a phrase then reads as `NOT`, the same as before a word, though a user who meant a literal hyphen directly before a quoted phrase loses that reading.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2291 "read a minus written directly before a quoted phrase as NOT, as it already is before a word". In `src/memory/query-tokens.ts`, the quote branch of `tokenizeMemoryQuery` checks whether the character before the opening `"` is a `-` that starts a token, meaning the query's first character or a character after whitespace or `(`. When it does, it pushes the `NOT` operator token before the phrase token. A phrase dropped for holding no letter or number pushes neither token, so `alpha -"&"` still translates to `"alpha"`, matching how a lone `-` is dropped in `wordTokens`. Add to the `translates` table in `src/memory/query.test.ts` the row `alpha -"beta"` with output `"alpha" NOT "beta"` and the row `alpha -"&"` with output `"alpha"`. Add `-"beta"` to the refusals block as `dangling operator`. In the FTS5 case of that file, add a row check that `alpha -"beta"` returns the same rows as `alpha AND NOT beta`. Update the minus sentence in the query section of `product/specs/agent-memory.md` to name a quoted phrase as well as a word. Leave `alpha - "beta"` as an AND of its two terms, since a spaced minus is a lone `-` that is dropped.


* Handle the functionality gap where an empty quoted phrase refuses the whole query while a blank phrase with no letter or digit is silently dropped.

Existing Issue: The phrase branch of `tokenizeMemoryQuery` in `src/memory/query-tokens.ts` keeps `""` so that `phrase()` in `src/memory/query.ts` refuses the whole query, while `" "` is dropped, so `a ""` is refused as `empty query` but `a " "` translates to `"a"`, and the spec's sentence that a quoted phrase holding no letter or digit is dropped does not cover `""`. Severity: 2/10

Existing Risk: 3/10 - The two inputs take different paths, so a later change to either rule can make one of them search and the other fail, and no test pins the pair against each other.

Proposal Risk: 1/10 - One rule then decides every phrase with no letter or digit, though a query whose only term is `""` still ends in `empty query` because no token is left.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2291 "drop an empty quoted phrase as a blank one is dropped, so one rule covers every phrase with no letter or digit". In `src/memory/query-tokens.ts`, `phraseToken` drops every phrase whose text holds no `TERM_CHARACTER`, which removes its `text !== ''` exception and the doc comment sentence that describes it, and it calls the same predicate that `wordTokens` and `wordToken` use. In `src/memory/query.ts`, the `text.trim() === ''` check in `phrase()` then has no caller that can reach it, so remove that check and its `empty query` throw. Add `alpha ""` to the `translates` table in `src/memory/query.test.ts` with output `"alpha"`, and add `("")` to the refusals block beside `("&")` as `dangling operator`. Leave the existing `'""'` row of the `empty query` assertions unchanged, since a query with no tokens still refuses as `empty query`.


* Correct the technical debt where the doc comment on the capital-splitting rule reads as excluding the caseless letters that the code now splits after.

Existing Issue: The doc comment on `startsPart` in `src/memory/identifiers.ts` says a capital starts a part after "any letter that is not uppercase, lowercase or caseless such as Han", which a literal reader takes as excluding the lowercase and caseless letters that `isNotUpperLetter` includes, so the one comment describing the mixed-script rule states the opposite of the code to such a reader. Severity: 2/10

Existing Risk: 3/10 - A maintainer who reads that comment to decide whether `漢字Handler` should split could restore a lowercase-only check, which silently reintroduces the loss of the Latin part of mixed-script identifiers that the change fixed.

Proposal Risk: 1/10 - The comment then names both included letter classes, so a literal reader reaches the rule the code applies, though a future change to the rule still depends on the comment being kept in step.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2291 "reword the startsPart doc comment so a caseless letter is named as one that the capital splits after". In `src/memory/identifiers.ts`, rewrite the first sentence of the doc comment above `startsPart` so it says a capital starts a part after any letter that is not uppercase, namely a lowercase letter or a caseless letter such as Han, and keep the sentence about digits and acronyms unchanged. Make no change to `startsPart` or `isNotUpperLetter`. The existing case `splits a capital that follows a caseless letter` in `src/memory/identifiers.test.ts` already pins the behavior and must keep passing untouched.
