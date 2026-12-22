# Add TTS provider resolution: auto and explicit selection with refusal lines

**Complexity: 4/10** — ~95 added lines in 2 new files, 0 edited files, 5 requirements, 24 test scenarios (p=5.08)

## Goal

`tts --provider` must choose providers the way `web search --provider` does: `auto` takes every configured provider that serves the requested format, in catalog order, and an explicit name takes that provider alone, with a clear line when the name is unknown, the provider has no key, it does not serve the format, or it was disabled. This subplan adds that pure resolution, the TTS failure headings, and the configured and API-key checks for TTS manifests. The registry that uses it follows in the next subplan.

This is subplan 5 of 19 decomposed from `product/plans/complete/tts-command-with-elevenlabs-provider.md`. It depends only on `tts-command-elevenlabs-1-token-and-provider-contract.md`, for `TtsProviderManifest` in `src/tts/providers/contract.ts`, `TtsFormat` in `src/tts/format.ts`, and the `elevenlabs` row in `PROJECT_TOKENS` that makes `'elevenlabs'` a valid `ProjectTokenName`. It edits no existing file.

## Requirements

1. A provider name is matched case-insensitively, `auto` included (`AUTO` and `Auto` mean `auto`), and `auto` resolves to every configured provider that serves the requested format, in the given manifest order. (Source requirement 10.)
2. An explicit provider resolves to that provider alone, so the caller never falls back from it; `auto` resolves to the ordered list the caller walks. (Source requirement 11, resolution half; the walk is in `tts-command-elevenlabs-9-core-run.md`.)
3. Resolution lines: an unknown name gives `TTS: unknown provider "<name>" (available: auto, elevenlabs).` with the name as typed and the list built from the manifests; `auto` with no configured provider gives `TTS: no provider configured.`; an explicit provider without a token gives `TTS: provider "<name>" is not configured.`; an explicit provider whose manifest does not list the format gives `TTS: provider "<name>" does not serve <format>.`; `auto` with configured providers none of which serves the format gives `TTS: no configured provider serves <format>.`. A provider is configured when it declares no token, or its token is a non-empty string in the tokens. (Source requirement 12.)
4. The failure headings are `TTS failed` and `TTS: every provider failed.`, so `formatFailures` produces `TTS failed (<name>): <reason>.` for one failure and `TTS: every provider failed.` followed by one `- <name>: <reason>` line per entry for several. (Source requirement 26, headings half.)
5. A disabled provider (one the disabled-reason lookup answers for) is skipped by `auto`; when every configured provider serving the format is disabled, `auto` gives their stored reasons through the failure headings. An explicit name of a disabled provider gives its stored `TTS failed (<name>): <reason>.` line. (Source requirement 29, resolution half.)

## Design decisions

- A new `src/tts/providers/configured.ts` exports `ttsProviderApiKey(manifest, tokens)` and `ttsProviderConfigured(manifest, tokens)`, both taking a `TtsProviderManifest` and a `ProjectTokens`, the TTS counterparts of `providerApiKey` and `isConfigured` in `src/web/providers/capabilities.ts`. No web file is edited, keeping `src/web/providers/attempt-guards.ts` (in `tts-command-elevenlabs-6-provider-registry.md`) the feature's only web-provider edit, as the source plan decides. See [Assumption 1](#assumptions).
- `ttsProviderApiKey` returns `''` for a manifest without a token, and otherwise the token's value in the tokens, or `''` when it is absent. `ttsProviderConfigured` is written in terms of it: a manifest is configured when it declares no token or its key is not `''`. This gives the same answers as `isConfigured`, because `ProjectTokens` values are only strings or absent. Do not copy the bodies of `isConfigured` and `providerApiKey`. Back to back, those bodies are more than five lines long, so a copy risks a jscpd clone (`.jscpd.json` `"minLines": 5`, `"minTokens": 50`), and jscpd runs in `npm run check:full` but not in `check-diff`. See [Assumption 1](#assumptions) and [Assumption 5](#assumptions).
- A new `src/tts/providers/resolution.ts` exports three things. `TTS_FAILURE_HEADINGS` is a `FailureHeadings` with `failed: 'TTS failed'` and `everyFailed: 'TTS: every provider failed.'`. `TtsAttemptResolution` is `{ kind: 'attempts'; manifests: TtsProviderManifest[] } | { kind: 'line'; line: string }`, the same shape as the web `AttemptResolution`. The third is `resolveTtsAttempts(manifests, disabledReason, tokens, name, format)`, with parameter types `readonly TtsProviderManifest[]`, `DisabledReason`, `ProjectTokens`, `string`, and `TtsFormat`. `FailureHeadings` and `formatFailures` are imported from `src/web/providers/failure-lines.ts`, and `DisabledReason` from `src/web/providers/resolution.ts`, each as a direct import. None is redeclared. Use `import type` for the types. See [Assumption 2](#assumptions) and [Assumption 3](#assumptions).
- `resolveTtsAttempts` lowercases `name` once. When the result is `auto`, it takes the auto path. Otherwise it looks the lowercased name up by exact `manifest.id` among all the given manifests, with no capability prefilter: unlike web search and fetch, TTS has a single capability. See [Assumption 4](#assumptions).
- The explicit path checks in this order, and the first match wins. (1) Unknown name: the line has `available:` followed by `auto` and every manifest id in the given order, joined with `, `, and shows the name as typed. (2) Disabled: the stored line. (3) Not configured. (4) Format not served, meaning `manifest.formats` does not include the format. Otherwise the result is `attempts` with that one manifest. The order is the same as `resolveFetchAttempts`, so a disabled provider's stored line beats not configured and not served, and not configured beats not served. See [Assumption 4](#assumptions).
- The auto path runs in this order. It keeps the configured manifests in the given order, and when none is left the result is `TTS: no provider configured.`. It then keeps those whose `formats` include the format, and when none is left the result is `TTS: no configured provider serves <format>.`. Finally it drops the disabled ones. When some remain, the result is `attempts` with them in order. When all of them are disabled, the line is `formatFailures` of their stored reasons with `TTS_FAILURE_HEADINGS`. A disabled provider that is unconfigured, or that does not serve the format, therefore never appears in that block. Unlike `resolveFetchAttempts`, which folds the format check into `no provider configured`, the format failure gets its own line, as the source plan words it. See [Assumption 4](#assumptions).
- Disabled handling goes through one private helper in `resolution.ts`, `storedFailures(manifests, disabledReason)`, which returns a `ProviderFailure` (`{ name: manifest.id, reason }`) for each manifest the lookup answers for, in the given order. The explicit path calls it on the one manifest, and a non-empty result becomes the stored line. The auto path calls it on the serving manifests. When it returns one entry per manifest, the result is the failure line; otherwise the attempts are the manifests without a stored reason. No `'Unknown failure'` fallback is needed. Do not copy `resolveEnabledAttempts` or `resolveDisabledAttempt` from `src/web/providers/resolution.ts`. They are typed on `WebSearchProviderManifest`, so they cannot take TTS manifests, and a copy of `resolveEnabledAttempts`'s body would be a jscpd clone. See [Assumption 3](#assumptions) and [Assumption 5](#assumptions).
- The not-configured, format, and stored lines use the manifest id (lowercase), as the web lines use `manifest.id`. Only the unknown-provider line echoes the typed name. `<format>` is the `TtsFormat` value, `wav` or `mp3`.
- Resolution reads only static manifest data and the two lookups. It never calls `activate`, has no side effects, and does not read the default catalog itself: callers pass the manifests. This matches the source design decision that manifests declare `formats` "so resolution reads only static data".
- Both files are well under the 200-line limit, about 15 and 80 code lines, and use `.js` relative imports. They are `../../project/tokens.js`, `../format.js`, `./contract.js`, and `./configured.js`, plus `../../web/providers/failure-lines.js` and `../../web/providers/resolution.js` from `resolution.ts`.

## Preserved behavior

None found. This subplan adds new pure modules and imports `formatFailures`, `FailureHeadings`, `ProviderFailure`, and `DisabledReason` without editing them.

## Assumptions

1. The web configured check reads only `manifest.token`, treats a missing or empty token value as unconfigured and a tokenless manifest as configured, and the key lookup returns `''` for both: `src/web/providers/capabilities.ts:19` `export function isConfigured(manifest: WebSearchProviderManifest, tokens: ProjectTokens): boolean {`, `src/web/providers/capabilities.ts:26` `export function providerApiKey(manifest: WebSearchProviderManifest, tokens: ProjectTokens): string {`. Token values are strings or absent: `src/project/tokens.ts:101` `export type ProjectTokens = Partial<Record<ProjectTokenName, string>>;`.
2. The failure formatter, its failure type, and its headings type: `src/web/providers/failure-lines.ts:15` `export function formatFailures(`, `src/web/providers/failure-lines.ts:1` `export type ProviderFailure = { name: string; reason: string };`, `src/web/providers/failure-lines.ts:3` `export type FailureHeadings = { failed: string; everyFailed: string };`.
3. The disabled-reason lookup type, and the web disabled helpers typed only on web manifests: `src/web/providers/resolution.ts:9` `export type DisabledReason = (id: string) => string | undefined;`, `src/web/providers/resolution.ts:11` `export function resolveEnabledAttempts(` with `eligible: readonly WebSearchProviderManifest[],`.
4. Web resolution lowercases the name once, checks `auto`, and its explicit path runs unknown, disabled, not configured, then format: `src/web/providers/fetch-resolution.ts:61` `export function resolveFetchAttempts(`, `src/web/providers/fetch-resolution.ts:69` `const requested = name.toLowerCase();`, `src/web/providers/fetch-resolution.ts:44` `const disabled = resolveDisabledAttempt(manifest, disabledReason, WEB_FETCH_FAILURE_HEADINGS);`; the search counterpart: `src/web/providers/search-resolution.ts:46` `export function resolveSearchAttempts(`.
5. The duplication check flags token-identical runs of at least 5 lines and 50 tokens in non-test sources and runs only in the full gate: `.jscpd.json:2` `"minLines": 5,`, `package.json:33` `"check:full": "npm run typecheck && npm run lint && npm run test && npm run quality && npm run duplication && npm run knip",`.

## Existing functionality

1. Auto and explicit resolution with refusal lines and format filtering, the model for `resolveTtsAttempts`'s order: `src/web/providers/fetch-resolution.ts:61` `resolveFetchAttempts`, `src/web/providers/search-resolution.ts:46` `resolveSearchAttempts`.
2. The failure formatter and its types, imported directly: `src/web/providers/failure-lines.ts:15` `formatFailures`.
3. The disabled-reason lookup type, imported directly: `src/web/providers/resolution.ts:9` `DisabledReason`.
4. The synthetic-manifest test pattern, with an `activate` `vi.fn` that proves resolution never activates: `src/web/providers/fetch-resolution.test.ts:24` `function fakeManifest(id: string, options: FakeManifestOptions = {}): FakeManifest {`.

## Implementation steps

1. **Configured helpers and resolution.** Add `src/tts/providers/configured.ts` (`ttsProviderApiKey`, `ttsProviderConfigured`) and `src/tts/providers/resolution.ts` (`TTS_FAILURE_HEADINGS`, `TtsAttemptResolution`, `resolveTtsAttempts`, and the private `storedFailures`). Add the colocated tests `src/tts/providers/configured.test.ts` and `src/tts/providers/resolution.test.ts`. They use synthetic `TtsProviderManifest`s built like `fakeManifest` in `src/web/providers/fetch-resolution.test.ts`, with `apiVersion: TTS_PROVIDER_API_VERSION`, an `activate` `vi.fn`, a `formats` list, and a token from `ProjectTokenName` (`elevenlabs`, or `tavily` for a second keyed provider) or none. The tests never use the real catalog. This one commit leaves the tree green. Build: `$janissary/scripts/run.mjs check-diff`.

Example results, from the tests (`none` is a lookup that answers nothing):

```
resolveTtsAttempts([elevenlabs], none, {}, 'ElevenLabs', 'wav')
  → TTS: provider "elevenlabs" is not configured.
resolveTtsAttempts([elevenlabs], none, { elevenlabs: 'k' }, 'polly', 'wav')
  → TTS: unknown provider "polly" (available: auto, elevenlabs).
resolveTtsAttempts([wavOnly], none, { elevenlabs: 'k' }, 'auto', 'mp3')
  → TTS: no configured provider serves mp3.
resolveTtsAttempts([elevenlabs, second], both disabled, tokens for both, 'auto', 'wav')
  → TTS: every provider failed.
    - elevenlabs: provider failed: boom
    - second: provider failed: bang
```

## Tests

- `src/tts/providers/configured.test.ts`: a tokenless manifest is configured and its key is `''`; a present token is configured and its value is returned; a missing token and an empty-string token are both unconfigured with key `''` (requirement 3).
- `src/tts/providers/resolution.test.ts`, covering requirements 1 to 5:
  - `ElevenLabs` resolves explicitly to that manifest alone, and `AUTO` behaves as `auto` (requirements 1, 2).
  - The unknown-provider line keeps the typed name and lists `auto` then every manifest id in order (requirement 3).
  - `auto` with no configured provider gives `TTS: no provider configured.` (requirement 3).
  - Explicit not configured, for a missing token and an empty-string token (requirement 3).
  - Explicit format not served (requirement 3).
  - `auto` with configured providers none serving the format gives the `no configured provider serves` line (requirement 3).
  - `auto` order across two configured synthetic manifests, a `wav`/`mp3` one and an `mp3`-only one: `wav` gives only the first and `mp3` gives both in order. A tokenless manifest counts as configured with empty tokens (requirements 1, 3).
  - A disabled provider is skipped by `auto` while the others remain (requirement 5).
  - All-disabled `auto` with one provider gives the single `TTS failed (<id>): <reason>.` line, and with two gives the every-provider block in order (requirements 4, 5).
  - A disabled provider that is unconfigured or does not serve the format is left out of that block, so `auto` gives the ordinary configured or format line instead (requirement 5).
  - An explicit disabled provider gives its stored line, beating not configured and format not served, and not configured beats format not served (requirements 3, 5).
  - No resolution, explicit or `auto`, calls any manifest's `activate` (requirement 2).
  - `TTS_FAILURE_HEADINGS` through `formatFailures` gives the exact one-failure and two-failure texts (requirement 4).

## Out of scope

- The registry, its disabled map, attempts, and the default instance (`tts-command-elevenlabs-6-provider-registry.md`).
- The attempt walk and building the capability's `apiKey` from `ttsProviderApiKey` (`tts-command-elevenlabs-9-core-run.md`).
- Any edit to `src/web/providers/`, including making the web resolution helpers generic.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and confirm it passes.
2. Read `src/tts/providers/resolution.ts` beside requirement 3 and confirm each of the five lines matches character for character, including the trailing period, and that `TTS_FAILURE_HEADINGS` matches requirement 4. A mismatch is a failure.
3. Run `npm run duplication` and confirm no reported clone names `src/tts/providers/configured.ts` or `src/tts/providers/resolution.ts`. A clone pairing either with a `src/web/providers/` file means a web body was copied and must be rewritten as the design decisions describe.
4. There is no command to exercise yet. The end-to-end `TTS: no provider configured.` check is Verification 5 of `tts-command-elevenlabs-13-typed-command-and-help.md`.
