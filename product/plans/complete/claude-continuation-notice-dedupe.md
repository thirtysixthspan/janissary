# Keep one Claude fallback per unchanged usage-limit notice

**Complexity: 4/10** — ~18 added lines in 1 file, 6 requirements, 3 scenarios (p=4.41).

## Goal

The delegated run's Claude continuation guards against re-arming a fallback by comparing the clock-derived resume instant it last acted on. That instant is not stable: once the stated reset is behind the clock, `resumeInstant` returns `now + margin`, so every capture yields a different value. Right after the scheduled entry fires, which happens a minute after the reset, the same limit screen therefore arms another fallback, and another, typing the resume prompt into a harness that cannot move. Identify the blockage by the parsed notice instead of the instant, so one fallback covers one unchanged notice.

## Requirements

1. An unchanged Claude limit notice arms at most one fallback, even after its stated reset is behind the clock and the scheduled entry has fired.
2. A changed notice is a new blockage: a different parsed reset, or a native-wait marker appearing or disappearing, may arm its own fallback.
3. A native wait still withdraws a scheduled fallback and still clears the armed identity, exactly as it resets the instant guard today.
4. While a limit is pending, the run stays `waiting_for_usage_limit` carrying the latest computed resume instant; the `block` call runs before the re-arm guard.
5. A screen with no limit clears the armed identity and resumes the run.
6. A future reset still schedules exactly one fallback across redrawn captures, unchanged from today.

## Design decisions

- **The notice is the identity.** Serialize the native flag and the parsed `ResumeReset` into a short key. The clock-derived instant is deliberately excluded because it moves with every capture once the reset is past.
- **A fired entry does not clear the identity.** The settled callback resumes the run but leaves the armed key in place, so the next capture of the same notice cannot re-arm. Only a different notice, a native wait, or a cleared screen resets it.
- **Native keeps its reset.** `blockNative` clears the armed key when it supersedes, mirroring the existing `actedAt = undefined`, so a later distinct observation starts clean.
- **Block before guard.** Keeping `this.block(resumeAt)` ahead of the guard preserves the run's blocked status and refreshes `resumeAt` as the clock moves.

## Preserved behavior

1. A Claude native wait blocks the run and schedules no fallback. Pinned by `blocks a Claude native wait and schedules no fallback` in `src/harness/delegation/delivery.test.ts`; a native marker must never arm a Janissary resume beside it.
2. A native wait withdraws an already scheduled fallback. Pinned by `withdraws a scheduled fallback when a native wait appears`; the cancel must still run once and the record must report the native wait.
3. Clearing the limit withdraws the fallback, resumes the run, and queues one resumed event. Pinned by `withdraws the fallback and resumes when the limit clears first`; a cleared screen must not leave the run blocked.
4. A delivered fallback clears the block and queues exactly one resumed event. Pinned by `clears the block and queues one resumed event when the fallback settles`; the settled callback must not resume twice.
5. A future reset schedules exactly one fallback across redrawn captures. Pinned by `schedules exactly one fallback for a stopped Claude limit with a reset and an empty composer`; the new guard must not disturb the case it already covered.
6. No trusted reset or an occupied composer schedules nothing and stays blocked. Pinned by `stays blocked and schedules nothing without a trusted reset or a safe resume action`; the guard must not arm without both facts.
7. OpenCode and Codex still mirror the tab's parked auto-resume. Pinned by `mirrors a parked auto-resume for opencode and codex and resumes when its entry leaves`; the Claude-only change must not touch `mirrorParked`.

## Assumptions

1. `observeClaudeLimit` returns the parsed reset and the native flag for one capture, and `kind: 'none'` when no limit is live: `src/harness/claude-continuation.ts:20` defines `ClaudeLimitObservation` as `{ kind: 'limit'; native: boolean; reset?: ResumeReset }`.
2. `resumeInstant` is clock-dependent once the reset is past: `src/harness/auto-resume.ts:138` returns `Math.max(dateAt(reset, now), now.getTime()) + RESUME_MARGIN_MS`.
3. The scheduled entry reports both firing and removal through the same settled callback: `src/harness/delegation/local-delivery.ts:106` passes `{ fired: settled, removed: settled }` to `managers.schedule.add`.

## Existing functionality

1. `RunContinuation` in `src/harness/delegation/continuation.ts:27` already owns the per-run state machine, with `private actedAt: number | undefined` at line 28 as the only re-arm guard.
2. `HarnessAutoResumer` in `src/harness/auto-resume.ts:235` is the stable-identity precedent: `private lastText: string | undefined` at line 236, compared at line 247, so an unchanged screen is never re-processed.
3. `blockNative` in `src/harness/delegation/continuation.ts:89` already withdraws a scheduled fallback when a native wait appears, and resets `actedAt` at line 95.

## Implementation steps

1. In `src/harness/delegation/continuation.ts`, add a small pure helper beside the class that serializes a `ClaudeLimitObservation` into a notice key: the native flag plus the reset's discriminant fields (`in` milliseconds, `at` hour and minute, or `on` month, day, hour, and minute), with `none` for an absent reset. Import the `ClaudeLimitObservation` and `ResumeReset` types beside the existing value imports.
2. Replace the `actedAt` field with `armedNotice: string | undefined`. In `observeClaude`, clear it on `kind: 'none'`; for a native wait keep calling `blockNative` (which clears it where it cleared `actedAt`); otherwise call `this.block(resumeAt)` first, then return when the notice key equals `armedNotice`, then keep the existing reset/composer/ownership checks and record the key when the fallback is scheduled.
3. Extend the `continuation` helper in `src/harness/delegation/delivery.test.ts` with a mutable clock (`let now = PINNED` exposed as `setNow`) so a capture can be taken after the reset falls behind the clock, and add the regression case described under Tests.
4. Update the delegated usage-limit continuation section of `product/specs/harness.md` so it states that a fired fallback does not re-arm while the same notice stays on screen, even after its stated reset has passed.

Each step ends with a green checkpoint: run `$janissary/scripts/run.mjs check-diff`.

## Tests

`src/harness/delegation/delivery.test.ts`, in the `run continuation` block:

- **One fallback for a past reset after the entry fires.** With a stop notice whose stated reset is behind the pinned clock, observe once (one entry scheduled), settle the entry, advance the clock past the first resume instant, and observe the identical notice again. Assert the fake schedule recorded exactly one entry, and that the record is `waiting_for_usage_limit` with the refreshed resume instant. Requirements 1 and 4.
- **A changed notice is a new blockage.** Observe a stop, settle it, then observe a stop whose reset clause names a later time. Assert a second entry is scheduled. Requirement 2.
- **The future-reset redraw case keeps passing.** The existing `schedules exactly one fallback ...` test covers requirement 6 unchanged.

## Out of scope

- The tab-level `HarnessAutoResumer` for OpenCode and Codex and its `lastText` guard, which already behaves this way.
- Delivery of the resume prompt, the schedule entry itself, and remote continuation scheduling.
- Any change to how a limit or its reset is detected or parsed.

## Verification

`$janissary/scripts/run.mjs check-diff`

Then run the run continuation block directly with `npx vitest run src/harness/delegation/delivery.test.ts` and confirm every case passes, including the new past-reset case and the existing future-reset case. Before the guard change, the new case fails because the second capture records a second scheduled instant; after it, the schedule holds one entry.
