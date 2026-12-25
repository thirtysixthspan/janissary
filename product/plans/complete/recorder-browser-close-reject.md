# Pin a rejecting browser close during recorder cleanup

**Complexity: 1/10** — 0 added production lines, 0 production files, 3 requirements, 2 scenarios (p=2.96)

## Goal

Prove that a browser connection which is already gone at recorder cleanup does not replace either outcome of a recording: a successful take is still returned and a driver failure is still the error thrown with its take written. The production branch already swallows that cleanup error, but no case in `scripts/demo-video/recorder.test.mjs` makes `browser.close` reject, so removing the swallow passes every case.

## Requirements

1. When recording succeeds and the browser close rejects, `recordTake` still resolves with the exact successful take, `take.json` holds that same take with no `error`, and the close is still attempted after `session.close`.
2. When the driver throws after the screencast starts and the browser close rejects, `recordTake` still throws the original driver error with its `takePath`, `take.json` still holds the snapshot take carrying that driver error and its frames, and the browser close is still attempted after `session.close`.
3. The close rejection is a distinctive error, so either new case fails if that cleanup error escapes or replaces the recording outcome.

## Design decisions

- Extend the existing fake opener seam with an optional browser-close error, recorded before it is thrown so call-order assertions still see the attempt, following the existing `stopError` seam for screencast stop failures.
- Add one happy-path case and one driver-failure case to `scripts/demo-video/recorder.test.mjs`; make no production change, because `scripts/demo-video/recorder.mjs` already returns the take or rethrows the failure after swallowing the close error.
- State the ignored cleanup failure in the Recording a take section of `product/specs/demo-videos.md`, because it decides whether a completed or failed take is reported.
- Remove only the resolved first entry from `product/backlog/pull-request.md`, leaving the remaining entry byte-for-byte unchanged.

## Preserved behavior

1. A successful recording still closes the session then the browser and returns the finished take written to `take.json`; the regression to avoid is a cleanup error replacing that return, pinned by the existing test `records the --log take at 2560x1600 mobile with hidden labels, tab-strip readiness and inspect helpers`.
2. A driver failure after the screencast still stops the screencast, closes the session then the browser, writes the snapshot take, and throws the driver error with `takePath`; the regression to avoid is a cleanup error replacing that failure, pinned by the existing test `leaves the snapshot take when the driver throws after its first say`.

## Assumptions

1. `scripts/demo-video/recorder.mjs:190` `await session.browser?.close?.();` is inside the `try` at `scripts/demo-video/recorder.mjs:190` whose catch at `scripts/demo-video/recorder.mjs:192` `// The connection can already be gone; the take is already written either way.` deliberately swallows cleanup failures.
2. `scripts/demo-video/recorder.test.mjs:114` `close: async () => {` in `makeOpener` always resolves after recording `browser.close`, so no existing case can discriminate the catch.

## Existing functionality

1. `scripts/demo-video/recorder.test.mjs:127` `setupFake` already threads a `stopError` option into `makeFakePage`, whose screencast stop at `scripts/demo-video/recorder.test.mjs:98` `if (stopError !== null) throw stopError;` is the pattern the browser-close seam follows.
2. `scripts/demo-video/recorder.test.mjs:175` `readTake` reads the written `take.json`, and `methods()` at `scripts/demo-video/recorder.test.mjs:174` derives the recorded call order used by the existing happy-path and driver-failure ordering assertions.

## Implementation steps

1. Thread an optional browser-close error through `setupFake` and `makeOpener` in `scripts/demo-video/recorder.test.mjs`: the fake `browser.close` still records its call, then throws that error when one is supplied. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Add the happy-path case from requirement 1 and the driver-failure case from requirement 2, asserting the exact take or driver error, `takePath` on the failure, the written `take.json`, and `session.close` before `browser.close`. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Add the ignored-cleanup-failure outcome to the Recording a take section of `product/specs/demo-videos.md`. Build command: `$janissary/scripts/run.mjs check-diff`.
4. Remove the resolved entry whole from `product/backlog/pull-request.md`, leaving the other entry unchanged, and move this plan to complete. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `scripts/demo-video/recorder.test.mjs`: a successful take with a rejecting browser close resolves with the exact take, written `take.json` and no `error` (requirement 1), and a driver failure with a rejecting browser close throws the original driver error with `takePath` and the snapshot take written (requirement 2); both use a distinctive close error (requirement 3).

## Out of scope

- Any production change to `recordTake` or to session closing.
- The remaining entry in `product/backlog/pull-request.md` about release asset ids.
- User and developer documentation trees and help pages, which do not describe this internal cleanup.

## Verification

- Run `$janissary/scripts/run.mjs check-diff` (via `npm --silent run check:diff -- --quiet`); it must pass lint and the recorder tests.
- Mutation check: temporarily remove the try/catch swallow around the browser close in `scripts/demo-video/recorder.mjs` and rerun the diff check; exactly the two new cases must fail, the happy-path case with the close error instead of the take and the driver-failure case with the close error instead of the driver error. Restore the file byte-identical to the starting head and rerun the diff check green, confirming `git diff` shows no production change.
