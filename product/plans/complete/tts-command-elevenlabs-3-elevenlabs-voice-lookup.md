# Add the ElevenLabs request helper with error decoding and the voice-name lookup

**Complexity: 5/10** — 40 test scenarios across error decoding and pagination, 8 requirements, ~120 added lines in 2 new files (p=5.59)

## Goal

The ElevenLabs provider makes two kinds of request: a voices search that turns `--voice-name` into a voice ID, and the text-to-speech convert call. Both share the same authentication, the 300-second timeout, and the decoding of ElevenLabs's JSON `detail` error bodies into a printable reason. This subplan adds that shared request helper and the paginated voice-name lookup; the convert call and the provider module follow in `tts-command-elevenlabs-4-elevenlabs-provider.md`.

This is subplan 3 of 19 decomposed from `product/plans/complete/tts-command-with-elevenlabs-provider.md`. It depends on `tts-command-elevenlabs-1-token-and-provider-contract.md` for `TTS_PROVIDER_TIMEOUT_MS` in `src/tts/providers/contract.ts`, which also creates the `src/tts/providers/` directory. It changes no existing file.

## Requirements

1. An ElevenLabs request sends through `capability.fetch` with the `xi-api-key` header set to the capability's `apiKey`, keeping every header the caller passed, and with the attempt signal: the caller's signal combined with a fresh 300-second timeout for that one request. (Source design decisions on the REST endpoint and the timeout.)
2. A non-2xx response whose body is JSON with a `detail` object uses `<code>: <message>` as the failure reason, taking `detail.code` or, when that is not a non-empty string, the legacy `detail.status`, with `detail.message`; each must be a non-empty string. A body without that shape (not JSON, empty, a `detail` string, a `detail` array, or a `detail` object missing either field) falls back to `HTTP <status> <status text>`, trimmed, so an empty status text gives `HTTP <status>`. (Source requirement 27.)
3. A decoded `<code>: <message>` reason is reduced to its first line with trailing `.`, `!`, and `?` removed, the way every other provider reason is, because the failure line appends its own period; `quota_exceeded: This request exceeds your quota.` prints as `TTS failed (elevenlabs): quota_exceeded: This request exceeds your quota.` with one period. (Source requirement 26's line shape; see [Assumption 6](#assumptions).)
4. A request or body read that times out fails with exactly `timed out after 300 s`; a network error fails with its first line; an aborted caller signal rethrows the abort error unchanged rather than producing a reason. (Source requirement 28, timeout and network halves; see [Assumption 2](#assumptions) and [Assumption 5](#assumptions).)
5. `--voice-name` is resolved with `GET https://api.elevenlabs.io/v2/voices?search=<name>&page_size=100&include_total_count=false`, following `next_page_token` while `has_more` is true, keeping only voices whose `name` equals the requested name case-insensitively and exactly (no trimming, no partial match). Exactly one match supplies its `voice_id`. (Source requirement 14; source design decision on `--voice-name`.)
6. No match fails the attempt with the reason `no voice named "<name>"`; more than one distinct `voice_id` matching fails it with `voice name "<name>" matches <n> voices; use --voice-id`, with `<name>` as typed and `<n>` the distinct count. A voice ID seen on two pages counts once. (Source requirement 14.)
7. A voices page that is not JSON, is not a JSON object, or lacks a `voices` array fails with `invalid response`. A non-2xx voices page fails with the requirement 2 reason. (Source requirement 28; matches `requestJson`'s `invalid response`.)
8. Every expected failure above is thrown as `ProviderRequestError` with the reason as its message, so the registry classifies it as an attempt failure and not a plugin failure. (Source design decision reusing `ProviderRequestError`; see [Assumption 3](#assumptions).)

## Design decisions

- A new `src/tts/providers/elevenlabs-request.ts` exports `ELEVENLABS_API_ORIGIN = 'https://api.elevenlabs.io'`, `elevenlabsFailureReason`, `elevenlabsRequest`, and `readBody`; `tts-command-elevenlabs-4-elevenlabs-provider.md` consumes the origin, the request, and the body reader with these signatures unchanged:
  - `ELEVENLABS_API_ORIGIN`, the only place the host is written.
  - `elevenlabsFailureReason(status: number, statusText: string, bodyText: string): string`, pure: parse `bodyText` as JSON into `unknown` inside a `try` (a parse failure means the fallback), narrow with `isRecord` from `src/value-guards.ts` on the body and on `detail`, pick `detail.code` when it is a non-empty string and otherwise `detail.status` when it is one, require `detail.message` to be a non-empty string, and return `firstLine` of `<code>: <message>`; anything else returns `HTTP <status> <status text>` trimmed, built as `requestJson` builds it. Parsing into `unknown` and narrowing keeps the type-aware `no-unsafe-member-access` and `no-unsafe-assignment` rules satisfied. See [Assumption 4](#assumptions), [Assumption 6](#assumptions), and [Assumption 7](#assumptions).
  - `elevenlabsRequest(capability: WebSearchCapability, url: string | URL, init: Omit<RequestInit, 'signal'>): Promise<Response>`. It copies `init.headers` into a new `Headers`, sets `xi-api-key` to `capability.apiKey`, and sends `{ ...init, headers, signal: attemptSignal(capability, TTS_PROVIDER_TIMEOUT_MS) }` through `capability.fetch`. A thrown fetch error is rethrown as `classifyRequestError(capability.signal, error, TTS_PROVIDER_TIMEOUT_MS)`, the way `send` in `src/web/providers/http.ts` does. On a 2xx response it returns the response unread. On a non-2xx response it reads the body text through `readBody` (so a failed error-body read is classified the same way) and throws `new ProviderRequestError(elevenlabsFailureReason(response.status, response.statusText, text))`. See [Assumption 1](#assumptions), [Assumption 2](#assumptions), and [Assumption 3](#assumptions).
  - `readBody<T>(capability: WebSearchCapability, response: Response, read: (response: Response) => Promise<T>): Promise<T>`, which awaits `read(response)` and rethrows any error through `classifyRequestError(capability.signal, error, TTS_PROVIDER_TIMEOUT_MS)`, the way `readText` in `src/web/providers/http.ts` does, so callers never see a raw body-read error. Subplan 4 calls it with `(r) => r.arrayBuffer()`; the lookup calls it with `(r) => r.text()`.
- The capability type is `WebSearchCapability` from `src/web/providers/contract.ts`, the type subplan 1's `TtsProvider.synthesize` receives, so `attemptSignal` and `classifyRequestError` accept it with no adapter. See [Assumption 1](#assumptions).
- Every HTTP request gets its own 300-second signal: each voices page and the convert call. A body read is bounded by the signal of the request that produced its response, because `fetch` aborts the body stream with that signal. A slow voices page and a slow render therefore report the same `timed out after 300 s`, since `classifyRequestError` prints `timeoutMs / 1000` and `TTS_PROVIDER_TIMEOUT_MS` is `300_000`. See [Assumption 2](#assumptions).
- A new `src/tts/providers/elevenlabs-voices.ts` exports `resolveVoiceId(name: string, capability: WebSearchCapability): Promise<string>`. It builds each page URL as `new URL('/v2/voices', ELEVENLABS_API_ORIGIN)` with `URLSearchParams` in the order `search`, `page_size=100`, `include_total_count=false`, and, from the second page on, `next_page_token` set to the previous page's token. It sends each page with `elevenlabsRequest(capability, url, { method: 'GET' })`, reads it with `readBody(capability, response, (r) => r.text())`, and parses it into `unknown`, throwing `ProviderRequestError('invalid response')` on a parse failure or a body that is not an object with a `voices` array, as `decodeResults` in `src/web/providers/decode.ts` does. See [Assumption 4](#assumptions) and [Existing functionality 4](#existing-functionality).
- The walk continues only while the page's `has_more` is exactly `true` and its `next_page_token` is a non-empty string different from the token just sent. Any other combination ends the walk and matches the voices collected so far, so a looping or malformed cursor cannot hang the attempt and adds no new reason.
- A voice entry that is not an object, or lacks a string `name` or a non-empty string `voice_id`, is skipped. Matching compares `entry.name.toLowerCase()` with `name.toLowerCase()`, as `search-resolution.ts` compares provider names, because the API's `search` is fuzzy and returns near misses such as `George Clooney` for `george`. Matches are collected as a set of `voice_id` values, so a voice repeated across pages counts once. See [Existing functionality 5](#existing-functionality).
- The reasons are built with `name` as passed in. The parser in `tts-command-elevenlabs-7-command-parser.md` already joins a multi-word `--voice-name` with single spaces and refuses an empty value, so the lookup does not trim or re-validate it.
- The helper is the only place the ElevenLabs host, the `xi-api-key` header, the timeout, and the `detail` decoding live, so the convert call in subplan 4 reuses it rather than restating them.
- `elevenlabs-request.ts` is about 65 code lines and `elevenlabs-voices.ts` about 55, both well under the 200-line `max-lines` limit. Imports are direct `.js` relative imports from each symbol's defining file (`../../web/providers/http.js`, `../../web/providers/contract.js`, `../../models/providers/result.js`, `../../value-guards.js`, `./contract.js`, and `./elevenlabs-request.js`), with no re-exports.

## Preserved behavior

None found. This subplan adds new modules and changes no existing behavior; the web HTTP helpers are imported, not edited.

## Assumptions

1. `attemptSignal` combines the caller's signal with a per-request timeout and takes a `WebSearchCapability`: `src/web/providers/http.ts:23` `export function attemptSignal(capability: WebSearchCapability, timeoutMs: number): AbortSignal {`.
2. `classifyRequestError` returns the original error when the caller's signal has aborted, a `ProviderRequestError` reading `timed out after ${timeoutMs / 1000} s` when `isTimeout` holds, and otherwise one carrying `firstLine(error)`: `src/web/providers/http.ts:59` `if (signal?.aborted === true) return error;` and `src/web/providers/http.ts:60` `` new ProviderRequestError(`timed out after ${timeoutMs / 1000} s`) ``.
3. `ProviderRequestError` is the expected-failure class whose message is printed unchanged: `src/web/providers/contract.ts:103` `export class ProviderRequestError extends Error`.
4. `requestJson` builds the HTTP fallback reason trimmed and throws `invalid response` for a body that is not JSON: `src/web/providers/http.ts:13` `` `HTTP ${response.status} ${response.statusText}`.trim() `` and `src/web/providers/http.ts:19` `throw new ProviderRequestError('invalid response');`.
5. `isTimeout` is true only for an `Error` named `TimeoutError` (or `ETIMEDOUT`, or a killed child) and never for an abort, so a test simulates a timeout by having `fetch` reject with `new DOMException('deadline', 'TimeoutError')`: `src/models/providers/result.ts:53` `export function isTimeout(error: unknown): boolean {` with `return error.name === 'TimeoutError'`.
6. `firstLine` takes the first line of an `Error`'s message or of `String(value)`, trims it, strips trailing `.`, `!`, and `?`, and falls back to `provider request failed` when empty: `src/models/providers/result.ts:47` `export function firstLine(error: unknown): string {` with `.replace(/[.!?]+$/u, '')`.
7. The failure line appends its own period after the reason: `src/web/providers/failure-lines.ts:21` `` return `${headings.failed} (${failure.name}): ${failure.reason}.`; ``.
8. `isRecord` is the shared JSON-object guard: `src/value-guards.ts:11` `export function isRecord(value: unknown): value is Record<string, unknown> {`.
9. Provider HTTP tests inject `fetch` as a `vi.fn<typeof fetch>` returning `Response` objects, and build the capability with or without a signal: `src/web/providers/http.test.ts:22` `const fetcher = vi.fn<typeof fetch>(async (input, init) => {` and `src/web/providers/http.test.ts:13` `function capability(fetcher: typeof fetch, signal?: AbortSignal): WebSearchCapability {`.

## Existing functionality

1. Attempt signal and request-error classification, reused by direct import: `src/web/providers/http.ts:23` `attemptSignal`, `src/web/providers/http.ts:54` `classifyRequestError`.
2. The send and body-read wrappers `elevenlabsRequest` and `readBody` mirror: `src/web/providers/http.ts:28` `async function send(` and `src/web/providers/http.ts:42` `async function readText(`.
3. The expected-failure class: `src/web/providers/contract.ts:103` `ProviderRequestError`.
4. Decoding an untrusted JSON page into `invalid response` or skipped entries: `src/web/providers/decode.ts:4` `export function decodeResults(` with `if (!isRecord(body) || !Array.isArray(body.results)) {`.
5. Case-insensitive name matching by `toLowerCase` on both sides: `src/web/providers/search-resolution.ts:53` `const requested = name.toLowerCase();`.
6. Reason normalization to one line: `src/models/providers/result.ts:47` `firstLine`.
7. The timeout, abort, network, and body-read-timeout test cases to model: `src/web/providers/http.test.ts:62` `it('classifies a timeout rejection'`, `src/web/providers/http.test.ts:108` `it('rethrows an abort from the capability signal unchanged'`, and `src/web/providers/http.test.ts:94` `it('classifies a body read timeout as a timeout rather than an invalid response'`.

## Implementation steps

1. **Request helper and lookup.** Add `src/tts/providers/elevenlabs-request.ts` and `src/tts/providers/elevenlabs-voices.ts` with the colocated tests below, each building its capability the way `src/web/providers/http.test.ts` does and injecting a `vi.fn<typeof fetch>`. Nothing outside the tests imports the new modules yet; subplan 4 is the first production caller. Build: `$janissary/scripts/run.mjs check-diff`, which must pass on this commit alone.

Example reasons (from tests):

```
401 {"detail":{"status":"invalid_api_key","message":"Invalid API key"}}   → invalid_api_key: Invalid API key
400 {"detail":{"type":"validation_error","code":"text_too_long","message":"Text is too long."}} → text_too_long: Text is too long
500 <html>…</html> with status text Internal Server Error                → HTTP 500 Internal Server Error
fetch rejects with DOMException TimeoutError                             → timed out after 300 s
fetch rejects with TypeError("fetch failed\ncause: ECONNRESET")          → fetch failed
resolveVoiceId('george') over pages [George Clooney], [George]           → George's voice_id
resolveVoiceId('Nobody')                                                 → no voice named "Nobody"
resolveVoiceId('Sam') with two voices named Sam and sam                  → voice name "Sam" matches 2 voices; use --voice-id
```

## Tests

- `src/tts/providers/elevenlabs-request.test.ts`:
  - The `xi-api-key` header carries the capability's key, a caller's `content-type` header survives alongside it, the method, URL, and body reach `fetch` unchanged, and `fetch` receives an `AbortSignal` that aborts when the caller's signal aborts (requirement 1).
  - A 2xx response is returned with its body unread (requirement 1).
  - `detail.code` with `detail.message` gives `<code>: <message>`; legacy `detail.status` gives `<status>: <message>`; `detail.code` wins when both are present; a message ending in `.` loses it and a two-line message keeps only its first line (requirements 2, 3).
  - A `detail` string, a `detail` array, a `detail` object without `message`, a non-JSON body, and an empty body each give `HTTP <status> <status text>`; an empty status text gives `HTTP <status>` (requirement 2).
  - A `TimeoutError` rejection from `fetch` and from the error-body read each give exactly `timed out after 300 s`; a network rejection gives its first line; an aborted caller signal rejects with the abort error itself, not a `ProviderRequestError`; every reason is a `ProviderRequestError` (requirements 4, 8).
  - `readBody` returns the read's value and classifies a `TimeoutError` read failure as `timed out after 300 s` (requirement 4).
- `src/tts/providers/elevenlabs-voices.test.ts`:
  - The first URL is `https://api.elevenlabs.io/v2/voices` with `search` equal to the name (a two-word name round-trips), `page_size=100`, `include_total_count=false`, and no `next_page_token`; the second URL carries the first page's `next_page_token`; the request is a `GET` with the `xi-api-key` header (requirement 5).
  - An exact case-insensitive match found on the second page after following `next_page_token` resolves to its `voice_id`; a fuzzy hit with a different name is ignored; an entry without `voice_id` or with a non-string `name` is skipped (requirement 5).
  - `has_more: false` stops after one page; `has_more: true` with a missing or repeated `next_page_token` stops and matches what was collected, with no further `fetch` (requirement 5).
  - No match gives `no voice named "<name>"` with the name as typed; two distinct matches give `voice name "<name>" matches 2 voices; use --voice-id`; the same `voice_id` on two pages counts once and resolves (requirement 6).
  - A non-JSON page, a JSON array page, and a page without `voices` give `invalid response`; a non-2xx page gives the `detail` reason (requirements 7, 8).

## Out of scope

- The convert call, the format map, the defaults, and the catalog entry (`tts-command-elevenlabs-4-elevenlabs-provider.md`).
- A `tts voices` listing command.
- Scaling the timeout with text length; the 300-second ceiling is fixed by subplan 1.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and confirm it passes.
2. Read `src/tts/providers/elevenlabs-request.ts` and confirm the host, the `xi-api-key` header, the timeout, and the `detail` decoding appear only there; `grep -rn "api.elevenlabs.io\|xi-api-key" src` must list only that file and the two test files. A second copy in another module is a defect.
3. With a real ElevenLabs key, confirm the API shapes the lookup and decoder rely on: `curl -s -H "xi-api-key: $KEY" 'https://api.elevenlabs.io/v2/voices?search=george&page_size=100&include_total_count=false'` returns an object with a `voices` array containing an entry whose `name` is `George` and `voice_id` is `JBFqnCBsd6RMkjVDRZzb`, plus `has_more` and `next_page_token`; the same call with `xi-api-key: wrong` returns a 401 whose body has a `detail` object with `status` or `code` and `message`. A missing field, or a `detail` of another shape, means the decoder or walk must be revisited before subplan 4 lands. There is no command to exercise yet; an end-to-end `--voice-name George` run belongs to the command subplan `tts-command-elevenlabs-13-typed-command-and-help.md`.
