# Leave a diagnostic take when a frame write fails during recording

**Complexity: 2/10** — ~9 added production lines in 1 file, 4 requirements and 3 scenarios (p=4.02)

## Goal

A frame JPEG write that fails during a recording must not reject the recorder's frame chain unobserved while the driver is still running. `recordTake` in `scripts/demo-video/recorder.mjs` should instead capture the first frame-write failure, stop writing further frames, and finish through the existing post-screencast failure path: screencast stopped, session closed, and a diagnostic `take.json` written from the timeline snapshot with the one-line frame error and the frames successfully written before the failure. This works whether the screencast delivers frames fire-and-forget or awaits the `onFrame` callback's promise, because the promise returned to the screencast never rejects.

## Requirements

1. When a frame write fails and the frame was delivered without being awaited, the recording is not killed by an unhandled rejection while the driver still has awaits ahead of it: the driver runs to its own outcome, the screencast is stopped before the session closes, and `take.json` is written. (Backlog entry: "A failed frame write rejects the recorder's frame chain unobserved and can crash the process before the diagnostic take is written.")
2. Absent an earlier driver or screencast-stop failure, the first frame-write failure becomes the take's one-line `error` and the error thrown by `recordTake`, with `take.json` holding the snapshot `start` and partial `clips`, `end` at the stop moment, and `frames` listing only the frames successfully written before the failure. (Backlog entry, same as requirement 1.)
3. After a frame write fails, no later frame is written or listed: the failed frame and every frame after it are absent from `frames`, preserving the frame chain's existing stop-at-first-failure ordering. (Backlog entry, same as requirement 1.)
4. A frame-write failure does not replace an earlier driver failure: when the driver also throws, the take's `error` and the thrown error are the driver's, with the frames written before the frame failure still listed. (Existing precedence in `recordTake`: a later failure is only recorded when no failure exists yet.)

## Design decisions

- Capture the first frame-write error in a `frameFailure` variable inside the frame chain and let each chain link resolve instead of rejecting, so the promise returned from `onFrame` never rejects under either delivery style and no rejected promise is ever left without a handler. The existing `await frameChain` after the screencast stop then assigns it with the same `failure ??=` precedence it has today, after the driver/finish failure and the stop failure.
- Check the captured failure at the head of each chain link and return without writing once a failure exists, preserving today's stop-at-first-failure chain semantics (a later link currently awaits the rejected previous link and never writes) while making the chain itself non-rejecting.
- Keep the failure's identity from `writeFileSync` unchanged (wrapped only through the module's existing `asError` when assigned, as the driver and stop failures already are), so the one-line `error` in `take.json` is the operating system's write error naming the frame file, exactly as the later `await frameChain` catch would have recorded it.
- Make the frame-write failure deterministic in tests by pre-creating the failing frame's path as a directory inside the scratch output directory, so `writeFileSync` to that path throws, and deliver the failing frame fire-and-forget followed by a real timer wait in the driver, so an unobserved rejection has a full event-loop turn to surface before the driver continues. No production seam or injected writer is added.
- State the frame-write failure in the `Recording a take` section of `product/specs/demo-videos.md` beside the other post-screencast failures. No command, flag or key binding changes, so no help page changes, and neither documentation tree is edited.

## Preserved behavior

1. A successful take still writes every frame in arrival order and returns the finished timeline's `start`, `end` and `clips` with no `error`; the representative existing test is 'records the --log take at 2560x1600 mobile with hidden labels, tab-strip readiness and inspect helpers' in `scripts/demo-video/recorder.test.mjs`, and it guards against the non-rejecting chain dropping, reordering or mislisting frames on the happy path.
2. A driver that throws after its first `say` still leaves the snapshot take with the driver's error, the screencast stopped before the session closes, and exactly one opener and driver call; the representative existing test is 'leaves the snapshot take when the driver throws after its first say' in `scripts/demo-video/recorder.test.mjs`, and it guards against the frame-failure capture reviving a failed take or changing the snapshot source.
3. A successful driver that captured zero frames still fails with `recorded take has no frames` and an empty `frames` list; the representative existing test is 'fails a successful driver that captured zero frames, with snapshot start and clips' in `scripts/demo-video/recorder.test.mjs`, and it guards against an empty frame list being reported as success once frame failures are captured separately.

## Assumptions

1. `scripts/demo-video/recorder.mjs:129` settles that the chain link is built by awaiting the previous link and calling `writeFileSync` inside an async function whose promise is stored in `frameChain` and returned from `onFrame`, in `"frameChain = (async () => {"` with `"writeFileSync(path.join(outputDirectory, file), frame.data);"` at `:131`.
2. `scripts/demo-video/recorder.mjs:154` settles that `frameChain` is first awaited by `recordTake` only after the driver finishes and the screencast stops, in `"await frameChain;"` inside a try whose catch assigns `failure ??= asError(error)` at `:157` — the precedence a captured frame failure must keep.
3. `scripts/demo-video/recorder.test.mjs:68` settles that the fake page's `emitFrame` returns the callback's promise to the test driver (`"return fakePage.onFrame({ data, timestamp, viewportWidth: 2560, viewportHeight: 1600 });"`), so every existing driver case awaits each frame and observes a write rejection itself; a fire-and-forget delivery must be written explicitly in the new driver bodies.
4. `scripts/demo-video/recorder.mjs:159` settles that the zero-frame failure applies only when no failure exists yet, in `"if (failure === null && frames.length === 0) failure = new Error('recorded take has no frames');"`, so a first-frame write failure with an empty `frames` list must report the write error, not the zero-frame error.

## Existing functionality

1. `scripts/demo-video/recorder.mjs:80` `asError` normalizes a thrown value to an `Error`; the existing driver, stop and frame-chain catches already route through it, and the captured frame failure reuses it at assignment.
2. `scripts/demo-video/recorder.mjs:148` already stops the screencast after the driver/finish attempt and records a stop failure only when no failure exists yet; the frame failure joins after it in the same order, before `take.json` is written at `:178`.
3. `scripts/demo-video/timeline.mjs:143` `snapshot` is the existing failure-path source of `start` and partial `clips`; a frame-failure take is a post-screencast failure and reuses it unchanged.
4. `scripts/demo-video/recorder.test.mjs:65` `makeFakePage` and its `emitFrame` are the existing fake delivery seam; the new cases reuse them with a directory pre-created at the failing frame's path and a timer wait in the generated driver body, needing no new harness.

## Implementation steps

1. In `scripts/demo-video/recorder.mjs`, make the frame chain non-rejecting: add a captured first-failure variable beside `frames`/`frameChain`, have each link return early without writing when a failure is already captured, wrap the `writeFileSync` and `frames.push` in a catch that records the first failure, and replace the post-stop `try { await frameChain } catch` block with a plain await followed by assigning the captured failure only when no earlier failure exists. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `scripts/demo-video/recorder.test.mjs`, add the three fire-and-forget frame-failure cases named in the Tests section to the post-screencast failures describe, each pre-creating the failing frame path as a directory and delivering that frame without awaiting it. Build command: `$janissary/scripts/run.mjs check-diff`.
3. In `product/specs/demo-videos.md`, add a frame write failing as a post-screencast failure that still stops the screencast, closes the session and leaves the diagnostic take with the frames written before the failure. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `scripts/demo-video/recorder.test.mjs`: 'leaves the snapshot take when a frame write fails under fire-and-forget delivery and the driver completes' — the output directory holds a directory at `frame-0002.jpg`; the driver awaits a first frame, emits the second frame without awaiting it, waits on a real timer, says both passages, and emits a third frame without awaiting it; `recordTake` rejects with an error naming `frame-0002.jpg`, `take.json` equals the snapshot take (`start` at time zero, partial `clips` `[0, 2000]`, `end` at the stop-moment reading, `frames` listing only `frame-0001.jpg`, one-line `error` containing `frame-0002.jpg`), the first frame's bytes are on disk, no `frame-0003.jpg` exists, the screencast stops before the session closes, and opener and driver each run once (requirements 1–3). Against the current code the unawaited rejected chain link is unobserved across the timer wait, so the run reports an unhandled rejection instead of this take.
- In the same file: 'reports the frame write error rather than the zero-frame error when the only frame write fails under fire-and-forget delivery' — a directory sits at `frame-0001.jpg`; the driver emits its only frame without awaiting it, waits on a real timer, and says both passages; `recordTake` rejects naming `frame-0001.jpg` and `take.json` has an empty `frames` list with that write error, not `recorded take has no frames` (requirements 1, 2, 4's zero-frame boundary in assumption 4).
- In the same file: 'keeps the driver error when a frame write fails under fire-and-forget delivery and the driver then throws' — a directory sits at `frame-0002.jpg`; the driver awaits a first frame, emits the second without awaiting it, waits on a real timer, says the first passage, then throws `driver blew up`; `take.json`'s `error` is exactly `driver blew up` and `frames` lists only `frame-0001.jpg` (requirement 4).
- The preserved-behavior tests named above must keep passing unchanged, in particular the `--log` happy path, the driver-throws-after-first-say snapshot, and the zero-frames failure.

## Out of scope

- Retrying a failed frame write, or continuing to write later frames after a failure: the take is a failure either way, and the chain's existing stop-at-first-failure ordering is preserved.
- Changing how Playwright delivers frames, the `onFrame` result the fake page exposes, or any entry-point (`scripts/demo-video.mjs`) reporting: the entry already prints the thrown one-line error with the take path on this failure shape.
- Help pages and the user and developer documentation trees: no command, flag or key binding changes, and neither tree is edited by this fix.
- Every other pull-request backlog entry, which stays in `product/backlog/pull-request.md` untouched.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`.
2. Pre-fix check: with the new tests written but the recorder change reverted, run `npm --silent run check:diff -- --quiet` and confirm the new fire-and-forget cases fail with an unhandled rejection (or a missing diagnostic take) while the awaited happy paths still pass; restore the recorder change and confirm the check is green. The change is incomplete if the new cases pass against the rejecting chain.
