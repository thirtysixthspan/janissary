# Pin that tts input refusals run before provider resolution

**Complexity: 2/10** — 0 production lines or files, 7 requirements, 5 test scenarios (p=3.71)

## Goal

Requirement 21 of `product/plans/complete/tts-command-with-elevenlabs-provider.md` promises that the `--output` extension and confinement checks "both run before any provider is resolved", and `prepare` in `src/tts/run.ts` already orders them, and the `tts file` read, ahead of `resolveAttempts`. The refusal cases in `src/tts/run.test.ts` use a tokenless fake provider that always counts as configured, so moving resolution ahead of those checks would leave every test green while a user with no ElevenLabs token saw `TTS: no provider configured.` instead of the real mistake in the typed line. This fix makes the refusal cases run against a provider that needs a token, with no tokens, so the order becomes a tested contract.

## Requirements

1. With a provider that needs the `elevenlabs` token and no tokens, `--format mp3 --output hi.wav` answers `TTS: --output must name a .mp3 file.` ("With `--format` given, any other name prints `TTS: --output must name a .<format> file.` … The extension and confinement checks both run before any provider is resolved.").
2. Under the same setup, `--output ../hi.wav` answers `Outside the workspace: ../hi.wav.` (same quote: "confinement checks both run before any provider is resolved").
3. Under the same setup, `tts file ../notes.txt` answers `Outside the workspace: ../notes.txt.` (backlog entry: "a `tts file` outside the root … still prints its own refusal line").
4. Under the same setup, `tts file missing.txt` answers `File not found: missing.txt.` (backlog entry: "a missing `tts file`").
5. Under the same setup, a whitespace-only `tts file empty.txt` answers `TTS: nothing to speak in empty.txt.` (backlog entry: "add the empty-file case … the same way").
6. In each of requirements 1 to 5 the provider's `activate` is never called, and in requirements 1 to 4 no `.janissary` directory is created (existing assertions of the refusal cases).
7. The spec's Provider selection section states that the provider lines print only after the `--output` and `tts file` checks pass, so a refusal of either prints in their place.

## Design decisions

- Change the existing `it.each` "refuses %s before any provider call" and "refuses an empty tts file before any provider call" in place to use `fakeProvider('elevenlabs', async () => WAV, { token: 'elevenlabs' })` with the default empty tokens, rather than adding sibling cases. An unconfigured provider is strictly stronger: a reorder now answers `TTS: no provider configured.`, and a dropped check also fails, because resolution then refuses instead of synthesizing (backlog entry Proposal: "extend the … cases … with a fake manifest that declares `token: 'elevenlabs'` and run it with empty tokens"; [Assumption 2](#assumptions)).
- Retitle both cases to say "before resolving a provider", so the titles name the order they now pin.
- Make no production change: `prepare` already runs the checks first ([Assumption 1](#assumptions)).

## Preserved behavior

1. A run with a token-needing provider and no tokens answers `TTS: no provider configured.` without activating it, pinned by `returns a resolution line without activating a provider` in `src/tts/run.test.ts`; it is the baseline that proves the new setup would otherwise resolve to that line.
2. A configured provider still synthesizes and writes the default clip, pinned by `writes the default file named from now and answers the Wrote line` in `src/tts/run.test.ts`.

## Assumptions

1. `prepare` at `src/tts/run.ts:45`–`54` runs `ttsOutputRefusal`, then `resolveTtsOutput`, then `ttsText`, and only then `registry.resolveAttempts(command.provider, format, deps.tokens)`.
2. A manifest with `token: 'elevenlabs'` and `tokens: {}` resolves under `auto` to `TTS: no provider configured.`, as `src/tts/run.test.ts:263` (`returns a resolution line without activating a provider`) shows.

## Existing functionality

1. `fakeProvider` at `src/tts/run.test.ts:50` already takes `options.token` (`...(options.token !== undefined && { token: options.token })`) and is reused unchanged.
2. `deps` at `src/tts/run.test.ts:69` defaults `tokens: {}` and is reused unchanged.

## Implementation steps

1. In `src/tts/run.test.ts`, in `describe('runTts early refusals')`, switch the `it.each` refusal cases and the empty-file case to the token-needing provider with empty tokens and retitle them as above. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `product/specs/tts.md`, add the sentence of requirement 7 to the Provider selection section. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/tts/run.test.ts`: `refuses %s before resolving a provider` (requirements 1 to 4, 6) and `refuses an empty tts file before resolving a provider` (requirements 5, 6).
- Each changed case must fail when `resolveAttempts` is moved to the top of `prepare`: confirmed once by temporarily moving it, running the file, and restoring `src/tts/run.ts`.
- Every other case in `src/tts/run.test.ts` keeps passing unchanged.

## Out of scope

- Any change to `src/tts/run.ts` or other tts source.
- The other entries in `product/backlog/pull-request.md`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`; it must pass. Then move the two `resolveAttempts` lines of `prepare` in `src/tts/run.ts` to just after `ttsOutputFormat`, run `npx vitest run src/tts/run.test.ts`, and confirm all five changed cases fail with `TTS: no provider configured.` in place of their refusal line; restore the file and confirm `git diff src/tts/run.ts` is empty.
