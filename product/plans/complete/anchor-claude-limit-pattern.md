# Anchor the Claude usage-limit detector to Claude's stop notice

**Complexity: 2/10** — ~2 added lines in 1 file, 7 requirements, 5 test scenarios (p=4.24)

## Goal

The delegated usage-limit continuation reads a Claude child's screen through `CLAUDE_LIMIT_PATTERN` and treats any non-native match as a stop: the run is paused as `waiting_for_usage_limit`, follow-ups are held, blocked and resumed events go to the caller, and when the composer is empty a resume prompt is typed into the child at the parsed time. The pattern matches the bare substring `limit` followed within 200 characters by `reset`, `resets`, or `try again`, so ordinary output such as a `rateLimiter.reset()` diff row or "The token bucket limit resets in 5 minutes." reads as a usage-limit stop. The fix anchors the pattern on Claude's notice phrase, so only a real stop notice pauses the run, matching how the Codex and OpenCode detectors already anchor on "hit your usage limit" and "usage limit reached".

## Requirements

1. A Claude notice whose wording says the limit was reached, such as "Claude usage limit reached. Your limit will reset at 1:20 PM.", is still observed as a limit with its parsed reset ("Change the pattern to require a word-bounded notice phrase such as `\blimit (?:reached|hit)\b`").
2. A Claude notice in the "You've hit your limit · resets 3pm" form is observed as a limit with its parsed reset ("or `\bhit your (?:usage )?limit\b`").
3. A screen whose last rows hold a `rateLimiter.reset()` diff row above an empty `❯ ` composer is observed as no limit ("text such as `rateLimiter.reset()` ... reads as a usage-limit stop").
4. "The token bucket limit resets in 5 minutes." above an empty `❯ ` composer is observed as no limit ("the limit resets in 5 minutes").
5. An "Approaching usage limit · resets at 9pm" warning line above an empty `❯ ` composer is observed as no limit ("reject a notice preceded by 'approaching', which is a warning shown while Claude keeps working").
6. A `RunContinuation` for a Claude run that observes such ordinary output leaves the run `running` with no continuation recorded and nothing scheduled ("plus a `RunContinuation` case showing such a screen leaves the run `running` with nothing scheduled").
7. The pattern keeps a bounded gap between the notice phrase and the reset clause so `security/detect-unsafe-regex` stays clean ("Keep the gap bounded").

## Design decisions

- Replace the leading `limit(?: reached| hit)?` with a word-bounded alternation of the two notice phrases, `limit reached`/`limit hit` and `hit your limit`/`hit your usage limit`, followed by the existing bounded lazy gap and reset clause. The capture groups stay in the same positions, so `observeClaudeLimit` and `parseResetClause` are untouched (Assumption 1, 2).
- Exclude the "Approaching usage limit" warning by construction: the anchored phrase requires "reached", "hit", or "hit your", which the warning never contains, so no extra lookbehind is needed. A test pins the exclusion.
- Keep the pattern in `src/harness/claude-continuation.ts`; it is Claude-only and the module already owns it.

## Preserved behavior

1. A Claude native wait is still reported with its parsed reset. Pinned by `observeClaudeLimit > reports a native wait with its parsed reset` in `src/harness/auto-resume.test.ts`; the regression is a native wait read as no limit or as a stop.
2. A stop with an unparseable reset is still a limit with no reset. Pinned by `observeClaudeLimit > keeps a limit whose reset it cannot trust`; the regression is "Try again later" dropping the block.
3. A duration reset still parses. Pinned by `observeClaudeLimit > reads a duration reset`.
4. A stopped Claude limit with a reset and an empty composer still schedules exactly one fallback. Pinned by `run continuation > schedules exactly one fallback for a stopped Claude limit with a reset and an empty composer` in `src/harness/delegation/delivery.test.ts`; the regression is a real stop never being resumed.
5. A scrolled-past notice is still ignored. Pinned by `observeClaudeLimit > ignores a notice the harness has scrolled past`.

## Assumptions

1. `src/harness/claude-continuation.ts:14` — `const CLAUDE_LIMIT_PATTERN = /limit(?: reached| hit)?[^]{0,200}?(?:try again|resets?|reset)\s*(at|in)?\s*([^.;]+)/i;` is the only definition and is used only by `observeClaudeLimit`.
2. `src/harness/claude-continuation.ts:36` — `parseResetClause(match[1] ?? 'at', match[2] ?? '')` reads capture groups 1 and 2.
3. `src/harness/delegation/continuation.ts:81` — `if (observation.kind === 'none') { this.armedNotice = undefined; this.clear(); return; }` keeps a running record running when nothing is observed.
4. `src/harness/auto-resume.ts:46` — the Codex detector anchors on `hit your usage limit`, and `src/harness/auto-resume.ts:55` the OpenCode one on `usage limit reached`.

## Existing functionality

1. `src/harness/auto-resume.ts:46` `LIMIT_PATTERN` and `:55` `OPENCODE_LIMIT_PATTERN` — anchored notice phrases with a bounded lazy gap; the new Claude pattern follows the same shape.
2. `src/harness/delegation/delivery.test.ts:494` `continuation()` helper — reused for the new `RunContinuation` case.

## Implementation steps

1. In `src/harness/claude-continuation.ts`, change `CLAUDE_LIMIT_PATTERN` to begin with a word-bounded alternation of `limit reached`, `limit hit`, and `hit your (usage) limit`, keeping the `[^]{0,200}?` gap, the reset alternation, and both capture groups unchanged; update the comment above it to say the pattern anchors on Claude's notice wording and why an approaching-limit warning does not match. Build: `$janissary/scripts/run.mjs check-diff`.
2. Add the tests below. Build: `$janissary/scripts/run.mjs check-diff`.
3. Add a sentence to the Claude paragraph of "Delegated usage-limit continuation" in `product/specs/harness.md` saying a stop is recognized only from Claude's limit notice wording, so ordinary output that mentions a limit and a reset, or an approaching-limit warning, never pauses the run.

## Tests

- `src/harness/auto-resume.test.ts` (`observeClaudeLimit`): "You've hit your limit · resets 3pm." above `❯ ` is a non-native limit with reset at 15:00 (requirement 2); a `+    rateLimiter.reset();` diff row above `❯ ` is none (requirement 3); "The token bucket limit resets in 5 minutes." above `❯ ` is none (requirement 4); "Approaching usage limit · resets at 9pm" above `❯ ` is none (requirement 5). Requirement 1 is covered by the existing cases.
- `src/harness/delegation/delivery.test.ts` (`run continuation`): observing the token-bucket screen leaves the record `running`, `continuation` undefined, and `scheduled` empty (requirement 6).
- Requirement 7 is verified by lint in `check-diff`.

## Out of scope

- Prose that literally says "limit reached" or "hit your limit" followed by a reset clause still reads as a notice; Claude's own native resume covers any notice variant the anchor misses.
- The Codex and OpenCode detectors.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Manually: delegate a Claude child a task that edits rate-limiter code so its screen shows a line such as "the limit resets in 5 minutes" above an empty composer; `harness` `list` must keep reporting the run `running`, and the caller must receive no blocked event. A failure shows `waiting_for_usage_limit` and a blocked event, or `resume the task you were working on.` typed into the child.
