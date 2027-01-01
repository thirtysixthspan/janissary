# Migrate the browser↔server WebSocket to JSON-RPC 2.0

**Complexity: 8/10** — ~580 added lines, 30 edited files, 46 requirements counting preserved behaviors (p=8.65)

## Goal

The web client and the server talk over a WebSocket in an envelope that only resembles JSON-RPC. It has no version member, its errors are bare strings, and every call is answered even when the client ignores the reply. The client also matches replies, times them out and fails them on disconnect with hand-written code. This plan moves that socket to JSON-RPC 2.0 with the `json-rpc-2.0` package and keeps the existing Zod params schemas as the check on every call. Errors then carry codes, calls that need no answer get none, and the envelope is a published standard that any client or test tool can speak. The one user-visible change is that a failed call nobody was waiting on now shows in the notifications feed.

## Requirements

1. Every message on the browser↔server WebSocket is a JSON-RPC 2.0 message with `jsonrpc: "2.0"`. (Feature text: "Migrate the browser↔server WebSocket from Janissary's custom RPC envelope to JSON-RPC 2.0".)
2. A call whose reply the client does not read is sent as a notification, with no id. (Feature text: "`send` becomes notify for fire-and-forget calls".)
3. The server never replies to a notification, even when it fails. (Feature text, as above.)
4. A call whose reply the client reads is sent as a request with a numeric id. This includes `editorSync`, `saveFile` and the `init` liveness probe. (Feature text: "`request` stays a request for result/deferred methods and the awaited acks"; "numeric ids".)
5. A request with params its method's schema refuses is answered with code `-32602` and is not dispatched. (Feature text: "throws `JSONRPCErrorException` with `-32602` on failure".)
6. A handler that fails with an ordinary error is answered with code `-32603` and the same message text as today. (Feature text: "sending plain errors as `-32603` with today's messages preserved".)
7. A save refused because the file changed on disk is answered with its own error code and structured data. (Feature text: "the editor save conflict as a coded error with structured data instead of the matched string".)
8. Each server event is sent as a notification whose method is the event's current `t` value. (Feature text: "server events sent as notifications named by their current `t`".)
9. A frame that is an array is dropped. (Feature text: "array and non-object ingress dropped".)
10. A frame that is valid JSON but not an object, including `null`, is dropped. (Feature text, as above.)
11. A handler result of `undefined` reaches the wire as `null`. (Feature text: "`undefined` handler results normalize to wire `null`".)
12. The dispatch switches in `src/message/` become one typed handler map per domain. (Feature text: "refactor the `src/message/` dispatch switches into per-domain typed handler maps"; user answer: "All three stages".)
13. `settleReply` and `CLIENT_METHOD_CONTRACTS` are deleted. (Feature text: "deleting `settleReply` and `CLIENT_METHOD_CONTRACTS`".)
14. Each of the 19 methods that return a value has one Zod result schema, checked on the server before the reply is sent. Step 4 lists the methods. (Feature text: "add result schemas for the result/deferred methods enforced server-side"; user answer: "Result schemas".)
15. A request with a usable id that names an unknown method is answered with code `-32601` and the message `Method not found`. (User answer: "Answer when there is an id".)
16. A request with a usable id that is otherwise not a valid JSON-RPC request is answered with code `-32600` and the message `Invalid Request`. (User answer, as above.)
17. Malformed JSON is dropped. (User answer, as above.)
18. An invalid object without a usable id is dropped. A usable id is a string or a finite number. (User answer, as above.)
19. After any dropped frame the socket stays open and a later valid call works. (User answer, as above.)
20. A notification call whose params are refused adds a notification to the feed. (User answer: "A notification in the feed".)
21. A notification call whose handler fails adds a notification to the feed. (User answer, as above.)
22. Answering a question that is no longer pending does nothing and raises no notification. (User answer: "All except known harmless races".)
23. A plugin failure report for a tab that is no longer open does nothing and raises no notification. (User answer, as above.)
24. The notification reads `Could not complete <method>: <error>`. (User answer: "Could not complete renameTab: <error>".)
25. The notification is credited to the open tab the call names in `tab` or `label`. (Settled with the wording answer.)
26. It is credited to `janus` when the call names no open tab. (Settled with the wording answer.)
27. It is credited to `janus` when the call names the notifications tab, because the feed refuses notifications about itself. (Established behavior: Assumption 15.)
28. The notification is its own explicit event type, `client-call-failed`, shown even when its tab is active. (Settled with the alert answer.)
29. By default the event shows no desktop banner and plays no sound. (User answer: "No banner, no sound".)
30. After a method's failure is reported, its later failures raise no notification until one of its notification calls succeeds. The next failure after that is reported again. (User answer: "Once until it works again".)
31. A result its schema refuses is answered with code `-32603` and the message `Invalid <method> result`. (User answer: "Answer with an error".)
32. Every method without a result schema answers a request with `null`, whatever its handler returned. (Feature text: "`undefined` handler results normalize to wire `null`". It replaces today's `"ok"`.)
33. Calls run in the order their frames arrive, and a test pins it. (User answer: protect "Keystrokes are handled in order". No existing test pins this, so this plan adds one.)
34. A notification that names an unknown method is ignored and raises no notification. (Established behavior: `product/specs/websocket-rpc.md` drops unknown methods silently.)
35. A result that cannot be encoded as JSON is answered with code `-32603` and the encoding error's text. (Established behavior: `attachClientConnection` answers a failed reply with its error text.)

## Design decisions

- Use `json-rpc-2.0` pinned to exactly 1.8.1. Version 1.7.1 looks methods up on a plain object, so a frame naming an inherited property reaches an inherited function. Version 1.8.1 uses a `Map`. Writing the format by hand was offered, because each side uses only half the package, and not chosen. (User answer: "Keep the package".) Sources: https://github.com/shogowada/json-rpc-2.0, https://unpkg.com/json-rpc-2.0@1.8.1/dist/server.js, https://github.com/shogowada/json-rpc-2.0/pull/56, https://github.com/shogowada/json-rpc-2.0/pull/64, https://github.com/stryker-mutator/stryker-js/blob/master/packages/core/src/stryker-server.ts
- The server uses only `JSONRPCServer`, one instance shared by every connection. The browser uses only `JSONRPCClient`. Server events go from the browser's frame parser straight into `dispatchServerEvent`, so an unknown kind still throws there (Preserved behavior 8). This replaces the `JSONRPCServerAndClient` pair the backlog entry names, because this plan has no server-to-browser request. (User answer: "Server class on the server, client class in the browser".)
- Wrap the library on each side in one small adapter that closes its failure paths. The server's adapter is one module with one middleware, which checks params, codes errors and reports failed notifications, because all three need the same catch. See Assumptions 3 to 10. Sources: https://unpkg.com/json-rpc-2.0@1.8.1/dist/server-and-client.js, https://nodejs.org/api/cli.html, https://github.com/SuperFlyTV/ograf-server/blob/main/packages/server/src/rendererApi.ts
- Build each broadcast with the library's `createJSONRPCNotification`, encode it once, and send that string to every open socket, as `broadcast` in `src/index.ts` does today. The library's `notify` would encode terminal output once per client and hide encoding errors. See Assumption 9. Sources: https://cdn.jsdelivr.net/npm/ws@8.23.4/README.md, https://jsonic.io/guides/json-websockets, https://tests.ws/guides/nodejs-ws
- The save conflict's code is 1001 with `data: { kind: 'save-conflict' }`, outside the range JSON-RPC reserves (-32768 to -32000). It is defined beside `SAVE_CONFLICT_ERROR` in `src/editor/save-conflict.ts` and applied in the server adapter's middleware, because the refusal also arrives as a plain reason string from `src/file/` and from remote machines. A failed `RequestResult` gains an optional `code` beside its `error`, `JanusClient.saveFile` returns that result, and `useEditorFile` checks the code. (User answer: "saveFile returns the request result with its code".) Sources: https://www.jsonrpc.org/specification, https://groups.google.com/g/json-rpc/c/3o2xWBr4FmI/m/upGH09mALGkJ, https://microsoft.github.io/language-server-protocol/specifications/lsp/3.17/specification/
- The handler maps match the seven schema domains, one object per file in `src/message/`: `core-rpc`, `editor`, `file-navigator`, `monitor`, `plugin`, `schedule` and `sessions`. Each map is checked with a mapped type and `satisfies`, as `FileNavigatorMutationHandlers` does for six methods today, so a method without a handler fails the build in its own file. The mapped type is keyed by the domain's call union in `src/protocol/`, such as `CoreRpcCall`, which is already inferred from the schema table. A handler belongs to the domain whose schema table names its method, not to the file that dispatches it today. (User answer: "Match the seven schema domains".) Sources: https://www.typescriptlang.org/docs/handbook/release-notes/typescript-4-9.html, https://github.com/microsoft/TypeScript/pull/47109, https://replo.app/engineering-blog/exhaustive-switch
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
9. A project-file or file-navigator search whose listing fails answers with an empty list. It must never answer with an error or leave the request waiting. Pinned by `replies with an empty paths list — never leaving the request pending — when the listing rejects` in `src/message/handler.test.ts`.
10. Terminal colors that are not plain hex colors are ignored. They must never reach the controller or count as a failed call. Pinned by `drops the pair when only the background is suspect` in `src/message/handler-launch-teardown.test.ts`.
11. The plugin handlers check their own params as well as the boundary check. A malformed plugin intent must never reach the controller. Pinned by `rejects malformed plugin intent fields without calling the controller` in `src/message/handler.test.ts`.

## Assumptions

Paths under `dist/` are in the published `json-rpc-2.0@1.8.1` package. Assumptions 2 to 10 were also run against it.

1. The package exports everything this plan names under Node ESM: `__exportStar(require("./server"), exports)` and its siblings in `dist/index.js`.
2. The library calls a handler in the same turn as the frame, so calls keep their order: `return method(request, serverParams)` at `dist/server.js:192`. Today's handler call is also synchronous: `handle(controller, message` at `src/client/connection.ts:31`.
3. The server reads properties of a frame without checking that it is an object: `this.nameToMethodMap.get(request.method)` at `dist/server.js:150`.
4. The library accepts `null` as an id, and its request check never looks at the id: `id === null` at `dist/models.js:21` and `isJSONRPCRequest` at `dist/models.js:24`.
5. A frame with a method and a `result` or `error` member is refused as invalid, and without an id it is still answered, with `id: null`: `createInvalidRequestResponse` at `dist/server.js:54`. Requirement 18 drops that frame, so the adapter must check it first.
6. The library reports every handler error through `errorListener`, which writes to the terminal by default: `: console.warn` at `dist/server.js:70`.
7. A deadline takes the error to answer with as well as the delay, and its timer is cleared however the request ends: `overrideCreateJSONRPCErrorResponse` at `dist/client.js:57` and `clearTimeout(timeoutID)` at `dist/client.js:73`. Today's text is `'request timed out'` at `web/src/shared/ws/rpc-exchange.ts:6`.
8. A payload that cannot be encoded comes back as a `JSONRPCErrorException` with code 0, and the original `TypeError` is lost: `"Failed to send a request"` at `dist/client.js:147`.
9. The library's `notify` swallows a failed send: `then(undefined, function () { return undefined; })` at `dist/client.js:154`.
10. Requests are numbered from 1 and written to the socket in the caller's turn: `return ++this.id` at `dist/client.js:54`. So requests and notifications keep their order on the wire.
11. Handlers can fail by throwing rather than rejecting, such as `throw new Error('question not found')` at `src/controller.ts:77`. Code that watches only the returned promise misses them.
12. Nothing in `src/` handles an unhandled rejection, and Node ends the process on one by default. `settleReply` covers today's rejections at `src/message/reply.ts:31`, `(error: unknown) =>`.
13. The library adds 16.3 kB minified, or 4.4 kB compressed, to the web bundle, measured with esbuild. The browser's only import of it is beside `class RpcExchange` at `web/src/shared/ws/rpc-exchange.ts:22`.
14. A stale answer and a refused answer look the same to the controller, because both come back `false`: `if (!entry || entry.id !== id) return false` at `src/questions.ts:106`. `pendingFor(tab: string)` at `src/questions.ts:78` tells them apart.
15. The feed ignores a notification credited to its own tab: `if (tabLabel === NOTIFICATIONS_LABEL) return false` at `src/notifications/index.ts:165`.
16. The one reader of a created directory's path compares it with a string, so `null` behaves as `undefined` did: `result.value === newDirectoryTargetPath(targetDir)` at `web/src/file-navigator/file/navigator-menu-actions.ts:69`.
17. The other unread calls don't fail in normal use, because a stale target is already ignored: `if (!entry) return` in `resizeOne` at `src/pseudoterminal-manager.ts:148`, and `if (!tab) return` in `closeTab` at `src/controller/tab-adapter.ts:41`. File-navigator calls check `isOpenTab` first, at `src/controller/file/navigator/index.ts:29`, and report their own failures as `file-operation` lines. So Requirements 22 and 23 cover the known races.

## Existing functionality

1. The per-method params check over the Zod schemas: `clientParamsValid` at `src/client-params/index.ts:28`.
2. The single-encode broadcast: `const s = JSON.stringify(event)` at `src/index.ts:50`.
3. The exhaustive event switch on the client: `unhandledServerEvent(event: never)` at `web/src/shared/ws/server-event-dispatch.ts:32`.
4. A typed handler table for six methods: `FileNavigatorMutationHandlers` at `src/message/file-navigator.ts:25`.
5. Once-until-success failure reporting: `private reported` at `src/bus.ts:35`.
6. Error text helpers: `errorText` at `src/error-text.ts:1` and `errorFirstLine` at `src/error-text.ts:19`.
7. The shared refusal text the editor matches: `SAVE_CONFLICT_ERROR` at `src/editor/save-conflict.ts:7`, read at `web/src/editor/useEditorFile.ts:58`.
8. A helper that maps a value or a promise of one: `mapMaybe` at `src/maybe-promise.ts:2`.
9. The check for a JSON object: `isRecord` at `src/value-guards.ts:11`.
10. The library's own frame helpers: `isJSONRPCRequest` at `dist/models.js:24`, `createInvalidRequestResponse` at `dist/server.js:54` and `createJSONRPCNotification` at `dist/models.js:102`.

## Implementation steps

The work is one pull request with three ordered commits: steps 1 and 2 are the wire swap, step 3 is the handler maps and step 4 is the result schemas. Each commit ends with `$janissary/scripts/run.mjs check-diff` green, which is the build command and the check for every step, and its specs and guideline change with its code.

1. **Add the package.** Run `$janissary/scripts/run.mjs check-malicious-package json-rpc-2.0@1.8.1`, then install it with `npm install --save-exact --ignore-scripts json-rpc-2.0@1.8.1` as a runtime dependency. Import it by name only, on both sides. Run `$janissary/scripts/run.mjs check-diff`. Commit it together with step 2, because `npm run knip` reports a dependency nothing imports.

2. **Swap the wire.** The server and the browser change together.
   - **Frame check.** `src/client/message.ts` gains one pure function that takes the raw text and answers with a call to run, an error response to send, or nothing. It applies Requirements 9, 10, 16, 17 and 18. An object, by `isRecord`, is a valid call when the library's `isJSONRPCRequest` accepts it, `method` is a string, and `id` is absent, a string or a finite number. The error response comes from the library's `createInvalidRequestResponse`. See Assumptions 4 and 5. The function replaces `isClientMessage` and `clientParamsProblem`. Params are not checked here: a known method with missing or array params now gets `-32602`, where today it is dropped.
   - **Server adapter.** A new `src/client/rpc-server.ts` builds the one `JSONRPCServer` for a controller and registers every method. Its server params carry a function that sends one event to the calling socket, which `init` and `ptyResync` use. One `async` middleware does the rest, and it calls the handler before its first `await`. It refuses params through `clientParamsValid` with `Invalid <method> params`, skipping names the server has no method for so they reach the library's `-32601`. It catches every failure, thrown or rejected (Assumption 11), and rethrows it as a `JSONRPCErrorException`: the text of `SAVE_CONFLICT_ERROR` becomes code 1001, and any other error becomes `-32603` with `errorText`. The library's default error mapping then writes the reply, so the plan replaces none of it. The error listener does nothing, so a refusal doesn't write to the terminal.
   - **Existing dispatch.** In this step each registered method calls `handle` in `src/message/handler.ts` inside a promise that its reply settles, and passes every other event to the calling socket. `handle`, `settleReply`, the switches and their tests keep working as they are until step 3. Acknowledged methods still answer `"ok"` until then.
   - **Connection.** `src/client/connection.ts` runs the frame check, passes a call to the shared server and encodes the response. A response that can't be encoded is answered with `-32603` and the encoding error's text. The promise is always caught. `startServer` creates the adapter once, after the controller, and passes it in `ClientConnectionDeps`.
   - **Events.** One helper in `src/client/message.ts` encodes a `ServerEvent` as a notification: its `t` becomes the method, and its other fields become the params, which are `{}` for `bye` and `toast-clear`. `broadcast` in `src/index.ts` and the single-socket sender both use it. `RpcReply` leaves `ServerEvent`, and until step 3 only the `Reply` type in `src/message/reply.ts` adds it back.
   - **Failure reporter.** The same middleware tracks failed notifications. It keeps one set of method names for the whole server. A failure adds the method and raises the notification unless it was there already, and a success removes it, as `reported` in `src/bus.ts` does for listeners. It raises `client-call-failed` through `notify` with `errorFirstLine`. It reads `tab` and then `label` from the params only when the params are an object and the value is a string, because refused params can hold anything. Unknown methods are skipped. The event goes in `NotificationEventType`, `EXPLICIT_EVENTS`, `notificationText` and `NOTIFICATION_ALERT_DEFAULTS`.
   - **Harmless races.** When the manager refuses an answer, `answerQuestion` in `src/controller.ts` looks at the tab's pending question and returns without error if it is absent or has another id. An answer the pending question refuses still fails. It looks only after the refusal, so an accepted answer makes no extra call. `pluginFailed` in `src/controller/plugin-adapter.ts` returns when no open tab has that label. `TabPluginHost.clientFailed` itself doesn't change.
   - **Browser.** `RpcExchange` in `web/src/shared/ws/rpc-exchange.ts` keeps its public methods and wraps one `JSONRPCClient`. A request goes through the library, which numbers it from 1. Its deadline uses `JSONRPCClient.timeout` with `request timed out`, and `drain` uses `rejectAllPendingRequests` with `connection closed`. The library's client params carry a small holder for that one request. The send function encodes the payload once and, if that throws, leaves the original error in the holder, so `request` can reject with it. A socket `send` that throws still resolves as `connection closed`. `send` encodes a notification with `createJSONRPCNotification` and writes it to the open socket itself, because the library's `notify` hides encoding errors.
   - **Incoming frames.** `JanusClient` parses each frame. One with a `method` is rebuilt as a `ServerEvent` and goes to `dispatchServerEvent`. Any other goes to the exchange. The `rpc-reply` case and `settleRpcReply` go away.
   - **Save conflict.** `RequestResult` gains the optional `code`, set only from an error the server sent. The library's own code 0 is left out. `saveFile` returns the result. When the socket is not open it still gives the error `not connected`. `useEditorFile` opens the overwrite prompt on the conflict code and shows `error` for any other failure.
   - **Specs.** In `product/specs/websocket-rpc.md`, rewrite the sections on server events, accepted envelopes, outstanding requests, invalid frames, dispatch errors, blocked-command reports and tab-plugin methods, with their JSON examples. Say that a plugin intent that returns nothing gives its caller `null`. Say that an unencodable request leaves no deadline running. In `product/specs/notifications.md`, add `client-call-failed` to the event descriptions, the lists of events without a toggle and the alert defaults, where it is the one explicit event with no banner or sound. In `ai/guidelines/client-server-communication.md`, replace the closing section with the JSON-RPC rules: requests and notifications, error codes, no unread requests, and events as notifications.

   Run `$janissary/scripts/run.mjs check-diff`, then commit steps 1 and 2.

3. **Replace the switches with handler maps.** Each of the seven files in Design decisions exports one map from method name to handler.
   - **Shared types.** A new `src/message/rpc-handlers.ts` holds the mapped type and the single-socket event sender's type. A handler takes the controller, its params and the sender, in that order, as the six in `mutationHandlers` already take the first two. Its result is the method's entry in `RpcResults` or `FileNavigatorMutationResults`, or a promise of it. For any other method it is `unknown`, because step 4 makes the adapter answer `null` for it.
   - **Where handlers go.** The methods of `src/message/tabs.ts` go to the core map, except `openFileNavigatorFor`, `revealInFileNavigator` and `fileNavigatorRevealApplied`, whose schemas are in the file-navigator domain. `editorPluginFailed` moves from `src/message/plugin.ts` to the editor map, with its params check. `saveFile` moves from `src/message/handler.ts` to the editor map. The four monitor methods, `closeScheduleLaunch` and `remoteSession` leave `src/message/handler.ts` for their own new files. The rest of that file goes to the new `src/message/core-rpc.ts`.
   - **Promises.** A handler whose controller method returns a promise returns that promise, even when nobody reads the value. Otherwise its failure is lost, and the reply goes out before the work is done. This covers `saveFile`, `resetAcp`, `deleteFileNavigatorItem`, `fileNavigatorOpen`, `fileNavigatorServeDirectory` and `fileNavigatorCreateFile`. `editorSuggest` wraps its callback in a promise.
   - **Guards that stay.** The two search fallbacks, the terminal-color check and the three plugin params checks move with their handlers, as Preserved behavior 9, 10 and 11 require.
   - **Join.** `src/message/handler.ts` joins the seven maps and keeps nothing else. `src/client/rpc-server.ts` registers from it in place of the calls to `handle`.
   - **Deletions.** Delete `handle`, `src/message/reply.ts`, `src/message/tabs.ts`, `CLIENT_METHOD_CONTRACTS`, `clientReplyMode`, `unhandledClientMethod`, and the `RpcReply` and `ClientMessage` types. The decoders in `src/client-params/index.ts` take `RpcCall['method']`. Fix the comment in `src/client-params/guards.ts` that names the table.
   - **Spec and guideline.** In `product/specs/websocket-rpc.md`, rewrite the reply-contract section without reply modes, and change every sentence that says a call is acknowledged with `"ok"` to say `null`, including those on `pluginFailed`, `reportBlockedCommand` and `reorderTabTo`. In the guideline, update the list of steps for adding a method: a schema, a handler in the same-named file, and decoder test rows.

   Run `$janissary/scripts/run.mjs check-diff`, then commit.

4. **Add the result schemas.** Add one table per domain, each keyed by method.
   - Core: `complete`, `pluginTerminalAttach`, `projectFiles`.
   - Editor: `editorPersonas`, `editorSuggest`.
   - File navigator: `deleteFileNavigatorItems`, `fileNavigatorCreateDirectory`, `fileNavigatorOpeners`, `fileNavigatorSearch`, `fileNavigatorSelectionAction`, `moveFileNavigatorItem`, `moveFileNavigatorItems`, `pasteFileNavigatorItems`, `renameFileNavigatorItem`, `redoFileNavigatorItem`, `undoFileNavigatorItem`.
   - Plugin: `defaultMenuSelectionAction`, `pluginIntent`.
   - Sessions: `remoteSession`.

   The server adapter turns `undefined` into `null` and then checks the result with `.validate()`. It sends the original value, never a parsed copy. A method with no entry answers `null`. Only a request's result is checked, because a notification's goes nowhere: `deleteFileNavigatorItems` is sent as one. Schemas follow the params rules: no coercion, defaults or transforms, and undeclared keys are accepted. `pluginIntent` uses `z.unknown()`, because a plugin's reply is its own contract, and it stays out of `RpcResults` so callers keep naming its type. `fileNavigatorCreateDirectory` is a nullable string. Its handler turns `undefined` into `null` with `mapMaybe`, because the inferred type has no `undefined`, and its one reader needs no change. See Assumption 16. The opener schema reuses the command enum of `fileNavigatorOpen`, which `src/protocol-schemas/file-navigator.ts` starts to export. `RpcResults` covers all the listed methods but `pluginIntent`, and `FileNavigatorMutationResults` picks its six from it. The named result types become aliases of the inferred types under their current names: those in `src/protocol/`, `CompletionResult` in `src/completion/types.ts` and `EditorSuggestResult` in `src/editor-suggest/handler.ts`. All of them import the schemas with `import type`. Before deleting the hand-written types, compare each with its alias in a temporary type test, as the Zod params change did. Extend the guideline to cover result schemas and drop its rule that result types stay hand-written. In the reply section of `product/specs/websocket-rpc.md`, add the result check and say that a method without a schema always answers `null`. In `AGENTS.md`, say that `src/protocol-schemas/` holds result schemas too, and widen the guideline's trigger to a method's result.

   Run `$janissary/scripts/run.mjs check-diff`, then commit.

## UI design

1. **The notifications feed and its toast.** A failed notification call appears as an ordinary feed line, and as an ordinary toast when the feed is off screen. The message is `Could not complete <method>: <error>`, using the first line of the error as the `file-operation` failures do. It has no link, control or key binding of its own. Order, repeat folding, overflow, toast timing, focus and accessibility are those of every other notification in `product/specs/notifications.md`.

## Tests

Tests that send or expect the old envelope change their frames and keep what they assert. The ones named under Preserved behavior are among them.

- `src/client/message.test.ts`: the frame check. An array, `null`, a number, a string and malformed JSON give nothing. An object with a wrong or missing `jsonrpc` or a non-string `method` gives `-32600` when its id is usable, and nothing when the id is missing, `null` or an object. A frame with a method and a `result` member is refused the same way (Requirements 9, 10, 16, 17, 18). An event becomes a notification named by its `t`, with no `t` in its params, and `bye` carries `{}` (Requirements 1, 8).
- `src/client/rpc-server.test.ts`, new, with a fake controller:
  - Refused params answer `-32602` and never reach the controller (Requirement 5).
  - An unknown method answers `-32601`, and so does `hasOwnProperty` (Requirement 15). A notification that names an unknown method gets no response and raises no notification (Requirement 34).
  - A thrown error, a rejected promise and a thrown non-error each answer `-32603` with today's text (Requirement 6).
  - A save refused with the conflict text answers 1001 with its data, and any other save failure answers `-32603` (Requirement 7).
  - A handler that returns `undefined` answers `null` (Requirement 11). A notification gets no response, whether it succeeds or fails (Requirement 3).
  - A notification with refused params, one whose handler throws and one whose handler rejects are each reported. A failed request is not (Requirements 20, 21).
  - A failed notification raises one feed notification with the exact text, credited to the named open tab, to `janus` for a closed or missing name, and to `janus` for the notifications tab. A second failure is quiet, a different method still reports, and a failure after a success reports again. A multi-line error shows its first line (Requirements 24, 25, 26, 27, 30).
  - Two calls passed in one turn reach the controller in order before either settles (Requirement 33).
  - A result its schema refuses answers `Invalid <method> result`, one with an undeclared key is accepted and sent whole, and a method without a schema answers `null` even when its handler returns a value. A notification whose result would be refused raises nothing (Requirements 14, 31, 32).
- `src/notifications/index.test.ts`: `client-call-failed` is recorded while its tab is active, and raises no banner or sound by default (Requirements 28, 29).
- `src/controller.test.ts`: the case that expects `question not found` for a stale question now expects no error, and a new case expects that error for an answer the pending question refuses (Requirement 22). `does not throw for a question a tab is waiting on` keeps passing with a question manager that has only `answer`.
- `src/controller/plugin-adapter.test.ts`: a failure report for a label with no open tab does nothing, and one for an open plugin tab still reaches the host (Requirement 23). The `pluginFailed` case in `src/controller/create-adapters.test.ts` needs an open `image-1` tab to keep passing.
- `src/index.test.ts`, over a real socket: an unknown method with an id is answered, `null` and array frames are dropped, and a later valid request on the same socket works (Requirements 9, 10, 15, 19). A handler result that can't be encoded is answered with an error (Requirement 35).
- `web/src/shared/ws/ws.test.ts`: `send` writes a notification without an id, and `request` writes a numeric id (Requirements 2, 4). A server error sets `code`, and a timeout or a closed connection leaves it out. Cases that read the private `pending` map check the outcome instead.
- `web/src/editor/useEditorFile.test.ts`: the conflict code opens the prompt, and the conflict text under another code is shown as an ordinary error (Requirement 7). The `saveFile` stubs there and in `EditorTab.test.tsx`, `EditorTab.window-keys.test.tsx`, `web/src/useSectionNav.editor.test.tsx` and `web/src/App.test.tsx` return a request result.
- `web/src/shared/ws/server-event-dispatch.test.ts`: the `rpc-reply` case is deleted with the code it covers.
- `src/message/`, in step 3: the routing cases run against the handler maps and expect the handler's value in place of a reply event. `reply.test.ts` and `handler-exhaustive.test.ts` are deleted with the code they cover. A missing handler is now a type error, which `npm run typecheck` reports (Requirements 12, 13). A handler for a method that returns a promise settles only when that promise does, with one case for a rejection. `src/client-params/index.test.ts` compares the decoder names with the joined handler map.
- `src/tab/hidden-lifecycle.integration.test.ts`, `src/notifications/system-schedule.integration.test.ts`, `src/controller.test.ts` and `src/message/handler-launch-teardown.test.ts` call `handle` directly, so their helpers change once, in step 3, to call the handler map.

## Out of scope

- MCP, ACP, the remote SSH protocol and the `/open/` HTTP route. (Feature text: "are unchanged".)
- Schemas for server events. (Offered and not chosen.)
- A server-to-client request for `collect-tree-state`, which stays an event answered by `reportFileNavigatorSelection`. (Offered and not chosen.)
- Setting the save-conflict code where the refusal is thrown. (Offered and not chosen.)
- A test that broadcasts are encoded once. (Offered and not chosen.)
- A compatibility shim for a page left open across an upgrade. Reloading the page fixes it. (Feature text: "no compatibility shim for a stale back/forward-cache tab after upgrade".)
- Batches, which are arrays and so are dropped.
- Failures in work a handler starts and doesn't return, such as an editor commit. That work already reports its own failures, and the server can't see it from the call.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`.
2. Run `npm run build:web`, then search `web/dist/` for `$ZodError`. It must not appear.
3. Start the app and watch the WebSocket frames in the browser's developer tools. Type quickly in a shell tab. The characters appear in order, each `ptyInput` frame has no `id`, and none gets a reply. Open quick open, rename a file in the navigator and drag a tab. Quick open lists files, the row shows the new name, and the tab stays where it was dropped. A frame without `"jsonrpc":"2.0"` is a failure.
4. Open a file in the editor, change it on disk from a shell, edit the buffer and save at once. The overwrite prompt opens. An error line instead is a failure.
5. From the developer tools, open a second socket to the page's own WebSocket address and send `{"jsonrpc":"2.0","method":"renameTab","params":{}}` twice. The feed shows one line, `Could not complete renameTab: Invalid renameTab params`. Then send `null` and check that the app still responds.
