# Read a run of minus characters before a group as NOT in memory queries

**Complexity: 2/10** — ~15 added production lines in 1 file, 3 requirements, 9 test scenarios (p=4.32)

## Goal

The memory query tokenizer reads a minus before a word or a quoted phrase as `NOT`, however many minus characters the run holds, and reads `-(` as `NOT` plus an open group. Two combinations fall through that rule: `alpha --("beta")` is refused as `unbalanced parentheses` although `alpha --"beta"` negates, and `alpha -(-"beta")` silently drops the inner minus and runs as `"alpha" NOT ("beta")` although `alpha (-"beta")` is refused as `dangling operator`. This plan makes one shared rule cover every combination of minus characters and opening parentheses in front of a group or a quoted phrase.

## Requirements

1. A run of one or more minus characters followed by `(` whose own run holds more `(` than `)` reads as one `NOT` and an open group, so `alpha --("beta")` and `alpha ---(beta OR gamma)` translate to `"alpha" NOT (...)` with the same group as the single-minus forms ("read a run of minus characters before an opening parenthesis as NOT").
2. A minus after the opening parenthesis of a negated group, as in `alpha -(-"beta")`, reads as a `NOT` that opens inside the group, so the query is refused as `dangling operator` as `alpha (-"beta")` is ("refuse a minus after a negated group's opening parenthesis as dangling").
3. A negated group whose parenthesis is never closed, as in `alpha --(beta`, is refused as `unbalanced parentheses`, as `alpha -(beta` is.

## Design decisions

- A single predicate, `opensNegatedGroup`, decides that a run opens a negated group, and a single helper, `groupRun`, removes the minus characters that read as that `NOT`. The word path (`runTokens`) and the quoted-phrase path (`opensNegation`) both go through it, so the two cannot drift, as they already share `splitOpens` and `readsMinusAsNot`.
- A balanced run such as `-(beta)` or `--(beta)` keeps its word form because `opensNegatedGroup` still requires more `(` than `)`.

## Preserved behavior

1. A balanced `-(beta)` stays one word, and must not become `NOT` plus a group; pinned by the `alpha -(beta)` row in `translates %j` in `src/memory/query.test.ts`.
2. A run of minus characters before a quoted phrase reads as one `NOT`, and must not read as two; pinned by the `alpha --"beta"` row in `translates %j`.
3. A minus in a run that holds a letter stays part of a word, and must not open a negation; pinned by the `alpha -x"beta"` row in `translates %j`.
4. A leading negated group with no left operand is refused as `dangling operator`, and must not translate; pinned by `-("beta")` in `reports a dangling operator or an empty group`.

## Assumptions

1. The word path and the quoted-phrase path decide the minus through `splitOpens` and `readsMinusAsNot`, `src/memory/query-tokens.ts:63` `function readsMinusAsNot(run: string, termFollows: boolean): boolean`.
2. The parser refuses `NOT` with no left operand or no right operand as `dangling operator`, as the existing `alpha (-"beta")` test shows, `src/memory/query.test.ts:83`.

## Existing functionality

1. `opensNegatedGroup` in `src/memory/query-tokens.ts` decides a negated group today for the single-minus form.
2. `opensNegation` in `src/memory/query-tokens.ts` decides a `NOT` before a quoted phrase.
3. `splitOpens` in `src/memory/query-tokens.ts` strips leading `(` characters.

## Implementation steps

In `src/memory/query-tokens.ts`, widen `opensNegatedGroup` to a run that starts with one or more minus characters and then `(`. Add `groupRun`, which returns the run with its leading minus characters removed when `opensNegatedGroup` holds and the run unchanged otherwise. `runTokens` emits one `NOT` and passes `groupRun(run)` to `groupTokens`. `opensNegation` passes `groupRun(...)` of the run before the quote through `splitOpens`, so a minus after the negated group's parenthesis reads as its own `NOT`. Build command: `$janissary/scripts/run.mjs check-diff`.

Update the matching sentences in `product/specs/agent-memory.md` and, in `product/plans/complete/shared-orchestration-scoped-agent-memory.md`, requirement 15, the parser decision, and the `src/memory/query.test.ts` entry so the documented minus rule says a run of minus characters before a group reads as `NOT`.

## User interface

None. No surface changes.

## Tests

In `src/memory/query.test.ts`: translation rows for `alpha --("beta")`, `alpha ---(beta OR gamma)`, and `alpha --(beta)` (requirement 1); refusal as `unbalanced parentheses` for `alpha --(beta` (requirement 3); refusal as `dangling operator` for `alpha -(-"beta")`, `alpha --(--"beta")`, and `--("beta")` (requirement 2); and an FTS5 row-match assertion that `alpha --("beta")` returns the rows of `alpha AND NOT beta` (requirement 1).

## Out of scope

- Any change to the balanced word form `-(beta)`.
- Any change to the query grammar outside minus and parenthesis runs.
- Edits to `documentation/user-documentation/` or `documentation/developer-documentation/`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then run a query through the memory query parser, for example with the `query.test.ts` rows above, and confirm `alpha --("beta")` returns the match `"alpha" NOT ("beta")` while `alpha -(-"beta")` returns `dangling operator`; a failure shows as `unbalanced parentheses` for the first or a match for the second.
