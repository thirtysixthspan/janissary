# Refuse a failed take in demo-video assemble

**Complexity: 2/10** — ~4 added production lines in 1 edited file, 2 requirements and 4 scenarios (p=3.59)

## Goal

`demo-video assemble` must refuse a recorded take whose recording failed instead of silently encoding it when the failed take's clip count happens to match the script. `readTake` in `scripts/demo-video/assemble.mjs` currently validates the take's start, end and frames and returns only `{start, end, clips, frames}`, discarding the `error` field `recordTake` in `scripts/demo-video/recorder.mjs` writes on every post-screencast failure, so a driver that throws after the final `say` (or a frame write that fails after every passage was spoken) produces a take that count-matches, encodes, passes the self-check, deletes the frame JPEGs and reports success. Refusing any take carrying an `error` field, naming the recorded failure, keeps the diagnostic take intact and tells the user to re-record.

## Requirements

1. A `take.json` carrying an `error` field — the field `recordTake` writes on a post-screencast failure — is refused before clip resolution, captions, encoding or the probe self-check, even when its clip count matches the current script and its frames and times are otherwise usable; the refusal names `temp/demos/<name>/take.json` and, when the recorded error is a non-empty string after collapsing its whitespace to single spaces, that collapsed error, because the recorded backlog entry states "Assemble silently encodes a failed take whose clip count happens to match, because it never checks the take's error field."
2. The refusal writes no `captions.vtt`, concat list or MP4, makes no `ffprobe` or `ffmpeg` call, deletes no frame JPEG and leaves `take.json` in place; through the runner it prints exactly that one problem line to stdout, nothing to stderr, and exits non-zero.

## Design decisions

- Check for the `error` field in `readTake` in `scripts/demo-video/assemble.mjs` immediately after the non-object take check and before the start/end, frames and frame-shape guards: a failed take's `start` can be `null`, its `clips` partial and its `end` the stop moment, none of which is a usable-take shape to validate, so the recorded failure is the refusal that must name what happened rather than an incidental "no usable start and end".
- Refuse on the presence of the field (`'error' in take`), not on its truthiness: a successful take holds no `error` field at all, and a failure whose message collapses to nothing still left a failed take. The message is `temp/demos/<name>/take.json: recording failed` plus `: <detail>` only when the field is a string that is non-empty after the module's existing `oneLine` collapsing, following the neighbouring take-guard messages that name the take file.
- Add the refusal cases to `scripts/demo-video/assemble.test.mjs` (count-matching failed take, empty-string `error` field, and the `start: null` early-failure shape) and one runner case to `scripts/demo-video.test.mjs` beside the existing assemble success and encode-failure cases, extending the existing `writeTake`/`writeAssembleTake` fixture helpers with an optional `error` field rather than a new fixture shape.
- State the refusal in the Assembling a take section of `product/specs/demo-videos.md`: a take carrying an `error` field fails naming the take file and the recorded error before anything is encoded, with frames and `take.json` kept.

## Preserved behavior

1. A take with no `error` field still assembles, probes and deletes only the listed frame JPEGs after the self-check passes, guarded by the existing 'repeats frames by recorded times, mixes clips at their offsets, maps captions once and deletes only frames' test; the regression it must never allow is the new refusal treating a successful take as failed.
2. Clip-count mismatches, a take with no clips, and missing or unmeasurable clips still fail naming the counts or clip file with frames kept and no encode, guarded by the existing 'fails on a clip count mismatch naming both counts', 'fails when the take has no clips' and 'fails naming a missing clip file while keeping frames and making no encode call' tests; the regression it must never allow is the `error` check (absent on those fixtures) changing which input-resolution failure those takes report.
3. Encode and self-check failures still keep frames and report their stage, and the runner still prints one problem line, guarded by the existing encode-failure and probe cases in `scripts/demo-video/assemble.test.mjs` and 'prints one problem line and keeps frames when the encode fails' in `scripts/demo-video.test.mjs`; the regression it must never allow is the refusal bypassing those paths for a no-error take.

## Assumptions

1. `scripts/demo-video/assemble.mjs:83` settles that the error field is currently discarded, in `"return { start: take.start, end: take.end, clips: Array.isArray(take.clips) ? take.clips : [], frames };"`.
2. `scripts/demo-video/recorder.mjs:178` settles that every post-screencast failure writes the field, in `"error: oneLine(failure.message),"`, on the snapshot take built at `scripts/demo-video/recorder.mjs:173`.
3. `scripts/demo-video/recorder.mjs:165` settles that the success take at `scripts/demo-video/recorder.mjs:164` carries no `error` field, in `"take = { start: finished.start, end: finished.start + finished.endOffset, clips: [...finished.clips], frames };"`.
4. `scripts/demo-video/assemble.mjs:24` settles the existing one-line collapsing the refusal reuses, in `"function oneLine(text) {"`.
5. `scripts/demo-video/assemble.mjs:273` settles that `readTake` runs before clip resolution and encoding, in `"const take = readTake(outputDirectory, name);"`, so a refusal there makes no runner call and writes nothing.
6. `product/specs/demo-videos.md:59` settles that no input-resolution failure encodes or deletes a frame, in `"No failure in this resolution encodes anything or deletes a frame."`

## Existing functionality

1. `scripts/demo-video/assemble.mjs:57` `readTake` already owns every take-shape refusal naming `temp/demos/<name>/take.json:`; the `error`-field refusal joins it there, before `resolveClips` is reached from `assembleDemo`.
2. `scripts/demo-video/assemble.mjs:24` `oneLine` already collapses the recorded error detail the same way `errorDetail` collapses encoder stderr.
3. `scripts/demo-video/assemble.test.mjs:39` `writeTake` already writes a valid take fixture; extending it with an optional `error` field gives the failed-take cases without a parallel fixture.
4. `scripts/demo-video.test.mjs:901` `writeAssembleTake` already writes the runner's valid take; extending it the same way gives the runner refusal case beside the existing assemble runner cases.

## Implementation steps

1. In `scripts/demo-video/assemble.mjs`, add the `error`-field refusal to `readTake` after the non-object check: when `'error' in take`, throw the take-file recording-failed error, appending the `oneLine`-collapsed recorded error only when it is a non-empty string. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `scripts/demo-video/assemble.test.mjs`, extend `writeTake` with an optional `error` field and add the three refusal cases named in the Tests section to the input-resolution failures describe. Build command: `$janissary/scripts/run.mjs check-diff`.
3. In `scripts/demo-video.test.mjs`, extend `writeAssembleTake` with an optional `error` field and add the runner refusal case named in the Tests section beside the existing successful-assembly and encode-failure runner cases. Build command: `$janissary/scripts/run.mjs check-diff`.
4. In `product/specs/demo-videos.md`, add the failed-take refusal to the Assembling a take section's input-resolution paragraph. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `scripts/demo-video/assemble.test.mjs`: 'fails a count-matching take carrying a recorded error before any call, keeping frames and writing nothing' — a two-clip script with both clips measurable and a take holding `error: 'driver blew\n  up   badly'`, valid start/end and the default frames; it rejects with `temp/demos/example/take.json: recording failed: driver blew up badly`, makes no runner calls, writes no `captions.vtt` and no MP4, and keeps every frame and `take.json` (requirements 1 and 2). Without the refusal this take encodes, deletes its frames and succeeds.
- `scripts/demo-video/assemble.test.mjs`: 'fails a take whose error field is empty before any call, keeping frames' — the same valid count-matching take with `error: ''`; it rejects with exactly `temp/demos/example/take.json: recording failed` and keeps frames with no runner calls (requirement 1, presence boundary). A truthiness-only check lets this take encode.
- `scripts/demo-video/assemble.test.mjs`: 'fails an early failed take with no start naming the recorded error, keeping frames' — a take holding `start: null`, `end: EPOCH + 500`, `clips: []`, one frame and `error: 'driver blew up'`, the shape `recordTake` leaves when the driver throws before the first `say`; it rejects with the recording-failed error rather than the start/end guard, with no runner calls and the frame kept (requirement 1). Placing the check after the start/end guard fails this case.
- `scripts/demo-video.test.mjs`: 'prints one problem line and keeps frames when the take carrying an error is assembled through the runner' — the existing one-clip runner fixture with `error: 'driver blew up'` added; stdout is exactly `temp/demos/example/take.json: recording failed: driver blew up`, stderr empty, exit 1, both frames kept, and no MP4 or `captions.vtt` written (requirements 1 and 2).
- The preserved-behavior tests named above must keep passing unchanged.

## Out of scope

- The six remaining pull-request backlog entries, which stay in `product/backlog/pull-request.md` untouched; this fix removes only the failed-take entry.
- Any change to `recordTake`'s snapshot take shape, the narration-module duplication in `clipTexts`/`resolveClips`, the probe self-check cases, or other assemble guards.
- Help pages and the user and developer documentation trees: no help page describes `demo-video`, and neither documentation tree is edited by this fix.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` (run as `npm --silent run check:diff -- --quiet` during development).
2. Mutation checks, each restored afterwards with the check green again: deleting the `error`-field refusal makes the count-matching, empty-field, early-failure and runner cases encode or report a different failure instead of refusing; narrowing it to a truthiness check fails exactly the empty-field case; moving it after the start/end guard fails exactly the early-failure case; dropping the `oneLine` collapsing fails exactly the count-matching case. The change is incomplete if a failed take assembles, deletes frames, or reports success.
