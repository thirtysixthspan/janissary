# Add the JSON-RPC frame check and server-event encoder beside the old envelope

**Complexity: 5/10** — ~45 added production lines, 1 production file, 8 requirements, 26 scenarios (p=5.50)

Source plan: `json-rpc-websocket.md`. This subplan depends on `json-rpc-websocket-2-remaining-domain-maps.md` only for ordering: it touches no handler map, but it lands after them so the wire work builds on the joined maps. It adds the `json-rpc-2.0` package and two pure helpers, and changes no live socket behavior; the old envelope keeps serving every connection until `json-rpc-websocket-4-server-rpc-adapter.md` and `json-rpc-websocket-5-browser-rpc-exchange.md`.

## Goal

Give the server one pure frame check that classifies raw WebSocket text into a call to run, an error response to send, or nothing to send, and one helper that encodes a server event as a JSON-RPC notification. Both are tested pure functions with no production caller yet, so the adapter subplan can wire them in without redesigning them.

## Requirements

1. The `json-rpc-2.0` package is added as a runtime dependency pinned to exactly 1.8.1, after the supply-chain gate passes for that version, and imported by name only. (Source design decision: the pinned package; version 1.8.1 because its method lookup uses a map.)
2. A frame that is an array is classified as dropped. (Source requirement 9.)
3. A frame that is valid JSON but not an object, including `null`, a number and a string, is classified as dropped. (Source requirement 10.)
4. Malformed JSON is classified as dropped. (Source requirement 17.)
5. An invalid object whose id is not usable is classified as dropped. A usable id is a string or a finite number; a missing, `null`, boolean, object (including an array) or non-finite number id is not usable. (Source requirement 18.)
6. An object the library refuses as a request — including a wrong or missing `jsonrpc` version, a missing or non-string `method`, or a frame carrying a `result` or `error` member — with a usable id is classified as an error response carrying code `-32600`, the message `Invalid Request` and the frame's id unchanged. (Source requirement 16.)
7. A valid call is classified as a call to run, carrying the parsed object unchanged: an object accepted by the library's request check, with a string `method` and an absent, string or finite-number `id`, so an absent id is a notification call and still a call. Params are not checked against the method's schema by the frame check — missing or array params still classify as a call. (Source requirement 1, valid-call part; the params refusal in source requirement 5 belongs to the adapter subplan.)
8. Encoding a server event produces an encoded notification string ready to send: its method is the event's `t` value, its params are the event's other fields with no `t` left in the params, and its params are an empty object for events with no other fields such as `bye` and `toast-clear`. The event is not mutated. (Source requirement 8, encoder half.)

## Design decisions

- Placement and names: the frame check is `classifyJsonRpcFrame` and the encoder is `encodeServerEventNotification`, both pure functions in `src/client/message.ts` beside the existing envelope functions. `ServerEvent` joins the existing type import from `../protocol.js` at `src/client/message.ts:1` (`import type { ClientMessage }`), keeping the `.js` extension, and the library is imported by its bare package name only.
- Frame-check contract: `classifyJsonRpcFrame` takes the raw text as a string and returns a `JsonRpcFrameClassification` distinguished by a `kind` of `call`, `error` or `dropped`. The `call` variant carries the parsed object unchanged as its request, the `error` variant carries the encoded response string ready to send, and the `dropped` variant carries no payload. It replaces the roles of `isClientMessage` and `clientParamsProblem` only when the adapter subplan wires it in.
- Check order: parse the text (a parse failure is dropped), then require `isRecord` (arrays and every non-object are dropped), so the library only ever sees an object (Assumption 1). A call requires the library's request check to accept the object, a string `method`, and an absent or usable `id` — so an otherwise valid frame with a `null` id is not a call even though the library accepts a `null` id (Assumptions 2 and 3). Any other object with a usable id is the error variant, and any other object is dropped.
- Error construction: only a usable-id frame reaches the library's invalid-request builder, which builds the `-32600` response from the parsed object so the response id is the frame's id, and the frame check encodes that response to a string. The builder is never called for a dropped frame, because the library answers a method-plus-result frame with a `null` id (Assumption 4) where requirement 5 requires silence.
- Encoder construction: `encodeServerEventNotification` takes a `ServerEvent`, separates `t` from the event's other fields without mutating the event, passes `t` as the method and the other fields (an empty object when there are none) as params to the library's notification builder, and stringifies the result once, returning the string. It does not catch an encoding failure; the throw reaches the future caller.
- Live path untouched: the bodies of `isClientMessage` and `clientParamsProblem` do not change, and neither do `src/client/connection.ts` (whose only uses of them are at `src/client/connection.ts:24` and `src/client/connection.ts:25`) or the broadcast in `src/index.ts`. The new helpers have no production caller in this subplan, so no socket behavior changes.
- Package timing: steps 1 to 4 land as one commit, with no commit after the install alone or after the helpers alone. Per-step `$janissary/scripts/run.mjs check-diff` stays green interim because it selects only lint, typecheck and test checks (`scripts/diff-checks.mjs:80`, `const checks = []`, builds that list, with no knip check), but `npm run knip` in `check:full` (`package.json:33`) would report the package as an unused dependency after step 1 alone and the helpers as unused exports after steps 2 and 3 alone. At the single-commit state the package is imported by `src/client/message.ts` and the helpers are imported by `src/client/message.test.ts`, both inside knip's `src/` project (`knip.json:3`), so no production wiring and no knip ignore is added interim; the adapter subplan becomes the production consumer next.

## Preserved behavior

1. A known method with a bad field is still answered by name on the live path, which this subplan does not touch; it must never be dropped silently or dispatched. Pinned by `answers a recognized method carrying malformed params with an error naming it` at `src/index.test.ts:530`, which must keep passing unchanged.
2. An unrecognized old envelope on the live path is still dropped silently with no reply, and the socket stays usable for a later valid call; the new classification is not wired in yet, so no JSON-RPC `-32600` reaches a live socket in this subplan. Pinned by `drops invalid RPC envelopes without making the socket unusable` at `src/index.test.ts:509`, which must keep passing unchanged.

## Assumptions

1. The library's server reads a frame's `method` without first checking the frame is an object: `json-rpc-websocket.md:77` quotes `this.nameToMethodMap.get(request.method)` at `dist/server.js:150` in the published 1.8.1 package.
2. The library accepts `null` as an id: `json-rpc-websocket.md:78` quotes `id === null` at `dist/models.js:21`.
3. The library's request check never inspects the id: `json-rpc-websocket.md:78` quotes `isJSONRPCRequest` at `dist/models.js:24`.
4. A frame with a method and a `result` or `error` member is refused by the library as invalid and, without an id, is still answered with `id: null`: `json-rpc-websocket.md:79` quotes `createInvalidRequestResponse` at `dist/server.js:54`.
5. `isRecord` rejects arrays, `null` and scalars: `export function isRecord` at `src/value-guards.ts:11`, returning `typeof value === 'object' && value !== null && !Array.isArray(value)` at `src/value-guards.ts:12`.
6. The `bye` event has no field besides `t`: `export type ByeEvent = { t: 'bye' }` at `src/protocol/events.ts:37`.
7. The `toast-clear` event has no field besides `t`: `export type ToastClearEvent = { t: 'toast-clear' }` at `src/protocol/events.ts:58`.

## Existing functionality

1. `isRecord` at `src/value-guards.ts:11` (`export function isRecord`), re-exported at `src/client-params/guards.ts:13` (`export { isRecord } from '../value-guards.js'`) and already imported by `src/client/message.ts:3` (`import { isRecord } from '../client-params/guards.js'`), so the frame check reuses that import for requirements 2 and 3.
2. The library's frame helpers, listed at `json-rpc-websocket.md:104`: `isJSONRPCRequest` at `dist/models.js:24`, `createInvalidRequestResponse` at `dist/server.js:54` and `createJSONRPCNotification` at `dist/models.js:102`, all imported by the bare name `json-rpc-2.0` from the pinned package.
3. The old classification split the new function mirrors in JSON-RPC terms: `export function isClientMessage` at `src/client/message.ts:116` (unrecognized envelopes are dropped) and `export function clientParamsProblem` at `src/client/message.ts:128` (recognized methods with bad params are answered), whose only production caller is `src/client/connection.ts:24` and `src/client/connection.ts:25`.
4. The encoder's input type: `export type ServerEvent =` at `src/protocol/events.ts:69`, re-exported through `src/protocol.ts:162` (`ServerEvent` in the export block from `./protocol/events.js`).
5. The single-encode precedent for a ready-to-send string: `const s = JSON.stringify(event)` at `src/index.ts:50`, where `broadcast` encodes once and sends that string to every socket; the encoder returns the same kind of string for the wiring subplans to send.

## Implementation steps

1. Run `$janissary/scripts/run.mjs check-malicious-package json-rpc-2.0@1.8.1`; if the gate blocks, quarantines or fails to run, stop and install nothing. Then install with `npm install --save-exact --ignore-scripts json-rpc-2.0@1.8.1` as a runtime dependency, so `package.json` pins exactly `1.8.1`. Build with `$janissary/scripts/run.mjs check-diff`, and make no commit yet (see the package-timing decision).
2. Add `classifyJsonRpcFrame` and the `JsonRpcFrameClassification` type to `src/client/message.ts` beside the existing envelope functions, applying the check order in the design decisions: parse, require `isRecord`, return the call only when the library accepts the object, the `method` is a string and the `id` is absent or usable, otherwise answer a usable-id object through the library's invalid-request builder or drop it. Keep the file within the 200-code-line limit (`max-lines` at `eslint.config.mjs:64`). Do not change `isClientMessage`, `clientParamsProblem` or the connection path. Build with `$janissary/scripts/run.mjs check-diff`.
3. Add `encodeServerEventNotification` to `src/client/message.ts`, taking a `ServerEvent`, building the notification with the library's notification builder from the event's `t` and other fields, and returning the encoded string ready to send to every socket. Build with `$janissary/scripts/run.mjs check-diff`.
4. Add frame-check and encoder cases to `src/client/message.test.ts` as new test groups, leaving the existing `isClientMessage`, `clientParamsProblem` and plugin-guard groups unchanged so they keep pinning the still-live path. Build with `$janissary/scripts/run.mjs check-diff`, then land steps 1 to 4 as one commit.

## Tests

- `src/client/message.test.ts`, frame check dropped forms (requirements 2, 3 and 4): an array, `null`, a number, a string and malformed JSON each classify as the `dropped` variant carrying no payload.
- `src/client/message.test.ts`, frame check invalid with a usable id (requirement 6): a wrong `jsonrpc` version with a numeric id, a missing `jsonrpc` version with a string id, a missing or non-string `method` with a usable id, and a frame carrying a `result` member and one carrying an `error` member, each classify as the `error` variant whose encoded response carries code `-32600`, message `Invalid Request` and the frame's id unchanged.
- `src/client/message.test.ts`, frame check invalid without a usable id (requirements 5 and 6): the same invalid forms with a missing id, a `null` id, an object id, an array id, a boolean id and a non-finite id (written `1e999` in the raw text, which parses to a non-finite number) each classify as dropped, as does an otherwise valid frame whose id is `null`.
- `src/client/message.test.ts`, frame check valid calls (requirement 7): a `jsonrpc: "2.0"` frame with a numeric id, one with a string id and one with no id each classify as the `call` variant carrying the parsed object unchanged, and frames with missing params and with array params still classify as calls because params are not schema-checked here.
- `src/client/message.test.ts`, encoder (requirement 8): an event with other fields (such as a `pty` event) encodes to a notification string whose parsed method is the event's `t`, whose params are the other fields with no `t` left in them and whose source event still has its `t`; `bye` and `toast-clear` each encode with empty-object params.
- The existing old-envelope groups in the same file (`isClientMessage`, `clientParamsProblem` and the plugin guards) keep passing unchanged because the live path is untouched.

## Out of scope

- Wiring the frame check or the encoder into any connection, broadcast or adapter; that is `json-rpc-websocket-4-server-rpc-adapter.md` and `json-rpc-websocket-6-broadcast-and-legacy-cleanup.md`.
- Deleting `isClientMessage`, `clientParamsProblem` or any other old-envelope type; they stay until the adapter and cleanup subplans replace them.
- Params validation, method dispatch and error coding for handlers.
- Any browser change.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` at each step, and `npm run knip` on the single-commit state from step 4, where the package is imported by `src/client/message.ts` and the helpers by their tests.
2. Confirm `git diff` shows no change to the live connection path in `src/client/connection.ts` or to `src/index.ts`, and no change to the bodies of `isClientMessage` or `clientParamsProblem` in `src/client/message.ts`; only the new helpers, their tests in `src/client/message.test.ts` and the package files changed, with `package.json` pinning `json-rpc-2.0` to exactly `1.8.1` under runtime dependencies.
