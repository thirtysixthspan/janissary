<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Correct the rewritten doc comment on the capital-splitting rule so it names titlecase letters, which the code also splits after.

Existing Issue: The doc comment above `startsPart` in `src/memory/identifiers.ts` says a capital starts a part after "a lowercase letter or a caseless letter such as Han", but `isNotUpperLetter` accepts every letter that is not uppercase, so a titlecase letter such as `ǅ` (U+01C5), which is neither lowercase nor caseless, also starts a part and the comment misclassifies it. Severity: 2/10

Existing Risk: 3/10 - A maintainer who narrows `isNotUpperLetter` to the two classes the comment names would stop splitting after titlecase letters, a change the comment appears to license and no test pins.

Proposal Risk: 1/10 - The comment then names all three classes the rule accepts, though a future change to the rule still depends on the comment being kept in step.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2291 "name titlecase letters in the startsPart doc comment as a class the capital splits after". In `src/memory/identifiers.ts`, rewrite the first sentence of the doc comment above `startsPart` so it says a capital starts a part after any letter that is not uppercase, namely a lowercase, titlecase, or caseless letter such as Han, and keep the digit and acronym sentence unchanged. Make no change to `startsPart` or `isNotUpperLetter`. Add one case to `src/memory/identifiers.test.ts` that splits a capital after `ǅ` and asserts the words `splitIdentifiers` returns for it, and leave the existing case `splits a capital that follows a caseless letter` untouched.
