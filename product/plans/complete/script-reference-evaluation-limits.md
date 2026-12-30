# test(agent-lint): cover imports that no Node evaluation on their line runs

**Complexity: 1/10** — no production lines or files, 3 requirements, 3 test scenarios (p=3.07)

## Goal

Pin the two edges of the Node evaluation exception in `missing-script-reference`. An import stays skipped when the evaluation flag is on an earlier line, and when the flag belongs to a command that isn't Node. The rule gets both right today, but no test would notice if it stopped. A correct JavaScript sample after a `node -e` line would then fail the lint with a false `Script not found`.

## Requirements

1. An import on the line after a complete `node -e` command in the same fence reports nothing. Spec text: "An import on the same line and in the same code span or fence as `node` with `-e`, `-p`, `--eval`, or `--print` is still checked".
2. An import on a later line of the code passed to `node -e` reports nothing, even though the quote is still open. Spec text: "An import in code passed to `node -e` on a later line than the flag is not checked."
3. An import passed to `--eval` of a command other than Node, with no `node` on the line, reports nothing. Entry text: "none has a flag without Node, such as `deno --eval "import('./missing/x.mjs')"`".

## Design decisions

- Add three rows to the table that expects exit 0 and empty streams. It already holds the matching case for a separate code span.
- Keep the complete command and the open quote as separate rows. A rewrite that follows an open quote onto the next line breaks only the second one.
- Use a missing path in every row, so a row fails with a finding as soon as the rule checks its import.
- Change no production code. The rule already does what the spec says.
- State the third case in the spec, which so far only implies it.

## Preserved behavior

1. An import evaluated by Node on the same line is still reported. It must never become silent. Pinned by "reports the path of an import passed to node on the command line" in `agent-lint/src/rules/missing-script-reference/rule.test.ts`.
2. A long run of independent imports is still scanned in linear time. The line lookup must never go away. Pinned by "skips 30,000 independent side-effect imports in a fence" in the same file.

## Assumptions

1. The scan starts at the import's own line: `agent-lint/src/rules/missing-script-reference/module-import.ts:55`, `text.lastIndexOf('\n', beforeQuote) + 1`.
2. A flag counts only after a `node` word: `agent-lint/src/rules/missing-script-reference/module-import.ts:12`, `else if (sawNode)`.

## Existing functionality

1. The table to extend: `agent-lint/src/rules/missing-script-reference/rule.test.ts:882`, `'exits 0 with the rule enabled for %s'`.
2. The helper that lints synthetic Markdown: `agent-lint/src/rules/missing-script-reference/rule.test.ts:21`, `function run`.

## Implementation steps

1. **Add the cases.** Put the three rows after "a sample import in a separate span". Run `$janissary/scripts/run.mjs check-diff`. The root checks exclude agent-lint, so also run the package's own `test`, `typecheck` and `lint` scripts.
2. **State the third case in the spec.** Add one sentence to the module import paragraph of `product/specs/agent-lint.md`. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

In `agent-lint/src/rules/missing-script-reference/rule.test.ts`, each row expects exit 0 with nothing on either stream:

- A fence with `node -e "0"` on one line and `import './missing/x.mjs'` on the next (1).
- A fence with `node -e "` on one line and `import('./missing/x.mjs')"` on the next (2).
- A code span with `deno --eval "import('./missing/x.mjs')"` (3).

## Out of scope

- A line that runs Node first and then evaluates code with another command, such as `node build.mjs && deno --eval "import('./missing/x.mjs')"`. The rule reports that import today, because it doesn't split a line into commands.
- The other entry in the pull request backlog.

## Verification

### Read-only review

Read the evidence without running commands or changing files in the review checkout.

In `agent-lint/src/rules/missing-script-reference/module-import.ts`, `isCheckedCodePath` cuts the text at the last newline before the import, and `evaluationEnd` ignores a flag until it has seen `node`. The three rows in `rule.test.ts` beside it use a missing path and expect exit 0 with empty streams.

### Testing in a trusted disposable checkout

Run checks only in a separate, trusted disposable checkout with dependencies prepared. Keep all scratch files and temporary edits there and discard it after testing, including if interrupted.

- Run `$janissary/scripts/run.mjs check-diff`, then the agent-lint package's `test`, `typecheck` and `lint` scripts, and `npm run lint:agents` from the repository root. All pass.
- Start `linePrefix` in `isCheckedCodePath` one line earlier and run the rule's tests. Only the first two rows fail, each with an extra `Script not found: ./missing/x.mjs`. Restore the line afterwards.
- Start `sawNode` in `evaluationEnd` as `true` and run them again. Only the `deno` row fails. Restore it afterwards. A run where every test passes means the rows don't reach the code they guard.
