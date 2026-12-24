# Exercise the far-side pre-observe busy feed's gate and parked exclusions

**Complexity: 1/10** — 0 production lines added, 0 production files edited, 2 requirements, 2 scenarios (p=2.76)

## Goal

Close the test gap named in the pull-request backlog entry: the far side's pre-observe busy feed in `buildHarnessDetection` fires only on a busy-classified capture that is neither a permission gate nor parked, but no far-side case drives a busy-classified gate or parked capture through that pipeline while a ping is awaiting its busy stretch, so either exclusion could be dropped without a failure. This is a test-only repair of the far-side copy the local handler's cases already pin; no production behavior changes.

## Requirements

1. With a real keep-alive module far side whose ping is awaiting classification, an intervening busy-classified gate capture does not consume that classification: the ping's following busy stretch still classifies keep-alive from its first capture, so its busy frame carries `keepUnread: true` and its plain finish raises no unread. Dropping the gate exclusion from the far-side pre-observe condition fails this case. (No gate frame is asserted on the intervening capture: the tracker already reported that same not-busy unread decision for the real turn that armed the countdown, so the gate decision is a suppressed repeat either way.)
2. With a real keep-alive module far side whose ping is awaiting classification, an intervening busy-classified parked capture likewise does not consume that classification: the parked capture reports not-busy with no unread, and the ping's following busy stretch still classifies keep-alive from its first capture, with the same quiet finish. Dropping the parked exclusion fails this case.

## Design decisions

- Add the cases to `src/remote/serve-processes.test.ts` in the existing harness-detection describe, driving the real `RemoteProcesses` pipeline (`spawnHarness`/`withFeed`/`withActiveKeepAlive`) rather than a stub module: the far side builds its module inside `buildHarnessDetection` with no injection point, so integration through the real reader, `detectCapture`, pre-observe feed, and tracker is the layer that can reject a wrong far-side condition.
- Reuse `withActiveKeepAlive` for both cases so each starts from the same landed-ping state the existing quiet-turn case uses (counted real turn ended, countdown armed, recorders cleared); extend it with one optional variant parameter carrying the harness name, auto-resume flag, and busy/ready feed texts, defaulting to today's claude texts so existing calls are unchanged.
- Gate variant (claude, no approver): after the ping lands, feed `GATE_TEXT` before any busy capture of the ping's stretch. `GATE_TEXT` classifies busy for claude, so only the gate half of the condition can hold the feed back; a wrong early feed would consume the pending classification and flip the module busy-to-ready within that one capture, so the stretch would then classify real and its busy frame would lose `keepUnread`. The gate capture's own frame is not asserted, because its decision repeats the real turn's reported not-busy unread decision and is suppressed either way; the following busy frame is the distinguishing observable.
- Parked variant (codex with auto-resume): claude never parks far side (no resumer entry), so drive a codex spawn whose busy/ready classification comes from the OSC title the screen reader retains. The parked capture is one capture carrying the spinner title (busy-classified) over `LIMIT_TEXT`, which the codex resumer recognizes in the same capture, so only the parked half of the condition can hold the feed back. The busy stretch after it re-feeds the spinner title; the quiet finish re-feeds the idle title.
- Assert observable frames only, mirroring the local real-module case's downstream assertions in far-side terms: the following busy frame's `keepUnread: true` marker and the quiet ready frame carrying no `unread: true`, plus the parked capture's own not-busy no-unread frame where its decision is not a suppressed repeat. No assertion reaches into the module or tracker internals.
- Change no production code, spec, or help page: the far-side condition already matches the local one, and `product/specs/remote-server.md` already states the quiet-turn marker behavior these cases pin.

## Preserved behavior

1. The first busy capture of a ping's stretch classifies it keep-alive, so its busy frame carries the marker and the next real turn badges. Pinned by `src/remote/serve-processes.test.ts` "marks the keep-alive turn quiet and badges the next real turn", which must keep passing.
2. A permission gate reached after a keep-alive turn has classified still alerts unread. Pinned by `src/remote/serve-processes.test.ts` "still alerts a permission gate reached during a keep-alive turn", which must keep passing.
3. A parked far-side process reports not-busy and never unread while its resume is scheduled. Pinned by `src/remote/serve-processes.test.ts` "keeps a far-host Codex child and its caller quiet while the host owns the scheduled resume", which must keep passing.
4. The local handler's identical gate and parked exclusions stay pinned. Pinned by `src/harness/busy-status.test.ts` "preserves a pending ping's classification across a busy-classified $variant capture so its busy stretch stays keep-alive", which must keep passing unchanged.

## Assumptions

1. The far-side pre-observe feed is the duplicated condition to pin: `src/remote/serve-processes-detect.ts:106` `keepAliveHandle !== undefined && !observation.parked && !observation.gate` over `classifyBusy(capture, harnessName) === 'busy'` at line 107.
2. The module consumes its pending classification only on an actual busy flip: `src/harness/keep-alive.ts:279` `turnKind = awaitingSentAt !== undefined && !otherSubmissionSinceOwn ? 'keepAlive' : 'real'` with `awaitingSentAt = undefined` at line 280, and a same-value feed returns at line 275.
3. `GATE_TEXT` classifies busy for claude: `src/remote/serve-processes.test.ts:529` defines it, and `classifyClaudeScreen` in `src/harness/busy-classify.ts:27` returns busy when no prompt box line is present.
4. A limit capture parks a codex resumer in that same capture: `src/harness/auto-resume.ts:177` carries the codex detector entry, `isParked` at line 267 answers `actedAt !== undefined`, and `detectCapture` reads `parked` after feeding the resumer at `src/harness/capture/detect.ts:29`.
5. Codex busy/ready classification reads the retained OSC title: `src/harness/busy-classify.ts:73` classifies by title over the screen, a leading spinner glyph is busy at line 21, and `HarnessScreenReader` retains the latest title at `src/harness/screen.ts:45`.
6. The ping lands far side through the shared writer: after the due advance and `ENTER_DELAY_MS`, the existing quiet-turn case at `src/remote/serve-processes.test.ts:990` already observes the landed classification on the next busy feed.
7. `withActiveKeepAlive` lands its ready commit on the settled re-read and polls for `active` at `src/remote/serve-processes.test.ts:631`–`:634`, so a variant reusing it inherits that timing.

## Existing functionality

1. `buildHarnessDetection` in `src/remote/serve-processes-detect.ts:56` is the far-side pipeline under test; its reader callback order (`onCapture`, pre-observe feed, ask, observe, committed feed) at lines 100–115 is what the new cases drive.
2. `detectCapture` in `src/harness/capture/detect.ts:20` resolves `gate`, `parked`, and `usageLimit` far side exactly as locally, so no second interpretation is introduced.
3. `BusyTracker.observe` in `src/harness/busy-status.ts:66` emits the `keepUnread` marker on a keep-alive turn's busy decision at line 94, which the following busy frame assertion reads.
4. The `feed`/`withFeed` helpers and `BUSY_TEXT`/`READY_TEXT`/`GATE_TEXT`/`LIMIT_TEXT` fixtures in `src/remote/serve-processes.test.ts:529`–`:532` already drive captures through the real screen reader under fake timers.
5. The local handler's pinned cases in `src/harness/busy-status.test.ts:816`–`:981` are the behavior template; only their far-side observable equivalents (frames instead of tab badge calls) are ported.

## Implementation steps

1. In `src/remote/serve-processes.test.ts`, extend `withActiveKeepAlive` with one optional variant parameter (harness name, auto-resume flag, busy feed, ready feed) defaulting to today's claude spawn and texts, and pass the variant through `spawnHarness`. Build and check: `$janissary/scripts/run.mjs check-diff`.
2. Add the gate case after "still alerts a permission gate reached during a keep-alive turn": land the ping, feed `GATE_TEXT` first, then feed `BUSY_TEXT` and assert the `keepUnread: true` busy frame, then feed ready twice and assert the quiet ready frame with no unread. Build and check: `$janissary/scripts/run.mjs check-diff`.
3. Add the parked case beside it: bring up the codex variant active, land the ping, feed the spinner-title `LIMIT_TEXT` capture, assert its not-busy no-unread frame, then feed the spinner-title busy text and assert the `keepUnread: true` busy frame, then feed the idle-title ready text twice and assert the quiet ready frame with no unread. Build and check: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/remote/serve-processes.test.ts` gate case (requirement 1): a busy-classified gate capture arriving while a ping awaits classification does not consume the classification, and the following busy stretch carries `keepUnread: true` with a quiet finish. Fails if the gate half of the far-side pre-observe condition is dropped.
- `src/remote/serve-processes.test.ts` parked case (requirement 2): a busy-classified parked capture (spinner title over the codex limit text, auto-resume on) arriving while a ping awaits classification reports not-busy with no unread, does not consume the classification, and the following busy stretch carries `keepUnread: true` with a quiet finish. Fails if the parked half is dropped.
- Mutation check, not a kept test: removing only `!gate` from the far-side condition must fail exactly the gate case while the parked case passes; removing only `!parked` must fail exactly the parked case while the gate case passes; restore the condition byte-for-byte afterward.
- The existing suites named under Preserved behavior keep passing unchanged.

## Out of scope

- Any production change: the far-side condition is already correct, and deduplicating it with the local handler's copy is a separate refactor this repair does not ask for.
- Spec and help edits: no behavior, command, flag, or key binding changes; `product/specs/remote-server.md` already states the pinned behavior.
- The local handler's cases: already pinned in `src/harness/busy-status.test.ts` and untouched.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` after each implementation step. It must pass.
2. Mutation: drop `!observation.gate` from `src/remote/serve-processes-detect.ts`, run `$janissary/scripts/run.mjs check-diff`, and confirm the new gate case fails while the parked case still passes; restore. Repeat dropping `!observation.parked`, confirming the parked case fails while the gate case passes; restore and confirm `git diff` on the production file is empty and check-diff passes again.
3. Manual check: in the running app, enter `harness claude on <host> --keep-alive 1`, send one prompt, detach, and attach after the ping: the keep-alive turn shows no badge or notification, and a following real turn badges. This is the user-visible behavior the new cases pin at the frame level; visible failure is a quiet turn clearing or raising a badge.
