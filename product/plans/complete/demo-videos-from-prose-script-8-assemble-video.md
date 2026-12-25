# Assemble the captioned MP4 from the take's frames with demo-video assemble

**Complexity: 5/10** — ~300 added production lines in 2 new units across 1 edited file, 6 requirements and 15 test scenarios (p=5.53)

Source plan: `./product/plans/complete/demo-videos-from-prose-script.md`. This is subplan 8 of 12; it depends on `demo-videos-from-prose-script-7-record-take.md` (`take.json` with start, end, clip offsets and frame times, plus the frame JPEGs), `demo-videos-from-prose-script-2-script-check.md` (the parser's flattened passage/clip text), and `demo-videos-from-prose-script-4-narration-plan.md` (clip hash names and measurable durations). It adds the `assemble` subcommand to the entry point subplan 2 created.

## Goal

Encode the recorded frames once into the finished H.264/AAC MP4 with the narration clips mixed in at their recorded start times and the captions carried as a switchable track, prove the output matches the take to within 100 ms, and only then delete the frames.

## Requirements

1. The video is an H.264 and AAC MP4 with each clip placed at its recorded start time. ("places each clip at its recorded start time and writes an H.264 and AAC MP4")
2. Audio lines up with the picture to within 100 ms. ("audio lines up with the picture to within 100 ms"; shared with subplan 7, which supplies one-clock timestamps)
3. WebVTT captions are made from the voiceover text, one caption per sentence, with the clip's time shared out among its sentences by length. ("WebVTT captions made from the same voiceover text"; user answer: "One caption per sentence") A clip's time is its own span from its recorded start to its end (start plus its measured duration), not the stretch to the next clip's start, so no caption lingers through a following hold or action gap.
4. The MP4 carries the captions as a track a player can switch on, plus the same captions as the separate `captions.vtt` file. (user answer: "In the MP4 as a track, plus the file")
5. The video ends when the last clip and the last action have both finished (shared with subplans 6–7: the take end is already the later of those two, and this subplan pads the picture and the mix to that end read from `take.json`).
6. A failed step stops the build before the release, and the output stays in `temp/demos/<name>/` (shared with subplan 11, whose task stops on this subcommand's non-zero exit; on any failure here the frame files are kept, not deleted, and any MP4 `ffmpeg` leaves also stays in `temp/demos/<name>/` for diagnosis).

## Design decisions

- The encoder runs once at 30 frames a second: at each thirtieth-of-a-second tick the picture is the latest recorded frame at or before that tick. Frames before time zero contribute only the last one at or before it, held from the start; if no frame is at or before time zero, the earliest frame is held from the start instead. The last frame is held to the take end (take end minus take start). Frames are fed through a generated concat list carrying each frame's duration derived from its recorded time — never as a fixed-rate numbered sequence, because screencast frame times are irregular. No `preset` is named, so the `libx264` default applies; quality is constant rate factor 18 with `yuv420p` and `+faststart`, and the audio is AAC. The output is overwritten on a rerun (`-y`), because the frames survive a failed attempt precisely so assembly can be retried.
- Clips are placed with `adelay` at their recorded start offsets (in whole milliseconds, unscaled) and mixed with `amix` at `normalize=0`, because with scaling on a clip's volume depends on how many others are still pending (the source plan measured a 6 dB drop). The mix is padded with silence and trimmed to exactly the take duration, so silence — including `hold` pauses from subplans 2 and 6 and the gaps where actions run between clips — is just unplaced time.
- Captions are generated per clip from the parser's flattened text, with the clip span defined as its recorded start to its end (start plus measured duration) for every clip, including the last; a hold or action gap after a clip gets no caption, and the next clip's captions begin at its own recorded start. Within a clip, the span is shared among its sentences in proportion to their lengths, cues are contiguous, and the last cue ends exactly at the clip end. A sentence ends after `.`, `!` or `?` when followed by whitespace or the end of the text, except that a `.` between two digits does not end one; any remaining fragment, including a passage with no end punctuation at all, is a final sentence, and empty fragments are dropped. Cue text has internal whitespace, including line breaks from a multi-line passage, collapsed to single spaces. `assemble` writes this as `captions.vtt` beside the MP4 in `temp/demos/<name>/` before encoding and feeds that same file to `ffmpeg`; no change to subplan 5's `push` is needed, because its captions arm already copies a waiting `temp/demos/<name>/captions.vtt` (fixture-tested there before this subplan lands), and subplan 9 later releases it as `<name>.vtt`.
- The captions enter the MP4 as its subtitle stream encoded with the `mov_text` codec, mapped exactly once with its disposition set to none, so the track is switchable and off by default rather than burned in or auto-shown.
- `assemble` checks its own output before reporting success: it fails unless `ffprobe` finds exactly one H.264 video stream at 2560×1600, exactly one AAC audio stream and exactly one subtitle stream whose codec is `mov_text`, with the picture duration and the sound duration each within 100 ms of the take duration and of each other. Frame files — only the frame JPEGs named in `take.json` — are deleted only after that passes; `take.json`, the clips in `narration/`, `captions.vtt` and the MP4 remain either way. On failure the run exits non-zero naming the failed check and stops before release.
- Input resolution happens before any encoding, and fails the run (frames kept) when it cannot be completed exactly: `assemble` re-parses `demos/<name>/script.md` with subplan 2's parser for the flattened clip texts in order, resolves each clip's hash name through subplan 4's naming to `demos/<name>/narration/<hash>.mp3` or, failing that, the waiting `temp/demos/<name>/narration/<hash>.mp3`, and zips those clips in script order against `take.json`'s clip offsets in order. A count mismatch (for example the script was edited after recording), a missing clip file, an unmeasurable clip duration, or a take with no clips fails naming the clip or the counts. Durations are measured at assembly time with `ffprobe`, because `take.json` holds clip starts, not durations; placement still uses the recorded starts, never the measured lengths.
- The shipped script uses only Node built-ins and argument-array process calls for `ffmpeg`/`ffprobe` with the child's stderr named on error, following the repository's existing ffmpeg pattern, because sandboxed workspaces can't read the installation's `node_modules`. The extraction pattern's timeout does not transfer: encoding a full take can far exceed a single-frame extraction, so this module sets no encode timeout of its own. `ffmpeg`/`ffprobe` presence was already checked start-to-finish by `pull` (subplan 3); if either has vanished by assembly time, the run still fails cleanly naming the missing tool.

## Preserved behavior

None found

## Assumptions

1. A script name resolves to `scripts/<name>.mjs` with no runner change: `scripts/run.mjs:23` ``const candidates = [`${name}.mjs`, `${name}.sh`, name]``, so creating `scripts/demo-video.mjs` (subplan 2) is what this subplan extends.
2. Calling `ffmpeg` as an argument array with no shell is the settled pattern: `src/plugins/video/snapshot-ffmpeg.ts:10` `export const extractFrame` and `:11` `execFile('ffmpeg', [`.

## Existing functionality

1. `src/plugins/video/snapshot-ffmpeg.ts:10` `extractFrame` and `:11` `execFile('ffmpeg', [` are the pattern for the argument array and for rejecting with the child's stderr (`:16` `reject(Object.assign(error, { stderr }))`); the assemble module follows it for both `ffmpeg` and `ffprobe`, without its timeout value.
2. `scripts/run.mjs:23` ``const candidates = [`${name}.mjs`, `${name}.sh`, name]`` resolves the entry point name, so the `assemble` subcommand is plain dispatch inside `scripts/demo-video.mjs`, the file subplan 2 created.

## Implementation steps

1. Add `scripts/demo-video/captions.mjs`: a pure module taking ordered clip entries (flattened text, recorded start offset in milliseconds, measured duration in milliseconds) and returning the WebVTT text — sentence splitting and the proportional, contiguous cue timing decided above, with each clip's last cue ending at its own end. It does no file or process work. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Add `scripts/demo-video/assemble.mjs`: given the demo name and workspace root, it reads `temp/demos/<name>/take.json` (start, end, clip offsets, frame entries pairing each JPEG with its time), re-parses the script and resolves and measures the clips as decided above, writes `captions.vtt` from step 1, builds the concat list with per-frame durations, runs the single `ffmpeg` invocation (30 fps frame repeat from the recorded frame times with the pre-zero and last-frame rules, `libx264` CRF 18 `yuv420p` `+faststart`, per-clip `adelay` at its recorded offset, `amix` at `normalize=0` padded and trimmed to the take duration, the captions file mapped once as the `mov_text` subtitle with disposition none), then runs the `ffprobe` self-check (exactly one 2560×1600 H.264 stream, one AAC stream, one `mov_text` subtitle stream, picture and sound durations within 100 ms of each other and of the take), deleting the frame JPEGs only when the check passes. The child-process calls sit behind one injectable runner seam so tests replace only that call. Keeping captions in step 1's module is the extraction that keeps both new modules under the 200-line limit. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Wire `assemble <name>` into `scripts/demo-video.mjs` as dispatch only: it calls step 2's module for the named demo, prints short plain lines (output path, duration) on success, and exits non-zero with one problem line on any failure, frames kept. Update `product/specs/demo-videos.md` with the assembling behavior and pin the dispatch, its usage text and the subcommand listing in `scripts/demo-video.test.mjs`. Build command: `$janissary/scripts/run.mjs check-diff`.

Each step is green alone: step 1 is pure and test-covered before any take exists; step 2 is covered against fixture takes in a scratch `temp/demos/<name>/` tree with only the `ffmpeg`/`ffprobe` process call replaced; step 3 only dispatches.

## UI design

1. **The picture.** What the viewer sees is subplan 7's picture as encoded: twice-size app, pointer and click marks, no labels, sharp terminal text at CRF 18. Captions are off until the viewer turns the track on, show only while their clip is speaking (never through a following hold or action gap), and the same text is in the separate `captions.vtt`.
2. **Command output.** `assemble` prints short plain lines (output path, duration) and one problem line non-zero on failure, naming the stage that failed — input resolution and the clip or counts it could not resolve, the encode, or which self-check `ffprobe` disagreed on.

## Tests

- `scripts/demo-video/captions.test.mjs`: one caption per sentence in order; a clip's span shared among its sentences by length with hand-worked cue boundaries; a passage with no end punctuation becomes one caption, and a trailing fragment after a punctuated sentence becomes the final caption; a decimal point between digits does not split a sentence; multi-line flattened text yields single-line cue text; the last cue of a clip ends at that clip's end and the next clip's first cue begins at its recorded start, with no cue spanning the hold or action gap between them (requirement 3).
- `scripts/demo-video/assemble.test.mjs`: frames repeat by their recorded times (not a fixed rate) with the last frame at or before time zero held from the start and the last frame held to the take end; an earliest frame after time zero is held from the start; clip offsets reach the audio filter unscaled (`adelay` with `amix` `normalize=0`) with the mix padded and trimmed to the take duration; the captions file is mapped once as a `mov_text` subtitle with disposition none; passing output deletes only the frame JPEGs while the MP4, `captions.vtt`, `take.json` and clips remain; an `ffmpeg` failure, a probe result with a missing, wrong-codec or wrong-sized stream (subtitle codec included), a length more than 100 ms from the take or from the other stream, and an unresolvable input (missing clip, clip-offset count mismatch, unmeasurable duration) each fail while the frame files remain (requirements 1, 2, 4–6). `ffmpeg`/`ffprobe` calls replace only the process call.

## Out of scope

- Recording (subplan 7), committing captions (subplan 5's arm, which needs no change for this subplan and is exercised by the build task in subplan 11 after assembly), releasing the MP4 and its `<name>.vtt` (subplan 9).
- Burning captions into the picture: the track is switchable and off by default.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`.
2. Assemble a real take from subplan 7's verification (its frames are still in place), then probe the result: expect exactly one H.264 stream at 2560×1600, one AAC stream and one `mov_text` subtitle stream, picture and sound within 100 ms of the take end, and the frame JPEGs gone while `take.json`, `captions.vtt` and the MP4 remain. Play the MP4 with captions switched on: expect each caption to appear with its clip's words and clear by the clip's end, with no caption during a hold. The change is incomplete if the self-check can pass on a wrong-sized, wrong-codec or short output.
