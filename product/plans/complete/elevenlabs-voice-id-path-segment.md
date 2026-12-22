# Refuse ElevenLabs voice IDs that are empty, `.`, or `..` before the convert request

**Complexity: 2/10** — ~7 added lines in 1 file, 5 requirements, 4 test scenarios (p=4.20)

## Goal

The ElevenLabs provider puts the voice ID into the convert path as `/v1/text-to-speech/<id>`, percent-encoded with `encodeURIComponent`, and resolves it with `new URL`. `encodeURIComponent` leaves `.` and `..` unchanged, so URL resolution treats them as dot segments. A voice ID of `..` sends the authenticated POST, carrying the user's `xi-api-key` and text, to `https://api.elevenlabs.io/v1/`, and `.` or an empty ID sends it to `/v1/text-to-speech/` with no voice. Each then fails with a confusing HTTP reason instead of a clear refusal. This fix refuses any voice ID that would not fill exactly one real path segment, as a printable expected failure, before any convert request is sent. The check covers an ID typed with `--voice-id` and an ID returned by the voice-name lookup alike.

This repairs the only entry of `product/backlog/pull-request.md` on PR #2674, recorded against `tts-command-elevenlabs-4-elevenlabs-provider.md`.

## Requirements

1. A request with `voice: { id: '' }` rejects with a `ProviderRequestError` whose reason is `invalid voice id ""`, and no request is sent. (Backlog entry: "throw `new ProviderRequestError('invalid voice id \"<id>\"')` … when the chosen ID is the empty string, `.`, or `..`, so the throw is an expected failure with a printable reason and no fetch is made".)
2. A request with `voice: { id: '.' }` rejects with a `ProviderRequestError` whose reason is `invalid voice id "."`, and no request is sent. (Same source.)
3. A request with `voice: { id: '..' }` rejects with a `ProviderRequestError` whose reason is `invalid voice id ".."`, and no request is sent. (Same source.)
4. When the voice-name lookup resolves a name to the ID `..`, the attempt rejects with a `ProviderRequestError` whose reason is `invalid voice id ".."`, and the only request made is the `/v2/voices` lookup. (Backlog entry: "Apply the check to every ID, including one returned by `resolveVoiceId` … which … would pass `.` or `..` through", and "one test where the voices page returns a voice named \"Dots\" with `voice_id: '..'`".)
5. The `tts` reasons that subplan 13 documents in `help/tts.md` and `product/specs/tts.md` include `invalid voice id "<id>"`. (Task Step 5 and Step 6: the fix's user-visible failure must reach the spec and help, which subplan 13 creates.)

## Design decisions

- The guard lives in `src/tts/providers/elevenlabs.ts`, in a module-private function that takes the chosen voice ID and returns its path segment. It throws the refusal for `''`, `.`, and `..` and otherwise returns `encodeURIComponent(id)`. `provider.synthesize` calls it on the result of `pickVoiceId`, so the same check covers the default ID, a `{ id }` voice, and a `{ name }` voice resolved by `resolveVoiceId` (Assumption 1), and it runs before `elevenlabsRequest` is called.
- These three values are the complete set to refuse. `encodeURIComponent` encodes `/`, `\`, `?`, `#`, `%`, whitespace, and control characters, so the only encoded results the URL parser reads as something other than one segment are the empty string and the two dot segments. An encoded `%2e` becomes `%252e`, which the parser does not treat as a dot (Assumption 2).
- The refusal is a `ProviderRequestError`, so the core prints its reason as `TTS failed (elevenlabs): invalid voice id "..".` and does not disable the provider (Assumption 3). The reason quotes the ID as given, matching the existing `no voice named "<name>"` shape (Assumption 4).
- `src/tts/providers/elevenlabs-voices.ts` does not change. It already skips empty `voice_id` values (Assumption 5); the provider-side guard handles `.` and `..`, so the check lives in one place.
- Subplan 13 (`product/plans/ready/tts-command-elevenlabs-13-typed-command-and-help.md`) owns `help/tts.md` and `product/specs/tts.md`, neither of which exists on this branch yet. Its reasons list gains `invalid voice id "<id>"` so the help page and spec it writes name the new failure.

## Preserved behavior

1. An ordinary voice ID still goes straight into the convert path with no voices request; refusing a valid ID must not happen. Test: "passes a voice ID straight into the path with no voices request" in `src/tts/providers/elevenlabs.test.ts`.
2. A voice ID containing `/` or spaces is still percent-encoded into one segment rather than refused. Test: "encodes a voice ID as one path segment".
3. With no voice given, George's ID is still used with no voices request. Test: "uses George by default with no voices request".
4. A resolved voice name's ID is still used for the convert call after one `/v2/voices` request. Test: "resolves a voice name before the convert call and uses its ID".
5. A failed name lookup still rejects with its own reason and sends no convert request. Test: "rejects with the lookup error and sends no convert request when no voice matches".

## Assumptions

1. Every voice ID passes through `pickVoiceId` before the URL is built: `src/tts/providers/elevenlabs.ts:18` `const voiceId = await pickVoiceId(request.voice, capability);` and `src/tts/providers/elevenlabs.ts:19` `` new URL(`/v1/text-to-speech/${encodeURIComponent(voiceId)}`, ELEVENLABS_API_ORIGIN) ``.
2. The WHATWG URL parser treats a path segment as a dot segment when it is `.`, `..`, or a case-insensitive `%2e` form of those; `encodeURIComponent('%2e')` is `%252e`, which is neither.
3. A thrown `ProviderRequestError` is an expected failure whose reason is printed unchanged, and any other throw is a plugin failure: `src/web/providers/contract.ts:100` `The reason is the line the core prints unchanged` and `src/tts/providers/contract.ts:21` `Any other throw is a plugin`.
4. The lookup's reasons quote the input: `src/tts/providers/elevenlabs-voices.ts:27` `` throw new ProviderRequestError(`no voice named "${name}"`); ``.
5. The lookup already drops empty IDs: `src/tts/providers/elevenlabs-voices.ts:63` `if (typeof entry.voice_id !== 'string' || entry.voice_id === '') continue;`.

## Existing functionality

1. `ProviderRequestError` in `src/web/providers/contract.ts:103` `export class ProviderRequestError extends Error {` is the expected-failure type the guard throws.
2. The `stub` helper in `src/tts/providers/elevenlabs.test.ts:14` `function stub(options: { voices?: Record<string, unknown>[]; convert?: () => Response } = {})` records every request and serves a voices page, so the new tests reuse it unchanged.

## Implementation steps

1. **Voice ID guard.** In `src/tts/providers/elevenlabs.ts`, add the module-private segment function described above, import `ProviderRequestError` from `../../web/providers/contract.js`, and have `provider.synthesize` build the convert path from its result instead of calling `encodeURIComponent` inline. In `src/tts/providers/elevenlabs.test.ts`, add the tests below. Build: `$janissary/scripts/run.mjs check-diff`.
2. **Subplan 13 reasons.** In `product/plans/ready/tts-command-elevenlabs-13-typed-command-and-help.md`, add `invalid voice id "<id>"` to the reasons listed under the help page's **Errors** item, after `voice name "<name>" matches <n> voices; use --voice-id`. Build: `$janissary/scripts/run.mjs check-diff`.

Observable examples, once the typed command lands:

```
> tts text Hi --voice-id ..
TTS failed (elevenlabs): invalid voice id "..".
```

## Tests

- `src/tts/providers/elevenlabs.test.ts`:
  - "refuses the voice ID "<id>" without sending a request", one case per ID: for each of `''`, `.`, and `..` passed as `voice: { id }`, the attempt rejects as a `ProviderRequestError` with `invalid voice id "<id>"`, and the stubbed fetcher is never called (requirements 1, 2, 3). With the old code, `..` would POST to `/v1/` and the stub's unexpected-request error would reject as a plain `Error`, and `''` or `.` would POST to `/v1/text-to-speech/` and resolve, so each assertion fails without the fix.
  - "refuses a resolved voice name whose ID is ..": the voices page returns `{ name: 'Dots', voice_id: '..' }`; `voice: { name: 'Dots' }` rejects as a `ProviderRequestError` with `invalid voice id ".."`, and the recorded paths are exactly `['/v2/voices']` (requirement 4).
  - Every existing test in the file stays unchanged (preserved behavior 1 to 5).
- Requirement 5 is a plan edit, checked by reading subplan 13.

## Out of scope

- `product/specs/tts.md` and `help/tts.md` do not exist on this branch; subplan 13 creates them, so neither is edited here beyond updating subplan 13's reasons list.
- Validating the voice ID's character set or length, or checking that the ID names a real voice; ElevenLabs rejects an unknown single-segment ID with its own decoded error.
- `src/tts/providers/elevenlabs-voices.ts` and `src/tts/providers/elevenlabs-request.ts`, which need no change.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and confirm it passes.
2. Read `src/tts/providers/elevenlabs.ts` and confirm the guard runs on the ID `pickVoiceId` returns, before `elevenlabsRequest` is called, and that the convert URL is built only from the guard's result. A guard that checks only `{ id }` voices, runs after the request, or throws anything other than a `ProviderRequestError` is a failure. No command calls the provider yet, so there is no end-to-end check until subplan 13 lands; then `tts text Hi --voice-id ..` must print `TTS failed (elevenlabs): invalid voice id "..".` and write no file.
