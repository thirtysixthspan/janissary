# fix(agent-lint): scan Node evaluation flags once per quoted path
**Complexity: 2/10** — 15 added lines, one production file and three requirements (p=3.88)

## Goal

Keep a single long Markdown line from delaying the lint run when it mentions Node many times before a quoted script path.

## Requirements

1. Address “The module-import exception can consume quadratic CPU on a single line of Markdown.” For one quoted path, the work to recognize Node evaluation must grow at most linearly with the length of the preceding text on that line.
2. Cover “many node words, no such flag and one quoted script path” with a regression test that expects a clean run for a module import.
3. Check that a flag after many Node words still produces the missing script diagnostic, as required by “An import on the same line as `node` with `-e`, `-p`, `--eval`, or `--print` is still checked”.

## Design decisions

- Scan forward through Node words and flags in `module-import.ts`. Track whether a Node word has appeared and keep the end of the last eligible flag. This preserves the previous greedy match's choice for assignments.
- Keep the whitespace after a flag available to start another flag. Respect the original line boundaries and word boundaries.
- Use synthetic Markdown through the rule's existing CLI harness. The long negative case should exceed the normal test timeout with the old matcher. Avoid a separate timing assertion.

## Preserved behavior

1. A quoted module import in a fence stays silent. “does not report the path of a module import in a fence” guards against an erroneous lookup.
2. An evaluated import still reports its missing path. “reports the path of an import passed to node on the command line” guards against skipping it.
3. An assignment inside a Node argument still reports its missing path. “reports a missing require assigned inside a double-quoted Node evaluation” guards against dropping it.
4. An import-shaped option after the evaluation argument stays silent. “ignores an import-shaped option value after the Node evaluation argument” guards against a false report.

## Assumptions

1. `agent-lint/src/rules/missing-script-reference/rule.ts:56` calls `isCheckedCodePath` for code paths.
2. `agent-lint/src/rules/missing-script-reference/module-import.ts:12` uses `before.lastIndexOf('\n')` to limit the search to the current line.

## Existing functionality

1. Reuse the assignment comparison in `agent-lint/src/rules/missing-script-reference/module-import.ts:26` with `afterFlag === prefix.slice(0, -1)`.
2. Supply synthetic Markdown to the `readFile` callback in `agent-lint/src/rules/missing-script-reference/rule.test.ts:21`.

## Implementation steps

1. Replace the repeated suffix search in `module-import.ts` with a forward scan in `evaluationEnd`. Use the resulting offset in `isCheckedCodePath`. Run `$janissary/scripts/run.mjs check-diff`.
2. Add the long-line cases to `rule.test.ts`, including an assigned import after adjacent flags. Run `$janissary/scripts/run.mjs check-diff`.
3. Record the performance guarantee under Missing script references in `product/specs/agent-lint.md`. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

In `agent-lint/src/rules/missing-script-reference/rule.test.ts`, check a single line with 100,000 Node words followed by a quoted module import without a flag (1, 2). Expect exit 0 and empty streams. Check a long line ending in adjacent evaluation flags and an assigned import (3). Expect one diagnostic at the path.

## Out of scope

Runner scanning, flag spelling changes, and other review entries.

## Verification

### Read-only review

Read the evidence without running commands or changing files in the review checkout.

In `agent-lint/src/rules/missing-script-reference/module-import.ts`, `evaluationEnd` scans the line once and tracks whether it saw `node` before a flag. The two 100,000-word cases in `rule.test.ts` beside it expect empty streams and exit 0 without a flag, then one finding at column 500032 for the assigned import after `-p --eval`. These assertions establish the results. Timing requires a run.

### Testing in a trusted disposable checkout

Run checks only in a separate, trusted disposable checkout with dependencies prepared. Keep the review checkout read-only. Keep all scratch files and temporary edits in the disposable checkout and discard it after testing, including if interrupted.

Run `$janissary/scripts/run.mjs check-diff`, then `npm --prefix agent-lint run test` and `npm run lint:agents`. After the build, run `node --input-type=module -e "import {isCheckedCodePath} from './agent-lint/dist/rules/missing-script-reference/module-import.js'; const line = 'node '.repeat(100000) + 'require(\"'; console.log(isCheckedCodePath(line, line.length, '\"'))"`. Expect false for the import. A true result or a prolonged stall indicates a regression.
