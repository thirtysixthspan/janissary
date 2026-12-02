# Refuse a memory search whose chain of negations exceeds the full-text engine's expression depth

**Complexity: 3/10** — ~12 added production lines in one file, 6 requirements, 7 scenarios (p=4.57)

## Goal

A memory search query is translated to an FTS5 match expression, and the translator bounds nesting only by parenthesized groups (100) and by total length (1000 characters). A flat run of negations such as `alpha -b -c -d` costs three characters per term yet becomes one left-nested chain of `NOT` operators, so a query under the length cap can exceed the depth FTS5 allows for an expression tree. It then fails inside the search with a raw engine error instead of the `Invalid memory search` refusal the agent-memory spec promises for every query that cannot be searched. This plan refuses such a query with the existing `nested too deeply` problem.

## Requirements

1. A query whose negation chain is longer than the budget is refused with `nested too deeply` and no partial result. Reproduced empirically against `records_fts` built by `createMemorySchema`: `alpha` followed by 257 ` -b` terms (776 characters) throws `fts5 expression tree is too large (maximum depth 256)`, the longest allowed query of 331 negations (998 characters) throws the same, and 256 negations succeed.
2. A chain at the budget (200 negations) translates, and the engine searches it without error.
3. The budget counts the group nesting that encloses a chain together with the chain, so a shorter chain inside enough groups is refused.
4. A chain inside a group is counted on top of the chain that holds the group.
5. A chain continued by `AND NOT` counts as one chain, because the translator emits it as one left-nested `NOT` chain.
6. Separate chains, such as one per group or ones split by `AND` or `OR`, are counted separately, and ordinary queries, `((a OR b))` included, still translate.

## Design decisions

- A separate constant, `MAX_EXPRESSION_DEPTH` of 200, bounds group depth plus the open negation chains on the path to the current operand. It sits 56 below the engine's 256, which leaves headroom for the `AND` and `OR` nodes around a chain. The group limit of 100 is not changed.
- Counting is done in `parseNot`, which owns the chain, through a `chain` counter on the cursor that holds the negations open on the current path and is restored when `parseNot` returns, so a group inside a chain adds the chain's length to its own chains.
- `parseAnd` continues a chain through `AND NOT` by passing the chain length the previous `parseNot` reported in a `tail` field on the cursor, because the emitted text for `a -b AND NOT c` is the same one chain.
- The refusal reuses the `nested too deeply` problem, so no problem name, spec table, or error text is added.

## Preserved behavior

1. A query nested past 100 groups is refused with `nested too deeply`. It must not overflow the stack. Pinned by `refuses a query nested past the depth limit instead of overflowing the stack` in `src/memory/query.test.ts`.
2. Modest nesting still translates. A query such as `((a OR b))` must not be refused. Pinned by `still translates modest nesting within the depth limit` in `src/memory/query.test.ts`.
3. A minus before a word reads as `NOT` and the translation is unchanged. Pinned by `matches the rows FTS5 returns for translated boolean operators` in `src/memory/query.test.ts`.
4. A query of up to 1000 characters is still accepted, and a longer one is refused as `query too long`. Pinned by `still translates a query of exactly the length limit` in `src/memory/query.test.ts`.

## Assumptions

1. FTS5 limits an expression tree to a depth of 256 and groups add no tree depth of their own. Anchor: a probe of `(` x90 around 256 negations succeeded, and 257 negations threw `fts5 expression tree is too large (maximum depth 256)`.
2. `AND` and `OR` chains are flattened by the engine and cannot reach the limit within 1000 characters. Anchor: 500 words joined by `AND`, 200 by `OR`, and 160 mixed `b -c` terms all searched without error.
3. The translator emits one `NOT` chain for a run of negations. Anchor: `src/memory/query.ts:68` `text += ` NOT ${parsePrimary(cursor)}``.

## Existing functionality

1. The cursor and the problem throw used by the group depth check. Anchor: `src/memory/query.ts:92` `if (cursor.depth >= MAX_GROUP_DEPTH) throw new QueryProblem('nested too deeply')`.
2. The FTS5-backed test describe that runs translated queries through `statement.all`. Anchor: `src/memory/query.test.ts:164` `describe('parseMemoryQuery against FTS5'`.
3. The existing `nested too deeply` problem and its spec paragraph. Anchor: `product/specs/agent-memory.md:75` `refused with `nested too deeply``.

## Implementation steps

In `src/memory/query.ts`, add `MAX_EXPRESSION_DEPTH` and the `chain` and `tail` fields to `Cursor`. In `parseNot`, take a `carried` chain length, add each consumed `NOT` to `cursor.chain`, throw the `nested too deeply` problem when `cursor.depth + cursor.chain` passes the constant, release the chain on return, and record its length in `cursor.tail`. In `parseAnd`, pass `cursor.tail` when `AND NOT` continues the text. Update the depth paragraph under Search queries in `product/specs/agent-memory.md`. Build command: `$janissary/scripts/run.mjs check-diff`.

## User interface

None. A refused query surfaces through the existing `Invalid memory search: nested too deeply` error.

## Tests

In `src/memory/query.test.ts`: a refusals case covers requirement 1 for `-b`, mixed `NOT` and `-b`, and the longest accepted length; a case covers requirement 3 with 10 groups and 191 negations refused and 190 translated; a case covers requirement 4; a case covers requirement 5 for split `AND NOT` chains; and a case covers requirement 6 for 70 separate chains. A case in the FTS5 describe covers requirement 2 by searching a 200-negation chain and checking the rows, searching the group, split-chain, and separate-chain shapes without error, and refusing 201. The existing depth, length, and translation cases stay untouched.

## Out of scope

- The engine's `fts5: parser stack overflow`, which nested groups with mixed operators reach below 100 groups, and the group limit of 100.
- Changing the length limit or the problem names.
- Editing user or developer documentation.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Manual check: build `records_fts` with `createMemorySchema` in a scratch script, translate `alpha` followed by 201 ` -b` terms with `parseMemoryQuery`, and confirm it returns `{ error: 'nested too deeply' }`. Translate 200 terms and confirm `MATCH` runs without error. Before the change, the 257-term query threw `fts5 expression tree is too large`; a failure after it shows as that engine text in place of the refusal.
