# Pin committed-before-waiting clip choice in demo-video assemble

**Complexity: 1/10** — 0 added production lines in 0 production files, 3 requirements and 1 scenario (p=2.81)

## Goal

No assemble case has the same clip measurable in both committed and waiting files, so the committed-first choice in `resolveClips` is never discriminated: the success case gives the first clip only a committed file and the second only a waiting file, at the same one-second duration, and the fallback case gives one clip an unmeasurable committed file with a measurable waiting file. Checking waiting first therefore passes every case, and regenerating a clip into `temp/` and then assembling would mix the waiting version into the MP4 while the committed version is the one the code intends to prefer, with its duration driving the captions, and no case would notice the swap. `resolveClips` in `scripts/demo-video/assemble.mjs` already probes the committed narration file first and records it when measurable, probing the waiting file only when the committed file is absent or unmeasurable; this fix adds the missing case that writes both files for one clip with different durations, with no production change unless the case exposes a fault.

## Requirements

1. When the same clip is measurable at both its committed and waiting files, assembly encodes the committed file, not the waiting one. (Recorded entry: "No assemble case has the same clip measurable in both committed and waiting files, so the committed-first choice is never discriminated.")
2. In that case the committed clip's measured duration drives the captions, so the clip's cue ends at its recorded start plus the committed duration, not the waiting duration. (Recorded entry: "...whose promised result is the committed path and duration in the encode arguments and captions...")
3. In that case the waiting file is not probed at all: no clip-duration probe is made for it. (Recorded entry: "...and no probe of the waiting file for that clip.")

## Design decisions

- Make no production change in advance: `resolveClips` already measures the committed file first and records it when measurable, reaching the waiting file only when that record is still null, so the promised result already follows from the code; the missing piece is discrimination, and a new case failing against this code would be fixed in place before the plan is completed rather than silently expanding scope.
- Add one dedicated case in `scripts/demo-video/assemble.test.mjs` beside the fallback case in the `assembleDemo success` describe, using the existing helpers: a one-passage script, both the committed and waiting files written for that one clip, a take with one clip offset of 250 ms, and a durations map measuring the committed file at one second and the waiting file at two seconds. The different durations are what make the committed-first choice observable; a case giving both files the same duration could not tell which file drove the captions.
- Assert the result at the boundaries the fake runner already records: the one ffmpeg call contains the committed path and not the waiting path, the written `captions.vtt` cue ends at 250 ms plus the one-second committed duration, and the list of clip-duration probe paths is exactly the committed path alone. Swapping the committed and waiting blocks in `resolveClips` fails all three assertions; probing the waiting file as well fails the probe-list assertion.
- State the pinned choice in the Assembling a take section of `product/specs/demo-videos.md`, beside the existing preference sentence: when the same clip is measurable at both places, the committed file is encoded, its measured duration drives the captions, and the waiting file is not probed. No command, flag or key binding changes, so no help page changes, and neither documentation tree is edited.

## Preserved behavior

1. A clip whose committed file is unmeasurable still falls back to a measurable waiting file in the encode inputs; the representative existing test is 'falls back to a measurable waiting clip when the committed clip is unmeasurable' in `scripts/demo-video/assemble.test.mjs`, and it guards against the new both-measurable case making the waiting file unreachable when the committed one is not measurable.
2. A clip present only at its committed file and a clip present only at its waiting file still resolve to those files, probed in script order; the representative existing test is 'repeats frames by recorded times, mixes clips at their offsets, maps captions once and deletes only frames' in `scripts/demo-video/assemble.test.mjs`, and it guards against the new case disturbing the absent-file branches either side of the preference.
3. A clip unmeasurable at its only present file still fails naming the clip file with frames kept; the representative existing test is 'fails naming a clip with no measurable duration' in `scripts/demo-video/assemble.test.mjs`, and it guards against the new case letting an unmeasurable committed file fall through silently when no waiting file exists.

## Assumptions

1. `scripts/demo-video/assemble.mjs:128` settles the committed-first measurement, in `"if (existsSync(committedPath)) {"` followed at `:130` by `"if (durationMs !== null) record = { fileName, path: committedPath, durationMs };"`.
2. `scripts/demo-video/assemble.mjs:132` settles that the waiting file is reached only when no committed record was made, in `"if (record === null && existsSync(waitingPath)) {"`.
3. `scripts/demo-video/assemble.mjs:142` settles that the chosen record's path and duration are what assembly uses, in `"entries.push({ text, startMs, durationMs: record.durationMs, fileName: record.fileName, path: record.path });"`, feeding both the encode inputs and, through `buildCaptions` at the call at `:268`, the captions.
4. `scripts/demo-video/assemble.test.mjs:52` settles that `writeClips` gives the first clip only a committed file and the second only a waiting file, and at `:245` the fallback case gives one clip an unmeasurable committed file with a measurable waiting file; no existing case writes both files for one clip.
5. `scripts/demo-video/assemble.test.mjs:68` settles that `makeRunner` measures durations from a per-path map, returning the mapped seconds for the path passed last at `:84`, so the committed and waiting files of one clip can be given different durations.
6. `product/specs/demo-videos.md:59` settles the promised preference, in `"a measurable committed clip is used in preference to a waiting one, and a waiting clip is used when the committed clip is absent or unmeasurable."`

## Existing functionality

1. `scripts/demo-video/assemble.mjs:107` `resolveClips` already implements the committed-first choice over the two narration locations at `:125` and `:126` (`committedPath` under `demos/<name>/narration/`, `waitingPath` under `temp/demos/<name>/narration/`); the new case drives it through `assembleDemo` rather than testing a copy.
2. `scripts/demo-video/assemble.test.mjs:68` `makeRunner` already replaces only the `ffmpeg`/`ffprobe` process call, records every call at `:77`, and accepts a per-path durations map, so the new case needs no new harness; the clip-duration probes are identifiable exactly as the success case identifies them at `:182`.
3. `scripts/demo-video/assemble.test.mjs:250` the fallback case already builds a per-path durations map with a `null` committed duration and a measurable waiting one; the new case mirrors it with both paths measurable at different durations.
4. `scripts/demo-video/assemble.test.mjs:41` `writeTake` already takes clip offsets, and `writeScript` at `:48` the script text, so a one-clip take at offset 250 needs no new fixture shape.

## Implementation steps

1. In `scripts/demo-video/assemble.test.mjs`, add the both-measurable case named in the Tests section to the `assembleDemo success` describe, beside the fallback case. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `product/specs/demo-videos.md`, extend the Assembling a take section's clip-resolution paragraph with the pinned both-measurable result. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `scripts/demo-video/assemble.test.mjs`: 'uses the committed clip and its duration when both committed and waiting files are measurable' — a one-passage script ('First clip.'), both files written for `FIRST_HASH`, a take with clips `[250]`, and durations measuring the committed file at 1 second and the waiting file at 2 seconds; it asserts the one ffmpeg call contains the committed path and not the waiting path, the captions cue is `00:00:00.250 --> 00:00:01.250`, and the clip-duration probe paths are exactly `[committedPath(FIRST_HASH)]` with no probe of the waiting file (requirements 1–3). Checking waiting first encodes the waiting path, ends the cue at 2.250, and probes the waiting path; probing both files before choosing fails the probe-list assertion.
- The preserved-behavior tests named above must keep passing unchanged.

## Out of scope

- The two remaining pull-request backlog entries, which stay in `product/backlog/pull-request.md` untouched; this fix removes only the committed-first entry.
- Any production change beyond a fault the new case exposes: `resolveClips` already states the committed-first choice at `:128`–`:135`.
- Clip resolution outside the both-measurable case — the absent-file, unmeasurable-committed and unmeasurable-everywhere branches — except as preserved behavior.
- Help pages and the user and developer documentation trees: no help page describes `demo-video`, and neither tree is edited by this fix.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` (run as `npm --silent run check:diff -- --quiet` during development).
2. Mutation checks, each restored afterwards with the check green again and `scripts/demo-video/assemble.mjs` byte-identical to the starting head: swapping the committed and waiting blocks in `resolveClips` so waiting is checked first fails exactly the new case (waiting path in the encode, cue ending at 2.250, waiting path probed) while the success and fallback cases still pass; measuring the waiting file even when the committed one is measurable fails exactly the new case on its probe-list assertion. The change is incomplete if either mutation passes the new case.
