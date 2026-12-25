<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* No case plans or prints a clip with both Voice and Model overrides set.
Severity: 3/10, Risk: 2/10
This misses *Covers boundaries*: `resolveVoiceModel` in `scripts/demo-video/narration.mjs` reads `parsed.voice` and `parsed.model` independently, defaulting each on its own, and `clipHash` hashes the voice value, model and text together. In `scripts/demo-video/narration.test.mjs`, 'to-makes a Voice-only override under voiceName with the default model' and 'to-makes a Model-only override under the snapshot voiceId with the new model' each set one override through `parsedFor` and assert the exact hash and fields for that single override, and the runner cases print missing blocks only with the default voiceId and model; no case sets both `voice` and `model` on the parsed input or prints a block for a script whose Setup sets both, whose promised result is a clip with voiceField voiceName, the given voice and model values, and the hash of all three together. Giving either override precedence over the other passes every case.
A script that sets both a Voice: line and a Model: line in Setup would be planned with one of them silently replaced by its default, generating and selecting clips under the wrong hash and voice or model, so the demo is voiced differently from what the script asks with no signal in the plan output.


* No narration case passes an extra argument, so the too-many-arguments side of the narration usage check is never discriminated.
Severity: 2/10, Risk: 1/10
This misses *Covers boundaries*: `runNarration` in `scripts/demo-video.mjs` rejects any argument count other than one with `usage: demo-video narration <name>` on stderr. In `scripts/demo-video/narration.test.mjs`, 'reports the usage line on stderr when the name is missing' covers zero arguments (status 1, empty stdout, exact stderr), and every other runner case passes exactly one name; the extra-argument case in `scripts/demo-video.test.mjs` exercises the separate check handler. No narration case passes two arguments, whose promised result is the same usage line on stderr with empty stdout, so changing the narration guard to reject only zero arguments passes every case.
A mistyped extra word after the demo name would be silently ignored and narration would run for the first name instead of showing usage, masking the typo.

