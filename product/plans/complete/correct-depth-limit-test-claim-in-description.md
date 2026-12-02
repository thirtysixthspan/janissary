# Correct the pull request description's depth-limit test claim

**Complexity: 1/10** — no production code, no files edited, 4 requirements, 3 scenarios (p=3.22)

## Goal

The description of pull request 2291 says the test that refuses a query nested past the depth limit asserts it for 5000 open parentheses. The test passes 500 open parentheses followed by `a`, and a 5000-character query would be refused as too long before nesting is checked, so the sentence names an input that never reaches the code it cites. A reviewer relying on it misreads which limit the test pins. The goal is to make the description state what the test does, and to keep it accurate for the negation-chain limit added to the same refusal after the description was written.

## Requirements

1. The depth-limit bullet says the test "refuses a query nested past the depth limit instead of overflowing the stack" asserts the refusal for 500 open parentheses, and names no larger figure.
2. The rest of that bullet stays as the author wrote it, including the pointer to `group` and `MAX_GROUP_DEPTH` in `src/memory/query.ts` and the sentence on `((a OR b))`.
3. The description describes the negation-chain limit: more than 200 negations in all, counting each enclosing group, is refused as `nested too deeply`, with the tests and the code that check it.
4. Every other numeric claim in the Behavior examples agrees with the test or constant it cites, and any that does not is corrected.

## Design decisions

1. The description is a live artifact, so it is edited with `gh pr edit --body-file` after the plan and backlog change are pushed, never before.
2. Only the depth-limit bullet changes in place, plus one new bullet directly after it for the negation chain, because the description says nothing yet about `MAX_EXPRESSION_DEPTH`. Every other paragraph is preserved exactly, and the title is untouched.
3. The new bullet follows the section's existing pattern: the behavior, then the named tests, then the code that implements it.
4. The description states no change-set statistics, so the new bullet cites tests and constants only.

## Preserved behavior

1. The group depth limit refuses a query nested past 100 groups. It must not start refusing `((a OR b))`. The test "still translates modest nesting within the depth limit" in `src/memory/query.test.ts` pins it.
2. The length limit refuses a query longer than 1000 characters before tokenizing. It must not be moved after the depth check. The test "refuses a query longer than the length limit before tokenizing it" in `src/memory/query.test.ts` pins it.

## Assumptions

1. The test passes 500 open parentheses: `src/memory/query.test.ts:112`, `'('.repeat(500) + 'a'`.
2. The group limit is 100: `src/memory/query.ts:9`, `const MAX_GROUP_DEPTH = 100`.
3. The negation chain and enclosing groups share a limit of 200: `src/memory/query.ts:11` and `:67`, `cursor.depth + cursor.chain > MAX_EXPRESSION_DEPTH`.
4. The length limit is 1000 characters: `src/memory/query-tokens.ts:33`, `const MAX_QUERY_LENGTH = 1000`.

## Existing functionality

1. The group depth check: `src/memory/query.ts:92`, `if (cursor.depth >= MAX_GROUP_DEPTH)`.
2. The negation chain check: `src/memory/query.ts:67`, `parseNot`.
3. The tests of both limits: `src/memory/query.test.ts:111`, "refuses a query nested past the depth limit instead of overflowing the stack", and `:119`, "refuses a chain of negations past the expression depth, however it is written".

## Implementation steps

No code changes. Read the depth, negation, length, store-mode, search-limit, usage-line, and digit-run claims in the description's Behavior examples against their tests, then correct the 5000 figure to 500 and add the negation-chain bullet. Apply the revised body with `gh pr edit 2291 --body-file` after the push. The build command for the commit is `$janissary/scripts/run.mjs check-diff`.

## User interface

None. No user-visible surface changes.

## Tests

This plan changes no application behavior and introduces no code, so it adds no tests. The tests it cites already exist in `src/memory/query.test.ts`.

## Out of scope

- The test and every line of code, which are correct.
- The title and every other paragraph of the description.
- The other backlog entries, including the anchors for the verification steps.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then run `gh pr view 2291 --json body` and read the depth-limit bullet. It should say 500 open parentheses, name no 5000 figure, and be followed by a bullet naming the 200-negation limit. Confirm `src/memory/query.test.ts` line 112 passes `'('.repeat(500)`. A 5000 figure or a missing negation bullet shows the correction was not made.
