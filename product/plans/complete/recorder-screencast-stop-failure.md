# Pin the screencast stop failure and its precedence after a driver failure

**Complexity: 1/10** — 0 added production lines in 0 production files, 2 requirements and 2 scenarios (p=2.76)

## Goal

No record case makes `screencast.stop()` fail, so the stop-failure handling in `recordTake` and its precedence after a driver failure are never discriminated: swallowing the stop error, or overwriting an existing failure with it, would pass every existing case in `scripts/demo-video/recorder.test.mjs` (recorded pull-request backlog entry: "No record case makes screencast.stop fail, so the stop-failure handling and its precedence after a driver failure are never discriminated."). `recordTake` already catches a stop rejection into `failure ??= asError(error)` after the driver and finish attempt, so a stop failure alone traps a snapshot take carrying the stop error and a stop failure after a driver failure keeps the driver error; this fix adds the two missing fake-page cases that pin those promised results, with no production change unless a case exposes a fault.

## Requirements

1. When `screencast.stop()` rejects after a driver that ran to completion (both passages spoken, frames captured), `recordTake` rejects with the stop error, carrying the take path, and leaves the snapshot `take.json`: snapshot `start` and `clips` from the completed timeline, `end` at the stop-moment reading, the captured `frames` listed in arrival order, and `error` exactly the stop error; the stop is attempted before the session closes, and the opener and driver each run once. (Backlog entry evidence: "a stop failure alone traps a snapshot take carrying the stop error".)
2. When `screencast.stop()` rejects after the driver threw, the earlier driver error is retained: `recordTake` rejects with the driver error and `take.json`'s `error` is exactly the driver error, never the stop error, with the snapshot `start`, partial `clips`, stop-moment `end` and frames written before the throw unchanged. (Backlog entry evidence: "a stop failure after a driver failure keeps the driver error".)

## Design decisions

- Make no production change in advance: `scripts/demo-video/recorder.mjs:154` already wraps the stop in its own try whose catch assigns `failure ??= asError(error)` only when no driver or finish failure exists, and the failure branch at `:171` writes the snapshot take from that failure, so both promised results already follow from the code; the missing piece is discrimination, and a new case failing against this code would be reported and fixed in `recordTake` before the plan is completed rather than silently expanding scope.
- Extend the existing fake page in `scripts/demo-video/recorder.test.mjs` with an optional stop failure threaded through `makeFakePage` and `setupFake`, so `screencast.stop` still records its call and then throws the given error; every existing case keeps the resolving stop by default, and no new harness or production seam is added.
- Add the two cases to the existing `recordTake post-screencast failures` describe, beside the driver-throws and frame-write precedence cases, using the same driver bodies, fake clock readings and exact `take.json` equality those neighbours assert, with the stop error text `screencast stop failed` chosen to be distinct from every driver error so either precedence direction is observable.
- State the stop failure in the `Recording a take` section of `product/specs/demo-videos.md` beside the other post-screencast failures, including that an earlier driver error is kept when stopping also fails. No command, flag or key binding changes, so no help page changes, and neither documentation tree is edited.

## Preserved behavior

1. A successful take still returns the finished timeline's `start`, `end` and `clips` with no `error` and stops the screencast before the session closes; the representative existing test is 'records the --log take at 2560x1600 mobile with hidden labels, tab-strip readiness and inspect helpers' in `scripts/demo-video/recorder.test.mjs`, and it guards against the stop-failure fake leaking into the resolving happy path.
2. A driver that throws after its first `say` still leaves the snapshot take with the driver's error and stops the screencast before the session closes; the representative existing test is 'leaves the snapshot take when the driver throws after its first say' in `scripts/demo-video/recorder.test.mjs`, and it guards against the stop cases changing the snapshot source or the driver-error shape they reuse.
3. A successful driver that captured zero frames still fails with `recorded take has no frames`; the representative existing test is 'fails a successful driver that captured zero frames, with snapshot start and clips' in `scripts/demo-video/recorder.test.mjs`, and it guards against a stop failure on the completed-driver path being confused with the zero-frame failure.

## Assumptions

1. `scripts/demo-video/recorder.mjs:154` settles that the stop already sits in its own try after the driver and finish attempt, in `"await page.screencast.stop();"` at `:155` with `"failure ??= asError(error);"` at `:157`, so a stop error is recorded only when no failure exists yet.
2. `scripts/demo-video/recorder.mjs:159` settles that the stop moment is read after the stop attempt, in `"const stopMoment = readNow();"`, and `:172` settles that any recorded failure writes the snapshot take with `end` at that stop moment and a one-line `error` at `:178`.
3. `scripts/demo-video/recorder.mjs:183` settles that a recorded failure's thrown error carries its take path, in `"failure.takePath = path.join(outputDirectory, 'take.json');"`, so the stop-alone case can assert the same `takePath` the frame-write cases assert.
4. `scripts/demo-video/recorder.test.mjs:98` settles that the fake stop always resolves today, in `"stop: async () => {"` pushing only the `screencast.stop` call, which is why no existing case can discriminate the stop catch.

## Existing functionality

1. `scripts/demo-video/recorder.mjs:80` `asError` normalizes a thrown stop value to an `Error`; the stop catch already routes through it on the `failure ??=` assignment, so no new normalization is needed.
2. `scripts/demo-video/timeline.mjs:143` `snapshot` is the existing failure-path source of `start` and partial `clips`; both new cases reuse it unchanged through the existing failure branch.
3. `scripts/demo-video/recorder.test.mjs:65` `makeFakePage` and `:121` `setupFake` are the existing fake seams, already taking options such as the viewport width; the stop failure joins them as one more option instead of each new case replacing `page.screencast.stop` by hand.
4. `scripts/demo-video/recorder.test.mjs:481` 'keeps the driver error when a frame write fails under fire-and-forget delivery and the driver then throws' is the neighbouring precedence case whose exact-take assertions the driver-plus-stop case mirrors.

## Implementation steps

1. In `scripts/demo-video/recorder.test.mjs`, thread an optional stop failure through `makeFakePage` and `setupFake` so the fake `screencast.stop` records its call and then throws that error when one is given, leaving the default resolving stop unchanged. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In the same file's `recordTake post-screencast failures` describe, add the stop-alone and driver-plus-stop cases named in the Tests section. Build command: `$janissary/scripts/run.mjs check-diff`.
3. In `product/specs/demo-videos.md`, add stopping the screencast failing to the post-screencast failures in the Recording a take section, and state that an earlier driver error is kept when stopping also fails. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `scripts/demo-video/recorder.test.mjs`: 'leaves the snapshot take carrying the stop error when screencast.stop fails after the driver completes' — the fake stop throws `screencast stop failed`; the driver speaks both passages and emits a frame after each; `recordTake` rejects with that exact message carrying the take path, `take.json` equals `{ start: EPOCH, end: EPOCH + 2000, clips: [0, 2000], frames: [frame-0001.jpg at EPOCH, frame-0002.jpg at EPOCH + 2000], error: 'screencast stop failed' }`, the stop precedes the session close, and opener and driver each run once (requirement 1). Swallowing the stop error makes this case succeed instead of rejecting, and fails it.
- In the same file: 'keeps the driver error when screencast.stop fails after the driver throws' — the fake stop throws `screencast stop failed`; the driver speaks the first passage, emits its frame, then throws `driver blew up`; `recordTake` rejects with `driver blew up`, `take.json` equals `{ start: EPOCH, end: EPOCH, clips: [0], frames: [frame-0001.jpg at EPOCH], error: 'driver blew up' }`, and the stop precedes the session close (requirement 2). Overwriting the existing failure with the stop error (`failure =` in place of `failure ??=`) makes this case fail, and fails no other.
- The preserved-behavior tests named above must keep passing unchanged, in particular the `--log` happy path, the driver-throws snapshot, and the zero-frames failure.

## Out of scope

- Stop-failure precedence against a frame-write failure or the zero-frame failure: the entry names only the driver precedence, and the existing frame-write cases already pin the frame failure against the driver error.
- Changing the stop catch, the snapshot source, or any entry-point reporting in `scripts/demo-video.mjs`: the entry is a discrimination gap in the recorder tests, and the entry already prints the thrown one-line error with the take path on this failure shape.
- Help pages and the user and developer documentation trees: no command, flag or key binding changes, and neither tree is edited by this fix.
- Every other pull-request backlog entry, which stays in `product/backlog/pull-request.md` untouched.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` (equivalently `npm --silent run check:diff -- --quiet`).
2. Mutation check: temporarily replace `failure ??= asError(error)` in the stop catch in `scripts/demo-video/recorder.mjs` with `failure = asError(error)`, run `npm --silent run check:diff -- --quiet`, and confirm the driver-plus-stop case fails with the stop error while the stop-alone case still passes; then temporarily swallow the stop error instead, rerun, and confirm the stop-alone case fails by succeeding while the driver-plus-stop case still passes; restore `failure ??=` and confirm the check is green. The change is incomplete if either mutation passes both new cases.
