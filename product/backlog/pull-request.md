<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Correct the technical debt where the doc comment on the capital-splitting rule reads as excluding the caseless letters that the code now splits after.

Existing Issue: The doc comment on `startsPart` in `src/memory/identifiers.ts` says a capital starts a part after "any letter that is not uppercase, lowercase or caseless such as Han", which a literal reader takes as excluding the lowercase and caseless letters that `isNotUpperLetter` includes, so the one comment describing the mixed-script rule states the opposite of the code to such a reader. Severity: 2/10

Existing Risk: 3/10 - A maintainer who reads that comment to decide whether `漢字Handler` should split could restore a lowercase-only check, which silently reintroduces the loss of the Latin part of mixed-script identifiers that the change fixed.

Proposal Risk: 1/10 - The comment then names both included letter classes, so a literal reader reaches the rule the code applies, though a future change to the rule still depends on the comment being kept in step.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2291 "reword the startsPart doc comment so a caseless letter is named as one that the capital splits after". In `src/memory/identifiers.ts`, rewrite the first sentence of the doc comment above `startsPart` so it says a capital starts a part after any letter that is not uppercase, namely a lowercase letter or a caseless letter such as Han, and keep the sentence about digits and acronyms unchanged. Make no change to `startsPart` or `isNotUpperLetter`. The existing case `splits a capital that follows a caseless letter` in `src/memory/identifiers.test.ts` already pins the behavior and must keep passing untouched.
