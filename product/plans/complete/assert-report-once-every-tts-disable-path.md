# Assert report-once for every TTS provider registry disable path

**Complexity: 1/10** — 0 production lines or files, 3 requirements, 4 test scenarios (p=3.15)

## Goal

The Tests section of `product/plans/complete/tts-command-with-elevenlabs-provider.md` promises "disable once and report once for a broken module, a missing `synthesize`, non-byte output, and a version mismatch" in `src/tts/providers/registry.test.ts`. Only the throwing-`synthesize` case runs two attempts and asserts a single report. The missing-`synthesize` and version-mismatch cases run one attempt, and the non-byte-output cases pass no reporter at all. A regression that repeats or drops the `TTS provider "<name>" disabled: <reason>.` notification on one of those paths would ship unnoticed. This fix extends the three remaining cases to run two attempts against one reporter, so the spec's promise of one notification holds as a tested contract for each disable path.

## Requirements

1. A module whose provider has no `synthesize`, attempted twice against one reporter, answers `{ kind: 'plugin-failed', reason: 'provider failed: module has no synthesize' }` both times, calls the reporter exactly once with `('elevenlabs', 'provider failed: module has no synthesize')`, and leaves the stored line `TTS failed (elevenlabs): provider failed: module has no synthesize.` (backlog entry: "run `runAttempt` twice with the same `vi.fn()` reporter and assert `toHaveBeenCalledOnce()` plus the stored line from `resolveAttempts`").
2. A manifest declaring provider API 2, attempted twice against one reporter, answers `{ kind: 'plugin-failed', reason: 'requires provider API 2' }` both times, never calls `activate`, calls the reporter exactly once with `('elevenlabs', 'requires provider API 2')`, and leaves the stored line `TTS failed (elevenlabs): requires provider API 2.` (same quote; the existing "without activating" assertion).
3. A provider whose `synthesize` resolves to a string or a plain array, attempted twice against one reporter, answers `{ kind: 'plugin-failed', reason: 'provider failed: synthesize did not return bytes' }` both times, calls the reporter exactly once with `('elevenlabs', 'provider failed: synthesize did not return bytes')`, and keeps the stored line `TTS failed (elevenlabs): provider failed: synthesize did not return bytes.` (backlog entry: "give the `it.each` … a reporter, run two attempts, and assert one call").

## Design decisions

- Change the three existing cases in place rather than adding siblings, so each disable path has one case covering disable, report-once, and the stored line, matching the throwing case "disables a provider whose synthesize throws, reporting once and keeping the first reason" (backlog entry Proposal).
- Retitle the three cases to say "reporting once", so their titles name what they now pin, as the throwing case's title does.
- Make no production change: `disable` in `createAttemptGuards` already reports only when the id is not yet in the disabled map, and every TTS disable path calls it ([Assumption 1](#assumptions), [Assumption 2](#assumptions)). The backlog entry also forbids changing `src/tts/providers/registry.ts` and `src/web/providers/attempt-guards.ts`.
- Leave `product/specs/tts.md` unchanged: its Disabled providers section already promises "one `plugin-failure` notification" when a local `tts` disables a provider ([Assumption 3](#assumptions)).

## Preserved behavior

1. A throwing `synthesize` still disables once, reports once, and keeps the first reason, pinned by `disables a provider whose synthesize throws, reporting once and keeping the first reason` in `src/tts/providers/registry.test.ts`; it guards against the first reason being overwritten by a later failure.
2. A `ProviderRequestError` from `synthesize` still fails the attempt without disabling or reporting, pinned by `reports a ProviderRequestError as failed without disabling` in the same file; it guards against a transient HTTP failure disabling the provider.
3. An aborted signal on the missing-`synthesize` and non-byte paths still answers `aborted` without disabling or reporting, pinned by `returns the signal reason for a missing synthesize` and `returns the signal reason for a result that is not bytes` in the same file.

## Assumptions

1. `disable` at `src/web/providers/attempt-guards.ts:38`–`41` sets the reason and calls `reportDisabled?.(manifest.id, reason)` only inside `if (!disabled.has(manifest.id))`, and returns `{ kind: 'plugin-failed', reason }` on every call.
2. `runAttempt` in `src/tts/providers/registry.ts` does not consult the disabled map, so a second direct attempt re-runs the same path and reaches `guards.disable` again: the version check at line 65 (`manifest.apiVersion !== TTS_PROVIDER_API_VERSION`), the missing-`synthesize` branch at line 82 (`'provider failed: module has no synthesize'`), and the non-byte branch at lines 105–109 (`'provider failed: synthesize did not return bytes'`).
3. `product/specs/tts.md:73` reads "When a local `tts` disables a provider, one `plugin-failure` notification, `TTS provider "<name>" disabled: <reason>.`, appears in the notifications tab".

## Existing functionality

1. `fakeManifest` at `src/tts/providers/registry.test.ts:51`, with its `activate` wrapped in `vi.fn`, and `returning` at line 37 build the three cases' manifests unchanged.
2. `line` at `src/tts/providers/registry.test.ts:74` reads the stored line from `registry.resolveAttempts('elevenlabs', 'wav', TOKENS)` and is reused unchanged.

## Implementation steps

1. In `src/tts/providers/registry.test.ts`, change "disables a module whose provider has no synthesize", "refuses a different provider API version without activating", and the `it.each` "disables a provider whose synthesize resolves to %s" to create one `vi.fn()` reporter, call `registry.runAttempt` twice with it, assert both outcomes, `toHaveBeenCalledOnce()`, `toHaveBeenCalledWith` the id and reason, and the stored line, keeping the version case's `activate` not-called assertion. Retitle each to end in "reporting once". Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/tts/providers/registry.test.ts`: `disables a module whose provider has no synthesize, reporting once` (requirement 1), `refuses a different provider API version without activating, reporting once` (requirement 2), and `disables a provider whose synthesize resolves to %s, reporting once` for a string and a plain array (requirement 3).
- Each changed case must fail when the `disabled.has` guard in `disable` is removed: confirmed once by temporarily removing it, running the file, and restoring `src/web/providers/attempt-guards.ts`.
- Every other case in `src/tts/providers/registry.test.ts` keeps passing unchanged.

## Out of scope

- Any change to `src/tts/providers/registry.ts`, `src/web/providers/attempt-guards.ts`, or other source.
- Report-once coverage for the web provider registry.
- The other entries in `product/backlog/pull-request.md`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`; it must pass. Then replace the `if (!disabled.has(manifest.id))` guard in `disable` in `src/web/providers/attempt-guards.ts` with an unconditional set-and-report, run `npx vitest run src/tts/providers/registry.test.ts`, and confirm the four changed cases fail on `toHaveBeenCalledOnce()` with two calls; restore the file and confirm `git diff src/web/providers/attempt-guards.ts` is empty.
