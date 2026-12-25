# Pin single-clip ffmpeg arguments in demo-video assemble

**Complexity: 1/10** — 0 added production lines in 0 production files, 2 requirements and 1 scenario (p=2.61)

## Goal

No single-clip assembly asserts the ffmpeg arguments, so a one-clip demo could be encoded with the two-clip captions index and audio mix while the whole suite stayed green. `encodeArgs` in `scripts/demo-video/assemble.mjs` already derives the captions input index and the `amix` input count from the clip entries, and the two-clip success case pins `3:0` and `amix=inputs=2`; this fix adds the one-clip case that pins `2:0` and `amix=inputs=1` with its single delayed label, with no production change unless the case exposes a fault.

## Requirements

1. A one-clip assembly maps its captions from the input after the concat picture and the one clip: the `-map` value for the subtitle track is `2:0`, exactly once, and not `3:0`. (Recorded entry: "No single-clip assembly asserts the ffmpeg arguments, so the one-clip audio mix and captions input index are never discriminated.")
2. A one-clip assembly delays its one clip by its recorded offset and mixes that one label alone: the filter is `[1:a]adelay=<offset>[a0]` followed by `[a0]amix=inputs=1:normalize=0`, padded and trimmed to the take duration. (Recorded entry: "... the one-clip cases assert only the concat list or the chosen clip path ... No case asserts the one-clip filter (`amix=inputs=1` with a single delayed label) or the captions map `2:0`.")

## Design decisions

- Make no production change in advance: `encodeArgs` already computes `captionsInput` as `clipEntries.length + 1` and the `amix` count from `clipEntries.length`, so the promised one-clip arguments already follow from the code; the missing piece is discrimination, and a new case failing against this code would be fixed in place before the plan is completed rather than silently expanding scope.
- Add one dedicated one-clip success case in `scripts/demo-video/assemble.test.mjs` beside the two-clip success case, using the existing helpers: a one-passage script, the committed first clip only, and a take with one clip offset of 250 ms over the default 3000 ms frames. Its expected filter and map are worked out by hand from the requirement for one clip, not copied from the two-clip case with its numbers decremented by the test running.
- Assert the ffmpeg call at the process boundary the fake runner already records: one ffmpeg call, inputs in concat, clip, captions order, the exact one-clip filter string, and `2:0` exactly once immediately after `-map`. Hardcoding the two-clip captions index or mix count changes both the map and the filter, so this one case fails on either wrong value; no runner case is added in `scripts/demo-video.test.mjs`, whose fake ffmpeg writes the output without reading its arguments, because the entry-level success, encode-failure and take-error lines it already pins are unchanged and the arguments are the assemble module's effect.
- State the pinned one-clip behavior in the Assembling a take section of `product/specs/demo-videos.md`, beside the existing delayed-and-mixed clips and captions-track promise: a take with a single clip mixes that clip alone at its recorded offset and carries the captions track mapped after the picture and that clip. No command, flag or key binding changes, so no help page changes, and neither documentation tree is edited.

## Preserved behavior

1. A two-clip assembly still maps its captions as `3:0` and mixes two delayed labels with `amix=inputs=2`; the representative existing test is 'repeats frames by recorded times, mixes clips at their offsets, maps captions once and deletes only frames' in `scripts/demo-video/assemble.test.mjs`, and it guards against the new one-clip case baking its values in as constants shared with the two-clip path.
2. A one-clip assembly whose committed clip is unmeasurable still falls back to the waiting clip in its encode inputs; the representative existing test is 'falls back to a measurable waiting clip when the committed clip is unmeasurable' in `scripts/demo-video/assemble.test.mjs`, and it guards against the new committed-clip fixture changing which clip path a one-clip assembly chooses.
3. A successful one-clip assembly through the runner still prints the assembled and duration lines, deletes only the frames and keeps `take.json`, the clip, `captions.vtt` and the MP4; the representative existing test is 'prints the assembled and duration lines for a successful assembly' in `scripts/demo-video.test.mjs`, and it guards against the new arguments changing the entry's reported success.

## Assumptions

1. `scripts/demo-video/assemble.mjs:184` settles the captions index derivation, in `"const captionsInput = clipEntries.length + 1;"`, so one clip gives input 2 after the concat input at `:182` and the clip inputs at `:183`.
2. `scripts/demo-video/assemble.mjs:193` settles the mix count derivation, in `"filters.push(`${audioLabels.join('')}amix=inputs=${clipEntries.length}:normalize=0,apad,atrim=0:${duration}[aout]`);"`, with the single delayed label built at `:190` in `"filters.push(`[${index + 1}:a]adelay=${Math.round(entry.startMs)}[a${index}]`);"`.
3. `scripts/demo-video/assemble.mjs:196` settles the subtitle map, in `'-map', `${captionsInput}:0`,` beside the `[vout]` and `[aout]` maps.
4. `scripts/demo-video/assemble.test.mjs:164` settles that the two-clip case pins `"expect(args.filter((arg) => arg === '3:0')).toHaveLength(1);"`, and `:177` to `:181` pin its exact filter ending `"[a0][a1]amix=inputs=2:normalize=0,apad,atrim=0:3.000[aout]"`.
5. `scripts/demo-video/assemble.test.mjs:77` settles that the fake runner records every call, in `"calls.push({ command, args: [...args] });"`, so the ffmpeg arguments are observable without a real encoder.
6. `product/specs/demo-videos.md:61` settles the promised encoding, in `"its audio is AAC with each clip delayed by its recorded offset in whole unscaled milliseconds and mixed without normalization, padded with silence and trimmed to exactly the take duration, and the captions enter it once as a switchable `mov_text` subtitle track"`.

## Existing functionality

1. `scripts/demo-video/assemble.mjs:181` `encodeArgs` already builds the full argument array from the clip entries, concat path, captions path, duration and output path; the new case drives it through `assembleDemo` rather than testing a copy.
2. `scripts/demo-video/assemble.test.mjs:68` `makeRunner` already replaces only the `ffmpeg`/`ffprobe` process call and records its arguments, and its default durations already measure the committed first clip at one second.
3. `scripts/demo-video/assemble.test.mjs:41` `writeTake` already takes clip offsets and frames, and `writeScript` at `:48` the script text, so a one-clip take with offset 250 needs no new fixture shape.
4. `scripts/demo-video/assemble.test.mjs:121` the two-clip success case is the neighbouring assertion shape — one ffmpeg call, input paths, the captions map preceded by `-map`, and the exact filter string — that the one-clip case mirrors.

## Implementation steps

1. In `scripts/demo-video/assemble.test.mjs`, add the one-clip success case named in the Tests section to the `assembleDemo success` describe, beside the two-clip case. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `product/specs/demo-videos.md`, add the single-clip sentence to the Assembling a take section's encoding paragraph. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `scripts/demo-video/assemble.test.mjs`: 'mixes a single clip alone and maps its captions after the picture and clip' — a one-passage script with the committed first clip, a take with clips `[250]` over the default frames and 3000 ms duration; it asserts one ffmpeg call whose inputs are the concat list, the committed clip and `captions.vtt` in that order, whose filter is exactly `[0:v]fps=30:round=down,trim=end=3.000,setpts=PTS-STARTPTS,format=yuv420p[vout];[1:a]adelay=250[a0];[a0]amix=inputs=1:normalize=0,apad,atrim=0:3.000[aout]`, and whose args contain `2:0` exactly once immediately after `-map` and no `3:0` (requirements 1 and 2). Hardcoding the two-clip captions index fails the map assertion; hardcoding the two-clip mix fails the exact filter.
- The preserved-behavior tests named above must keep passing unchanged.

## Out of scope

- The three remaining pull-request backlog entries, which stay in `product/backlog/pull-request.md` untouched; this fix removes only the single-clip entry.
- Any production change beyond a fault the new case exposes: `encodeArgs` already derives both values from the clip count.
- Capturing ffmpeg arguments in the runner fixture in `scripts/demo-video.test.mjs`: its one-clip success already pins the entry lines, and the arguments belong to the assemble module's process call.
- Help pages and the user and developer documentation trees: no help page describes `demo-video`, and neither tree is edited by this fix.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` (run as `npm --silent run check:diff -- --quiet` during development).
2. Mutation checks, each restored afterwards with the check green again and `scripts/demo-video/assemble.mjs` byte-identical to the starting head: hardcoding the captions input to the two-clip value fails exactly the new one-clip case on its `2:0` assertion while the two-clip case still passes; hardcoding the `amix` input count to two fails exactly the new one-clip case on its exact filter. The change is incomplete if either mutation passes the new case.
