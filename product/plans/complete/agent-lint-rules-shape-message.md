# docs(agent-lint): correct the plan's quoted rules-shape config message

**Complexity: 1/10** — documentation only, 0 production lines or files, 5 requirements, 3 scenarios (p=3.35); the handoff waived any complexity-7 stop, and the computed rating is below it in any case.

## Goal

Requirement 9 of `product/plans/complete/agent-lint.md` quotes the rules-shape config error as `rules must be an object mapping rule ids to "error", "warn" or "off"`, while the loader emits the shorter `rules must be an object mapping rule ids to severities` and its tests pin that shorter wording. A maintainer trusting the plan's exact-message quote could change the loader wording or write a failing expectation for a message that was never emitted. Correct the plan's quoted message to match the implemented loader, changing no runtime behavior.

## Requirements

1. Requirement 9's parenthetical for the rules-shape error in `product/plans/complete/agent-lint.md` quotes exactly `rules must be an object mapping rule ids to severities`, the message the loader emits.
2. `agent-lint/src/config.ts` and `agent-lint/src/config.test.ts` are unchanged; they already agree with each other and pin the shorter wording.
3. Every occurrence of the rules-shape message across `product/plans/complete/agent-lint.md`, `agent-lint/src/config.ts`, and `agent-lint/src/config.test.ts` is identical after the correction.
4. `product/specs/agent-lint.md` is unchanged: its Configuration section states that a configuration must give a `rules` object without quoting the message, so no wrong wording exists there to correct and no behavior changes.
5. The resolved entry is removed whole from `product/backlog/pull-request.md`, leaving the file restored to its comment-and-heading skeleton since no entries remain.

## Design decisions

- Correct the plan's quote to the loader's wording rather than lengthening the loader message, because the loader and its two pinned tests already agree on the shorter wording and the resolved entry's proposal keeps code and tests untouched.
- Change only requirement 9's parenthetical in the completed plan, because that is the sole occurrence of the longer wording outside the backlog entry itself.
- Leave `product/specs/agent-lint.md` untouched, because it describes the configuration behavior without quoting this message and the fix changes no behavior.

## Preserved behavior

1. A missing `rules` value is a config error with the shorter message. Pinned by "reports rules missing" in `agent-lint/src/config.test.ts`.
2. A `rules` value that is an array is a config error with the shorter message. Pinned by "reports rules as an array" in `agent-lint/src/config.test.ts`.
3. An invalid severity is still reported separately with its own message naming the rule and the severity as JSON. Pinned by the severity cases in `agent-lint/src/config.test.ts`.

## Assumptions

1. `agent-lint/src/config.ts:65` "`throw new ConfigError('rules must be an object mapping rule ids to severities')`" is the exact emitted message for a missing or non-object `rules` value.
2. `agent-lint/src/config.test.ts:109` and `agent-lint/src/config.test.ts:116` pin that same wording for the missing-rules and rules-as-an-array cases.
3. `product/plans/complete/agent-lint.md:21` is the only place outside the backlog entry that quotes the longer wording.

## Existing functionality

1. `agent-lint/src/config.ts:62` "`function validateRules`" raises the rules-shape error; reused unchanged as the source of the exact wording.
2. `agent-lint/src/config.test.ts:106` "`it('reports rules missing'`" and `agent-lint/src/config.test.ts:113` "`it('reports rules as an array'`" pin the wording; reused unchanged as verification.

## Implementation steps

1. Change requirement 9's parenthetical in `product/plans/complete/agent-lint.md` to the exact loader message. Build command: `$janissary/scripts/run.mjs check-diff`, plus `npm --silent run check:diff -- --quiet`.
2. Search `product/plans/complete/agent-lint.md`, `agent-lint/src/config.ts`, and `agent-lint/src/config.test.ts` for the rules-shape message and confirm every occurrence is identical, with `agent-lint/src/config.ts` and `agent-lint/src/config.test.ts` unchanged. Build command: `$janissary/scripts/run.mjs check-diff`, plus `npm --silent run check:diff -- --quiet`.
3. Remove the resolved entry whole from `product/backlog/pull-request.md`, restoring the exact master skeleton since it was the sole entry. Build command: `$janissary/scripts/run.mjs check-diff`, plus `npm --silent run check:diff -- --quiet`.

## Tests

Documentation-only change: no automated tests are added, because no production code changes and the existing missing-rules and rules-as-an-array cases in `agent-lint/src/config.test.ts` already pin the corrected wording. Verify by searching the three files named in requirement 3 and confirming every occurrence matches, then running the diff-scoped checks.

## Out of scope

- Any change to `agent-lint/src/config.ts` or `agent-lint/src/config.test.ts`, including lengthening the emitted message to match the plan's former quote.
- Any change to `product/specs/agent-lint.md`, which does not quote the message, and any change under `documentation/user-documentation/` or `documentation/developer-documentation/` or in `help/`: no command, flag, or key binding changes.
- The pull request title or description, which the resolved entry does not ask to correct.
- The other findings recorded in the pull request backlog beyond this entry.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes after each step, and `npm --silent run check:diff -- --quiet` passes before publication. Never run `npm run check`.
2. Search for `rules must be an object mapping rule ids to` in `product/plans/complete/agent-lint.md`, `agent-lint/src/config.ts`, and `agent-lint/src/config.test.ts`: every occurrence reads `rules must be an object mapping rule ids to severities`, and the longer quoted form appears in none of them.
3. `git diff` shows `agent-lint/src/config.ts` and `agent-lint/src/config.test.ts` untouched and the only plan wording change is requirement 9's parenthetical.
