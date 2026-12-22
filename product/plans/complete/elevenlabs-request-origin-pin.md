# Pin the ElevenLabs API key to the ElevenLabs origin and refuse redirects

**Complexity: 2/10** — ~8 added lines in 1 file, 5 requirements, 3 test scenarios (p=4.13)

## Goal

`elevenlabsRequest` adds the user's `xi-api-key` header to whatever URL its caller passes, and it leaves `fetch` on its default redirect mode. That mode follows a redirect and forwards custom headers such as `xi-api-key` to the new target even when it is on another origin, because the Fetch standard strips only `Authorization` on a cross-origin redirect. A later caller that builds its URL from response data, or a redirect from the API host, would send the key to a third party with no error and nothing in the logs. Nothing enforces the module comment's claim that this is the one place the ElevenLabs host lives. This fix refuses any URL outside `https://api.elevenlabs.io` before the key is attached, and makes a redirect fail with a printable reason instead of being followed, so the key only ever reaches ElevenLabs.

This repairs the only entry of `product/backlog/pull-request.md` on PR #2674, recorded against `tts-command-elevenlabs-3-elevenlabs-voice-lookup.md`.

## Requirements

1. A URL whose origin differs from `https://api.elevenlabs.io`, such as `https://example.com/v1/x`, makes `elevenlabsRequest` reject with a plain `Error`, not a `ProviderRequestError`, and `fetch` is never called. (Backlog entry: "When the resulting `origin` differs from `ELEVENLABS_API_ORIGIN`, throw a plain `Error` … before any header is set or `fetch` runs" and "add a test that passes `https://example.com/v1/x` and asserts `fetch` is never called".)
2. Every request handed to `fetch` carries `redirect: 'error'`. (Backlog entry: "Also pass `redirect: 'error'` in the init handed to `capability.fetch`" and "extend the first test … to assert `init.redirect` is `'error'`".)
3. Callers cannot override the redirect mode: the `init` parameter's type excludes `redirect` as well as `signal`. (Backlog entry: "The `Omit<RequestInit, 'signal'>` parameter type could also omit `redirect` so callers cannot override it.")
4. A server that answers with a redirect makes the request reject with a `ProviderRequestError` carrying the network error's first line, and the redirect target receives no request. (Backlog entry: "a redirect rejects inside the existing `try` and `classifyRequestError` turns it into a `ProviderRequestError` with the network error's first line"; Proposal Risk: "a legitimate same-origin redirect from ElevenLabs would then fail with a printable reason instead of being followed, which the new redirect test would show".)
5. The module comment states that the API key goes only to the ElevenLabs origin and that redirects are refused. (Existing Issue: "nothing enforces the module comment's claim that this is the one place the ElevenLabs host lives".)

## Design decisions

- `elevenlabsRequest` resolves its `url` with `new URL(url, ELEVENLABS_API_ORIGIN)` and compares the result's `origin` with `ELEVENLABS_API_ORIGIN`, as the proposal says. A mismatch throws a plain `Error` naming the refused origin, outside the `try`, before the headers are built. A plain `Error` is a programming fault: no caller builds such a URL today, and the provider contract treats a non-`ProviderRequestError` rejection as a plugin failure (Assumption 3).
- The resolved `URL` object, not the caller's original value, is what `fetch` receives, so the URL that was checked is exactly the one requested. An absolute URL keeps the same `href`, so the existing URL assertions hold (Assumption 4).
- `redirect: 'error'` is set after the spread of `init`, alongside `headers` and `signal`. With `redirect` also removed from the parameter type, no caller can loosen it.
- A redirect rejection goes through the existing `try`/`classifyRequestError` path unchanged. Node's fetch rejects a refused redirect with `TypeError: fetch failed`, so the reason is `fetch failed` (Assumption 2).
- The redirect test uses a real `node:http` loopback server rather than a fake `fetch`, because only the real fetch shows that `redirect: 'error'` stops the second request. The capability's `fetch` forwards the init unchanged to the loopback server's URL, since the origin pin refuses a loopback URL passed directly.
- `src/tts/providers/elevenlabs-voices.ts` does not change: `fetchPage` builds its URL from `ELEVENLABS_API_ORIGIN` and passes only `method` (Assumption 1). The request module stays far under the 200-line limit.

## Preserved behavior

1. The request still carries the `xi-api-key` header, the caller's headers, method and body, and an `AbortSignal`; dropping any of them must not happen. Test: "sends the request with the api key header, the caller headers, and a signal" in `src/tts/providers/elevenlabs-request.test.ts`.
2. A network rejection still becomes a `ProviderRequestError` with its first line. Test: "reports the first line of a network rejection".
3. An abort from the caller's signal is still rethrown unchanged, not wrapped. Test: "rethrows an abort from the caller signal unchanged".
4. A 2xx response is still returned with its body unread. Test: "returns a 2xx response with its body unread".
5. The voice-name lookup still requests `/v2/voices` on the ElevenLabs origin with its query parameters. Test: "builds the first page URL from the name with the page size and no total count" in `src/tts/providers/elevenlabs-voices.test.ts`.

## Assumptions

1. The only production caller builds its URL from the origin constant: `src/tts/providers/elevenlabs-voices.ts:40` `const url = new URL('/v2/voices', ELEVENLABS_API_ORIGIN);`.
2. A fetch rejection is classified by its first line: `src/web/providers/http.ts:61` `return new ProviderRequestError(firstLine(error));`.
3. The provider contract treats any rejection other than `ProviderRequestError` as a plugin failure: `src/tts/providers/contract.ts:21` `Any other throw is a plugin`.
4. The existing first test compares `String(input)` with `URL_TEXT`: `src/tts/providers/elevenlabs-request.test.ts:40` `expect(requests[0]?.url).toBe(URL_TEXT);`.

## Existing functionality

1. `classifyRequestError` in `src/web/providers/http.ts:54` `export function classifyRequestError(` already turns a fetch rejection into a printable `ProviderRequestError`; the redirect rejection reuses it.
2. The `capability` helper in `src/tts/providers/elevenlabs-request.test.ts:12` `function capability(fetcher: typeof fetch, signal?: AbortSignal): WebSearchCapability {` builds the capability for the new tests.

## Implementation steps

1. **Origin pin and redirect refusal.** In `src/tts/providers/elevenlabs-request.ts`, change the `init` type to `Omit<RequestInit, 'signal' | 'redirect'>`, resolve and check the URL's origin before building headers, pass the resolved URL and `redirect: 'error'` to `capability.fetch`, and extend the module comment. In `src/tts/providers/elevenlabs-request.test.ts`, extend the first test and add the two new tests below. Build: `$janissary/scripts/run.mjs check-diff`.

Observable examples:

```
elevenlabsRequest(cap, 'https://example.com/v1/x', …)  → Error: refusing to send the ElevenLabs API key to https://example.com; fetch not called
server answers 302 Location: <other server>           → ProviderRequestError: fetch failed; other server got no request
```

## Tests

- `src/tts/providers/elevenlabs-request.test.ts`:
  - "sends the request with the api key header, the caller headers, and a signal" gains an assertion that `init.redirect` is `'error'` (requirement 2).
  - "refuses a URL outside the ElevenLabs origin without calling fetch": passes `https://example.com/v1/x`; rejects with an `Error` that is not a `ProviderRequestError`, and the `fetch` mock has no calls (requirement 1).
  - "reports a redirect as a failure without following it": a loopback server answering `302` with a `Location` on a second loopback server; rejects with `ProviderRequestError` `fetch failed`, and the second server records no request (requirement 4).
  - Requirement 3 is a type constraint checked by the typecheck in `check-diff`; requirement 5 is checked by reading the comment.
  - Every other test in the file and all of `src/tts/providers/elevenlabs-voices.test.ts` stay unchanged (preserved behavior 1 to 5).

## Out of scope

- `product/specs/tts.md` does not exist on this branch yet; `tts-command-elevenlabs-13-typed-command-and-help.md` creates it, so no spec is edited here.
- The synthesis provider of `tts-command-elevenlabs-4-elevenlabs-provider.md`, which will call `elevenlabsRequest` with a URL built from `ELEVENLABS_API_ORIGIN` and needs no change for this fix.
- The web search providers' `requestJson`, which carries its keys differently and is not part of this entry.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and confirm it passes.
2. Read `src/tts/providers/elevenlabs-request.ts` and confirm the origin check runs before the headers are built and outside the `try`, that `fetch` receives the checked URL with `redirect: 'error'` set after the spread of `init`, and that the parameter type omits `redirect`. A check after the header is set, a `redirect` a caller can override, or a fetch of the caller's unchecked value is a failure. No command uses the request helper yet, so there is no end-to-end check until `tts-command-elevenlabs-13-typed-command-and-help.md` lands.
