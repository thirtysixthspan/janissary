# Badge delegated children at unscheduled usage limits
**Complexity: 3/10** — ~29 added lines across 2 production files and 10 verification scenarios (p=4.83)

## Goal

Let a hidden Codex or OpenCode child draw attention when it hits a usage limit and there is no reset Janissary can schedule. The caller can keep waiting for its run without raising an idle badge of its own.

## Requirements

1. “Distinguish a recognized live limit notice” from ordinary output or an old limit in the transcript.
2. “Record a recognized unscheduled pause without a continuation” when a current limit supplies no trusted reset. Clear the pause when the notice leaves the live screen.
3. Allow “the child's ordinary idle badge” and escalation when the unscheduled pause leaves a hidden child ready.
4. Keep the “caller … quiet” while that run is outstanding, including when it executes on the far host.

## Design decisions

- Expose the live notice and its optional reset from the existing detector. Keep the scheduler and interactive role signal on the same reset-only interface.
- Give the existing parked-resume mirror priority. Send recognized unscheduled pauses through the same delegated role gate and run transitions as other limit observations.
- Use the existing outstanding-work query and idle tracker to decide when the child can badge.

## Preserved behavior

1. Keep the 24-hour duration ceiling. “refuses a window whose duration is past the 24-hour ceiling” guards against scheduling a longer OpenCode resume.
2. Keep the run parked with one pending scheduled continuation and clear it when the entry leaves. “mirrors a parked auto-resume for opencode and codex and resumes when its entry leaves” guards against leaving the run paused afterwards.
3. Keep pre-commit role limits on the role walk. “latches a limit then advances on exit with the latched error recorded” guards against bypassing the latch or losing the limit reason.

## Assumptions

1. `src/harness/delegation/run-outstanding.ts:4` defines `isRunOutstanding` and already separates a child's unscheduled limit pause from ongoing caller work.
2. `src/harness/delegation/local-delivery.ts:102` registers `startContinuation` on the local capture stream. `src/remote/serve-processes-detect.ts:52` provides `buildHarnessDetection` for the far-host capture stream.

## Existing functionality

1. `src/harness/auto-resume.ts:121` uses `detectResumeLimit` to expose resets trusted by the scheduler. Reuse its screen windows, parsers, and detector order.
2. `src/harness/delegation/continuation.ts:143` uses `mirrorParked` to project an existing resume into run status. Extend that capture branch with the unscheduled pause.

## Implementation steps

Extend the detector in `src/harness/auto-resume.ts` to identify a recognized screen independently of a trusted reset. Keep `detectResumeLimit` returning only the reset. Run `$janissary/scripts/run.mjs check-diff`.

Extend the existing non-Claude branch in `src/harness/delegation/continuation.ts` to record a recognized unscheduled pause and to clear it when the notice leaves the capture. For example, an OpenCode footer giving a reset in 10 days and 19 hours should pause the run without arming a timer. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. A hidden ready child uses the ordinary unread badge and escalation on its existing tab. The caller stays quiet while its run is outstanding. Standard badge clearing, focus, and notification behavior apply.

## Tests

- `src/harness/auto-resume.test.ts` covers untrusted and missing resets, scrollback, and harness-specific recognition for requirements 1–2. Share the OpenCode footer fixture with the capture tests.
- `src/harness/delegation/delivery.test.ts` covers the pre-commit reporter, a committed attempt pausing without an entry, and the existing parked resume clearing.
- `src/harness/busy-status.test.ts` sends Codex and OpenCode frames through the local reader, capture wiring, and continuation. Check the status, absence of a schedule, child escalation, caller suppression, and clearing after a fresh screen for requirements 2–4.
- `src/remote/serve-processes.test.ts` sends the same limit cases through the far-host PTY data handler. Check the reported child badge and quiet caller for requirements 2–4, and confirm a trusted reset still parks the child and produces one resume.

## Out of scope

Other pull request findings, changes to the reset policy, and command or key bindings.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and the focused local and far-host capture tests. In a scratch session, leave a caller and child hidden and feed the child a live usage-limit screen whose reset is unavailable. The child should badge after ready confirmation and escalate after 30 seconds, with the caller still quiet. Repeat with a trusted reset and confirm the child stays quiet while parked.
