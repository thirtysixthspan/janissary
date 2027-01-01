# Remove duplicate JanusClient unknown-method test

**Complexity: 1/10** — 0 production lines added, 0 production files edited, 3 requirements, 3 scenarios (p=3.07)

## Goal

Remove one of the two JanusClient cases in `web/src/shared/ws/ws.test.ts` that send the identical unknown-method frame and assert the identical throw, so the file no longer presents one unknown-method dispatch path as two covered scenarios.

## Requirements

1. `web/src/shared/ws/ws.test.ts` no longer contains the case "throws on a server event kind it does not recognize instead of dropping it".
2. The retained case "throws naming the kind on a method frame it does not recognize" still sends `{jsonrpc: '2.0', method: 'phantom-event', params: {}}` through the message handler and asserts it throws `Unhandled server event: phantom-event`.
3. No runtime behavior changes: no production file is edited, and the frame-routing and direct dispatch cases elsewhere are unchanged.

## Design decisions

- Delete the early constructor-adjacent case rather than the frame-routing case, because the retained title names the actual wire shape (a method frame) and sits with the other frame-shape cases — old-`t` frames, malformed frames, and a recognised method frame — while the deleted case's title speaks of a server event kind its method frame does not carry.
- Leave the direct `dispatchServerEvent` unknown-kind case in `web/src/shared/ws/server-event-dispatch.test.ts` untouched, because it exercises the dispatcher directly with no `JanusClient` frame routing, a different layer from the retained integration case.

## Preserved behavior

1. The retained case "throws naming the kind on a method frame it does not recognize" in `web/src/shared/ws/ws.test.ts` must keep passing, pinning that an unrecognised method frame reaches the dispatcher and throws naming the kind. The regression that must never occur is losing the only JanusClient-level coverage of that throw when the duplicate is removed.
2. The case "throws naming the kind on an event it does not recognize, reaching no handler" in `web/src/shared/ws/server-event-dispatch.test.ts` must keep passing, pinning that the dispatcher's default branch throws and reaches no handler. The regression that must never occur is the direct dispatch throw breaking while only the duplicate JanusClient case is deleted.
3. The case "routes a method notification frame to its server-event handler" in `web/src/shared/ws/ws.test.ts` must keep passing, pinning that a recognised method frame still reaches its handler. The regression that must never occur is a recognised-method routing case being disturbed by the duplicate removal.

## Assumptions

1. `web/src/shared/ws/ws.test.ts:52` defines "throws on a server event kind it does not recognize instead of dropping it" sending `{jsonrpc: '2.0', method: 'phantom-event', params: {}}` and asserting `.toThrow('Unhandled server event: phantom-event')`.
2. `web/src/shared/ws/ws.test.ts:156` defines "throws naming the kind on a method frame it does not recognize" sending the identical frame and asserting the identical throw.
3. `web/src/shared/ws/ws.ts:111` defines `onFrame` building `{t: parsed.method, ...params}` for a string-method record and passing it to `onEvent`, which calls `dispatchServerEvent`.
4. `web/src/shared/ws/server-event-dispatch.ts:31` defines `unhandledServerEvent` throwing ``Unhandled server event: ${t}`` from the switch default, reachable by both duplicate cases.

## Existing functionality

1. `web/src/shared/ws/ws.ts:111` holds `JanusClient.onFrame`, the frame-routing entry the retained case exercises through the fake socket's message handler.
2. `web/src/shared/ws/server-event-dispatch.ts:35` holds `dispatchServerEvent`, whose default branch the retained case and the direct dispatch case both reach.

## Implementation steps

1. Delete the case "throws on a server event kind it does not recognize instead of dropping it" from `web/src/shared/ws/ws.test.ts`, leaving every other case unchanged. Build with `$janissary/scripts/run.mjs check-diff`.

## Tests

No new tests: this is a test-only deduplication, and the retained cases named in Preserved behavior are the scenarios that must keep passing under `$janissary/scripts/run.mjs check-diff` — the retained JanusClient unknown-method throw, the direct dispatch unknown-kind throw, and recognised method-frame routing.

## Out of scope

- The direct `dispatchServerEvent` unknown-kind case in `web/src/shared/ws/server-event-dispatch.test.ts`, which tests a different layer and is left untouched.
- Any production code change: frame routing and dispatch are already correct and are not edited.
- Any spec, help, or documentation change: no user-visible behavior, command, flag, or key binding changes, and the specs describe behavior rather than test placement.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm lint, typecheck, and the related tests pass. Then search `web/src/shared/ws/ws.test.ts` for "instead of dropping it" and confirm it no longer appears, while "throws naming the kind on a method frame it does not recognize" appears once; before the fix both titles appear. A failure would show as the retained title missing from the search or as a failing test in the diff check if the wrong copy was removed.
