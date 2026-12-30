# Trim trailing periods from runner names in linear time

**Complexity: 2/10** — 6 added lines in one scanner, 2 requirements and 2 test scenarios (p=3.48)

## Goal

Keep one long runner name from stalling the lint process. With 32,000 internal periods, the old scanner took about 397 ms on this checkout, nearly four times the cost of 16,000.

## Requirements

1. Preserve every period in a long internal run without retrying the match at each period. The review reports that the “trailing-period regex can consume quadratic CPU on one literal name.”
2. Remove the entire trailing run in one pass. The spec says “Periods at the end of a name are left out.”

## Design decisions

- Walk backward from the end of the literal name until the first non-period. The review identifies repeated searches through internal periods as the cause of the slowdown.
- Check the character after the full match first, as required by the existing placeholder cases.

## Preserved behavior

1. Keep the extension and offsets of a path-shaped name. “yields the name, the runner directory, and both offsets for each runner form” catches a cut at the first period.
2. Reject a placeholder or variable after a period. “yields nothing for a name whose period runs into a placeholder or variable” catches premature trimming.
3. Report the missing name at its original position without sentence punctuation. “leaves a sentence-ending period out of a runner name” in `rule.test.ts` catches a change to the diagnostic.

## Assumptions

1. `agent-lint/src/rules/missing-script-reference/runner-names.ts:22` requires a leading letter or digit in `NAME`, so a matched name always contains a non-period.
2. `agent-lint/src/rules/missing-script-reference/rule.ts:76` calls `runnerNames(text)` before filtering for code, so the same cost applies in prose.

## Existing functionality

1. Reuse the literal check in `agent-lint/src/rules/missing-script-reference/runner-names.ts:67` in `nameAt` before trimming.

## Implementation steps

1. Replace the suffix regex in `nameAt` with a backward walk and a slice. Run `$janissary/scripts/run.mjs check-diff`.
2. Add a long-name regression to `runner-names.test.ts` and run `$janissary/scripts/run.mjs check-diff`.
3. Clarify the period boundary in `product/specs/agent-lint.md` and run `$janissary/scripts/run.mjs check-diff`.

## Tests

In `agent-lint/src/rules/missing-script-reference/runner-names.test.ts`, check that a name with 100,000 internal periods retains the entire run (1) and that the same name followed by 100,000 more periods loses only the suffix (2). Assert the full scanner result without a timing threshold.

## Out of scope

Command position scanning, repeated document scans and other review entries.

## Verification

### Read-only review

Read the evidence without running commands or changing files in the review checkout.

In `agent-lint/src/rules/missing-script-reference/runner-names.ts`, `nameAt` walks back from the end of the match and stops at the first non-period. The long-period test in `runner-names.test.ts` beside it compares the entire name, directory and offsets with and without 100,000 trailing periods. Both results keep all 100,000 internal periods. The test has no timing threshold.

### Testing in a trusted disposable checkout

Run checks only in a separate, trusted disposable checkout with dependencies prepared. Keep the review checkout read-only. Keep all scratch files and temporary edits in the disposable checkout and discard it after testing, including if interrupted.

Run `$janissary/scripts/run.mjs check-diff`, then run the agent-lint package's test, typecheck and lint scripts and `npm run lint:agents`. In a Node module session import `runnerNames` from `./agent-lint/dist/rules/missing-script-reference/runner-names.js`. Time `runnerNames('scripts/run.mjs a' + '.'.repeat(n) + 'b...')` with `performance.now()` for 8,000, 16,000 and 32,000 periods. Expect the full name through the final letter and no repeated fourfold growth when doubling the run.
