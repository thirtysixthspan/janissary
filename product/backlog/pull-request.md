<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* No entry record case succeeds or fails after the screencast, so the success lines and the take-path suffix are never discriminated.
Severity: 3/10, Risk: 2/10
This misses *Covers error and empty cases*: `runRecord` in `scripts/demo-video.mjs` prints `Recorded take with --log` or `--url`, the frame count and the take length on success, and appends `(take: temp/demos/<name>/take.json)` when a caught error carries the `takePath` that `recordTake` in `scripts/demo-video/recorder.mjs` assigns on post-screencast failures. The entry record cases in `scripts/demo-video.test.mjs` cover usage, address forms, shared loading refusals, the no-measured-duration refusal (whose error has no takePath, pinning only the empty suffix) and the ffprobe planning catch; the success takes and failure takes themselves are pinned only at the `recordTake` unit level in `scripts/demo-video/recorder.test.mjs`, which never asserts the thrown error's `takePath`. Swapping the `--log`/`--url` label, misprinting the frame count or length, dropping the suffix or its path, or deleting the `takePath` assignment passes every case.
A successful record could print the wrong address form or take length, and a failed record could omit the take.json path the user is meant to inspect, while every unit case stays green.

