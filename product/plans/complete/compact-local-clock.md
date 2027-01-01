# Share local clock formatting between schedules and notifications
**Complexity: 4/10** — ~16 added lines, 3 files, 13 test scenarios (p=5.05)

## Goal

Give schedule reminders and notification headers one set of rules for showing local time. A change to the names accepted by the schedule parser should leave displayed dates intact.

## Requirements

1. Pin the “dated next-run” display in the schedule view. A run at five minutes past midnight on September 3 appears as `Sep 3 12:05am`.

## Design decisions

- Put the compact clock and dated clock in the existing date utility. A clock takes numeric hours and minutes so schedule descriptions can format a time without choosing a date.
- Keep the calendar-day comparison in notifications. Reuse the existing English month abbreviations for dated output and keep the parser's lowercase vocabulary for schedule descriptions.

## Preserved behavior

1. Noon reads `12:00pm` and midnight reads `12:15am` at quarter past. The `formatTimestamp` tests in `src/notifications/format.test.ts` guard against swapped periods, leading hour zeroes and missing minute padding.
2. A notification from today shows just the time. The test “renders the bare time for a detection on today's calendar day” guards against adding a date.
3. A late report from yesterday shows its date. The test “dates a detection from late the previous night” guards against treating the previous 24 hours as today.
4. The description for a numeric date keeps its lowercase month and clock. The test “uses the explicit time with a numeric date” in `src/schedule/helpers.test.ts` guards against changing `on aug 12 at 2:30pm`.

## Assumptions

1. `src/schedule/display.ts:21` uses `new Date(ts)` for the local run date.
2. `src/notifications/format.ts:24` compares `getFullYear()` and the local month and day.

## Existing functionality

1. `src/notifications/format.ts:16` supplies `SHORT_MONTHS` for dated notifications.
2. `src/schedule/display.ts:14` accepts `TimeOfDay` for schedule descriptions.

## Implementation steps

1. Add `formatCompactClock` and `formatCompactDateTime` in `src/datetime.ts`. Move the month list and clock rules there. Delegate from `formatTimestamp` and the dated branch of `provenanceTimestamp` in `src/notifications/format.ts`. Run `$janissary/scripts/run.mjs check-diff`.
2. Delegate `fmtTime` and `fmtNextRun` in `src/schedule/display.ts` to the shared functions and remove the parser import. Run `$janissary/scripts/run.mjs check-diff`.
3. Add the next-run test and clarify local time in `product/specs/scheduling.md` and `product/specs/notifications.md`. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/schedule/views.test.ts` checks the September 3 midnight example in an active row for requirement 1.
- `src/notifications/format.test.ts` covers afternoon, morning, midnight, noon, the last minute before midnight, same-day, earlier dates and the previous night.
- `src/schedule/helpers.test.ts` and `src/schedule/index.test.ts` cover one-shot and recurring descriptions. Keep the paused row check in `src/schedule/views.test.ts`.

## Out of scope

Schedule parsing, recurrence, recording timestamps and ISO timestamps.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then run `node --import tsx --input-type=module -e "import { fmtNextRun } from './src/schedule/display.ts'; import { provenanceTimestamp } from './src/notifications/format.ts'; const date = new Date(2026, 8, 3, 0, 5); console.log(fmtNextRun(date.getTime()), provenanceTimestamp(date, new Date(2026, 8, 4)))"`. Both values must read `Sep 3 12:05am`. A different date, period or minute width indicates a regression.
