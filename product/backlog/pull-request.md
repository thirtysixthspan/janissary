<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* A failed frame write rejects the recorder's frame chain unobserved and can crash the process before the diagnostic take is written.
Severity: 4/10, Risk: 2/10
In `scripts/demo-video/recorder.mjs` the screencast `onFrame` callback builds `frameChain` as an async link that awaits the previous link and calls `writeFileSync`, returns that promise to Playwright, and `recordTake` only awaits `frameChain` after the driver finishes and the screencast stops, so a write failure on the last frame — a full disk or an unwritable output directory during a long take — leaves a rejected promise with no handler attached across the driver's remaining awaits, and Node's default unhandled-rejection behavior kills the process before the failure snapshot and `take.json` are written or the session is closed. `scripts/demo-video/recorder.test.mjs` drives frames through a fake page whose `emitFrame` returns the callback promise to the test driver, which awaits it, and no case makes a frame write fail under fire-and-forget delivery.
A recording that hits a disk or permission failure mid-take dies with an unhandled rejection stack instead of the designed failure path that stops the screencast, closes the session, and leaves a diagnostic `take.json` with the frames captured so far.


* A demo whose name starts with a hyphen can be checked, narrated and pushed but never recorded, because the record argument parser treats every leading-dash token as an unknown option.
Severity: 2/10, Risk: 1/10
`runRecord` in `scripts/demo-video.mjs` parses its arguments in a loop that sends any token starting with `-` that is not `--log` or `--url` to the usage error, so a name such as `-abc` never reaches `loadParsedDemo`, and there is no `--` separator handling either; `loadParsedDemo`'s shared `DEMO_NAME` pattern `/^[a-z0-9-]+$/` accepts a leading hyphen, and the `check`, `narration` and `push` handlers pass their single argument straight to it, so the same demo loads and runs under those subcommands while `record` can only print usage for it; `scripts/demo-video.test.mjs`'s name-boundary cases cover a digit, an internal hyphen, a one-character name, an underscore, a dot and the empty name, and no case passes a leading-hyphen name to any handler.
A demo named with a leading hyphen is silently unrecordable while its other subcommands work, and the usage line gives no hint that the name's first character is the cause.


* No record case makes screencast.stop fail, so the stop-failure handling and its precedence after a driver failure are never discriminated.
Severity: 3/10, Risk: 2/10
This misses *Covers error and empty cases*: `recordTake` in `scripts/demo-video/recorder.mjs` catches a `screencast.stop()` rejection into `failure ??= asError(error)` after the driver and finish attempt, so a stop failure alone traps a snapshot take carrying the stop error, and a stop failure after a driver failure keeps the driver error. In `scripts/demo-video/recorder.test.mjs` the fake page `screencast.stop` always resolves, and the failure cases cover a driver throw, a finish failure over an unspoken passage and zero frames, each asserting the take.json error field; no case makes stop reject, whose promised results are those same snapshot takes with the stop error alone or the earlier driver error retained. Swallowing the stop error, or overwriting an existing failure with it, passes every case.
A screencast stop failure would be reported as a successful take, or would replace the real driver error with the stop error in take.json, sending diagnosis of a failed recording in the wrong direction.


* No failure case uses a multi-line or multi-space error message, so the one-line collapsing of take and entry errors is never discriminated.
Severity: 2/10, Risk: 1/10
This misses *Covers boundaries*: `oneLine` in `scripts/demo-video/recorder.mjs` collapses whitespace runs in `failure.message` for the take `error` field, and the duplicate helper in `scripts/demo-video.mjs` does the same for caught entry messages. Every failure case in `scripts/demo-video/recorder.test.mjs` and the entry catch cases in `scripts/demo-video.test.mjs` uses a single-line, single-spaced message ('driver blew up', 'early blowup', the ffprobe message), asserted exactly in take.json or on stdout; no case throws an error whose message contains newlines or runs of spaces, whose promised result is the collapsed single-line text. Returning the message unchanged from `oneLine` passes every case.
A multi-line driver or browser error would be written verbatim into take.json and printed across lines at the entry point instead of the collapsed one-line error the take format uses.


* No entry record case succeeds or fails after the screencast, so the success lines and the take-path suffix are never discriminated.
Severity: 3/10, Risk: 2/10
This misses *Covers error and empty cases*: `runRecord` in `scripts/demo-video.mjs` prints `Recorded take with --log` or `--url`, the frame count and the take length on success, and appends `(take: temp/demos/<name>/take.json)` when a caught error carries the `takePath` that `recordTake` in `scripts/demo-video/recorder.mjs` assigns on post-screencast failures. The entry record cases in `scripts/demo-video.test.mjs` cover usage, address forms, shared loading refusals, the no-measured-duration refusal (whose error has no takePath, pinning only the empty suffix) and the ffprobe planning catch; the success takes and failure takes themselves are pinned only at the `recordTake` unit level in `scripts/demo-video/recorder.test.mjs`, which never asserts the thrown error's `takePath`. Swapping the `--log`/`--url` label, misprinting the frame count or length, dropping the suffix or its path, or deleting the `takePath` assignment passes every case.
A successful record could print the wrong address form or take length, and a failed record could omit the take.json path the user is meant to inspect, while every unit case stays green.

