# Serialize WebSocket requests before reserving a reply callback or deadline
**Complexity: 2/10** — 2 added lines in one production file with 5 requirements (p=3.89)

## Goal

Release all request resources when a plugin passes a circular payload. An intent without a deadline currently retains its reply callback until the connection closes.

## Requirements

1. Keep the “existing promise rejection for serialization errors” so a circular payload rejects with the original TypeError.
2. Send no frame for a circular payload, as required by “nothing is sent.”
3. Leave no pending reply callback after rejection, including for “an intent without a deadline.”
4. Leave no request timer after rejection, as required by “no timer remains.”
5. Verify that “a synchronous reply can still settle the request” with a reply delivered inside the socket's send call.

## Design decisions

- Serialize the entire request inside the promise executor after checking the socket. An exception there rejects the promise directly.
- Register the callback and optional deadline before dispatching the serialized frame. This lets an immediate reply find the callback and clear the deadline.

## Preserved behavior

1. A closed socket resolves with a failed result and no error, as covered by “request resolves with a failed result and no error when socket is closed.”
2. A send exception settles the request as a connection failure, as covered by “settles a request whose send throws instead of retaining its callback.”
3. A silent request times out once and drops a late reply, as covered by “settles a silent request at its deadline and ignores a late reply.”
4. Closing the socket settles every outstanding request, as covered by “settles every pending request when the socket closes.”
5. A plugin receives the result for its own tab, as covered by “binds every intent to its own tab label and returns the result.”
6. A plugin receives the server's refusal message, as covered by “preserves the server error when an intent is refused.”

## Assumptions

1. `src/protocol/plugin.ts:26` declares `payload: unknown`, so a caller can supply a circular object.
2. `web/src/plugins/plugin-client-capabilities.ts:56` calls `client.request<Result>` without a deadline for plugin intents.

## Existing functionality

1. `web/src/shared/ws/ws.ts:124` forwards requests through `this.rpc.request(call, options)`.
2. `web/src/shared/ws/rpc-exchange.ts:56` uses `dispatch` to handle send failures once the request is registered.
3. `web/src/shared/ws/rpc-exchange.ts:31` uses `settle` to remove a pending callback and clear its deadline.

## Implementation steps

1. In `web/src/shared/ws/rpc-exchange.ts`, move JSON serialization in `RpcExchange.request` between the open-socket check and registration. Pass the resulting string to `dispatch`. Run `$janissary/scripts/run.mjs check-diff`.
2. Add the circular payload and synchronous reply cases to `web/src/shared/ws/ws.test.ts`. Run `$janissary/scripts/run.mjs check-diff`.
3. Describe local rejection in `product/specs/websocket-rpc.md` under Accepted envelopes. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

1. In `web/src/shared/ws/ws.test.ts`, send a self-referencing plugin payload through `JanusClient.request` with a 100 ms deadline and without options. Both cases must reject with a circular JSON TypeError, send nothing, and leave zero pending callbacks and no additional timers. The callback count is an exception to “Asserts observable behavior” because a rejected promise hides subsequent attempts to settle it.
2. In the same suite, have the socket return a matching reply synchronously during send. Check the resolved value and deadline cleanup.
3. Run the existing WebSocket and `web/src/plugins/api.test.ts` suites for the preserved behaviors.

## Out of scope

Fields omitted by successful JSON serialization, fire-and-forget sends, and changes to the plugin API or server validation.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and `npm run test:client -- web/src/shared/ws web/src/plugins/api.test.ts --maxWorkers=2`. In a fresh JanusClient with an open fake socket, pass a self-referencing object to a plugin intent with and without a 1000 ms deadline. Inspect the pending count and active timers before disposing the client. Both calls must reject with a circular JSON TypeError, with zero sends, zero pending callbacks and zero extra timers. Repeat with an empty payload and a reply emitted during send. A timeout or retained resource indicates a regression.
