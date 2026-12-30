# fix(agent-lint): bound the module import search for quoted paths
**Complexity: 2/10** — ~25 added lines, one production file and three requirements (p=4.10)

## Goal

Keep large fenced examples responsive when each line contains a quoted import or a quoted command. The review found that each path triggers a search through the preceding document.

## Requirements

1. Address “Independent lines of quoted side-effect imports therefore incur quadratic work” by limiting the search for each import to its own statement.
2. Address “The same search repeats for ordinary quoted commands” by checking independent command lines without revisiting earlier lines.
3. Preserve the rule for “a static import or a re-export that starts a line or a code span or follows a `;`” across line breaks. Test a multiline re-export beside an incomplete statement.

## Design decisions

- Use the preceding newline and backtick to limit Node evaluation to the current line or span. Search for the backtick only within that line.
- Trim whitespace backwards from the opening quote. Check calls by their fixed suffix. For a statement ending in `from`, stop at the first character that cannot appear between the keyword and `from`. Keep that character for the boundary check so a quote or comment cannot create a false start.
- Use large synthetic inputs under the normal test timeout. Check the exact CLI result without a separate timing threshold.

## Preserved behavior

1. “does not report the path of a module import in a fence” guards against reporting multiline imports and direct calls.
2. “reports a quoted path in code that is not the path of an import” guards against silently dropping commands.
3. “reports a missing require assigned inside a double-quoted Node evaluation” guards against suppressing evaluated assignments.
4. “ignores an import-shaped option value after the Node evaluation argument” guards against checking unrelated option values.

## Assumptions

1. `agent-lint/src/rules/missing-script-reference/rule.ts:56` calls `isCheckedCodePath` for literal code paths.
2. `agent-lint/src/rules/missing-script-reference/module-import.ts:31` applies `IMPORT_STATEMENT.test(code)` to the whole prefix.
3. `agent-lint/src/rules/missing-script-reference/fixtures/main.md:76` starts a multiline declaration with `import {`.

## Existing functionality

1. Reuse `evaluationEnd` in `agent-lint/src/rules/missing-script-reference/module-import.ts:5` for Node flags.
2. Use the `readFile` callback in `agent-lint/src/rules/missing-script-reference/rule.test.ts:21` to supply fenced input.

## Implementation steps

1. In `module-import.ts`, bound the line lookup in `isCheckedCodePath` and add helpers for the trimmed endpoint and the import suffix. Run `$janissary/scripts/run.mjs check-diff`.
2. Add the independent lines and multiline boundary cases to `rule.test.ts`. Run `$janissary/scripts/run.mjs check-diff`.
3. Record the performance guarantee in `product/specs/agent-lint.md`. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

In `agent-lint/src/rules/missing-script-reference/rule.test.ts`, check 30,000 missing side-effect imports for empty output (1). Follow 30,000 existing quoted commands with one missing command and expect its exact location (2). Check a multiline re-export and an incomplete statement in the same fence and expect only the incomplete statement's path (3).

## Out of scope

Multiple quoted words on one line, runner parsing and other backlog entries.

## Verification

### Read-only review

Read the import boundaries in `module-import.ts` and the expected results in `rule.test.ts`. Check that the search cannot pass a preceding quoted path and that the tests still cover Node evaluation.

### Testing in a trusted disposable checkout

Run `$janissary/scripts/run.mjs check-diff`, the agent-lint package's test, lint and typecheck scripts, and `npm run lint:agents` only in a trusted disposable checkout. After the build, repeat the following check with 2,000 and 8,000 lines. Expect zero checked imports and one checked path per command. A wrong count or a roughly sixteenfold increase in time indicates a regression.

`node --input-type=module -e 'import {isCheckedCodePath} from "./agent-lint/dist/rules/missing-script-reference/module-import.js"; const count = 2000; for (const word of ["import", "node"]) { const line = word + " \"./missing/x.mjs\"\n"; const text = line.repeat(count); let checked = 0; console.time(word); for (let i = 0; i < count; i++) { if (isCheckedCodePath(text, i * line.length + word.length + 2, "\"")) checked++; } console.timeEnd(word); console.log(checked); }'`
