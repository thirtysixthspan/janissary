# Fix the three minor findings from the json-rpc-websocket aggregate review
**Complexity: 2/10** — 1 added production line in 1 file, 6 requirements (p=3.80)

## Goal

Remove the three minor defects the aggregate review recorded against the completed JSON-RPC WebSocket work: handler-map test titles in `src/message` that still describe the deleted acknowledgement and `rpc-reply` behaviour, a browser event frame whose `params.t` can override the method that names its kind, and an identical `pasteFileNavigatorItems` handler case duplicated across two test files. Each defect misleads the next reader or editor out of proportion to its size: the titles point at a reply path that no longer exists, the frame rebuild hands dispatch a kind taken from an untrusted field instead of the method, and the duplicated paste case looks like two independent coverings of one behaviour.

## Requirements

1. No test title or comment in `src/message/file-navigator.test.ts`, `src/message/plugin.test.ts` or `src/message/editor.test.ts` describes a handler case as acknowledging or as going through an `rpc-reply` path; each such title names what its body actually asserts — the handler's direct return value, its batch result, or `undefined` with no sender reply.
2. A browser event frame whose `params` carry their own `t` field is dispatched under its `method`, never under `params.t`: the rebuilt event's `t` is always the frame's method string.
3. A frame naming an unknown method while carrying `params.t` of a known kind throws naming the unknown method and reaches no handler, instead of being dispatched as the known kind.
4. A frame naming a known method while carrying a different `params.t` is dispatched as the method's kind with the rest of `params` intact.
5. The direct `pasteFileNavigatorItems` handler case — the five-argument controller call and its batch result — exists exactly once across the test files, in its domain's test file.
6. Legitimate traffic is unchanged: events the server encoder sends carry no `t` in `params`, and every existing routing and frame case keeps passing with only the renamed titles, the removed duplicate and the new frame cases changed.

## Design decisions

- The frame rebuild in `JanusClient.onFrame` is the one place the method becomes the event kind, so the fix belongs there: spread `params` first and put `t: parsed.method` last, discarding any `params.t`. The server encoder already strips `t` from legitimate events, so no legitimate frame carries one, and requirement 2's discard cannot lose a real field.
- `dispatchServerEvent` stays untouched: it switches on the event it is given, and giving it a `t` that is always the method is the whole correction (Assumptions 2 and 3).
- The surviving `pasteFileNavigatorItems` case is the one in `src/message/file-navigator.test.ts`, renamed to the routing-and-result wording its sibling cases use, and the copy in `src/message/handler.test.ts` is deleted with its now-unused `pasteFileNavigatorItems` fixture stub. The completed plan's Tests section already settles this placement: each routing case covered once in its domain's test file, with `handler.test.ts` stubbing only the methods its remaining cases exercise (Assumption 7).
- Renamed acknowledgement titles drop the acknowledgement claim and name the asserted behaviour in the neighbouring style (`routes … to the controller`, `routes … and returns its result`, `reports …`), and the `plugin.test.ts` comment above `runDefaultMenuSelectionAction` is reworded to say the run produces no reply rather than that the RPC acknowledges. No body, assertion or mock changes.
- The frame regression cases live at the `JanusClient` layer in `web/src/shared/ws/ws.test.ts`, beside the existing unknown-kind case, because that is the layer that rebuilds the event; a dispatch-layer case cannot fail on the old ordering.

## Preserved behavior

1. An event kind the client does not handle raises an error naming it and is never dropped silently. Pinned by `throws naming the kind on a method frame it does not recognize` in `web/src/shared/ws/ws.test.ts` and by `throws naming the kind on an event it does not recognize, reaching no handler` in `web/src/shared/ws/server-event-dispatch.test.ts`.
2. A known method frame routes to its server-event handler with the frame's params. Pinned by `routes a method notification frame to its server-event handler` in `web/src/shared/ws/ws.test.ts`.
3. A paste through the file-navigator handler reaches the controller as the five-argument local call and as the six-argument remote call only when a source host crossed machines. Pinned by `carries the source host through only when the paste crossed machines` in `src/message/file-navigator.test.ts`.
4. Handler cases that return a value keep asserting that direct return, and cases with none keep asserting `undefined`. Pinned by `routes fileNavigatorOpeners through the controller façade and replies with its result` and `routes renameFileNavigatorItem through the controller façade and returns the result` in `src/message/file-navigator.test.ts`.

## Assumptions

1. The rebuild puts `params` after the method today: `const event = { t: parsed.method, ...params }` at `web/src/shared/ws/ws.ts:121`, so a `params` member named `t` overrides `parsed.method`.
2. Dispatch switches on the rebuilt event's `t`: `switch (event.t)` at `web/src/shared/ws/server-event-dispatch.ts:38`, with its default throwing `Unhandled server event: ${t}` through `unhandledServerEvent` at `web/src/shared/ws/server-event-dispatch.ts:32`.
3. The completed plan settles that a string `method` "is rebuilt as a `ServerEvent` (`t` is the method, the remaining fields come from `params`…)" at `product/plans/complete/json-rpc-websocket.md:127`.
4. The server encoder strips `t` before framing: `const { t, ...params } = event` at `src/client/message.ts:33`, so legitimate frames never carry `params.t` and only a frame source other than this server can produce one.
5. The six stale wordings are exactly the `pasteFileNavigatorItems` case at `src/message/file-navigator.test.ts:46`, the `fileNavigatorSetDetail` case at `src/message/file-navigator.test.ts:109`, the `runFileNavigatorSelectionAction` case at `src/message/file-navigator.test.ts:118`, the comment and case at `src/message/plugin.test.ts:24` and `src/message/plugin.test.ts:25`, the `pluginFailed` case at `src/message/plugin.test.ts:54`, and the `editorPluginFailed` case at `src/message/editor.test.ts:108`; each body asserts a direct return or `undefined` and no case asserts a sender reply.
6. The two paste cases are identical in mock setup, call and assertions: `routes pasteFileNavigatorItems and returns its result` at `src/message/handler.test.ts:176` and the case at `src/message/file-navigator.test.ts:46`, both calling `fileNavigatorHandlers.pasteFileNavigatorItems` directly.
7. The completed plan settles one covering per domain test file: "each covered once in its domain's test file" and "the `handler.test.ts` fixture stubs only the controller methods its remaining cases exercise" at `product/plans/complete/json-rpc-websocket.md:169`.

## Existing functionality

1. The frame rebuild and dispatch throw: `if (typeof parsed.method === 'string')` at `web/src/shared/ws/ws.ts:119` rebuilding the event that `dispatchServerEvent` switches on, reused unchanged apart from the spread order.
2. The unknown-kind throw at the client layer: `throws naming the kind on a method frame it does not recognize` at `web/src/shared/ws/ws.test.ts:150`, beside which the new `params.t` cases are added.
3. The encoder's `t` strip: `encodeServerEventNotification` at `src/client/message.ts:32`, which is why discarding `params.t` on receipt loses nothing legitimate.
4. The domain test placement convention: `routes openFileNavigatorFor to the controller` at `src/message/file-navigator.test.ts:66`, one of the cases the completed plan already covers in the domain file only.

## Implementation steps

1. Add the two frame regression cases to `web/src/shared/ws/ws.test.ts` beside the existing unknown-kind case: an unknown method with `params.t` of a known kind throws naming the unknown method with no handler reached, and a known method with a different `params.t` still dispatches as the method's kind. Run `$janissary/scripts/run.mjs check-diff`; the new cases fail against the current spread order, which is the reproduction.
2. Fix the rebuild in `web/src/shared/ws/ws.ts` so the method wins over any `params.t`, keeping the `isRecord` params fallback. Run `$janissary/scripts/run.mjs check-diff`; the new cases and the preserved frame cases pass.
3. Rename the six stale titles and the one comment in `src/message/file-navigator.test.ts`, `src/message/plugin.test.ts` and `src/message/editor.test.ts` to name the direct return or `undefined` each body asserts, delete the duplicate paste case and its unused fixture stub from `src/message/handler.test.ts`, and keep the renamed paste case in `src/message/file-navigator.test.ts`. Run `$janissary/scripts/run.mjs check-diff`.
4. Extend the Server events section of `product/specs/websocket-rpc.md` with the one behaviour the frame fix settles: the method names the kind even when `params` carries a `t` of its own. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- `web/src/shared/ws/ws.test.ts`: a frame with method `phantom-event` and `params: { t: 'toast', … }` throws `Unhandled server event: phantom-event` and calls no toast listener (Requirement 3); a frame with method `toast` and `params.t: 'toast-clear'` reaches the toast listener with the remaining params and never the toast-clear listener (Requirements 2 and 4). Both fail on the current spread order — the first by dispatching the toast, the second by clearing toasts instead.
- `src/message/file-navigator.test.ts`, `src/message/plugin.test.ts`, `src/message/editor.test.ts`: the renamed cases keep their bodies and assertions (Requirements 1 and 6), and the single surviving paste case still asserts the five-argument call and batch result (Requirement 5), run by the diff check for the changed paths.
- `src/message/handler.test.ts`: with the duplicate paste case and its stub removed, its remaining routing cases keep passing (Requirements 5 and 6).

## Out of scope

- Every other use of "acknowledge" in the repository — remote-session release, file-navigator reveal hints, editor draft delivery and the like — which describes live behaviour outside the handler maps.
- The server encoder and `dispatchServerEvent`, which already strip `t` on the way out and throw on an unknown kind respectively.
- Any change to what a renamed case asserts, to the paste handler, or to the wire contract for legitimate frames.
- User and developer documentation under `documentation/`, which `update-documentation.md` owns.

## Verification

- `$janissary/scripts/run.mjs check-diff` passes for the changed paths, with the new frame cases green and every renamed or surviving routing case passing.
- Read `web/src/shared/ws/ws.ts` and confirm the rebuilt event takes `t` from the method after `params` is spread, so `params.t` cannot appear on the dispatched event.
- Search `src/message/*.test.ts` for `acknowledges` and `rpc-reply` and confirm no test title or comment matches; search the test files for `routes pasteFileNavigatorItems` and confirm exactly one case remains, in `src/message/file-navigator.test.ts`; a failure of either search to come back clean shows the cleanup is incomplete.
