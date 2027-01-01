# Migrate the browser↔server WebSocket to JSON-RPC 2.0

**Complexity: 8/10** — ~600 added lines, 26 edited files, 34 requirements counting preserved behaviors (p=8.38)

## Goal

The web client and the server talk over a WebSocket in an envelope that only resembles JSON-RPC. It has no version member, its errors are bare strings, and every call is answered even when the client ignores the reply. The client also matches replies, times them out and fails them on disconnect with hand-written code. This plan moves that socket to JSON-RPC 2.0 with the `json-rpc-2.0` package and keeps the existing Zod params schemas as the check on every call. Errors then carry codes, calls that need no answer get none, and the envelope is a published standard that any client or test tool can speak. The one user-visible change is that a failed call nobody was waiting on now shows in the notifications feed.

## Requirements

1. Every message on the browser↔server WebSocket is a JSON-RPC 2.0 message with `jsonrpc: "2.0"`. (Feature text: "Migrate the browser↔server WebSocket from Janissary's custom RPC envelope to JSON-RPC 2.0".)
2. A call whose reply the client does not read is sent as a notification and gets no reply. (Feature text: "`send` becomes notify for fire-and-forget calls".)
3. A call whose reply the client reads is sent as a request with a numeric id. This includes `editorSync`, `saveFile` and the `init` liveness probe. (Feature text: "`request` stays a request for result/deferred methods and the awaited acks"; "numeric ids".)
4. A request with params its method's schema refuses is answered with code `-32602` and is not dispatched. (Feature text: "throws `JSONRPCErrorException` with `-32602` on failure".)
5. A handler that fails with an ordinary error is answered with code `-32603` and the same message text as today. (Feature text: "sending plain errors as `-32603` with today's messages preserved".)
6. A save refused because the file changed on disk is answered with its own error code and structured data. (Feature text: "the editor save conflict as a coded error with structured data instead of the matched string".)
7. Each server event is sent as a notification whose method is the event's current `t` value. (Feature text: "server events sent as notifications named by their current `t`".)
8. A frame that is an array is dropped. (Feature text: "array and non-object ingress dropped".)
9. A frame that is valid JSON but not an object, including `null`, is dropped. (Feature text, as above.)
10. A handler result of `undefined` reaches the wire as `null`. (Feature text: "`undefined` handler results normalize to wire `null`".)
11. The dispatch switches in `src/message/` become one typed handler map per domain, and `settleReply` and `CLIENT_METHOD_CONTRACTS` are deleted. (Feature text: "refactor the `src/message/` dispatch switches into per-domain typed handler maps, deleting `settleReply` and `CLIENT_METHOD_CONTRACTS`"; user answer: "All three stages".)
12. Each of the 19 methods that return a value has one Zod result schema, checked on the server before the reply is sent. The step that adds them lists the methods. (Feature text: "add result schemas for the result/deferred methods enforced server-side"; user answer: "Result schemas".)
13. A request with a usable id that names an unknown method is answered with code `-32601`. (User answer: "Answer when there is an id".)
14. A request with a usable id that is otherwise not a valid JSON-RPC request is answered with code `-32600`. (User answer, as above.)
15. Malformed JSON, and an invalid object without a usable id, is dropped. The socket stays open and a later valid call works. A usable id is a string or a finite number. (User answer, as above.)
16. A notification call that fails on the server adds a notification to the feed. This covers refused params and a handler that fails. (User answer: "A notification in the feed".)
17. Answering a question that is no longer pending does nothing and raises no notification. (User answer: "All except known harmless races".)
18. A plugin failure report for a tab that is no longer open does nothing and raises no notification. (User answer, as above.)
19. The notification reads `Could not complete <method>: <error>`. (User answer: "Could not complete renameTab: <error>".)
20. The notification is credited to the open tab the call names in `tab` or `label`, or to `janus` when it names none. A call that names the notifications tab is credited to `janus` too, because the feed refuses notifications about itself. (Settled with the wording answer.)
21. The notification is its own explicit event type, `client-call-failed`, shown even when its tab is active. (Settled with the alert answer.)
22. By default the event shows no desktop banner and plays no sound. (User answer: "No banner, no sound".)
23. After a method's failure is reported, its later failures raise no notification until one of its notification calls succeeds. The next failure after that is reported again. (User answer: "Once until it works again".)
24. A result its schema refuses is answered with code `-32603` and the message `Invalid <method> result`. (User answer: "Answer with an error".)
25. Every method without a result schema answers a request with `null`, whatever its handler returned. (Feature text: "`undefined` handler results normalize to wire `null`". It replaces today's `"ok"`.)
26. Calls run in the order their frames arrive, and a test pins it. (User answer: protect "Keystrokes are handled in order". No existing test pins this, so this plan adds one.)

## Design decisions

- Use `json-rpc-2.0` pinned to exactly 1.8.1. Version 1.7.1 looks methods up on a plain object, so a frame naming an inherited property reaches an inherited function. Version 1.8.1 uses a `Map`. Writing the format by hand was offered, because each side uses only half the package, and not chosen. (User answer: "Keep the package".) Sources: https://github.com/shogowada/json-rpc-2.0, https://unpkg.com/json-rpc-2.0@1.8.1/dist/server.js, https://github.com/shogowada/json-rpc-2.0/pull/56, https://github.com/shogowada/json-rpc-2.0/pull/64, https://github.com/stryker-mutator/stryker-js/blob/master/packages/core/src/stryker-server.ts
- The server uses only `JSONRPCServer`, one instance shared by every connection. The browser uses only `JSONRPCClient`. Server events go from the browser's frame parser straight into `dispatchServerEvent`, so an unknown kind still throws there. This replaces the `JSONRPCServerAndClient` pair the backlog entry names, because this plan has no server-to-browser request. (User answer: "Server class on the server, client class in the browser".)
- Wrap the library on each side in one small adapter that closes its failure paths. See Assumptions 3 to 6. Sources: https://unpkg.com/json-rpc-2.0@1.8.1/dist/server-and-client.js, https://nodejs.org/api/cli.html, https://github.com/SuperFlyTV/ograf-server/blob/main/packages/server/src/rendererApi.ts
- Build each broadcast with the library's `createJSONRPCNotification`, encode it once, and send that string to every open socket, as `broadcast` in `src/index.ts` does today. The library's `notify` would encode terminal output once per client. Sources: https://cdn.jsdelivr.net/npm/ws@8.23.4/README.md, https://jsonic.io/guides/json-websockets, https://tests.ws/guides/nodejs-ws
- The save conflict's code is 1001 with `data: { kind: 'save-conflict' }`, outside the range JSON-RPC reserves (-32768 to -32000). It is defined beside `SAVE_CONFLICT_ERROR` in `src/editor/save-conflict.ts` and applied in the one place errors become replies, because the refusal also arrives as a plain reason string from `src/file/` and from remote machines. A failed `RequestResult` gains an optional `code` beside its `error`, `JanusClient.saveFile` returns that result, and `useEditorFile` checks the code. (User answer: "saveFile returns the request result with its code".) Sources: https://www.jsonrpc.org/specification, https://groups.google.com/g/json-rpc/c/3o2xWBr4FmI/m/upGH09mALGkJ, https://microsoft.github.io/language-server-protocol/specifications/lsp/3.17/specification/
- The handler maps match the seven schema domains, one object per file in `src/message/`: `core-rpc`, `editor`, `file-navigator`, `monitor`, `plugin`, `schedule` and `sessions`. Each map is checked against its own schema table with a mapped type and `satisfies`, as `FileNavigatorMutationHandlers` does for six methods today, so a method without a handler fails the build in its own file. A handler's params come from its schema and its result from `RpcResults`. (User answer: "Match the seven schema domains".) Sources: https://www.typescriptlang.org/docs/handbook/release-notes/typescript-4-9.html, https://github.com/microsoft/TypeScript/pull/47109, https://replo.app/engineering-blog/exhaustive-switch
- Result schemas sit in `src/protocol-schemas/<domain>-results.ts`, one file per domain that returns results. The result types are inferred from them. (User answer: "A results file beside each domain that needs one".)

## Preserved behavior

1. A known method with a bad field is refused by name. It must never be dropped silently or reach the controller. Pinned by `answers a recognized method carrying malformed params with an error naming it` in `src/index.test.ts`.
2. Handlers get the params the client sent, undeclared keys included. They must never get a parsed copy. Pinned by `dispatches params as the client sent them, undeclared keys included` in `src/index.test.ts`.
3. Every request outstanding when the socket closes ends with `connection closed`. None may be left waiting or be sent again. Pinned by `settles every pending request when the socket closes` in `web/src/shared/ws/ws.test.ts`.
4. A save ends with `request timed out` after 30 seconds and a draft sync after 10. A late reply must never settle the request a second time. Pinned by `settles a silent request at its deadline and ignores a late reply` in `web/src/shared/ws/ws.test.ts`.
5. A request on a socket that is not open resolves as failed with no error text. It must never be sent, queued, or given error text. Pinned by `request resolves with a failed result and no error when socket is closed` in `web/src/shared/ws/ws.test.ts`.
6. A payload that cannot be encoded rejects with its original `TypeError`. Nothing may be sent, and the error must never become a JSON-RPC error. Pinned by `rejects a circular plugin payload $deadline without sending or retaining work` in `web/src/shared/ws/ws.test.ts`.
7. A stale save raises the overwrite prompt, for local and remote files. It must never show as a plain save error or overwrite the file. Pinned by `raises the overwrite prompt when the server refuses a stale buffer, and Overwrite then writes unconditionally` in `web/src/editor/useEditorFile.test.ts`.
8. An event kind the client does not handle raises an error naming it. It must never be dropped silently. Pinned by `throws on a server event kind it does not recognize instead of dropping it` in `web/src/shared/ws/ws.test.ts`.

## Assumptions

1. A probe of `json-rpc-2.0@1.8.1` under Node ESM imported `JSONRPCServer`, `JSONRPCClient`, `createJSONRPCNotification` and `JSONRPCErrorException` by name. Two connections sharing one server each got their own reply.
2. The library calls a handler in the same turn as the frame, so keystrokes keep their order. In the probe, two calls ran before the code after them. Today's handler call is `handle(controller, message` at `src/client/connection.ts:31`.
3. `JSONRPCServer.receive` reads properties of the frame without checking that it is an object, and it accepts an object as an id. Nothing in `src/` handles an unhandled rejection, which ends a Node process by default. So the adapter checks the frame first and catches the reply's failure.
4. The library reports every handler error through `errorListener`, whose default is `console.warn`. The message it passes names the method only inside a sentence, so the failure reporter doesn't use it.
5. `JSONRPCClient.timeout` takes the error to answer with as well as the delay, so it can keep `'request timed out'` at `web/src/shared/ws/rpc-exchange.ts:6`.
6. A payload that cannot be encoded comes back from the library as a `JSONRPCErrorException` with code 0. The original `TypeError` is lost.
7. The library adds 16.3 kB minified, or 4.4 kB compressed, to the web bundle. This was measured with esbuild.
8. A stale answer and a refused answer look the same to the controller today, because both come back `false`: `if (!entry || entry.id !== id) return false` at `src/questions.ts:106`. `pendingFor` at `src/questions.ts:78` tells them apart.
9. The one reader of a created directory's path compares it with a string, so `null` behaves as `undefined` did: `result.value === newDirectoryTargetPath(targetDir)` in `web/src/file-navigator/file/navigator-menu-actions.ts`.
10. The feed ignores a notification credited to its own tab: `if (tabLabel === NOTIFICATIONS_LABEL) return false` in `src/notifications/index.ts`.
11. A middleware that reports only through the returned promise misses synchronous throws. In a probe of the planned adapter, refused params and a handler that threw went unreported, and only a rejected promise was seen.

## Existing functionality

1. The per-method params check over the Zod schemas: `clientParamsValid` at `src/client-params/index.ts:28`.
2. The single-encode broadcast: `const s = JSON.stringify(event)` at `src/index.ts:50`.
3. The exhaustive event switch on the client: `unhandledServerEvent(event: never)` at `web/src/shared/ws/server-event-dispatch.ts:32`.
4. A typed handler table for six methods: `FileNavigatorMutationHandlers` at `src/message/file-navigator.ts:25`.
5. Once-until-success failure reporting: `reported` in `src/bus.ts`.
6. Error text helpers: `errorText` and `errorFirstLine` in `src/error-text.ts`.
7. The shared refusal text the editor matches: `SAVE_CONFLICT_ERROR` in `src/editor/save-conflict.ts`, read at `web/src/editor/useEditorFile.ts:58`.

## Implementation steps

The work is one pull request with three ordered commits: steps 1 and 2 are the wire swap, step 3 is the handler maps and step 4 is the result schemas. Each commit ends with `$janissary/scripts/run.mjs check-diff` green, which is the build command and the check for every step, and its specs and guideline change with its code.

1. **Add the package.** Run `$janissary/scripts/run.mjs check-malicious-package json-rpc-2.0@1.8.1`, then install it with `npm install --save-exact --ignore-scripts json-rpc-2.0@1.8.1` as a runtime dependency. Import it by name only, on both sides. This lands in the same commit as step 2, so the dependency is never unused.

2. **Swap the wire.** The server and the browser change together.
   - **Frame check.** `src/client/message.ts` gains one pure function that takes the raw text and answers with a call to run, an error response to send, or nothing. It applies Requirements 8, 9, 14 and 15. An object is a valid call when `jsonrpc` is `"2.0"`, `method` is a string, and `id` is absent, a string or a finite number. It replaces `isClientMessage` and `clientParamsProblem`. Params are not checked here: a known method with missing or array params now gets `-32602`, where today it is dropped. A notification that names an unknown method is ignored without a report, as today.
   - **Server adapter.** A new `src/client/rpc-server.ts` builds the one `JSONRPCServer` for a controller and registers every method. Its server params carry a function that sends one event to the calling socket, which `init` and `ptyResync` use. One middleware does two jobs without awaiting anything before the handler runs. It refuses params through `clientParamsValid` with `Invalid <method> params`, skipping names the server has no method for so they reach the library's `-32601`. It also tells the failure reporter how each notification ended. It must catch a synchronous throw as well as a rejected promise, because refused params and most handler failures throw before there is a promise. See Assumption 11. The error mapper keeps the code of a `JSONRPCErrorException`, turns any other error into `-32603` with `errorText`, and turns the text of `SAVE_CONFLICT_ERROR` into code 1001. The error listener does nothing, so a refusal doesn't write to the terminal.
   - **Existing dispatch.** `handle` in `src/message/handler.ts` returns the dispatched result, or a promise of it, in place of calling a reply function. `settleReply` shrinks to the same change, and an acknowledged method now yields nothing in place of `'ok'`. The switches keep their shape until step 3.
   - **Connection.** `src/client/connection.ts` runs the frame check, passes a call to the shared server and encodes the response. A response that can't be encoded is answered with `-32603` and the encoding error's text. The promise is always caught. `startServer` creates the adapter once, after the controller, and passes it in `ClientConnectionDeps`.
   - **Events.** One helper in `src/client/message.ts` encodes a `ServerEvent` as a notification: its `t` becomes the method, and its other fields become the params, which are `{}` for `bye` and `toast-clear`. `broadcast` in `src/index.ts` and the single-socket sender both use it. `RpcReply` leaves `ServerEvent`. `ClientMessage` leaves `src/protocol.ts`, and the switches, decoders and tests that used it take `RpcCall`.
   - **Failure reporter.** A new `src/client/call-failures.ts` holds the names of the methods already reported, one set for the whole server. A failure adds the method and raises the notification unless it was there already, and a success removes it, as `reported` in `src/bus.ts` does for listeners. It raises `client-call-failed` through `notify` with `errorFirstLine`. The event goes in `NotificationEventType`, `EXPLICIT_EVENTS`, `notificationText` and `NOTIFICATION_ALERT_DEFAULTS`.
   - **Harmless races.** `answerQuestion` in `src/controller.ts` returns without error when the tab's pending question is absent or has another id. An answer the pending question refuses still fails. `pluginFailed` in `src/controller/plugin-adapter.ts` returns when no open tab has that label. `TabPluginHost.clientFailed` itself doesn't change.
   - **Browser.** `RpcExchange` in `web/src/shared/ws/rpc-exchange.ts` keeps its public methods and wraps one `JSONRPCClient`. A request goes through the library, which numbers it from 1. Its deadline uses `JSONRPCClient.timeout` with `request timed out`, and `drain` uses `rejectAllPendingRequests` with `connection closed`. The library's client params carry a small holder for that one request. The send function encodes the payload once and, if that throws, leaves the original error in the holder, so `request` can reject with it. A socket `send` that throws still resolves as `connection closed`. `send` encodes a notification with `createJSONRPCNotification` and writes it to the open socket itself, because the library's `notify` hides encoding errors.
   - **Incoming frames.** `JanusClient` parses each frame. One with a `method` is rebuilt as a `ServerEvent` and goes to `dispatchServerEvent`. Any other goes to the exchange. The `rpc-reply` case and `settleRpcReply` go away.
   - **Save conflict.** `RequestResult` gains the optional `code`, set only from an error the server sent. The library's own code 0 is left out. `saveFile` returns the result. When the socket is not open it still gives the error `not connected`. `useEditorFile` opens the overwrite prompt on the conflict code and shows `error` for any other failure.
   - **Specs.** In `product/specs/websocket-rpc.md`, rewrite the sections on server events, accepted envelopes, reply contracts, outstanding requests, invalid frames, dispatch errors, blocked-command reports and tab-plugin methods, with their JSON examples. Say that a plugin intent that returns nothing now gives its caller `null`. Say that an unencodable request leaves no deadline running. In `product/specs/notifications.md`, add `client-call-failed` to the event descriptions, the lists of events without a toggle and the alert defaults, where it is the one explicit event with no banner or sound. In `ai/guidelines/client-server-communication.md`, replace the closing section with the JSON-RPC rules: requests and notifications, error codes, no unread requests, and events as notifications.

3. **Replace the switches with handler maps.** Each of the seven files in Design decisions exports one map from method name to handler. A handler takes the controller, its params and the single-socket event sender, in that order, as the six in `mutationHandlers` already take the first two. `src/message/handler.ts` joins the seven maps and keeps nothing else, and `src/client/rpc-server.ts` registers from it. `editorSuggest` wraps its callback in a promise. The search and project-file fallbacks and the re-checks in `src/message/plugin.ts` move over unchanged. Handlers for methods that return nothing are written so they return nothing. Delete `src/message/reply.ts`, `src/message/tabs.ts`, `CLIENT_METHOD_CONTRACTS`, `clientReplyMode` and `unhandledClientMethod`, and fix the comment in `src/client-params/guards.ts` that names the table. Update the guideline's list of steps for adding a method: a schema, a handler in the same-named file, and decoder test rows.

4. **Add the result schemas.** Add one table per domain, each keyed by method.
   - Core: `complete`, `pluginTerminalAttach`, `projectFiles`.
   - Editor: `editorPersonas`, `editorSuggest`.
   - File navigator: `deleteFileNavigatorItems`, `fileNavigatorCreateDirectory`, `fileNavigatorOpeners`, `fileNavigatorSearch`, `fileNavigatorSelectionAction`, `moveFileNavigatorItem`, `moveFileNavigatorItems`, `pasteFileNavigatorItems`, `renameFileNavigatorItem`, `redoFileNavigatorItem`, `undoFileNavigatorItem`.
   - Plugin: `defaultMenuSelectionAction`, `pluginIntent`.
   - Sessions: `remoteSession`.

   The server adapter turns `undefined` into `null` and then checks the result with `.validate()`. It sends the original value, never a parsed copy. A method with no entry answers `null`. Schemas follow the params rules: no coercion, defaults or transforms, and undeclared keys are accepted. `pluginIntent` uses `z.unknown()`, because a plugin's reply is its own contract, and it stays out of `RpcResults` so callers keep naming its type. `fileNavigatorCreateDirectory` is a nullable string, and its one reader needs no change. See Assumption 9. `RpcResults` and the named result types in `src/protocol/` become aliases of the inferred types under their current names, and `FileNavigatorMutationResults` picks its six methods from `RpcResults`. Before deleting the hand-written types, compare each with its alias in a temporary type test, as the Zod params change did. Extend the guideline to cover result schemas and drop its rule that result types stay hand-written. Add result schemas to the reply section of `product/specs/websocket-rpc.md`. In `AGENTS.md`, say that `src/protocol-schemas/` holds result schemas too, and widen the guideline's trigger to a method's result.

## UI design

1. **The notifications feed and its toast.** A failed notification call appears as an ordinary feed line, and as an ordinary toast when the feed is off screen. The message is `Could not complete <method>: <error>`, using the first line of the error as the `file-operation` failures do. It has no link, control or key binding of its own. Order, repeat folding, overflow, toast timing, focus and accessibility are those of every other notification in `product/specs/notifications.md`.

## Tests

Tests that send or expect the old envelope change their frames and keep what they assert. The ones named under Preserved behavior are among them.

- `src/client/message.test.ts`: the frame check. An array, `null`, a number, a string and malformed JSON give nothing. An object with a wrong or missing `jsonrpc` or a non-string `method` gives `-32600` when its id is usable, and nothing when the id is missing, `null` or an object (Requirements 8, 9, 14, 15). An event becomes a notification named by its `t`, with no `t` in its params, and `bye` carries `{}` (Requirements 1, 7).
- `src/client/rpc-server.test.ts`, new, with a fake controller:
  - Refused params answer `-32602` and never reach the controller (Requirement 4).
  - An unknown method answers `-32601`, and so does `hasOwnProperty` (Requirement 13).
  - A thrown error, a rejected promise and a thrown non-error each answer `-32603` with today's text (Requirement 5).
  - A save refused with the conflict text answers 1001 with its data, and any other save failure answers `-32603` (Requirement 6).
  - A handler that returns `undefined` answers `null` (Requirement 10). A notification gets no response at all (Requirement 2).
  - A notification with refused params, one whose handler throws and one whose handler rejects each reach the failure reporter, and one that succeeds clears it. A failed request never reaches it (Requirement 16).
  - Two calls passed in one turn reach the controller in order before either settles (Requirement 26).
  - A result its schema refuses answers `Invalid <method> result`, one with an undeclared key is accepted and sent whole, and a method without a schema answers `null` even when its handler returns a value (Requirements 12, 24, 25).
- `src/client/call-failures.test.ts`, new: a failure raises one notification with the exact text, credited to the named open tab, to `janus` for a closed or missing name, and to `janus` for the notifications tab. A second failure is quiet, a different method still reports, and a failure after a success reports again. A multi-line error shows its first line (Requirements 19, 20, 23).
- `src/notifications/index.test.ts`: `client-call-failed` is recorded while its tab is active, and raises no banner or sound by default (Requirements 21, 22).
- `src/controller.test.ts`: the case that expects `question not found` for a stale question now expects no error, and a new case expects that error for an answer the pending question refuses (Requirement 17).
- `src/controller/plugin-adapter.test.ts`: a failure report for a label with no open tab does nothing, and one for an open plugin tab still reaches the host (Requirement 18). The `pluginFailed` case in `src/controller/create-adapters.test.ts` needs an open `image-1` tab to keep passing.
- `src/index.test.ts`, over a real socket: an unknown method with an id is answered, `null` and array frames are dropped, and a later valid request on the same socket works (Requirements 8, 9, 13, 15). A handler result that can't be encoded is answered with an error.
- `web/src/shared/ws/ws.test.ts`: `send` writes a notification without an id, and `request` writes a numeric id (Requirements 2, 3). A server error sets `code`, and a timeout or a closed connection leaves it out. Cases that read the private `pending` map check the outcome instead.
- `web/src/editor/useEditorFile.test.ts`: the conflict code opens the prompt, and the conflict text under another code is shown as an ordinary error (Requirement 6). The `saveFile` stubs there and in `EditorTab.test.tsx`, `EditorTab.window-keys.test.tsx`, `web/src/useSectionNav.editor.test.tsx` and `web/src/App.test.tsx` return a request result.
- `web/src/shared/ws/server-event-dispatch.test.ts`: the `rpc-reply` case is deleted with the code it covers.
- `src/message/`: the routing cases run against the handler maps and expect the handler's value in place of a reply event. `reply.test.ts` and `handler-exhaustive.test.ts` are deleted with the code they cover. A missing handler is now a type error, which `npm run typecheck` reports (Requirement 11). `src/client-params/index.test.ts` compares the decoder names with the joined handler map.
- `src/tab/hidden-lifecycle.integration.test.ts`, `src/notifications/system-schedule.integration.test.ts`, `src/controller.test.ts` and `src/message/handler-launch-teardown.test.ts` call `handle` directly, so their helpers change with it in steps 2 and 3.

## Out of scope

- MCP, ACP, the remote SSH protocol and the `/open/` HTTP route. (Feature text: "are unchanged".)
- Schemas for server events. (Offered and not chosen.)
- A server-to-client request for `collect-tree-state`, which stays an event answered by `reportFileNavigatorSelection`. (Offered and not chosen.)
- Setting the save-conflict code where the refusal is thrown. (Offered and not chosen.)
- A test that broadcasts are encoded once. (Offered and not chosen.)
- A compatibility shim for a page left open across an upgrade. Reloading the page fixes it. (Feature text: "no compatibility shim for a stale back/forward-cache tab after upgrade".)
- Batches, which are arrays and so are dropped.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`.
2. Run `npm run build:web`, then search `web/dist/` for `$ZodError`. It must not appear.
3. Start the app and watch the WebSocket frames in the browser's developer tools. Type quickly in a shell tab. The characters appear in order, each `ptyInput` frame has no `id`, and none gets a reply. Open quick open, rename a file in the navigator and drag a tab. Each works as before. A frame without `"jsonrpc":"2.0"` is a failure.
4. Open a file in the editor, change it on disk from a shell, edit the buffer and save at once. The overwrite prompt opens. An error line instead is a failure.
5. From the developer tools, open a second socket to the page's own WebSocket address and send `{"jsonrpc":"2.0","method":"renameTab","params":{}}` twice. The feed shows one line, `Could not complete renameTab: Invalid renameTab params`. Then send `null` and check that the app still responds.
