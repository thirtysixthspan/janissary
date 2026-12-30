# Cover joined script endings in prose and code
**Complexity: 1/10** — 3 requirements, 3 test scenarios and 0 production files (p=3.07)

## Goal

Guard three cases where punctuation or markup immediately follows a missing script. Each finding should name only the script.

## Requirements

1. Report `Script not found: missing/x.sh` at the first character of plain text `missing/x.sh{`. The review asks for “a plain-text opening brace”.
2. Report the same message at the first character of `missing/x.sh}` in code. The review specifies “code ending in `missing/x.sh}`”.
3. Report the same message at the first character of `missing/x.sh</em>`. The review names “`missing/x.sh</em>`”.

## Design decisions

- Use one table row per ending with a separate CLI result. The review asks for a finding in each case, so each row checks the exit status, empty error stream and single diagnostic.
- Use inline code for the closing brace and prose for the closing tag. This isolates the code-only glob check and the HTML exception described in the spec.

## Preserved behavior

1. An opening brace in code must still suppress a finding. “does not report a path in code that runs into a brace or a glob character” guards against treating all braces as punctuation.
2. A closed placeholder must still suppress a finding. “does not report a path that runs into a placeholder, in code or in plain text” guards against accepting all angle pairs as markup.

## Assumptions

1. The fixture enables the rule at error severity under `agent-lint/src/rules/missing-script-reference/fixtures/agent-lint.config.json:3` with `"severity": "error"`.
2. The existing check distinguishes code from prose at `agent-lint/src/rules/missing-script-reference/joined-suffix.ts:7` with `isCode && GLOB_AFTER.test(rest)`.

## Existing functionality

1. Reuse `run` from `agent-lint/src/rules/missing-script-reference/rule.test.ts:21` to supply synthetic Markdown through the existing file reader.
2. Reuse `violation` from `agent-lint/src/rules/missing-script-reference/rule.test.ts:32` to check the complete diagnostic.

## Implementation steps

1. Add three rows to an `it.each` test beside the joined endings in `agent-lint/src/rules/missing-script-reference/rule.test.ts`. For example, a closing brace inside backticks produces one finding at column 2. Run `$janissary/scripts/run.mjs check-diff` and the focused suite.
2. Illustrate the three endings under Missing script references in `product/specs/agent-lint.md`. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

In `agent-lint/src/rules/missing-script-reference/rule.test.ts`, check the prose opening brace at column 1 (1), inline closing brace at column 2 (2), and closing tag at column 1 (3). Each input must exit 1 with one finding and no standard error.

## Out of scope

Changes to path matching and other review entries.

## Verification

### Read-only review

Read the evidence without running commands or changing files in the review checkout.

The three rows in `agent-lint/src/rules/missing-script-reference/rule.test.ts` cover a prose opening brace, an inline closing brace and a closing HTML tag. Each expects exit 1, empty standard error and only `Script not found: missing/x.sh` at columns 1, 2 and 1 respectively. Compare the adjacent glob and placeholder cases with `product/specs/agent-lint.md` and the code-only glob check in `joined-suffix.ts` beside the test.

### Testing in a trusted disposable checkout

Run checks only in a separate, trusted disposable checkout with dependencies prepared. Keep the review checkout read-only. Keep all scratch files and temporary edits in the disposable checkout and discard it after testing, including if interrupted.

Run `$janissary/scripts/run.mjs check-diff` and `npm --prefix agent-lint run test -- src/rules/missing-script-reference/rule.test.ts`. Compare the three inputs and expected columns with the spec and the adjacent code glob and placeholder tests. A missing finding, an extra finding or punctuation in the message fails the check.
