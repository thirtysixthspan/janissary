# Pin assemble self-check failures for streams, audio and ffprobe output

**Complexity: 2/10** — 0 added production lines in 0 production files, 4 requirements and 8 scenarios (p=3.52)

## Goal

No assemble self-check case breaks the video or audio stream count, the audio codec, the audio duration tolerance, a stream duration, or the ffprobe output itself, so deleting those checks in `scripts/demo-video/assemble.mjs` would pass every existing case while a defective MP4 — two video streams, a wrong audio codec, drifting audio, a missing duration, or an unprobeable output — was kept as a successful assembly and its frames deleted. `validateProbe` already fails on each of those shapes and `probeOutput` already fails distinctly when the stream probe throws or returns non-JSON; this fix adds the missing cases that pin those promised messages with frames kept, with no production change unless a case exposes a fault.

## Requirements

1. An output with a video or audio stream count other than one, or an audio stream whose codec is not `aac`, fails the self-check naming the found count or the found codec, keeping the frames. (Recorded entry: "No assemble self-check case breaks the video or audio stream count, the audio codec ...")
2. An audio duration more than 100 ms from the take duration, with the video duration within tolerance, fails the self-check naming the audio duration and the take duration, keeping the frames. (Recorded entry: "... the audio duration tolerance ... breaks only the audio tolerance")
3. A video or audio stream with a missing or invalid duration fails the self-check naming that stream as having no duration, keeping the frames. (Recorded entry: "... a stream duration ... removes a stream duration")
4. A stream probe that throws, or that returns non-JSON, fails the self-check distinctly — naming that `ffprobe` could not probe the output, or that its output is not JSON — keeping the frames. (Recorded entry: "... or the ffprobe output itself ... makes the stream probe throw or return non-JSON", and "`probeOutput` fails distinctly when ffprobe throws or returns non-JSON")

## Design decisions

- Make no production change in advance: `validateProbe` already checks both counts, the audio codec, both stream durations and the audio-versus-take tolerance, and `probeOutput` already wraps a thrown probe error and a JSON parse failure in their own messages, so each promised result already follows from the code; the missing piece is discrimination, and a new case failing against this code would be fixed in place before the plan is completed rather than silently expanding scope.
- Add the six stream mutations to the existing `probeCases` array in `scripts/demo-video/assemble.test.mjs`, beside the subtitle, video-codec, video-size and video-tolerance cases that already use its loop: a second video stream, a second audio stream, a non-`aac` audio codec, an audio-only duration breach, a missing video duration, and an invalid (`0`) audio duration. Each mutation leaves every earlier check in `validateProbe` passing and every later one unreached, so its expected message names exactly the broken check and deleting that check changes the outcome.
- Extend the existing `makeRunner` fake with stream-probe-only seams — a thrown error and a raw stdout text — so the two `probeOutput` cases fail at the self-check probe after the fake encode, while the clip-duration probes the fake also serves keep returning their durations. A thrown probe error reuses the existing `errorWith` helper and is not an `ENOENT`, so it takes the wrapped could-not-probe path rather than the missing-tool path.
- Assert each new case through `assembleDemo` with the exact self-check message and `expectFramesRemain`, matching the neighbouring probe cases; no runner case is added, because the entry already prints one problem line for encode and probe failures of the shapes it covers and this entry is about which checks exist.
- State the newly pinned failures in the Assembling a take section of `product/specs/demo-videos.md`, beside the existing exactly-one-stream and 100 ms promises: extra video or audio streams, a non-AAC audio stream, audio more than 100 ms from the take, a stream with no usable duration, and `ffprobe` output that cannot be probed or is not JSON each fail naming that check, with frames kept. No command, flag or key binding changes, so no help page changes, and neither documentation tree is edited.

## Preserved behavior

1. A probe exactly 100 ms from the take duration still passes and deletes only the frames; the representative existing test is 'passes a probe exactly 100 ms from the take duration' in `scripts/demo-video/assemble.test.mjs`, and it guards against the new audio-tolerance case tightening the tolerance boundary.
2. The existing probe failures — a missing subtitle stream, a wrong video codec or size, a wrong subtitle codec, a video duration more than 100 ms from the take, and picture and sound more than 100 ms apart — still fail with their messages and frames kept; a representative existing test is 'fails while keeping frames on a missing subtitle stream' in `scripts/demo-video/assemble.test.mjs`, and it guards against the new mutations changing check order or messages.
3. An encode failure still names the `ffmpeg` stderr and keeps the partial MP4, and a missing `ffprobe` at clip-measurement time still names `ffprobe` as missing from `PATH`; the representative existing tests are 'fails naming the ffmpeg stderr, keeping frames and the partial MP4' and 'fails naming ffprobe when ffprobe is missing at measurement time' in `scripts/demo-video/assemble.test.mjs`, and they guard against the new stream-probe seams leaking into the encode or duration-probe paths.

## Assumptions

1. `scripts/demo-video/assemble.mjs:228` settles the video count check, in `"if (videos.length !== 1) fail(`expected exactly one video stream, found ${videos.length}`);"`.
2. `scripts/demo-video/assemble.mjs:234` settles the audio count and codec checks, in `"if (audios.length !== 1) fail(`expected exactly one audio stream, found ${audios.length}`);"` and `"if (audios[0].codec_name !== 'aac') fail(`audio stream codec is ${audios[0].codec_name ?? 'missing'}, expected aac`);"` at `:235`.
3. `scripts/demo-video/assemble.mjs:241` settles the stream-duration guard, in `"if (!Number.isFinite(seconds) || seconds <= 0) fail(`${label} stream has no duration`);"`, called for the video at `:244` and the audio at `:245`.
4. `scripts/demo-video/assemble.mjs:249` settles the audio-versus-take tolerance, in `"if (Math.abs(soundMs - durationMs) > DURATION_TOLERANCE_MS) {"`, so an audio-only breach at 3200 ms against a 3000 ms take and a 3000 ms video fails there before the picture-versus-sound check at `:252`.
5. `scripts/demo-video/assemble.mjs:212` settles the thrown-probe wrap, in `"throw new Error(`assemble self-check failed: ffprobe could not probe the output (${errorDetail(error)})`, { cause: error });"`, and `:217` settles the non-JSON failure, in `"throw new Error('assemble self-check failed: ffprobe output is not JSON');"`.
6. `scripts/demo-video/assemble.test.mjs:78` settles that the fake runner's stream probe always returns valid JSON, in `"return { stdout: JSON.stringify(probe), stderr: '' };"`, for the one-video, one-audio, one-subtitle `validProbe` at `:57`.
7. `product/specs/demo-videos.md:63` settles the promised self-check, in `"it fails unless `ffprobe` finds exactly one H.264 video stream at 2560×1600, exactly one AAC audio stream and exactly one `mov_text` subtitle stream, with the picture and sound durations each within 100 ms of the take duration and of each other."`

## Existing functionality

1. `scripts/demo-video/assemble.test.mjs:466` `probeCases` is the existing mutation loop: each entry mutates a `validProbe()` and asserts its exact message with frames kept, so the six new stream cases join it without a new harness.
2. `scripts/demo-video/assemble.test.mjs:68` `makeRunner` already seams `encodeError` and `durationError` at the process boundary; the stream-probe thrown error and raw text join it the same way, scoped to the `stream=` probe branch at `:78`.
3. `scripts/demo-video/assemble.test.mjs:99` `errorWith` already builds the thrown probe error with stderr for `errorDetail` to collapse into the wrapped message.
4. `scripts/demo-video/assemble.test.mjs:107` `expectFramesRemain` already asserts every frame file survives a failed assembly.

## Implementation steps

1. In `scripts/demo-video/assemble.test.mjs`, add the six stream cases named in the Tests section to the existing `probeCases` array in the `assembleDemo encode and self-check failures` describe. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `scripts/demo-video/assemble.test.mjs`, extend `makeRunner` with stream-probe error and raw-text options used only by the `stream=` branch, and add the two `probeOutput` cases named in the Tests section beside the probe-case loop. Build command: `$janissary/scripts/run.mjs check-diff`.
3. In `product/specs/demo-videos.md`, add the newly pinned self-check failures to the Assembling a take section's self-check paragraph. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `scripts/demo-video/assemble.test.mjs`: 'fails while keeping frames on two video streams' — the valid probe with a second copy of its video stream; it rejects with `assemble self-check failed: expected exactly one video stream, found 2` and keeps frames (requirement 1). Deleting the video count check lets the first stream pass every later check, succeeds and deletes frames.
- `scripts/demo-video/assemble.test.mjs`: 'fails while keeping frames on two audio streams' — the valid probe with a second copy of its audio stream; it rejects with `assemble self-check failed: expected exactly one audio stream, found 2` and keeps frames (requirement 1). Deleting the audio count check succeeds likewise.
- `scripts/demo-video/assemble.test.mjs`: 'fails while keeping frames on a wrong audio codec' — the valid probe with the audio codec set to `mp3`; it rejects with `assemble self-check failed: audio stream codec is mp3, expected aac` and keeps frames (requirement 1). Deleting the audio codec check succeeds.
- `scripts/demo-video/assemble.test.mjs`: 'fails while keeping frames on an audio duration more than 100 ms from the take' — the valid probe with only the audio duration set to `'3.200'` against the 3000 ms take; it rejects with `assemble self-check failed: audio duration 3200 ms is more than 100 ms from the take duration 3000 ms` and keeps frames (requirement 2). Deleting the audio-versus-take check reaches the picture-versus-sound check instead and fails with that message.
- `scripts/demo-video/assemble.test.mjs`: 'fails while keeping frames on a video stream with no duration' — the valid probe with the video duration removed; it rejects with `assemble self-check failed: video stream has no duration` and keeps frames (requirement 3). Dropping the stream-duration guard lets the missing duration round to `NaN`, pass every tolerance comparison and succeed.
- `scripts/demo-video/assemble.test.mjs`: 'fails while keeping frames on an audio stream with an invalid duration' — the valid probe with the audio duration set to `'0'`; it rejects with `assemble self-check failed: audio stream has no duration` and keeps frames (requirement 3). Dropping the guard's non-positive side lets a zero duration fail the audio-versus-take check with a different message.
- `scripts/demo-video/assemble.test.mjs`: 'fails while keeping frames when the stream probe throws' — the fake runner throws `errorWith('probe exploded')` from the stream probe only; it rejects with `assemble self-check failed: ffprobe could not probe the output (probe exploded)` and keeps frames (requirement 4). Letting the thrown error escape unwrapped fails with its bare message.
- `scripts/demo-video/assemble.test.mjs`: 'fails while keeping frames when the stream probe returns non-JSON' — the fake runner returns `not json` from the stream probe only; it rejects with `assemble self-check failed: ffprobe output is not JSON` and keeps frames (requirement 4). Letting the parse error escape fails with the `SyntaxError` message instead.
- The preserved-behavior tests named above must keep passing unchanged.

## Out of scope

- The four remaining pull-request backlog entries, which stay in `product/backlog/pull-request.md` untouched; this fix removes only the self-check entry.
- Any production change beyond a fault a new case exposes: `validateProbe` and `probeOutput` already state the promised failures.
- Self-check branches already pinned — subtitle count and codec, video codec and size, the video-versus-take tolerance, the picture-versus-sound diff, and exactly 100 ms on the video side — except as preserved behavior.
- Help pages and the user and developer documentation trees: no help page describes `demo-video`, and neither tree is edited by this fix.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` (run as `npm --silent run check:diff -- --quiet` during development).
2. Mutation checks, each restored afterwards with the check green again and `scripts/demo-video/assemble.mjs` byte-identical to the starting head: removing the video count check fails exactly the two-video-streams case; removing the audio count check fails exactly the two-audio-streams case; removing the audio codec check fails exactly the wrong-audio-codec case; removing the audio-versus-take tolerance fails exactly the audio-duration case (with the picture-versus-sound message); removing the stream-duration guard fails exactly the two stream-duration cases; unwrapping the thrown stream-probe error fails exactly the probe-throws case; and letting the JSON parse error escape fails exactly the non-JSON case. The change is incomplete if any mutation passes its case, frames are deleted on a failed self-check, or a defective output reports success.
