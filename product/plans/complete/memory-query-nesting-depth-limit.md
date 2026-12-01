# Refuse memory queries nested past a fixed depth

**Complexity: 2/10** — ~3 added lines, 2 production files, 4 requirements, 5 test scenarios (p=4.15)

The memory query parser recurses once per open parenthesis, so a query of thousands of `(` characters overflows the call stack, and `parseMemoryQuery` rethrows the resulting `RangeError` instead of returning `{ error }`. This plan adds a fixed nesting limit checked before each recursive call into a group, and refuses a query that passes it with a new problem name, `nested too deeply`. The parser has no caller at HEAD, so the change lands before any search path wires it in.

## Requirements

1. A group opened past the fixed nesting limit is refused with `{ error: 'nested too deeply' }`, so a query of several thousand `(` characters returns that refusal without throwing. Source: the entry's Proposal, "when it reaches a named maximum constant throw `QueryProblem` with a new problem name, for example `'nested too deeply'`", and its Issue, "a query with thousands of open parentheses overflows the call stack".
2. The new name `nested too deeply` is a member of the `MemoryQueryProblem` union, so the refusal type-checks as a problem name. Source: the entry's Proposal, "Add that name to the `MemoryQueryProblem` union in `src/memory/query-tokens.ts`, which declares it".
3. A modest nesting that stays within the limit keeps its current translation, so `((a OR b))` translates to `(("a" OR "b"))`. Source: the entry's Proposal, "a modest nesting such as `((a OR b))` that must still translate to its current output".
4. The depth check runs before each recursive call into a group, so the refusal happens before the recursion grows past the limit. Source: the entry's Proposal, "check the depth before each recursive call into `group`".

## Design decisions

- Check the depth at the entry of `group` in `src/memory/query.ts`, not at the top of `parseMemoryQuery`. Only `group` recurses: `parseOr`, `parseAnd`, and `parseNot` loop over their operators (Assumption 1), so a limit on group depth bounds the whole recursion.
- Set the limit to 100 open groups, and refuse the 101st. Each level of nesting costs five stack frames (`group`, `parseOr`, `parseAnd`, `parseNot`, `parsePrimary`), so the limit bounds the recursion to about 500 frames, well inside Node's default stack (Assumption 4). A legitimate query nested deeper than 100 groups is not expected, which the entry's Proposal Risk accepts.
- Name the refusal `nested too deeply`, as the entry's Proposal names it, instead of reusing `unbalanced parentheses` or `dangling operator`. A query that is well formed but deeply nested is neither unbalanced nor dangling, so reusing one of those would mislead the user about the query's shape.
- Keep the limit as a named module-level constant in `src/memory/query.ts`, so the test and the reader can refer to one value.

## Preserved behavior

1. The translation of `(foo())` keeps `("foo()")`. The negative assertion is that a group nested inside another group must not be refused or lose its parentheses. The pinning test is the `translates "(foo())"` row in `src/memory/query.test.ts`.
2. The refusal for `b)` keeps `{ error: 'unbalanced parentheses' }`. The negative assertion is that a shallow unbalanced query must not be reported as `nested too deeply`. The pinning test is `reports unbalanced parentheses` in `src/memory/query.test.ts`.
3. The refusal for `()` keeps `{ error: 'dangling operator' }`. The negative assertion is that an empty group must not start reporting the new name. The pinning test is `reports a dangling operator or an empty group` in `src/memory/query.test.ts`.

## Assumptions

1. Only `group` recurses. `src/memory/query.ts:35` "while (isOperator(peek(cursor), 'OR'))", `src/memory/query.ts:44` "while (isOperator(peek(cursor), 'AND') || startsOperand(peek(cursor)))", and `src/memory/query.ts:55` "while (isOperator(peek(cursor), 'NOT'))" are loops, and the only recursive call back into the grammar is `src/memory/query.ts:80` "const inner = parseOr(cursor);" inside `group`.
2. A `QueryProblem` thrown anywhere in the parse becomes a returned refusal. `src/memory/query.ts:28` "if (error instanceof QueryProblem) return { error: error.problem };" converts it, and any other error is rethrown at `src/memory/query.ts:29` "throw error;".
3. Each level of nesting enters `group` once. `src/memory/query.ts:74` "if (token.kind === 'open') return group(cursor);" is the only path from `parsePrimary` into `group`, so the depth counter in `src/memory/query.ts:79` "cursor.depth += 1;" counts open groups exactly.
4. Node's default stack holds the roughly 500 frames that a 100-group query uses. The frame count follows from Assumption 3, and the entry's Issue states that thousands of open parentheses overflow the stack, so a 100-group limit sits far below the overflow point.
5. The parser has no caller outside its own tests. `src/memory/query.test.ts:3` "import { parseMemoryQuery } from './query.js';" is the only import of the parser in `src/`, so no user can reach the new refusal yet.

## Existing functionality

1. The `QueryProblem` class in `src/memory/query.ts:9` "class QueryProblem extends Error" already carries a `MemoryQueryProblem` and is caught in `parseMemoryQuery`, so the new refusal needs only a `throw`.
2. The `Cursor` type in `src/memory/query.ts:5` "type Cursor = { tokens: MemoryToken[]; index: number; depth: number }" already tracks the open-group depth, so the limit reads the counter that `group` maintains.
3. The `MemoryQueryProblem` union in `src/memory/query-tokens.ts:1` "export type MemoryQueryProblem = 'unbalanced quote' | 'unbalanced parentheses' | 'dangling operator' | 'empty query';" is the one place a new problem name is declared.
4. The `refusals` describe block in `src/memory/query.test.ts:44` "describe('parseMemoryQuery refusals', () => {" already groups the refusal assertions, so the new cases go there.

## Implementation steps

1. In `src/memory/query-tokens.ts`, add `'nested too deeply'` to the `MemoryQueryProblem` union on line 1. Run `$janissary/scripts/run.mjs check-diff`.
2. In `src/memory/query.ts`, declare the named maximum group depth as a module-level constant of 100, and at the top of `group`, before `cursor.depth` is incremented, throw `QueryProblem` with `'nested too deeply'` when the current depth has already reached the constant. The rest of `group` stays as it is. Run `$janissary/scripts/run.mjs check-diff`.
3. In `src/memory/query.test.ts`, add the test cases described under Tests to the `parseMemoryQuery refusals` block. Run `$janissary/scripts/run.mjs check-diff`.
4. Update `product/specs/agent-memory.md` by adding one paragraph to its Search queries section, after the paragraph about dropped words. The paragraph states that a query whose parentheses nest more than 100 groups deep is refused with `nested too deeply`, and that the refusal is the only result such a query gets. Run `$janissary/scripts/run.mjs check-diff`.

The file list is `src/memory/query-tokens.ts`, `src/memory/query.ts`, `src/memory/query.test.ts`, and `product/specs/agent-memory.md`. Each step leaves the tree green, because the new name is only added to a union and the new check is reached only by the new test.

## User interface

None. The parser has no caller at HEAD, so the change adds no surface the user sees or operates.

## Tests

All new cases go in the `parseMemoryQuery refusals` block of `src/memory/query.test.ts`, mirroring its `it(...)` and `toEqual` style.

1. Requirement 1: a case named for the depth limit that expects `parseMemoryQuery('('.repeat(5000) + 'a')` to equal `{ error: 'nested too deeply' }`. Before the fix this case throws a `RangeError`, so it fails, which confirms the entry's claim.
2. Requirement 3: a case that expects `translate('((a OR b))')` to be `(("a" OR "b"))`, confirming modest nesting keeps its output.
3. Requirement 2 is covered by the type-check of step 1 and by the case in Tests 1, which compares against the literal name.
4. Requirement 4 has no separate test: the case in Tests 1 passes only if the check runs before the recursion grows, because the recursion would otherwise throw first.

The existing `translates` and `refusals` cases stay unchanged and must keep passing.

## Out of scope

- The quadratic trailing-close loop in `runTokens`, and the query length cap. Both have their own entry in the pull request backlog.
- Any change to how `(` characters are tokenized. The fix only refuses at the parser.
- Wiring the parser into a search path, or any change to `searchMemory` or the MCP tool.
- Documentation under `documentation/user-documentation/` or `documentation/developer-documentation/`. The refusal is internal until a search path uses the parser.
- Help pages. `help/` has no memory page for the query syntax, so no help changes.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then run `npx vitest run src/memory/query.test.ts --reporter verbose` and confirm that the case for the depth limit and the case for `((a OR b))` both pass. To confirm the case tests the limit, temporarily remove the depth check from `group`, rerun the same command, and confirm the depth case fails with a `RangeError`, then restore the check. A reader who sees the depth case pass with the check in place and fail with a `RangeError` without it has verified the change.
