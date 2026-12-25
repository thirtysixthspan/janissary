# Pin one-line collapsing of multi-line record error messages

**Complexity: 1/10** — 0 added production lines in 0 production files, 2 requirements and 2 scenarios (p=2.76)

## Goal

No failure case uses a multi-line or multi-space error message, so the one-line collapsing of take and entry errors is never discriminated: returning the message unchanged from either `oneLine` helper would pass every existing case in `scripts/demo-video/recorder.test.mjs` and `scripts/demo-video.test.mjs`, because each asserted message is already single-line and single-spaced (recorded pull-request backlog entry: "No failure case uses a multi-line or multi-space error message, so the one-line collapsing of take and entry errors is never discriminated."). Both helpers already collapse whitespace runs to single spaces and trim, so a multi-line driver or browser error already becomes the promised one-line take `error` and the one printed problem line; this fix adds the missing cases that pin those promised results, with no production change unless a case exposes a fault.

## Requirements

1. When the driver throws after the screencast started, with an error message containing newlines, runs of spaces and a tab, and leading and trailing whitespace, `recordTake` still rejects with that original message unchanged and carrying the take path, while the snapshot `take.json` holds the collapsed one-line `error` (single spaces, trimmed), with the snapshot `start` and partial `clips`, the stop-moment `end` and the captured `frames` exactly as the single-line driver-throws case leaves them. (Backlog entry evidence: "no case throws an error whose message contains newlines or runs of spaces, whose promised result is the collapsed single-line text".)
2. When `record` through the runner fails with a thrown message containing newlines, runs of spaces and a tab, and leading and trailing whitespace, it prints exactly the collapsed one-line message to stdout, prints nothing to stderr, exits non-zero, and writes no take for that pre-screencast failure. (Backlog entry evidence: "a multi-line driver or browser error would be ... printed across lines at the entry point instead of the collapsed one-line error the take format uses".)

## Design decisions

- Make no production change in advance: `oneLine` in `scripts/demo-video/recorder.mjs` and the duplicate `oneLine` in `scripts/demo-video.mjs` already return `String(text).replaceAll(/\s+/g, ' ').trim()`, and the recorder already writes `error: oneLine(failure.message)` while the entry already prints `oneLine(error.message)` in both `runRecord` catches, so both promised results already follow from the code; the missing piece is discrimination, and a new case failing against this code would be reported and fixed in place before the plan is completed rather than silently expanding scope.
- Add the recorder case to the existing `recordTake post-screencast failures` describe, beside the driver-throws cases, reusing its driver body shape (speak the first passage, emit its frame, then throw) and its exact `take.json` equality, with the thrown message holding a newline, a run of spaces, a tab and outer whitespace so returning the message unchanged from the recorder helper, dropping only newlines, or dropping only the trim each fail that one case. The thrown error itself is asserted unchanged, since collapsing is promised for the take field, not for the rejection.
- Add the entry case to the existing `demo-video record through the runner` describe in `scripts/demo-video.test.mjs`, driven through the real runner as its neighbours are: a fake `ffprobe` on `PATH` that prints a duration so narration planning succeeds, and a fake Playwright client named by `JANISSARY_PLAYWRIGHT` whose `chromium.connect` throws the multi-line message, so the failure reaches the `recordTake` catch in `runRecord` before any session exists. The session opener retries the connect once, so the surfaced message is the second throw, still the same multi-line text. Returning the message unchanged from the entry helper makes the printed stdout multi-line and fails that one case.
- Cover the entry planning catch through the same single `oneLine` definition: both `runRecord` catches call the one helper in `scripts/demo-video.mjs`, so discriminating the helper at the `recordTake` catch discriminates it for the planning catch too, and no planning failure reachable through the runner carries a multi-line message (the real `ffprobe` spawn failures are single-line Node messages). No helper is merged or moved; deduplication is not what the entry asks for.
- State the collapsing in the `Recording a take` section of `product/specs/demo-videos.md`, beside the one-line `error` promise: an error message with line breaks or runs of spaces is collapsed to one trimmed, single-spaced line in `take.json` and in the problem line `record` prints. No command, flag or key binding changes, so no help page changes, and neither documentation tree is edited.

## Preserved behavior

1. A driver that throws a single-line error after its first `say` still leaves the snapshot take with that exact error and stops the screencast before the session closes; the representative existing test is 'leaves the snapshot take when the driver throws after its first say' in `scripts/demo-video/recorder.test.mjs`, and it guards against the multi-line case changing the snapshot source or the thrown-error shape it reuses.
2. `record` when `ffprobe` cannot run still prints the thrown single-line planning message to stdout, nothing to stderr, exits 1 and writes no take; the representative existing test is 'prints the ffprobe message and exits 1 when ffprobe cannot run' in `scripts/demo-video.test.mjs`, and it guards against the entry case changing the planning catch's stream, exit code or no-take outcome.
3. A successful `--log` take still returns the finished timeline's `start`, `end` and `clips` with no `error`; the representative existing test is 'records the --log take at 2560x1600 mobile with hidden labels, tab-strip readiness and inspect helpers' in `scripts/demo-video/recorder.test.mjs`, and it guards against the new cases disturbing the success path.

## Assumptions

1. `scripts/demo-video/recorder.mjs:10` settles the recorder helper, in `"function oneLine(text) {"` returning `"String(text).replaceAll(/\s+/g, ' ').trim();"` at `:11`, so newlines, tabs and space runs all become one space and outer whitespace is dropped.
2. `scripts/demo-video/recorder.mjs:178` settles where the collapsed text lands, in `"error: oneLine(failure.message),"`, inside the snapshot take written at `:181`, while `:183` settles that the thrown failure keeps its original message and gains only `takePath`.
3. `scripts/demo-video.mjs:157` settles the entry helper, in `"function oneLine(text) {"` returning the same replacement at `:158`, and `:208` and `:226` settle its two call sites, in `"console.log(error instanceof Error ? oneLine(error.message) : 'record failed');"` for planning failures and `"const message = error instanceof Error ? oneLine(error.message) : 'record failed';"` for `recordTake` failures.
4. `scripts/e2e/session.mjs:57` settles that a failed first connect is retried once after a sleep (`"return await client.connect(endpoint);"` at `:62`), so a fake client throwing the multi-line message on every connect still surfaces that message to the entry catch.
5. `scripts/demo-video/recorder.test.mjs:344` settles the neighbouring driver-throws case just added by the stop-failure fix, in `'leaves the snapshot take when the driver throws after its first say'` at `:344` with `error: 'driver blew up'` at `:358`, whose single-spaced message is why no existing case discriminates the collapsing.

## Existing functionality

1. `scripts/demo-video/recorder.mjs:10` `oneLine` is the existing collapsing mechanism for the take `error`; the new recorder case only feeds it a message it can act on.
2. `scripts/demo-video.mjs:157` `oneLine` is the existing collapsing mechanism for both entry catches in `runRecord`; the new entry case only feeds it a message it can act on.
3. `scripts/demo-video/recorder.test.mjs:133` `writeDriverBody` and `:65` `makeFakePage` are the existing seams for a throwing driver after a successful `say` and frame, so the multi-line case needs no new harness.
4. `scripts/demo-video.test.mjs:107` `runSuccessfulPull` already points `JANISSARY_PLAYWRIGHT` at a fake client `index.js` and prepends a fake-bin directory to `PATH`, which is the existing pattern the entry case reuses for its fake `ffprobe` and fake `chromium.connect`.

## Implementation steps

1. In `scripts/demo-video/recorder.test.mjs`, in the `recordTake post-screencast failures` describe, add the multi-line driver-throws case named in the Tests section, asserting the unchanged thrown message, its take path, and the exact snapshot take with the collapsed `error`. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `scripts/demo-video.test.mjs`, in the `demo-video record through the runner` describe, add the entry case named in the Tests section: a duration-printing fake `ffprobe`, a fake Playwright client whose `connect` throws the multi-line message, and the runner invocation asserting the collapsed stdout line, empty stderr, exit 1 and no take. Build command: `$janissary/scripts/run.mjs check-diff`.
3. In `product/specs/demo-videos.md`, state in the Recording a take section that a multi-line or multi-space error message is collapsed to one trimmed, single-spaced line in `take.json`'s `error` and in the problem line `record` prints. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `scripts/demo-video/recorder.test.mjs`: 'collapses a multi-line, multi-space driver error to one line in the take' — the driver speaks the first passage, emits its frame, then throws an error whose message is leading-whitespace, `driver`, a newline, indented `blew` with a run of spaces before `up`, a tab, `badly` and trailing whitespace; `recordTake` rejects with that exact original message carrying the take path, and `take.json` equals `{ start: EPOCH, end: EPOCH, clips: [0], frames: [frame-0001.jpg at EPOCH], error: 'driver blew up badly' }`, with the stop before the session close and opener and driver each run once (requirement 1). Returning the message unchanged from the recorder `oneLine` makes the take `error` the multi-line original and fails this case, and fails no other.
- `scripts/demo-video.test.mjs`: 'prints a collapsed one-line message when the record failure message is multi-line' — a clean one-passage script, a fake `ffprobe` printing a duration, and a fake Playwright client whose `chromium.connect` throws a message with a newline, runs of spaces, a tab and outer whitespace; `record example --url http://127.0.0.1:59400/` prints exactly the collapsed line `entry blew up badly` to stdout, nothing to stderr, exits 1, and leaves no `take.json` (requirement 2). Returning the message unchanged from the entry `oneLine` prints it across lines and fails this case, and fails no other.
- The preserved-behavior tests named above must keep passing unchanged, in particular the single-line driver-throws snapshot, the entry `ffprobe` planning catch, and the `--log` happy path.

## Out of scope

- Merging the two `oneLine` helpers into one shared definition: the entry is a discrimination gap in both copies, and each copy is pinned where it is used.
- Multi-line messages through the entry planning catch specifically: both catches share the one entry helper, which the record-catch case discriminates, and no reachable planning error carries newlines.
- Changing how narration or push print their caught messages: those catches print the thrown message verbatim by their own spec promises and are untouched.
- Help pages and the user and developer documentation trees: no command, flag or key binding changes, and neither tree is edited by this fix.
- Every other pull-request backlog entry, which stays in `product/backlog/pull-request.md` untouched.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` (equivalently `npm --silent run check:diff -- --quiet`).
2. Mutation check: temporarily make the recorder `oneLine` in `scripts/demo-video/recorder.mjs` return its input unchanged, run `npm --silent run check:diff -- --quiet`, and confirm the new recorder case fails with the multi-line take `error` while the single-line cases still pass; restore it, then temporarily make the entry `oneLine` in `scripts/demo-video.mjs` return its input unchanged, rerun, and confirm the new entry case fails with multi-line stdout while the `ffprobe` planning case still passes; restore it and confirm the check is green. The change is incomplete if either mutation passes its new case.
