# Stop the Claude reset clause at its own row so real notices parse

**Complexity: 2/10** — ~4 added lines in 1 file, 4 requirements, 4 test scenarios (p=3.95)

## Goal

A delegated Claude child that stops on a real usage limit is eligible for one Janissary fallback resume, but only when the notice's reset clause parses. `observeClaudeLimit` joins the trailing rows with spaces and captures the clause up to the next full stop or semicolon anywhere in that window, so a notice that ends without a period, such as "You've hit your limit · resets 3pm" above the `❯ ` composer, yields the clause `3pm ❯`, which the time parser refuses. The run then sits in `waiting_for_usage_limit` with delivery blocked until the limit clears on its own or the deadline settles it. The fix bounds the captured clause to the notice's own row and drops a trailing time-zone suffix, so real notices parse and the promised fallback is scheduled.

## Requirements

1. "You've hit your limit · resets 3pm" with no trailing period above an empty `❯ ` composer is observed as a non-native limit with an `at` reset of 15:00 ("a notice such as "You've hit your limit · resets 3pm" above the `❯ ` composer yields the clause `3pm ❯`, which the time parser refuses").
2. The same notice with a trailing `(America/New_York)` time-zone suffix is observed with the same 15:00 `at` reset ("exclude `(` from the clause character class so a trailing time-zone suffix such as `(America/New_York)` is dropped").
3. "5-hour limit reached ∙ resets 2am" followed by a status row that does not end in a period is observed as a limit with an `at` reset of 02:00 ("followed by a non-period status row, each expecting a parsed `at` reset").
4. A `RunContinuation` for a Claude run that observes the period-less "hit your limit" screen with an empty composer schedules exactly one fallback ("a `run continuation` case ... showing one of these screens schedules exactly one fallback").

## Design decisions

- Join the trailing rows with `;` instead of a space in `observeClaudeLimit`. `;` is already a clause terminator in `CLAUDE_LIMIT_PATTERN`, so the bounded `[^]{0,200}?` gap still spans rows while the captured clause ends at the notice's row (Assumption 1, 2).
- Add `(` to the clause's excluded characters in `CLAUDE_LIMIT_PATTERN`, so a parenthesised time-zone suffix is dropped before `parseResetClause` reads the clause; the parser already trims trailing whitespace (Assumption 3).
- Leave `CLAUDE_NATIVE_WAIT` and the window size unchanged; the native-wait phrases sit within one row and the `;` separator does not affect them.
- Leave `parseResetClause` in `src/harness/auto-resume.ts` unchanged; it is shared with the Codex and OpenCode detectors.

## Preserved behavior

1. A native wait is still reported with its parsed reset; the regression is a native wait read as a stop. Pinned by `observeClaudeLimit > reports a native wait with its parsed reset` in `src/harness/auto-resume.test.ts`.
2. A duration reset still parses; the regression is a multi-token duration cut short. Pinned by `observeClaudeLimit > reads a duration reset`.
3. A stop whose reset cannot be trusted stays a limit with no reset; the regression is the block dropped. Pinned by `observeClaudeLimit > keeps a limit whose reset it cannot trust`.
4. A notice scrolled out of the window is ignored. Pinned by `observeClaudeLimit > ignores a notice the harness has scrolled past`.
5. Ordinary output and the approaching-limit warning never read as a limit. Pinned by `observeClaudeLimit > ignores a diff row that resets a rate limiter`, `ignores prose that says a limit resets`, and `ignores the approaching-limit warning`.
6. A stopped limit with a reset and an empty composer schedules exactly one fallback. Pinned by `run continuation > schedules exactly one fallback for a stopped Claude limit with a reset and an empty composer` in `src/harness/delegation/delivery.test.ts`.

## Assumptions

1. `src/harness/claude-continuation.ts:35` — `.join(' ')` joins the trailing non-blank rows before whitespace is collapsed.
2. `src/harness/claude-continuation.ts:17` — `CLAUDE_LIMIT_PATTERN` ends in `(?:try again|resets?|reset)\s*(at|in)?\s*([^.;]+)`, so `.` and `;` end the clause.
3. `src/harness/auto-resume.ts:72` — `parseResetClause` splits the clause with `.trim().split(/\s+/)`, so a trailing space left by a dropped suffix is harmless.
4. `src/harness/delegation/continuation.ts:80` — `observeClaudeLimit(capture.text)` is the only production caller.

## Existing functionality

1. `src/harness/auto-resume.ts:71` — `parseResetClause` reads clock times such as `3pm` and `2am` into `{ kind: 'at', time }`; reused as is.
2. `src/harness/delegation/delivery.test.ts:494` — the `continuation(...)` helper in `run continuation` builds a `RunContinuation` with a pinned clock and a recorded schedule; reused for the new fallback case.

## Implementation steps

1. In `src/harness/claude-continuation.ts`, change `observeClaudeLimit` to join the trailing rows with `;`, and add `(` to the clause's excluded character class in `CLAUDE_LIMIT_PATTERN`. Update the surrounding comment to say the clause ends at its own row and before a parenthesised suffix. Build with `$janissary/scripts/run.mjs check-diff`.
2. Add the tests below. Build with `$janissary/scripts/run.mjs check-diff`.
3. Update the Claude paragraph of the usage-limit section in `product/specs/harness.md` to say a notice is read up to the end of its own row, so a reset with no trailing full stop or with a time-zone suffix still parses.

## Tests

- `src/harness/auto-resume.test.ts`, `observeClaudeLimit` block: "You've hit your limit · resets 3pm\n❯ " expects `{ kind: 'limit', native: false, reset: { kind: 'at', time: { hour: 15, minute: 0 } } }` (Requirement 1); the same with ` (America/New_York)` appended to the notice row expects the same (Requirement 2); "5-hour limit reached ∙ resets 2am\nesc to interrupt\n❯ " expects an `at` reset of 02:00 (Requirement 3).
- `src/harness/delegation/delivery.test.ts`, `run continuation` block: observing the period-less "hit your limit" screen twice schedules exactly one fallback and records a `scheduled` continuation (Requirement 4).

## Out of scope

- A reset clause that itself wraps onto the next row; it stays unparsed and the run stays blocked without a fallback, as the spec already allows.
- Unfamiliar date or time wordings the shared parser cannot read.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then confirm by reading the new `observeClaudeLimit` cases: before the change, the period-less notice yields a limit with no `reset` (the clause `3pm ❯` fails to parse); after it, each case yields the parsed `at` reset, and the delivery case records one scheduled fallback at the parsed time.
