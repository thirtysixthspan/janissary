# Harness delegation 18: continue a delegated child after a usage limit

**Complexity: 4/10** — ~90 added lines, 6 requirements, 8 scenarios (p=5.24).

Source: `./product/plans/complete/harness-delegation.md`
Depends on: `harness-delegation-7-model-selection.md`, `harness-delegation-16-event-delivery.md`.

## Goal

A delegated child can stop on a subscription or usage limit. Claude may resume itself; OpenCode and Codex do not, and Janissary already has a detector and scheduler for them. This subplan makes the delegated run observe Claude's native wait first, fall back to one Janissary-scheduled continuation only when the reset and a safe resume action are known, and keep the existing auto-resume behavior for OpenCode and Codex unchanged. The run reports `waiting_for_usage_limit` while paused and a resumed event when it continues.

## Requirements

1. A run paused on a usage limit reports `waiting_for_usage_limit`. (Source requirement 38.)
2. Claude's native wait and continuation are observed on eligible sessions before any fallback is considered. (Source design decision “Use native continuation and add a Janissary fallback.”)
3. For a recognizable non-native stop, at most one Janissary continuation is scheduled, and only when both the reset and a safe resume action are known. (Source design decision “Use native continuation and add a Janissary fallback.”)
4. A native wait owns the resumption while it is active: no fallback is scheduled beside it. (Source design decision “Use native continuation and add a Janissary fallback.”)
5. Existing OpenCode and Codex auto-resume still schedules a continuation at a recognized limit and respects the opt-out. (Source preserved behavior 12.)
6. A resumed child is reported as a resumed lifecycle event. (Source requirement 22; the event queue is in subplan `harness-delegation-16-event-delivery.md`.)

## Design decisions

- **One pending continuation per run.** The record holds either a native wait, a scheduled Janissary resume, or nothing. Setting one clears or suppresses the other, so two resumptions can never race.

- **Native is observed, not assumed.** The Claude observer reports whether the harness is waiting natively and when it resumes. Only a recognizable non-native stop, with no active native wait, is eligible for the fallback.

- **The fallback needs both facts.** A parsed reset alone is not enough; the safe resume action (the prompt that picks the task back up) must also be known. Otherwise the run stays blocked and badged, exactly as the existing auto-resume leaves an untrusted duration.

- **The existing resumer stays in charge for OpenCode and Codex.** Their detectors, scheduling, margin, and opt-out are reused unchanged. The Claude branch is split out of `src/harness/auto-resume.ts` so that file stays under the 200-line production limit.

- **The delegated run mirrors the tab's pending resume.** The record's status follows the tab's parked state, and a resume that fires or is cancelled clears it.

## Preserved behavior

1. Existing OpenCode and Codex Auto-resume still schedules a continuation at a recognized limit and respects the opt-out. An unchanged screen must never re-arm the same wait. Keep `schedules nothing for a screen redrawn unchanged` in `src/harness/auto-resume.test.ts` and `defaults opencode to auto-resume as well, and lets --no-auto-resume opt it out` in `src/harness/command-parse.test.ts` passing. (Source preserved behavior 12.)

## Assumptions

1. The current Auto-resume registry covers OpenCode and Codex; `src/harness/auto-resume.ts:180` defines `supportsHarnessAutoResume`. (Source assumption 4.)

## Existing functionality

1. `src/harness/auto-resume.ts:233` defines `HarnessAutoResumer`, which watches captures, schedules one resume, and exposes `isParked`. Reuse it for the OpenCode and Codex path.
2. `src/harness/auto-resume.ts:120` defines `detectResumeLimit` and the `RESUME_TABLE`, the per-harness limit detectors. Keep them as the only detectors for the harnesses they cover.
3. `src/harness/busy-status.ts:123` reads `resumer?.isParked` to keep a parked tab quiet. The delegated record follows the same signal.

## Implementation steps

1. Split the Claude-specific limit observation out of `src/harness/auto-resume.ts` into `src/harness/claude-continuation.ts` beside it: the Claude notice pattern, its native-wait marker, and the observation that says native wait or stop candidate with an optional trusted reset. Export auto-resume's reset-clause reader for it, and leave the OpenCode and Codex table and the existing resumer behavior intact. This new module is needed because the Claude branch is what the source plan asks to observe before any fallback, and auto-resume's table deliberately excludes Claude.
2. Create `src/harness/delegation/continuation.ts` with the per-run state machine: observe native wait, mark blocked, consider fallback, schedule at most one continuation, and report resume. Add the per-run continuation state to `src/harness/delegation/run-record.ts`, because the design holds either a native wait, one scheduled resume, or nothing on the record. Let `src/harness/delegation/run-pause.ts` pause without a resume instant, because a native wait or an untrusted reset may name none while the run is still `waiting_for_usage_limit`.
3. Feed the state machine from the child's capture stream and the existing resumer's parked state, and set `waiting_for_usage_limit` while either is pending. Register an additional capture consumer on `src/harness/screen.ts`, because the child's reader is the capture stream and building a second reader would duplicate it. Start and stop the machine from `src/harness/delegation/local-delivery.ts` and `src/harness/delegation/local-launch.ts`, which own the child terminal runtime, the tab schedule, and the run's settlement edge.
4. On resume, enqueue the resumed event and return the status to `running`.
5. Extend `src/harness/auto-resume.test.ts`, `src/harness/screen.test.ts`, and `src/harness/delegation/delivery.test.ts` with the cases below.
6. Update `product/specs/harness.md` with the delegated usage-limit continuation behavior, since the build workflow requires every delivered feature to be reflected in the functional specs and the plan names no spec file.

Each numbered step ends with a green checkpoint: run `$janissary/scripts/run.mjs check-diff` and leave the tree green before the next step.

## Tests

`src/harness/auto-resume.test.ts`, `src/harness/screen.test.ts`, and `src/harness/delegation/delivery.test.ts`:

- A recognized OpenCode or Codex limit schedules one resume at the stated reset plus the margin.
- An unchanged limit screen schedules nothing further.
- `--no-auto-resume` opts out and schedules nothing.
- A Claude native wait sets `waiting_for_usage_limit` and schedules no fallback.
- A recognizable non-native Claude stop with a reset and a safe resume action schedules exactly one fallback.
- The same stop without a safe resume action, or without a trusted reset, schedules nothing and stays blocked.
- A resume clears the blocked status and enqueues one resumed event.
- A registered capture observer receives each capture until it unsubscribes.
- The run continuation is fed from the child terminal reader and stops with its run.

## Out of scope

- Detecting the limit itself for OpenCode and Codex (existing behavior).
- Delivering prompts after the resume (subplan `harness-delegation-15-delivery.md`).
- Remote resume scheduling, where the client owns the clock (subplan `harness-delegation-22-remote-child-projection.md` and `product/specs/remote-server.md`).
- Model and variant selection (subplan `harness-delegation-7-model-selection.md`).

## Verification

`$janissary/scripts/run.mjs check-diff`

Then use an observer fixture that paints a Codex limit screen, confirm one resume entry is scheduled and a redrawn identical screen adds none; repeat for a Claude native wait and confirm no Janissary entry appears beside it.
