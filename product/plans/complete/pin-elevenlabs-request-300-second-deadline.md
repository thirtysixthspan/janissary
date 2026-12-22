# Pin that ElevenLabs requests are armed with the 300-second TTS deadline

**Complexity: 1/10** — 0 production lines or files, 2 requirements, 1 test scenario (p=2.61)

## Goal

`elevenlabsRequest` arms each request's signal with `TTS_PROVIDER_TIMEOUT_MS`, the 300-second ceiling the ElevenLabs plan chose instead of the web providers' 30-second `PROVIDER_TIMEOUT_MS`, because the convert endpoint returns nothing until the whole clip is rendered. Every existing timeout case injects a ready-made `TimeoutError`, and its `timed out after 300 s` reason comes from the `classifyRequestError` call, not from the timer. So arming a different deadline keeps the suite green while long renders fail. This fix adds a test that pins the deadline the request helper arms, as the timeout coverage in `product/plans/complete/tts-command-with-elevenlabs-provider.md` intends.

## Requirements

1. One `elevenlabsRequest` call arms exactly one deadline, with `TTS_PROVIDER_TIMEOUT_MS` (300,000 ms). Source: the backlog entry, "nothing asserts that `elevenlabsRequest` arms `attemptSignal` with `TTS_PROVIDER_TIMEOUT_MS`".
2. The signal `fetch` receives is the armed deadline signal, so the deadline governs the request rather than being created and dropped. Source: the same entry, "An edit that arms the web providers' `PROVIDER_TIMEOUT_MS` or another value in `elevenlabsRequest` keeps the whole suite green".

## Design decisions

- Spy on `AbortSignal.timeout` and let it call through, then assert its one call's argument and that `fetch` received the signal it returned. The Proposal's first choice was fake timers. A probe showed that `vi.useFakeTimers()` with `vi.advanceTimersByTimeAsync` does not fire `AbortSignal.timeout` under Vitest 5.0.3 on Node 24: the never-settling request outlived the 5-second test timeout. So the Proposal's named fallback applies ([Assumption 1](#assumptions), [Assumption 3](#assumptions)).
- Call with no caller signal, so `attemptSignal` returns the timeout signal itself rather than an `AbortSignal.any` composite, and the identity check holds ([Assumption 1](#assumptions)).
- Restore the spy in an `afterEach` with `vi.restoreAllMocks()` inside the `elevenlabsRequest` describe, so other cases see the real `AbortSignal.timeout`.
- Make no production change. The helper already arms `TTS_PROVIDER_TIMEOUT_MS` ([Assumption 2](#assumptions)).

## Preserved behavior

1. A `TimeoutError` from fetch still surfaces as the `ProviderRequestError` `timed out after 300 s`, pinned by `classifies a timeout rejection from fetch` in `src/tts/providers/elevenlabs-request.test.ts`.
2. A caller abort still aborts the signal fetch received, pinned by `aborts the signal fetch received when the caller signal aborts` in `src/tts/providers/elevenlabs-request.test.ts`.
3. A caller abort is still rethrown unchanged, not wrapped, pinned by `rethrows an abort from the caller signal unchanged` in `src/tts/providers/elevenlabs-request.test.ts`.
4. The constant stays 300,000 ms, pinned by the `TTS_PROVIDER_TIMEOUT_MS` assertion in `src/tts/providers/contract.test.ts`.

## Assumptions

1. `src/web/providers/http.ts:24` builds the deadline with `const timeout = AbortSignal.timeout(timeoutMs);` and line 25 returns `timeout` itself when `capability.signal` is absent.
2. `src/tts/providers/elevenlabs-request.ts:32` arms `const signal = attemptSignal(capability, TTS_PROVIDER_TIMEOUT_MS);` and passes `signal` to `capability.fetch` at line 35.
3. Vitest's fake timers do not drive Node's `AbortSignal.timeout` in this repository (Vitest 5.0.3, Node v24.22.2), as the probe described under Design decisions showed.

## Existing functionality

1. The `capability(fetcher, signal?)` helper at `src/tts/providers/elevenlabs-request.test.ts:14` (`function capability(fetcher: typeof fetch, signal?: AbortSignal)`) is reused to build the request capability.
2. The received-signal capture pattern in `aborts the signal fetch received when the caller signal aborts` (`received = init?.signal ?? undefined;`) is reused to observe the signal fetch gets.

## Implementation steps

1. In `src/tts/providers/elevenlabs-request.test.ts`, import `afterEach` and `TTS_PROVIDER_TIMEOUT_MS`, and add a `vi.restoreAllMocks()` `afterEach` to the `elevenlabsRequest` describe. Add the case `arms the request signal with the 300-second TTS deadline`, which covers requirements 1 and 2. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/tts/providers/elevenlabs-request.test.ts`: `arms the request signal with the 300-second TTS deadline` (requirements 1, 2).
- The new case must fail when `elevenlabsRequest` arms the web providers' `PROVIDER_TIMEOUT_MS` instead. Confirm this once by making that edit temporarily and running the file, then restore the file.
- The existing cases in `src/tts/providers/elevenlabs-request.test.ts` and `src/tts/providers/elevenlabs.test.ts` keep passing unchanged.

## Out of scope

- Any change to `src/tts/providers/elevenlabs-request.ts`, `src/web/providers/http.ts`, or the 300-second value.
- Scaling the deadline with text length, which the ElevenLabs plan records as the upgrade path.
- Spec and help changes: `product/specs/tts.md` already states that each provider attempt may take 300 seconds.

## Verification

Run `$janissary/scripts/run.mjs check-diff`; it must pass. Then, in `src/tts/providers/elevenlabs-request.ts`, import `PROVIDER_TIMEOUT_MS` from `../../models/providers/result.js` and pass it to `attemptSignal` instead of `TTS_PROVIDER_TIMEOUT_MS`. Run `npx vitest run src/tts/providers/elevenlabs-request.test.ts` and confirm that only the new case fails, expecting `300000` but receiving `30000`. Restore the file and confirm `git diff src/tts/providers/elevenlabs-request.ts` is empty.
