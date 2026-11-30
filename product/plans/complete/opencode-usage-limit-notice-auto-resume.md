# Auto-resume opencode from its usage-limit notice that states a reset time

**Complexity: 5/10** — 11 requirements, 11 test scenarios, ~40 added lines in one module (p=5.38)

## Goal

The backlog asks to "support auto resume in opencode with the following example: OpenCode Go 5 hour usage limit reached / Resets 7:48 PM today. Switch to a free model with ctrl+x m to continue." Current opencode releases no longer paint the footer banner the app recognizes ("Usage limit reached. It will reset in 1 hour 59 minutes."). Instead they paint a usage-limit notice in the transcript that states its reset as a clock time or a date. Because that notice matches nothing, an opencode tab that hits its Go limit sits parked until the user notices. This change teaches the opencode detector to read that notice and schedule the resume the way it already does for codex's clock-time and dated resets.

## Requirements

1. An opencode screen whose trailing rows hold `<name> usage limit reached` followed by `Resets <reset>.` is recognized as a live usage limit ("support auto resume in opencode with the following example").
2. `Resets 7:48 PM today.` is read as a clock time today, 19:48 ("Resets 7:48 PM today").
3. `Resets Dec 1, 7:48 PM.` is read as that date at that clock time (opencode's form for a reset on another day).
4. `Resets Dec 1.` is read as that date at midnight (opencode's form for a reset at midnight).
5. Every notice title opencode prints carries the same recognition: `OpenCode Go <window> usage limit reached`, `<model> usage limit reached`, and `Usage limit reached`.
6. The notice is recognized with the Extra Usage link, its wrapped URL, the agent footer row, and the three-row composer below it, as in the user's screen.
7. The notice is not recognized once the resume prompt's message is painted below it, so a stale notice in the scrollback schedules nothing.
8. A reset that states neither a clock time nor a date the parsers accept schedules nothing.
9. The existing opencode footer banner (`It will reset in <duration>`) is still recognized in its existing eight-row window.
10. A dated reset whose month and day fall more than half a year before now is read as next year's date, so a late-December screen naming a January reset waits for January instead of resuming a minute later.
11. The opencode notice is never read as a codex banner, and a codex banner is never read as an opencode notice.

## Design decisions

- **A second opencode pattern, not a replacement.** The footer banner pattern stays for opencode releases that still print it, and the notice pattern is added beside it in opencode's `RESUME_TABLE` entry, which now holds a list of detectors. Each detector carries its own pattern, its own window, and its own clause reader.
- **The notice gets a 16-row window.** In the user's screen, the title row is the fifteenth non-blank row from the bottom: the notice's eight rows from its title down, the agent footer row, three composer input rows, the model row, the rule row, and the status row. A resume prompt adds at least two more non-blank rows (its message and its padding) beneath the notice, which pushes the title to the seventeenth row or higher, outside the window. Codex and the footer banner keep their eight-row window (see Assumption 3).
- **The notice's clause is read by its own small reader.** It drops a trailing `today`, then uses the same `parseMonthDay` and `parseTimeOfDay` the codex arm uses. A date with no time means midnight, which is opencode's `formatReset` form for a midnight reset (see Assumption 2). Codex's reader is unchanged, so codex still refuses a date with no time.
- **Dated notice resets have no ceiling, matching codex's dated resets.** Only stated durations carry the 24-hour ceiling, because a long duration is more likely a misparse. A stated date isn't. This means opencode's weekly and monthly Go windows, which state dates, now schedule a resume.
- **Year rollover lives in `resumeInstant`'s date resolution.** Neither opencode's dated form nor codex's (whose year is read and ignored) carries a usable year. A reset date more than half a year behind now is taken as next year's. A date only minutes behind still resolves to this year and is clamped to a minute from now, as today.

## Preserved behavior

1. A codex clock-time banner still resolves to its stated time. It must not be read through the notice reader or shifted by the year-rollover rule. Pinned by `src/harness/auto-resume.test.ts` "adds the margin to a clock time later today".
2. A dated reset only just passed still resumes a minute from now. It must not jump a year. Pinned by `src/harness/auto-resume.test.ts` "resumes at once for a dated reset already past, rather than next year".
3. The opencode footer banner still stops being read once eight rows sit beneath it. The wider notice window must not apply to it. Pinned by `src/harness/auto-resume.test.ts` "stops reading the banner once its window has passed".
4. opencode's footer banner durations past 24 hours still schedule nothing. Pinned by `src/harness/auto-resume.test.ts` "refuses a window whose duration is past the 24-hour ceiling".

## Assumptions

1. opencode builds the notice as a title `` `OpenCode Go ${limitName} usage limit reached` `` (or `` `${name} usage limit reached` ``, or `Usage limit reached`) over a body `` `Resets ${formatReset(reset)}. ` `` followed by switch-model text. This is opencode's `packages/tui/src/component/usage.tsx` `useLimitNotice`, which lives outside this repo; the user's pasted screen confirms the Go form.
2. opencode's `formatReset` prints `` `${time} today` `` for today, `` `${day}, ${time}` `` for another day, and the bare `day` for midnight (opencode `packages/tui/src/util/usage-limits.ts` `formatReset`).
3. The current window is one constant: `src/harness/auto-resume.ts:17` "const LIMIT_WINDOW_ROWS = 8;".
4. Detection is table-driven per harness: `src/harness/auto-resume.ts:131` "const RESUME_TABLE: Record<string, ResumeEntry>".
5. The dated arm already exists: `src/harness/auto-resume.ts:24` "{ kind: 'on'; month: number; day: number; time: TimeOfDay }".
6. Date resolution uses this year: `src/harness/auto-resume.ts:111` "function dateAt(reset: ResumeReset, now: Date): number".
7. `auto-resume.ts` counts 125 lines under `max-lines`, so the additions fit without extracting a module.

## Existing functionality

1. Clock-time parsing: `src/schedule/parsing.ts:13` "export function parseTimeOfDay(tok: string)".
2. Month-and-day parsing: `src/schedule/parsing.ts:42` "export function parseMonthDay(tokens: string[])".
3. Past-reset clamping: `src/harness/auto-resume.ts:104` "return Math.max(dateAt(reset, now), now.getTime()) + RESUME_MARGIN_MS;".
4. The observer that turns a detected reset into a scheduled resume: `src/harness/auto-resume.ts:177` "export class HarnessAutoResumer".
5. A real opencode composer capture to model test screens on: `src/harness/busy-status.test.ts:50` "const OPENCODE_SUBAGENT".

## Implementation steps

1. `src/harness/auto-resume.ts`:
   - Change `ResumeEntry` to hold a list of detectors. Each detector has a pattern, a window row count, and a clause reader taking the match. codex gets one detector (its pattern, 8 rows, the existing `parseResetClause`). opencode gets two: the footer banner (its pattern, 8 rows, `parseResetClause`) and the new notice (a pattern anchored on `usage limit reached` then `Resets <clause>`, 16 rows, the new notice reader).
   - Add the notice reader: drop commas and a trailing `today` token, read a leading month and day with `parseMonthDay` and the remaining tokens with `parseTimeOfDay`, treating an empty remainder after a date as midnight, and return `at` or `on` resets, or undefined.
   - `detectResumeLimit` tries each detector in order against its own trailing-row window and returns the first reset found.
   - `dateAt`: for an `on` reset that resolves more than half a year before now, use next year.
   - Update the window and table comments to describe the per-detector windows.
   Build command: `$janissary/scripts/run.mjs check-diff`.
2. `src/harness/auto-resume.test.ts`: the tests below. Build command: `$janissary/scripts/run.mjs check-diff`.
3. `product/specs/harness.md` auto-resume section: describe the notice, its reset forms, its 16-row window and why, that opencode's dated weekly and monthly resets now schedule, and the year rollover.
4. `documentation/user-documentation/advanced-agents/harness.md` "Resuming after a usage limit": correct "opencode always states a length" and "only its five-hour window resumes by itself".

## UI design

None. The change alters when an existing scheduled resume is created, and it reuses the existing notification, schedule entry, and tab indicator unchanged.

## Tests

In `src/harness/auto-resume.test.ts`, with a helper that builds the user's pasted screen:

- The user's screen reads as `{ kind: 'at', time: 19:48 }` (requirements 1, 2, 6).
- `Resets Dec 1, 7:48 PM.` reads as `on` Dec 1 19:48, and `Resets Dec 1.` as `on` Dec 1 00:00 (requirements 3, 4).
- The model-budget and workspace-budget titles are recognized (requirement 5).
- The same screen with a resume prompt's message rows between the agent footer and the composer is not recognized (requirement 7).
- `Resets soon.` and a notice with no `Resets` clause schedule nothing (requirement 8).
- The notice under the codex detector, and a codex banner under opencode, are undefined (requirement 11).
- `resumeInstant` for an `on` January reset read on Dec 31 resolves to next year's January (requirement 10).
- A `HarnessAutoResumer` for opencode schedules from the notice screen on the pinned clock (requirements 1, 2).
- Requirement 9 is covered by the existing footer-banner tests, which must keep passing.

## Out of scope

- opencode's free-model notice (`provider.free-limit`), which names no reset.
- The out-of-credits notice, which names no reset.
- Toast wording (`<model> limit reached` / `Resets …`), which carries no `usage limit reached` and isn't a parked turn.
- Changes to the observer, the scheduling wiring, notifications, or the launch dialog.
- `help/harness.md`, which lists only which harnesses accept the flag, and that stays the same.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm it passes.

Then check it end to end in the running app. Launch `harness opencode` on an OpenCode Go model and let it run until the Go limit is reached, so opencode paints `OpenCode Go 5 hour usage limit reached` / `Resets <time> today.` in the transcript. Within a couple of seconds, the tab should show the green "Auto-resuming" stopwatch, and a "Hit a usage limit; resuming at <reset + 1 minute>" notification should appear. The tab's schedule panel should list an `auto-resume` entry at that time. If none of these appear and the tab simply badges as waiting, the notice wasn't recognized. When the entry fires, `resume the task you were working on.` is submitted, and no second `auto-resume` entry appears while the reply streams.
