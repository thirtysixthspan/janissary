# Share provider activation across web search, fetch and speech
**Complexity: 7/10** — about 240 added lines across 28 production files with 25 scenarios (p=6.61)

## Goal

Give search, fetch and speech one place to classify failures and activate providers. Each registry keeps its own catalog, selection rules and disabled providers.

## Requirements

1. Use “one activation routine in both provider registries” to check compatibility and load the requested operation on demand.
2. Move the shared contract to a neutral module and “Rename `WebSearchCapability` to `ProviderCapability`”. Providers receive their own key, fetch function and optional signal.
3. Keep “two copies of that class” out of the implementation by using one error class so an expected request failure stays local to the attempt.
4. Exercise the shared guards directly as requested by “add one as it moves”. Cover missing reporters, repeated failures and cancellation.

## Design decisions

- Move the shared types, error class and helpers to `src/provider-attempts/`. Use a provider identifier for disabled state. Keep the two web headings in the web feature.
- Extract the pure error helpers used by the HTTP classifier from the model command runner. This keeps the neutral code independent of subprocess and shell imports.
- Pass each registry's version, guards, requested operation and missing-method message to the generic loader. The return type requires that operation on a successfully loaded provider.
- Keep the existing request and response validation at each call site. Update contract comments and the contributor reference for the new imports.

## Preserved behavior

1. A version mismatch refuses activation before import. “refuses a manifest written for another API version without activating it” covers search.
2. A request error during activation disables the provider. “disables a provider whose activate throws a ProviderRequestError” covers synthesis.
3. An expected request failure leaves the provider available. “reports a ProviderRequestError as an expected failure without disabling” covers search.
4. Search and fetch share a disabled set. “skips a provider disabled by a search attempt in fetch resolution” prevents a second attempt on a broken provider.
5. Speech keeps separate state. “never disables a web provider that shares a TTS provider id” guards against cross-registry interference.
6. A missing method during cancellation returns the signal reason. “returns the signal reason for a missing synthesize” guards against false disablement.
7. An abort during a request preserves the error. “rejects with the thrown error when a provider aborts and then throws” covers fetch.
8. An empty search is a valid answer. “does not fall back when the first provider returns zero results” covers the boundary.
9. Fallback preserves order and output. “falls back through failures and prints only the first answer” covers fetch.
10. Speech rejects malformed audio. “fails bytes that are not the requested format with invalid response and writes nothing” guards against writing invalid clips.

## Assumptions

1. `src/web/providers/contract.ts:37` declares `WEB_PROVIDER_API_VERSION` and `src/tts/providers/contract.ts:32` declares `TTS_PROVIDER_API_VERSION`. The existing v1 fixtures use these contracts.
2. `src/web/providers/registry.ts:89` and `src/tts/providers/registry.ts:45` each create a `disabled` map. Shared logic can use the guards bound to each map.
3. `src/models/providers/result.ts:1` imports `execFile`. Its pure error helpers have callers outside model discovery.

## Existing functionality

1. `src/web/providers/attempt-guards.ts:32` provides `createAttemptGuards` and records the first failure per identifier.
2. `src/web/providers/http.ts:23` combines caller cancellation and a timeout in `attemptSignal`.
3. `src/web/providers/failure-lines.ts:15` uses `formatFailures` to render ordered failures with supplied headings.

## Implementation steps

1. Move `ProviderRequestError`, `ProviderCapability`, `DisabledReason`, `createAttemptGuards`, `formatFailures`, `attemptSignal` and `classifyRequestError` into `src/provider-attempts/`. Extract `firstLine` and `isTimeout` there and update all web, TTS, model and MCP imports, including public fetch and the fixture tests. Keep web-specific headings with web resolution. Run `$janissary/scripts/run.mjs check-diff`.
2. Replace duplicate activation in both registries with a generic loader in `src/provider-attempts/activation.ts`. Pass the operation, version, capability, guards and failure text. A missing fetch method still reports `provider failed: module has no fetch`. Run `$janissary/scripts/run.mjs check-diff`.
3. Add the guard cases and check the v1 fixtures. Clarify provider failures in the web search, web fetch and speech specs. Update the web provider reference. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- For requirements 1 and 2, use `src/web/providers/registry.test.ts` and `src/tts/providers/registry.test.ts` for lazy activation, version rejection, missing methods, malformed results, successful results, cancellation and distinct disabled sets. Run each `fixture-v1` and `fixture-v1-fetch` compatibility test.
- For requirement 3, exercise expected failures, timeouts, ordinary network errors, cancellation and fallback in `src/web/providers/http.test.ts`, `src/web/search/search.test.ts`, `src/web/fetch/fetch.test.ts` and `src/tts/run.test.ts`. Verify the model and MCP callers through their existing tests.
- For requirement 4, add `src/provider-attempts/attempt-guards.test.ts` for the first stored reason, one report, missing reporter, activation errors, request errors, unexpected call failures and both cancellation paths.

## Out of scope

Provider ordering, credentials, transport behavior, request formats, audio validation and command syntax stay with their feature owners.

## Verification

Run `$janissary/scripts/run.mjs check-diff`, full lint and tests. Inspect both registries and the shared modules for a single error class, one activation path and separate maps. Run `npm run test:server -- src/tts/providers/default-registry.test.ts src/web/providers/registry.test.ts` and check that a disabled web provider still leaves speech with the same identifier available. A failed isolation assertion or changed error text blocks delivery.
