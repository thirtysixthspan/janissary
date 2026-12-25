# Pin a narration clip with both Voice and Model overrides set

**Complexity: 1/10** — 0 added production lines, 0 production files edited, 2 requirements and 2 scenarios (p=2.76)

## Goal

A script whose Setup sets both a `Voice:` line and a `Model:` line must be planned and printed with both overrides at once, not with one silently replaced by its shared default. `resolveVoiceModel` in `scripts/demo-video/narration.mjs` already reads `parsed.voice` and `parsed.model` independently, defaulting each on its own, and `clipHash` already hashes the voice value, model and text together. The gap named by the pull-request backlog entry is missing discrimination: in `scripts/demo-video/narration.test.mjs` the Voice-only and Model-only cases each set one override, and the runner cases print missing blocks only with the default voiceId and model, so giving either override precedence over the other passes every case today while a both-set script would be voiced differently from what it asks with no signal in the plan output. Adding one planning case and one printing case for both overrides set discriminates the independent resolution and the joint hash, so either wrong precedence fails the suite.

## Requirements

1. Planning a clip whose parsed input sets both `voice` and `model` uses the given voice under `voiceName`, the given model, and the hash of all three together (voice value, model, flattened text); for `George`, `other_model` and the text `Spoken words.` the clip is classified to-make under hash `9d9774969ffa1969` with `voiceField` `voiceName`, `voiceValue` `George` and `model` `other_model`, and is neither the Voice-only nor the Model-only hash. (Backlog entry: "No case plans or prints a clip with both Voice and Model overrides set.")
2. Printing a clip for a script whose Setup sets both `Voice:` and `Model:` lines shows the same both-override clip in the missing block: the waiting path naming the both-override hash, `voiceName George`, `model other_model`, the spoken text, and the `1 clips to make, 0 reused` summary, exiting non-zero with nothing on stderr.

## Design decisions

- Make no production change unless a new case fails against the current code: `resolveVoiceModel` in `scripts/demo-video/narration.mjs` already resolves each component independently over the snapshotted shared defaults, and `clipHash` already hashes voice, model and text together, so the entry names missing coverage, not missing behavior.
- Add the planning case beside the existing single-override cases in `scripts/demo-video/narration.test.mjs` through `planNarration` and the existing `parsedFor` helper with both `voice` and `model` overrides, asserting the exact hash `9d9774969ffa1969` and the exact `voiceField`, `voiceValue`, `model` and classification fields, because a wrong implementation that lets either override reset the other to its default yields the Voice-only hash `1e4147222e8b683f` or the Model-only hash `7c4a21f4974a86af` instead and fails.
- Add the printing case to the runner describe in the same file, spawning `demo-video narration` against a fixture script whose Setup span sets `Voice: George` and `Model: other_model` over a single spoken passage, and asserting the exact stdout block, because the printed line is built from the planned clip's `voiceField`, `voiceValue` and `model` in `scripts/demo-video.mjs`, so a precedence bug in planning shows up there as a default field and a Voice-only or Model-only hash in the waiting path.
- State the rule in `product/specs/demo-videos.md` beside the existing narration paragraph: a Setup setting both `Voice:` and `Model:` plans and prints the clip under both given values and the joint hash. No command, flag or key binding changes, so no help page changes, and neither documentation tree is edited.

## Preserved behavior

1. A Voice-only override still plans under `voiceName` with the default model; the representative existing test is 'to-makes a Voice-only override under voiceName with the default model' in `scripts/demo-video/narration.test.mjs`, and it guards against the both-override case being satisfied by forcing the model to its default whenever a voice is set.
2. A Model-only override still plans under the snapshot `voiceId` with the given model; the representative existing test is 'to-makes a Model-only override under the snapshot voiceId with the new model' in `scripts/demo-video/narration.test.mjs`, and it guards against the both-override case being satisfied by forcing the voice to its default whenever a model is set.
3. With neither override set, clips still plan and print under the snapshot `voiceId` and shared model; the representative existing tests are 'reuses a measurable committed clip and does not list it to make' in `scripts/demo-video/narration.test.mjs` and 'prints missing blocks and a summary and exits non-zero on a first run' in the same file, and they guard against the new cases pinning overrides by changing the defaults.
4. The parser already reads voice and model together from the Setup span; the representative existing test is 'reads voice and model together from the Setup span' in `scripts/demo-video/script.test.mjs`, and it guards against the runner case being pinned by bypassing the parser's Setup reading.

## Assumptions

1. `scripts/demo-video/narration.mjs:52` settles that the voice override is read on its own, in `"const voice = typeof parsed?.voice === 'string' && parsed.voice !== '' ? parsed.voice : null;"`.
2. `scripts/demo-video/narration.mjs:54` settles that the model override is read on its own over the shared default, in `"model: typeof parsed?.model === 'string' && parsed.model !== '' ? parsed.model : SHARED_MODEL,"`.
3. `scripts/demo-video/narration.mjs:30` settles that the hash joins voice, model and text together, in `".update(\`${voiceValue}\\0${model}\\0${text}\`, 'utf8')"`.
4. `scripts/demo-video/narration.test.mjs:123` settles that the existing Voice case sets only one override, in `"parsedFor(['Spoken words.'], { voice: 'George' })"`, and `:136` settles the same for the Model case with `{ model: 'other_model' }`.

## Existing functionality

1. `scripts/demo-video/narration.mjs:51` `resolveVoiceModel` returns the resolved `model`, `voiceField` and `voiceValue` per component over `SHARED_MODEL` and `SHARED_VOICE_ID`; pin its both-set result in place instead of changing it.
2. `scripts/demo-video/narration.mjs:28` `clipHash` names a clip by the first 16 hex of SHA-256 over voice value, model and text with NUL separators; the both-override hash `9d9774969ffa1969` is that name for `George`, `other_model` and `Spoken words.`.
3. `scripts/demo-video.mjs:94` `runNarration` prints each to-make clip from its planned record at `:116` in the shape `<reason> <waiting path> <voiceField> <voiceValue> model <model>` followed by the text, then the summary; the runner case asserts that exact printed shape for a both-override script.
4. `scripts/demo-video/narration.test.mjs:35` `parsedFor` builds a parsed input from texts plus spread overrides, and `:21` `writeFixture` writes on-disk demo fixtures for the runner cases; both new cases reuse them without a new harness.
5. `product/specs/demo-videos.md:15` already states the narration reporting rules; add the both-override planning and printing rule there beside them.

## Implementation steps

1. In `scripts/demo-video/narration.test.mjs`, add the both-override planning case beside the Voice-only and Model-only cases and the both-override printing case to the runner describe, as named in the Tests section. If any new case fails against the current logic, fix `resolveVoiceModel` in `scripts/demo-video/narration.mjs` minimally so each override replaces only its own component. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `product/specs/demo-videos.md`, add beside the narration paragraph that a script setting both `Voice:` and `Model:` in Setup plans and prints its clips under both given values, named by the hash of voice, model and text together. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `scripts/demo-video/narration.test.mjs`: 'to-makes a clip with both Voice and Model overrides under voiceName with the given model' — `planNarration` over `parsedFor(['Spoken words.'], { voice: 'George', model: 'other_model' })` with a null probe yields one to-make clip with hash `9d9774969ffa1969`, `voiceField` `voiceName`, `voiceValue` `George` and `model` `other_model`, and a hash equal to neither single-override hash (requirement 1); letting either override reset the other to its default yields a single-override hash and fails.
- `scripts/demo-video/narration.test.mjs`: 'prints a missing block with both Voice and Model overrides from Setup' — the runner over a fixture script with `## Setup`, `Voice: George` and `Model: other_model` and one spoken passage prints exactly the missing block naming `temp/demos/example/narration/9d9774969ffa1969.mp3 voiceName George model other_model`, the text `Spoken words.` and `1 clips to make, 0 reused`, exits 1 with empty stderr (requirement 2); printing either default instead fails the exact-stdout assertion.
- The preserved-behavior tests named above must keep passing unchanged, in particular the Voice-only, Model-only and default planning and printing cases and the parser's both-together case.

## Out of scope

- Changing voice/model resolution, hash naming or print formatting: the current logic already states the promised both-override behavior, and the entry names only the missing discrimination.
- The parser's Setup reading of the two lines together: already pinned by 'reads voice and model together from the Setup span' in `scripts/demo-video/script.test.mjs`.
- Help pages and the user and developer documentation trees: no command, flag or key binding changes, and neither tree is edited by this fix.
- Every other pull-request backlog entry, which stays in `product/backlog/pull-request.md` untouched.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`.
2. Mutation check: temporarily make `resolveVoiceModel` in `scripts/demo-video/narration.mjs` force the shared default model whenever a voice override is present, run `npm --silent run check:diff -- --quiet`, and confirm exactly the two new both-override cases fail while the Voice-only, Model-only and default cases still pass; restore the independent model resolution. Then temporarily force the shared snapshot voice whenever a model override is present, rerun, and confirm exactly the two new cases fail again; restore and confirm the check is green. The change is incomplete if either precedence version passes a new both-override case.
