# Reject C1 controls and Unicode line separators in refusal reasons

**Complexity: 2/10** — 1 added production line in 1 file, 5 requirements, 5 test scenarios (p=3.95)

## Goal

The refusal reason filter exists to guarantee a reason renders on one line. Its current check accepts every code point at or above U+0020 except U+007F, so C1 controls such as NEL (U+0085) and the Unicode line and paragraph separators (U+2028, U+2029) pass even though renderers treat them as line breaks. Tighten the predicate so the single-line guarantee is true, and pin the contract with colocated tests.

## Requirements

1. A refusal reason containing U+2028 LINE SEPARATOR is dropped: `refusal('invalid_request', 'first\u2028second')` carries no `reason`.
2. A refusal reason containing U+2029 PARAGRAPH SEPARATOR is dropped.
3. A refusal reason containing U+0085 NEXT LINE, a C1 control, is dropped.
4. C0 controls and DEL stay dropped, as they are today.
5. A reason with no control or line/paragraph separator is kept unchanged, including printable non-ASCII text.

## Design decisions

- Use Unicode property escapes with the `u` flag: `\p{Cc}` covers C0 controls, C1 controls and DEL, and `\p{Zl}`/`\p{Zp}` cover U+2028/U+2029, so one predicate expresses the whole rule.
- Keep `isSingleLine` private to `refusals.ts`; call sites keep passing raw reasons and rely on the factory.
- Keep the `trim()` guard in `refusal`, not in `isSingleLine`, so blank-reason handling stays a separate concern.

## Preserved behavior

1. Newline and tab reasons stay dropped: `src/harness/delegation/run.test.ts:436` covers `'first line\nsecond line'` and `'tab\tseparated'` in `'drops an empty or multiline reason that is not safe to show'`.
2. The exact disconnected reason stays accepted: `src/harness/delegation/run.test.ts:425` `'keeps the exact disconnected reason beside invalid_state'`.
3. The message table and factory output stay identical: `src/harness/delegation/run.test.ts:406` `'maps each code to its exact default message in the documented order'`.
4. Empty and whitespace-only reasons stay dropped: `src/harness/delegation/run.test.ts:436` covers `''` and `' '.repeat(3)`.

## Assumptions

1. `src/harness/delegation/refusals.ts:29` `[...value].every((character) => {` iterates by code point, so the filter is applied per code point today and a whole-string `u`-flagged property test is equivalent.
2. `src/harness/delegation/refusals.ts:38` `reason.trim() !== '' && isSingleLine(reason)` keeps the trim guard ahead of the filter.
3. `src/harness/delegation/run.test.ts:435` `'drops an empty or multiline reason that is not safe to show'` is the colocated contract case to extend.
4. `product/specs/harness.md:466` `### Delegated run refusals` owns the documented refusal contract.

## Existing functionality

1. `refusal()` at `src/harness/delegation/refusals.ts:37` centralizes reason filtering for every harness refusal (`src/harness/delegation/admission.ts:52`, `src/harness/delegation/tool.ts:53`, `src/harness/delegation/run-retry.ts:50`, `src/harness/delegation/run-service.ts:130`), so one helper change covers them all.
2. The `[...value]` code-point iteration at `src/harness/delegation/refusals.ts:29` already handles astral characters; keep code-point semantics.

## Implementation steps

1. In `src/harness/delegation/refusals.ts`, replace the body of `isSingleLine` with a check that the value contains no `[\p{Cc}\p{Zl}\p{Zp}]` code point under the `u` flag, for example `return !/[\p{Cc}\p{Zl}\p{Zp}]/u.test(value);`. Run `$janissary/scripts/run.mjs check-diff`.
2. In `src/harness/delegation/run.test.ts`, extend the `'drops an empty or multiline reason that is not safe to show'` loop with `'first\u2028second'`, `'first\u2029second'`, and `'nel\u0085separated'`, and add a positive case that a printable non-ASCII reason such as `'café ☕'` is kept. Run `$janissary/scripts/run.mjs check-diff`.
3. In `product/specs/harness.md` §Delegated run refusals, state that the reason is single-line and is dropped when it contains a line break, a control character, or a Unicode line or paragraph separator. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

Extend `src/harness/delegation/run.test.ts` in the `refusal contract` describe block:

- In `'drops an empty or multiline reason that is not safe to show'`, add `'first\u2028second'`, `'first\u2029second'`, and `'nel\u0085separated'` to the loop, covering requirements 1-3.
- Add a case asserting `refusal('invalid_request', 'café ☕')` keeps its reason, covering requirement 5.
- The existing newline/tab and blank cases pin requirement 4 and preserved behavior 1 and 4; the message-table and disconnected-reason cases pin preserved behavior 2 and 3.

## Out of scope

- Rejecting non-line-breaking Unicode categories such as format characters (bidi controls) or combining marks; only controls and line/paragraph separators are the single-line contract.
- Changing refusal codes, messages, call sites, or the trim guard.
- User or developer documentation under `documentation/`; that tree is owned by `update-documentation.md`.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm the server tests for `src/harness/delegation/run.test.ts` pass. Then evaluate the predicate directly in Node against `'a\u2028b'`, `'a\u2029b'`, `'a\u0085b'`, `'a\u009bb'`, and `'café'`: the first four must be rejected and the last kept. Seeing any of the first four kept, or `'café'` rejected, means the fix is incomplete or too broad.
