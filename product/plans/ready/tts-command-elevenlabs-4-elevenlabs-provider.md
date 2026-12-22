# Add the ElevenLabs TTS provider and the provider catalog

**Complexity: 4/10** — ~55 added lines, 0 edited files, 7 requirements, 15 test scenarios (p=4.99)

## Goal

This subplan adds the first TTS provider: an ElevenLabs module that turns text into WAV or MP3 bytes through the ElevenLabs text-to-speech convert endpoint, with its default model and voice, and the static catalog that lists it. Nothing calls it yet; the registry and the core arrive in later subplans.

This is subplan 4 of 19 decomposed from `product/plans/complete/tts-command-with-elevenlabs-provider.md`. It depends on `tts-command-elevenlabs-1-token-and-provider-contract.md` (the contract types, `TTS_PROVIDER_API_VERSION`, `TtsFormat`, and the `elevenlabs` token name) and `tts-command-elevenlabs-3-elevenlabs-voice-lookup.md` (`elevenlabsRequest`, `readBody`, `ELEVENLABS_API_ORIGIN`, and `resolveVoiceId`). Both must have landed first; this subplan does not compile without them.

## Requirements

1. The catalog lists exactly one manifest, `elevenlabs`, with `apiVersion: TTS_PROVIDER_API_VERSION`, `token: 'elevenlabs'`, `formats: ['wav', 'mp3']` in that order, and a lazy `activate` import of the provider module. (Source requirement 30, provider half; source design decision on manifests.)
2. ElevenLabs maps `wav` to `output_format=wav_24000` and `mp3` to `output_format=mp3_44100_128`. (Source requirement 18.)
3. `synthesize` calls `POST https://api.elevenlabs.io/v1/text-to-speech/<voice_id>?output_format=<mapped format>` with the `xi-api-key` header, `Content-Type: application/json`, and a JSON body of exactly `text` and `model_id`, through `capability.fetch` and not an SDK, and resolves to the response body read as bytes in a `Uint8Array`. (Source design decision on the REST endpoint.)
4. With no model given, ElevenLabs sends `model_id: "eleven_multilingual_v2"`; a given model ID is passed through unchanged, and an unknown model is the API's own failure, reported through the request helper's `detail` decoding. (Source requirement 16.)
5. With no voice given, ElevenLabs uses George, voice ID `JBFqnCBsd6RMkjVDRZzb`, and makes no voices lookup. (Source requirement 15.)
6. A voice `{ id }` is passed straight through, with no lookup, into the URL path as one URL-encoded path segment. (Source requirement 13.)
7. A voice `{ name }` is resolved with `resolveVoiceId` before the convert call, and its single match's ID is used in the convert URL; a lookup failure rejects the attempt with the lookup's own error and makes no convert call. (Source requirement 14, wiring half.)

## Design decisions

- A new `src/tts/providers/elevenlabs.ts` exports `provider` (`satisfies TtsProvider`), `ELEVENLABS_DEFAULT_MODEL = 'eleven_multilingual_v2'`, and `ELEVENLABS_DEFAULT_VOICE_ID = 'JBFqnCBsd6RMkjVDRZzb'`, and holds a private format map typed `Record<TtsFormat, string>` so a format added to `TtsFormat` without a mapping fails typecheck. See [Assumption 1](#assumptions) and [Assumption 4](#assumptions).
- `synthesize(request, capability)` picks the voice ID in this order: `request.voice` with an `id` uses that ID; with a `name` it awaits `resolveVoiceId(name, capability)`; with no voice it uses `ELEVENLABS_DEFAULT_VOICE_ID`. The model is `request.model` when it is defined and `ELEVENLABS_DEFAULT_MODEL` otherwise; the parser in `tts-command-elevenlabs-7-command-parser.md` never produces an empty model or voice value, so the provider does not check for one. See [Assumption 2](#assumptions).
- The convert URL is `ELEVENLABS_API_ORIGIN` plus `/v1/text-to-speech/` plus `encodeURIComponent(voiceId)`, with `output_format` set through `URL.searchParams`, passed to the helper as a string. The provider passes `elevenlabsRequest` an init with `method: 'POST'`, a `Content-Type: application/json` header, and `JSON.stringify({ text, model_id })`; it sets neither the `xi-api-key` header nor the signal, because `elevenlabsRequest` adds both, and it does no status check, because `elevenlabsRequest` throws the decoded `ProviderRequestError` for a non-2xx response. See [Assumption 3](#assumptions).
- The body is read with `readBody` and an `arrayBuffer` read, so a failed body read is classified like a failed request, and the buffer is wrapped in a `Uint8Array`. See [Assumption 3](#assumptions).
- Errors are not caught in the provider: a `resolveVoiceId` rejection (`no voice named …`, `… matches <n> voices; use --voice-id`, `invalid response`, a decoded `detail` reason, a timeout, or an abort) propagates unchanged and ends `synthesize` before any convert request.
- It does not validate or measure the bytes; a 2xx response with an empty or malformed body resolves to whatever bytes arrived, and the core reports `invalid response` (source design decision: "The core, not the provider, validates the bytes").
- A new `src/tts/providers/catalog.ts` exports `elevenlabsManifest` (`as const satisfies TtsProviderManifest`, with `activate: () => import('./elevenlabs.js')`) and `ttsProviderCatalog = [elevenlabsManifest] as const satisfies readonly TtsProviderManifest[]`, mirroring `src/web/providers/catalog.ts`. `tts-command-elevenlabs-6-provider-registry.md` consumes `ttsProviderCatalog`. See [Assumption 5](#assumptions).
- No dependency is added, and text length is not pre-checked against a per-model limit, so the API's limit error is reported through the `detail` decoding. (Source design decisions.)
- Both files stay far under the 200-line `max-lines` limit and use `.js` relative imports of `./contract.js`, `../format.js`, `./elevenlabs-request.js`, and `./elevenlabs-voices.js`; nothing re-exports.

## Preserved behavior

None found. This subplan adds new modules and changes no existing behavior.

## Assumptions

1. `TtsProvider` declares an optional `synthesize(request, capability: WebSearchCapability)` resolving to a `Uint8Array`, and `TtsProviderManifest` has `id`, `apiVersion`, optional `token`, `formats: readonly TtsFormat[]`, and `activate`, all in `src/tts/providers/contract.ts`: delivered by `tts-command-elevenlabs-1-token-and-provider-contract.md`, Design decisions, "A new `src/tts/providers/contract.ts` holds `TTS_PROVIDER_API_VERSION`, …".
2. `TtsVoice` is `{ id: string } | { name: string }` and `TtsSynthesisRequest` has `text`, `format`, optional `model`, and optional `voice`: delivered by `tts-command-elevenlabs-1-token-and-provider-contract.md`, Design decisions, "`TtsVoice` (`{ id: string } | { name: string }`)".
3. `src/tts/providers/elevenlabs-request.ts` exports `ELEVENLABS_API_ORIGIN = 'https://api.elevenlabs.io'`, `elevenlabsRequest(capability, url, init)` (adds `xi-api-key` and the 300-second attempt signal, throws the decoded `ProviderRequestError` on a non-2xx response), and `readBody(capability, response, read)`; `src/tts/providers/elevenlabs-voices.ts` exports `resolveVoiceId(name, capability): Promise<string>`: delivered by `tts-command-elevenlabs-3-elevenlabs-voice-lookup.md`, Design decisions, "exports `ELEVENLABS_API_ORIGIN = 'https://api.elevenlabs.io'`".
4. A provider module exports a `provider` object checked with `satisfies` against its contract type: `src/web/providers/tavily.ts:11` `export const provider = {` ending at `src/web/providers/tavily.ts:40` `} satisfies WebSearchProvider;`.
5. Web manifests are static objects checked with `as const satisfies` and activated lazily, collected in one catalog array: `src/web/providers/catalog.ts:4` `export const tavilyManifest = {` with `activate: () => import('./tavily.js'),`, and `src/web/providers/catalog.ts:30` `export const webProviderCatalog = [`.
6. The real web catalog is pinned by a test that checks ids, uniqueness, lowercase, that no id is `auto`, API versions, and tokens: `src/web/providers/registry.test.ts:836` `describe('the real web search provider catalog', () => {`.
7. Provider tests build a capability around a stub `fetch` and read the URL, method, headers, and JSON body it received: `src/web/providers/tavily.test.ts:12` `function capability(fetcher: typeof fetch, signal?: AbortSignal): WebSearchCapability {`.

## Existing functionality

1. The catalog shape to mirror: `src/web/providers/catalog.ts:30` `webProviderCatalog`.
2. A provider module with a `provider` export: `src/web/providers/tavily.ts:11` `export const provider = {`.
3. The real-catalog test to mirror for `catalog.test.ts`: `src/web/providers/registry.test.ts:836` `the real web search provider catalog`.
4. The request helper, origin, body reader, and voice lookup, reused by direct import: `elevenlabsRequest`, `readBody`, and `ELEVENLABS_API_ORIGIN` in `src/tts/providers/elevenlabs-request.ts`, and `resolveVoiceId` in `src/tts/providers/elevenlabs-voices.ts`, from `tts-command-elevenlabs-3-elevenlabs-voice-lookup.md`.

## Implementation steps

1. **Provider and catalog.** Add `src/tts/providers/elevenlabs.ts` and `src/tts/providers/catalog.ts`, with `src/tts/providers/elevenlabs.test.ts` and `src/tts/providers/catalog.test.ts`. The provider tests use a stub `fetch` that records each call and answers by URL path (a `/v2/voices` page or a convert response), built like the `capability` helper at `src/web/providers/tavily.test.ts:12`. No existing file changes. Build: `$janissary/scripts/run.mjs check-diff`, which must pass on this commit.

Example request (from tests): `synthesize({ text: 'Hi', format: 'mp3' }, capability)` sends one `POST` to `https://api.elevenlabs.io/v1/text-to-speech/JBFqnCBsd6RMkjVDRZzb?output_format=mp3_44100_128` with header `xi-api-key: test-key` and body `{"text":"Hi","model_id":"eleven_multilingual_v2"}`, and resolves to the response bytes. A voice `{ id: 'a/b c' }` puts `a%2Fb%20c` in the path.

## Tests

- `src/tts/providers/elevenlabs.test.ts`:
  - the convert URL, the `POST` method, and the `xi-api-key` header (requirement 3);
  - the `Content-Type: application/json` header and a body of exactly `text` and `model_id` (requirement 3);
  - `wav` maps to `wav_24000` and `mp3` to `mp3_44100_128` (requirement 2);
  - the default model, and a given model passed through unchanged (requirement 4);
  - the default George voice, with exactly one `fetch` call and no voices request (requirement 5);
  - a `{ id }` voice in the path with no voices request, and one needing URL encoding (`a/b c` becomes `a%2Fb%20c`) (requirement 6);
  - a `{ name }` voice runs the voices lookup first and uses its ID in the convert URL (requirement 7);
  - a lookup with no match rejects with `ProviderRequestError` `no voice named "<name>"` and sends no `POST` (requirement 7);
  - the resolved bytes are a `Uint8Array` equal to the response body (requirement 3);
  - a 400 convert response with body `{"detail":{"code":"model_not_found","message":"…"}}` rejects with `ProviderRequestError` `model_not_found: …` (requirement 4).
- `src/tts/providers/catalog.test.ts`, modeled on `src/web/providers/registry.test.ts:836`: the catalog's ids are exactly `['elevenlabs']`, lowercase, and none is `auto`; `elevenlabsManifest` has token `elevenlabs`, formats `['wav', 'mp3']`, and `apiVersion` equal to `TTS_PROVIDER_API_VERSION`; `activate()` resolves a module whose `provider.synthesize` is a function (requirement 1).

## Out of scope

- The registry, resolution, and disable handling (`tts-command-elevenlabs-5-provider-resolution.md` and `tts-command-elevenlabs-6-provider-registry.md`).
- The request helper, error decoding, timeout, and voices lookup themselves (`tts-command-elevenlabs-3-elevenlabs-voice-lookup.md`).
- Validating bytes and writing files (`tts-command-elevenlabs-9-core-run.md`).
- Formats other than WAV and MP3, provider-specific sample rates or bitrates, streaming, and voice settings.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and confirm it passes.
2. Read `src/tts/providers/elevenlabs.ts` and confirm the default voice ID is `JBFqnCBsd6RMkjVDRZzb`, the default model is `eleven_multilingual_v2`, the format map is `wav_24000` and `mp3_44100_128`, and the file names neither the host string `api.elevenlabs.io` nor the `xi-api-key` header (both belong to `elevenlabs-request.ts`). Any other value, or a second copy of the host or header, is a failure. There is no command to exercise yet; the end-to-end check is Verification 2 of `tts-command-elevenlabs-13-typed-command-and-help.md`.
