# Assemble reuses the narration module's clip resolution

**Complexity: 2/10** — ~6 added production lines in 2 edited files, 3 requirements and 3 scenarios (p=3.96)

## Goal

`demo-video assemble` re-derives the script's clip texts and its voice and model values with its own private copies in `scripts/demo-video/assemble.mjs`, so the interpretation of a parsed script lives in two places: editing the narration module's extraction or fallback alone would leave assembly hashing, counting and naming clips by the old interpretation while both suites stay green. Deleting the assemble copies and importing the narration module's resolution makes that module the single place a parsed script is interpreted, so the clips assembly encodes are by construction the clips narration planned.

## Requirements

1. Assembly resolves clip texts, voice and model only through the narration module's resolution, because the recorded backlog entry states "The assemble module re-derives clip texts and voice/model values from the parsed script instead of reusing the narration module's resolution, so the interpretation of a parsed script now lives in two places." No clip-text extraction or voice/model fallback remains in `scripts/demo-video/assemble.mjs`.
2. The resolution assembly inherits is the narration module's current one, unchanged in effect: passages are walked in order, a clip contributes its string itself or its `text` property, non-string and empty texts contribute no clip, a non-empty string `Voice`/`Model` wins and any other value falls back to the shared voice and model, and clip files are named by the existing hash of voice, model and text. A repeated text still takes one clip file at each of its take offsets.
3. Assembly's observable behavior for a real parsed script is unchanged: the same clip counts and count-mismatch and no-clips messages, the same missing and unmeasurable clip failures naming the same files, the same captions, encode inputs and success output.

## Design decisions

- Export `clipTexts` and `resolveVoiceModel` from `scripts/demo-video/narration.mjs` as the shared resolution, keeping their current extraction and fallback logic intact.
- Move the non-string/empty filtering into the exported `clipTexts` itself and drop `planNarration`'s redundant per-text filter, so the filter exists in one place and both consumers read the same ordered non-empty texts; `planNarration`'s distinct-by-hash planning, probing and classification are otherwise untouched.
- In `scripts/demo-video/assemble.mjs`, import `clipHash`, `clipTexts` and `resolveVoiceModel` from the narration module, delete the local `clipTexts` and the two fallback lines in `resolveClips` in favour of the imported resolution, and drop the now-unused `SHARED_VOICE_ID`/`SHARED_MODEL` imports.
- Pin the sharing through assembly itself in `scripts/demo-video/assemble.test.mjs` with supplied parsed shapes the real parser never produces — string-form clips mixed with object clips, empty and non-string segments, empty-string voice/model overrides falling back, and both overrides together — asserting the clip files, captions and counts assembly uses, beside the existing real-script cases.
- State the shared resolution in the Assembling a take section of `product/specs/demo-videos.md`: assembly resolves a script's clips with the same texts, voice and model as narration planning, so it encodes the clips narration planned.

## Preserved behavior

1. A real script still assembles with frames repeated by recorded times, clips mixed at their offsets, captions mapped once and only frame JPEGs deleted, guarded by the existing 'repeats frames by recorded times, mixes clips at their offsets, maps captions once and deletes only frames' test; the regression it must never allow is the shared resolution changing the texts, hashes or counts for a parser-produced script.
2. Clip-count mismatches, a take with no clips, and missing or unmeasurable clips still fail naming the counts or clip file with frames kept and no encode, guarded by the existing 'fails on a clip count mismatch naming both counts', 'fails when the take has no clips' and 'fails naming a missing clip file while keeping frames and making no encode call' tests; the regression it must never allow is empty or non-string segments changing the counts those messages name.
3. Narration planning still plans Voice-only, Model-only and both-overrides clips under the same hashes and counts a repeated segment once while naming no clip for an empty segment, guarded by the existing narration planning tests; the regression it must never allow is moving the filtering into `clipTexts` changing which distinct clips `planNarration` lists.

## Assumptions

1. `scripts/demo-video/narration.mjs:39` settles that the extraction being shared is private today, in `"function clipTexts(parsed) {"`, walking passages and clips with `"texts.push(typeof clip === 'string' ? clip : clip?.text);"`.
2. `scripts/demo-video/narration.mjs:51` settles that the voice/model fallback being shared is private today, in `"function resolveVoiceModel(parsed) {"`, with the non-empty-string checks and shared fallbacks at `scripts/demo-video/narration.mjs:52` and `scripts/demo-video/narration.mjs:54`.
3. `scripts/demo-video/narration.mjs:65` settles that narration filters empty and non-string texts in its planning loop, in `"if (typeof text !== 'string' || text === '') continue;"`, which moving into `clipTexts` preserves exactly.
4. `scripts/demo-video/assemble.mjs:90` settles that the duplicate being deleted filters at extraction instead, in `"if (typeof text === 'string' && text !== '') texts.push(text);"`.
5. `scripts/demo-video/assemble.mjs:128` and `scripts/demo-video/assemble.mjs:129` settle the duplicated fallback lines, in `"const voiceValue = typeof parsed?.voice === 'string' && parsed.voice !== '' ? parsed.voice : SHARED_VOICE_ID;"` and the matching model line, fed by the `SHARED_MODEL`/`SHARED_VOICE_ID` imports at `scripts/demo-video/assemble.mjs:5`.
6. `scripts/demo-video/assemble.mjs:43` settles that `assembleDemo` accepts a supplied parsed script, in `"if (supplied !== undefined) return supplied;"`, which the new cases use to feed shapes the parser does not produce.

## Existing functionality

1. `scripts/demo-video/narration.mjs:28` `clipHash` is already exported and already imported by `scripts/demo-video/assemble.mjs:5`; `clipTexts` and `resolveVoiceModel` join it as the shared resolution.
2. `scripts/demo-video/narration.mjs:60` `planNarration` already consumes `clipTexts` and `resolveVoiceModel` for every narration, push and record planning path, so assembly importing the same two functions aligns it with all of them.
3. `scripts/demo-video/narration.test.mjs:180` already pins the empty-segment and repeated-segment reading through `planNarration`; the new assembly cases pin the same reading through `assembleDemo` rather than duplicating a narration-side assertion.

## Implementation steps

1. In `scripts/demo-video/narration.mjs`, export `clipTexts` and `resolveVoiceModel`, filter non-string and empty texts inside `clipTexts`, and remove `planNarration`'s now-redundant filter line. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `scripts/demo-video/assemble.mjs`, delete the local `clipTexts` and the fallback lines in `resolveClips`, import `clipHash`, `clipTexts` and `resolveVoiceModel` from `./narration.mjs`, and drop the unused shared voice/model imports. Build command: `$janissary/scripts/run.mjs check-diff`.
3. In `scripts/demo-video/assemble.test.mjs`, add the supplied-parsed cases named in the Tests section. Build command: `$janissary/scripts/run.mjs check-diff`.
4. In `product/specs/demo-videos.md`, state the shared resolution in the Assembling a take section. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `scripts/demo-video/assemble.test.mjs`: 'resolves string, object, empty and non-string clips through the shared reading' — a supplied parsed script whose passages hold a string clip, an empty-string clip, a non-string clip and an object clip for the two known texts, with both clip files present and two take offsets; assembly succeeds, its captions hold exactly the two texts, and the encode inputs are the two known hash files (requirements 1 and 2). Reading only object clips, or counting the empty or non-string segments, fails this case.
- `scripts/demo-video/assemble.test.mjs`: 'falls back to the shared voice and model for empty-string overrides through the shared reading' — a supplied parsed script with `voice: ''` and `model: ''` over the two known texts; assembly encodes the shared-default hash files and succeeds (requirements 1 and 2). Treating an empty string as the voice or model names different, missing files.
- `scripts/demo-video/assemble.test.mjs`: 'uses both given Voice and Model overrides through the shared reading' — a supplied parsed script with a given voice name and model over the two known texts, with files at the hashes of that voice, model and each text; assembly encodes those files and captions the two texts (requirements 1 and 2). Falling back for either override on the assembly side names different, missing files.
- The preserved-behavior tests named above must keep passing unchanged.

## Out of scope

- The five remaining pull-request backlog entries, which stay in `product/backlog/pull-request.md` untouched; this fix removes only the duplicated-resolution entry.
- Any change to `planNarration`'s distinct-by-hash planning, probe classification or messages, to the parser's shapes, or to assembly's measuring, encoding and self-check behavior.
- Help pages and the user and developer documentation trees: no help page describes `demo-video`, and neither documentation tree is edited by this fix.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` (run as `npm --silent run check:diff -- --quiet` during development).
2. Mutation checks, each restored afterwards with the check green again: editing only the narration module's string-clip handling so string clips are dropped makes the mixed-shapes assembly case fail with a count mismatch; editing only its fallback so an empty-string voice is kept makes the empty-overrides assembly case fail naming a missing clip; restoring a private fallback copy in assembly while breaking the narration one leaves assembly green under the same mutation, which is the defect being removed. The change is incomplete if `assemble.mjs` still extracts clip texts or falls back for voice/model itself, or if a narration-only edit to that resolution leaves assembly resolving clips the old way.
