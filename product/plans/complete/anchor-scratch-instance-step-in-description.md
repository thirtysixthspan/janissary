# Anchor the scratch-instance verification step in the pull request description

**Complexity: 1/10** — no production code, no files edited, 5 requirements, 3 scenarios (p=3.35)

## Goal

Step 15 of the description's How to verify walks through dialog clicks and `memory` commands with expected outputs, and none of its Do or Expect lines names the code path or test assertion that proves it. A reader cannot check a claim such as the one-hit search result or the SQL browser tab title against the code. The goal is to follow each Do and Expect line with the test case and code path that prove it, and to correct any expectation the code does not support.

## Requirements

1. Each Expect line of step 15 is followed by the test case that asserts it, named by its title and file, or by the code path that implements it.
2. Every cited test is opened first, and only assertions that check the stated text are cited.
3. An expectation that no test asserts says so, and names the code path that produces it.
4. Every other paragraph of the description, and the title, stay exactly as the author wrote them.
5. The added text states no commit counts, file counts, line counts, or commit SHAs.

## Design decisions

1. The description is a live artifact, so it is edited with `gh pr edit --body-file` after the plan and backlog change are pushed, never before.
2. Only step 15 changes. The anchors sit inline in parentheses after each expectation, the style the description's other steps use, rather than in a new table.
3. The tab title claim is anchored at both units it crosses: the `memory open` dispatch in `src/commands/memory.ts` and the title derived in `src/plugins/sql/open-tab.ts`.
4. The one-hit snippet claim is anchored to `searchRecords` and states plainly that no test asserts the literal snippet, because the existing tests pin the hit shape and the 32-token cut only. The claim itself was run against a fresh store and holds.

## Preserved behavior

1. The description's other eleven steps and its Behavior examples keep their text. None of them may change. The correction made to the depth-limit bullet by the previous commit stays.

## Assumptions

1. The Memory checkbox follows MCP server and is checked by default: `web/src/harness/HarnessLaunchDialog.tsx:101`, the `label` holding `Memory (--no-memory to disable)` after the MCP label.
2. Unchecking MCP clears Memory: `web/src/harness/harness-launch-selection.ts:42`, `if (!next.mcp) next.memory = false;`.
3. The empty list answer is `No memory stores.`: `src/memory/list.ts:6`, `const EMPTY_LIST`.
4. A list line is the local datetime, two spaces, and the id: `src/memory/list.ts:33`, `` `${entry.when}  ${entry.id}` ``.
5. The tab is titled from the file name without its extension: `src/plugins/sql/open-tab.ts:33`, `.replace(/\.sqlite$/i, '')`.
6. The usage text has seven lines: `src/memory/command.ts:12`, `MEMORY_USAGE`.

## Existing functionality

1. The Memory checkbox cases: `web/src/harness/HarnessLaunchDialog.test.tsx:312`, `:321`, and `:385`.
2. The list cases: `src/memory/list.test.ts:19` and `:44`, and `src/commands/memory.test.ts:117` and `:126`.
3. The record case: `src/memory/actions.test.ts:113`, "records a title, content, and references and reads them back".
4. The search hit shape cases: `src/memory/search.test.ts:64` and `src/memory/records.test.ts:210`.
5. The open cases: `src/commands/memory.test.ts:184` and `src/plugins/sql/activate.test.ts:369`.
6. The usage cases: `src/commands/memory.test.ts:100` and `src/memory/command.test.ts:150`.

## Implementation steps

No code changes. Open each test and code path above, confirm it checks the stated text, run the record and search commands against a fresh store to confirm the answers, then write the revised body of the description with the anchors added to step 15. Apply it with `gh pr edit 2291 --body-file` after the push. The build command for the commit is `$janissary/scripts/run.mjs check-diff`.

## User interface

None. No user-visible surface changes.

## Tests

This plan changes no application behavior and introduces no code, so it adds no tests. The tests it cites already exist.

## Out of scope

- Any change to code or tests, including a new test for the literal one-hit snippet.
- The title and every other paragraph of the description.
- The other backlog entry, which derives the usage text from one table.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then run `gh pr view 2291 --json body` and read step 15. Every Expect line should be followed by a parenthesized test case title with its file, or a code path, and the snippet expectation should say no test asserts it. Open `src/commands/memory.test.ts` and confirm the cases named for `memory bogus`, `memory open`, and the list lines exist. A bare expectation or a cited case that does not exist shows the correction was not made.
