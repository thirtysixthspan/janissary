# docs(agent-lint): correct instruction-override statements on report position, code spans, and the empty object-token fallback

**Complexity: 1/10** — documentation only, 0 added production lines, 0 production files, 3 requirements, 3 verification scenarios (p=3.07)

## Goal

Correct the `instruction-override` documentation in `agent-lint/README.md` and `product/specs/agent-lint.md` so its statements about report position, code spans, and the following-word token fallback match the behavior the existing tests already pin. The current text describes every construction as verb-first, says an override verb inside a code span is not reported, and limits the following-word fallback to blanket and subject matches, while the passive construction reports at its opening `its`, a subject or passive verb inside a code span still reports because only the construction's first character must lie outside code, and the fallback applies to any construction yielding no object token such as `its step` or `its sections`. This changes documentation only and no behavior in `agent-lint/src/rules/instruction-override/`.

## Requirements

1. Report position: the README's instruction-override reported-position parenthetical and the matching parenthetical in the spec's "Instruction overrides across files" section name the verb for the possessive and blanket constructions, `its` for the passive construction, and the subject for the subject construction, instead of describing every construction as the verb (or the subject for the subject construction).
2. Code spans: the README replaces its "override verb inside a code span" not-reported bullet with the first-character rule already stated in the spec — a match reports only when its first character lies outside a code span or fence, although an object noun inside a code span still counts — so a subject or passive construction whose verb sits in a code span but whose first character is outside one still reports.
3. Empty object-token fallback: the README widens its fallback sentence from blanket and subject matches to any construction yielding no object token, including an object phrase made only of dropped words such as `its step` or `its sections`, taking its tokens from up to four following words and, if those yield no token, any declaration sentence exempting it. The spec's general fallback sentence is already stated this way and stays unchanged.

## Design decisions

- The correction follows the recorded entry's proposal exactly: the README instruction-override section gets the report-position parenthetical change, the code-span bullet replacement, and the widened fallback sentence; the spec gets only the matching report-position parenthetical change, because its first-character sentence and its general fallback sentence already state requirements 2 and 3 correctly.
- No behavior changes: `constructionMatches` in `constructions.ts` gates on the first word only, `spanGapsOk` in `compound-words.ts` reads gaps from the code-masked text so a code-span verb after the first word still passes, and `declaresVariation` in `declarations.ts` applies `followingTokens` whenever `objectTokens` is empty, for every construction kind.
- No new test is added and no existing test is touched, because this is a documentation correction to match pinned behavior; the existing tests named in Preserved behavior must keep passing untouched.
- The README's Output format position list already says "the first character of an override construction (the subject, for the subject construction)", which is correct for every construction (the passive and subject constructions both start at their first character), so it stays unchanged.
- No page under `documentation/user-documentation/` or `documentation/developer-documentation/` is edited, and the pull request description is not corrected, because the resolved entry requires neither.

## Preserved behavior

1. A passive construction such as `its Step 2 is skipped` reports at its opening `its`, not at the passive verb; the regression to avoid is any documentation or code change that moves that report to the verb. Representative test: `reports the passive possessive form and stops the object phrase before is or are` in `agent-lint/src/rules/instruction-override/constructions.test.ts`.
2. A construction whose first character lies outside a code span still matches when a later word, including the object noun, sits inside a code span; the regression to avoid is a match disappearing because the verb or object noun alone is in code. Representative test: `matches an object noun inside a code span when the verb is outside code` in `agent-lint/src/rules/instruction-override/constructions.test.ts`.
3. An object phrase made only of dropped words, such as `its step`, yields no object token and takes its tokens from the following words when a target declares the variation; the regression to avoid is such a match losing the following-word fallback that blanket and subject matches already get. Representative test: `takes tokens from following words for a possessive its step match` in `agent-lint/src/rules/instruction-override/targets.test.ts`.
4. Through the registry, the passive fixture violation is reported at the column of its opening `its`; the regression to avoid is that column moving. Representative test: `reports one representative of each construction once through the registry at warn with the seven NDJSON fields` in `agent-lint/src/rules/instruction-override/rule.test.ts`.

## Assumptions

1. The README's report-position parenthetical currently calls every non-subject construction the verb — `agent-lint/README.md:308` "`(the verb, or the subject for the subject construction)`".
2. The README's code-span bullet currently states the verb-based rule — `agent-lint/README.md:318` "`- An override verb inside a code span or a fenced code block.`"
3. The README's fallback sentence currently limits the fallback to blanket and subject matches — `agent-lint/README.md:315` "`A blanket or subject match with no object token takes its tokens from up to four following words`".
4. The spec states the same verb-first parenthetical — `product/specs/agent-lint.md:89` "`(the verb, or the subject for the subject construction)`" — and already states the correct first-character rule in the same paragraph: "`A match is reported only when its first character lies outside a code span or fence, although an object noun inside a code span still counts.`"
5. The spec already states the general fallback — `product/specs/agent-lint.md:93` "`Where a construction yields no object token, the tokens come from the following noun phrase of up to four words after the match`".
6. The code gate checks only the construction's first word — `agent-lint/src/rules/instruction-override/constructions.ts:45` "`block.codeText[first.index] === ' '`".
7. The gap check reads the code-masked text, so a code-span word after the first word does not break the span — `agent-lint/src/rules/instruction-override/compound-words.ts:36` "`isWhitespaceGap(codeText.slice(previous.end, current.index), true)`".
8. The passive candidate starts at `its` and the subject candidate starts at the subject — `agent-lint/src/rules/instruction-override/candidates.ts:100` "`wordAt(words, start) !== 'its'`" and `agent-lint/src/rules/instruction-override/candidates.ts:147` "`callerSubjects.has(subject)`".
9. The fallback applies whenever object tokens are empty, for any construction — `agent-lint/src/rules/instruction-override/declarations.ts:124` "`if (tokens.length === 0) {`" followed by `followingTokens(match, fenceMaskedSlice)`, with `its`, `step`, and `sections` among the dropped tokens at `agent-lint/src/rules/instruction-override/declarations.ts:36`.
10. The passive form's match offset is at `its` — `agent-lint/src/rules/instruction-override/constructions.test.ts:58` "`{ offset: 0, endOffset: 21, kind: 'passive-possessive', objectPhrase: 'its Step 2' }`" for `its Step 2 is skipped`.
11. The registry fixture reports the passive violation at its `its` column — `agent-lint/src/rules/instruction-override/rule.test.ts:127` "`violation('caller.md', 4, 35, 'Overrides referenced file target.md: its Step 2 is skipped')`".
12. A possessive `its step` match already takes tokens from following words — `agent-lint/src/rules/instruction-override/targets.test.ts:224` "`takes tokens from following words for a possessive its step match`".

## Existing functionality

1. The spec's first-character sentence, reused verbatim as the README's replacement code-span bullet — `product/specs/agent-lint.md:89` "`A match is reported only when its first character lies outside a code span or fence`".
2. The spec's general fallback sentence, which the README's widened sentence mirrors — `product/specs/agent-lint.md:93` "`Where a construction yields no object token, the tokens come from the following noun phrase of up to four words after the match`".
3. The first-word code gate in `constructionMatches`, which is why only the first character matters for code spans — `agent-lint/src/rules/instruction-override/constructions.ts:45` "`block.codeText[first.index] === ' '`".
4. The empty-object-token fallback in `declaresVariation`, already kind-agnostic — `agent-lint/src/rules/instruction-override/declarations.ts:124` "`if (tokens.length === 0) {`".

## Implementation steps

1. **Update the README instruction-override section.** In `agent-lint/README.md`, change the reported-position parenthetical to name the verb for the possessive and blanket constructions, `its` for the passive construction, and the subject for the subject construction; replace the "override verb inside a code span" not-reported bullet with the spec's first-character rule (a match reports only when its first character lies outside a code span or fence, although an object noun inside a code span still counts); and widen the fallback sentence to any construction yielding no object token, including an object phrase made only of dropped words such as `its step` or `its sections`. Build: `$janissary/scripts/run.mjs check-diff`.
2. **Update the spec parenthetical.** In `product/specs/agent-lint.md`'s "Instruction overrides across files" section, make the matching report-position parenthetical correction only; its first-character sentence and its general fallback sentence are already correct and stay. Build: `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only change: no code changes, so no automated tests are added or changed. The existing tests in `constructions.test.ts` (the passive form's offset at `its` and the object noun inside a code span), `rule.test.ts` (the passive fixture violation's column at `its`), and `targets.test.ts` (declaration token sharing, including the possessive `its step` following-word case) must keep passing untouched, verified by the check-diff runs. Per testing practices, the documents themselves are verified by reading them (Verification below).

## Out of scope

- Any behavior change in `agent-lint/src/rules/instruction-override/`: the passive and subject code-span edge cases remain surprising behavior now described accurately rather than changed.
- Any page under `documentation/user-documentation/` or `documentation/developer-documentation/`, and any page under `help/`: no command, flag, or key binding changes, and no help page describes this rule.
- The README's Output format position list and the spec's rule-count and enablement sentences: already correct and untouched.
- Correcting the pull request description: the resolved entry does not call for it.

## Verification

Run `$janissary/scripts/run.mjs check-diff` (equivalently `npm --silent run check:diff -- --quiet` during development), green for the changed documents with the existing instruction-override tests passing untouched.

Manual check, by reading the two edited files:

1. In `agent-lint/README.md`'s instruction-override section, confirm the report-position parenthetical names the verb for possessive and blanket, `its` for passive, and the subject for subject; the not-reported list no longer carries an "override verb inside a code span" bullet and instead states the first-character rule with the object-noun-in-code-span clause; and the fallback sentence covers any construction yielding no object token, including `its step` or `its sections`. A stale "(the verb, or the subject" parenthetical, a "blanket or subject match" fallback limit, or an "override verb inside a code span" bullet remaining would show the edit is incomplete.
2. In `product/specs/agent-lint.md`'s "Instruction overrides across files" section, confirm only the report-position parenthetical changed and the first-character sentence and the general fallback sentence are byte-identical to before.
3. Confirm `git diff` touches only `agent-lint/README.md`, `product/specs/agent-lint.md`, this plan, and the removal of the resolved entry from `product/backlog/pull-request.md`, with no file under `agent-lint/src/rules/instruction-override/` changed.
