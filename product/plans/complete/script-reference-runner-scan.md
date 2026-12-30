# fix(agent-lint): limit runner checks to the current logical line

**Complexity: 3/10** — ~30 added lines, 3 requirements, 6 test scenarios (p=4.64)

## Goal

The runner scanner repeatedly processes the entire preceding document for each runner occurrence. Checking 16,000 short commands took 1,792 ms here, up from 445 ms for 8,000. Limit the work to the relevant line and share the results across both uses in the rule.

## Requirements

1. Address “quadratic work” by processing only the current logical line before each runner, even in a document with thousands of independent commands.
2. Preserve the spec’s “continues onto the next” behavior across consecutive LF and CRLF continuations.
3. Address “each of which repeats that scan” by collecting names and first argument offsets in one runner traversal per rule check.

## Design decisions

- Walk back from the candidate to the nearest backtick or uncontinued newline before replacing continuations. This keeps the existing command grammar and original offsets.
- Collect both outputs when classifying a runner. A quoted argument needs its path offset even when it has no literal name.

## Preserved behavior

1. Keep names in order on a shared line. “yields every name on a line in text order” guards against losing a second command.
2. Keep separate spans independent. “reads a name when the runner is run after a code span after another command” guards against carrying an operand into the next span.
3. Check ordinary paths after operands in code. “reports a missing script path after a runner that is an operand” guards against suppressing those paths.
4. Skip path-shaped runner arguments in prose. “does not check the word after a runner that is an operand in plain text” guards against reporting them.

## Assumptions

1. The runner search advances in source order, as shown by `agent-lint/src/rules/missing-script-reference/runner-names.ts:43` and `text.indexOf(RUNNER, at + RUNNER.length)`.
2. The rule distinguishes code by offset in `agent-lint/src/rules/missing-script-reference/rule.ts:75` with `masked[offset] === ' '`.

## Existing functionality

1. Reuse `LINE_CONTINUATION` in `agent-lint/src/rules/missing-script-reference/command-position.ts:1` on the bounded slice.
2. Reuse `nameAt` in `agent-lint/src/rules/missing-script-reference/runner-names.ts:60` to retain literal name handling.

## Implementation steps

1. In `command-position.ts`, find the start of the logical line before `commandWordsBefore` replaces continuations. A previous uncontinued command must have no effect. Run `$janissary/scripts/run.mjs check-diff`.
2. In `runner-names.ts`, collect names and argument offsets together in `scanRunners` and retain `runnerNames` for direct callers. Use the combined result in `rule.ts` so a quoted argument stays exempt while a code operand's following path is checked. Run `$janissary/scripts/run.mjs check-diff`.
3. Add the scanner cases below and run `$janissary/scripts/run.mjs check-diff`.
4. Clarify the logical line and shared scan in `product/specs/agent-lint.md`. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

In `agent-lint/src/rules/missing-script-reference/runner-names.test.ts`, check every name and offset across 16,000 independent lines, a mixed LF and CRLF continuation after an operand, and both outputs of a scan with a literal name, a quoted argument, a code operand and a prose operand. Use synthetic input and exact results without timing assertions.

## Out of scope

Shell grammar changes, optimizing many commands on one logical line, and other review entries.

## Verification

### Read-only review

Read the evidence without running commands or changing files in the review checkout.

In `agent-lint/src/rules/missing-script-reference/command-position.ts`, `logicalLineStart` stops at a backtick or uncontinued newline. The adjacent `runner-names.test.ts` checks mixed LF and CRLF continuations and every offset across 16,000 independent lines. Each line has 27 characters and the name starts at offset 21, so the last offset is 431994. The mixed code and prose case checks both outputs of `scanRunners`. In `rule.ts` one call supplies both. The timing comparison requires execution.

### Testing in a trusted disposable checkout

Run checks only in a separate, trusted disposable checkout with dependencies prepared. Keep the review checkout read-only. Keep all scratch files and temporary edits in the disposable checkout and discard it after testing, including if interrupted.

Run `$janissary/scripts/run.mjs check-diff` and the agent-lint package's test, typecheck and lint scripts. Run `npm run lint:agents` and expect no findings. Compare the names and offsets for tracked instruction files against the original scan from the parent of `d78591a63`, using the same inputs for both versions. In Node, call the built `runnerNames` with `"node scripts/run.mjs build\n"` repeated 2,000, 4,000, 8,000 and 16,000 times. Expect one name per line and a final name offset of 431994 for the largest input. A fourfold increase in elapsed time on each doubling would indicate the original problem.
