# Make the web client's server-event dispatch exhaustive

**Complexity: 6/10** — ~120 added production lines (new dispatch module plus the client adapter), 13 requirements and 16 test scenarios driven by one case per event kind (p=5.86)

## Goal

A new server event added to the shared wire union must fail the web client's build until it is handled, instead of compiling everywhere and being silently dropped by every client. The existing dispatch in `JanusClient.onEvent` ends with a `// No default` tail and no `never` guard, so the omission the other two wire dispatchers already guard against is still possible here.

## Requirements

1. A `state` event retains its snapshot, normalizing absent `harnessLaunch` and `scheduleLaunch` fields to `null`, and fans the snapshot out to state listeners.
2. A `tab-view-updated` or `agent-run-updated` event merges into the retained snapshot through partial-state merging and fans the merged snapshot out, and does nothing when no snapshot is retained yet.
3. A `pty` event delivers its data to the attached handler for its id, or buffers it for a later attachment.
4. A `pty-exit` event marks the stream exited and notifies exit listeners with its id and exit code.
5. A `layout` event reaches layout listeners as the layout update alone, without the `t` discriminant.
6. A `collect-tree-state` event answers with a `reportFileNavigatorSelection` send carrying the registered collector's records, or an empty list when no collector is registered.
7. A `toast` event reaches toast listeners with its `from`, `message`, and `color`; a `toast-clear` event clears them; a `notifications-reveal` event reaches reveal listeners with its dock.
8. A `native-notification` event reaches native notification listeners unchanged.
9. A `bye` event closes the window.
10. An `rpc-reply` event settles the pending request with its id, result, and error.
11. The dispatch switch ends in a `default` arm calling a `never`-parameter helper, so a member added to the server-event union with no case fails typechecking.
12. An event arriving at runtime whose kind has no case (a phantom cast to the union) throws an error naming its kind instead of being silently ignored, and reaches no handler.
13. `JanusClient` keeps its public surface unchanged: subscription methods, `send`, `request`, `attachPty`, `registerStateCollector`, and disposal behave as before.

## Design decisions

- Move the switch out of `web/src/shared/ws/ws.ts` into a new `web/src/shared/ws/server-event-dispatch.ts` exporting `dispatchServerEvent(client, event: ServerEvent): void`, because `ws.ts` is at the 200-line limit and the switch is most of its bulk.
- The `client` parameter is a narrow `ServerEventClient` interface defined in the dispatch module, with one method per effect the switch performs (publish a snapshot, publish a partial update, deliver PTY data, mark a PTY exit, deliver a layout update, collect file-navigator selections, send a call, toast, clear toasts, reveal notifications, deliver a native notification, close the window, settle an RPC reply). `JanusClient` supplies it as a private adapter object whose closures reach its own fields, so no new public methods appear on `JanusClient` and its state stays private.
- `unhandledServerEvent(event: never): never` lives unexported in the dispatch module beside the switch, throws `Unhandled server event: <t>`, and carries the comment the codebase uses for the other two guards, adapted to this dispatcher. The runtime throw is the backstop; the `never` parameter is the compile-time guarantee.
- The `layoutUpdateOf` helper moves with the switch, since the `layout` case is its only caller.
- Partial-state merging stays behind the client's `publishPartialState` rather than crossing the interface with the retained snapshot: the client already owns both the snapshot and `mergePartialState`, so the interface carries the event, not the state.
- The `state` case keeps its snapshot normalization in the dispatch module before publishing, so the null dialog fields are decided in one place.
- `JanusClient.onEvent` becomes a one-line delegation to `dispatchServerEvent` with its adapter; the socket wiring that calls `onEvent` does not change.

## Preserved behavior

1. A state event fans its snapshot, with absent dialog fields normalized to `null`, out to current subscribers, and a subscriber registering later receives the retained snapshot at once. The regression to avoid is a snapshot that never reaches listeners or reaches them un-normalized. Representative test: `onState listener is called when a state event arrives` in `web/src/shared/ws/ws.test.ts`.
2. A `tab-view-updated` event merges into the retained snapshot for current and late subscribers, and an update naming no retained tab changes nothing. The regression to avoid is a partial update overwriting the whole snapshot or being lost. Representative test: `merges a tab-view update into the retained snapshot for current and late subscribers` in `web/src/shared/ws/ws.test.ts`.
3. An `agent-run-updated` event applies only newer revisions bound to the matching monitor payload. The regression to avoid is a stale revision replacing the displayed run. Representative test: `applies only newer run updates bound to the matching monitor tab` in `web/src/shared/ws/ws.test.ts`.
4. PTY data arriving before attachment is buffered and flushed on attach, and data after attachment routes live. The regression to avoid is early output being dropped. Representative test: `attachPty flushes buffered data then routes live` in `web/src/shared/ws/ws.test.ts`.
5. A layout event reaches its listeners as the update alone, without the wire discriminant. The regression to avoid is listeners receiving the `t` field. Representative test: `delivers a layout event to its listeners as the update alone, without the wire discriminant` in `web/src/shared/ws/ws.test.ts`.
6. A `collect-tree-state` event replies with the registered collector's records under the request id, or an empty list with none registered. The regression to avoid is `files print` waiting on a reply that carries wrong records. Representative test: `collect-tree-state answers with the registered collector records, carrying the request id` in `web/src/shared/ws/ws.test.ts`.
7. An `rpc-reply` settles its pending request, and a late or unknown-id reply is ignored without throwing. The regression to avoid is a pending request never settling, or a late reply raising an error. Representative test: `request resolves with the server reply via rpc-reply event` in `web/src/shared/ws/ws.test.ts`.
8. Toast, toast-clear, notifications-reveal, and native-notification events fan out to their registered listeners, and disposal stops them. The regression to avoid is a notification event reaching no listener or reaching one after disposal. Representative test: `delivers a toast event to registered listeners` in `web/src/shared/ws/ws.test.ts`.
9. A `bye` event closes the window. The regression to avoid is the window staying open after the server shuts down. Representative test: `bye event closes the window` in `web/src/shared/ws/ws.test.ts`.

## Assumptions

1. The server-event union is the closed list at `src/protocol/events.ts:73`: `export type ServerEvent = StateEvent | TabViewUpdatedEvent | …`.
2. The current dispatch has no default arm: `web/src/shared/ws/ws.ts:163` reads `// No default`.
3. `JanusClient.onEvent` is private and only reached from the socket message handler at `web/src/shared/ws/ws.ts:46`: `message: (data) => this.onEvent(JSON.parse(data) as ServerEvent)`.
4. `layoutUpdateOf` at `web/src/shared/ws/ws.ts:16` is called only by the `layout` case at `web/src/shared/ws/ws.ts:117`.
5. The file-size rule is enforced at 200 lines skipping blanks and comments: `eslint.config.mjs:62` sets `'max-lines': ['error', { max: 200, skipBlankLines: true, skipComments: true }]`, and `web/src/shared/ws/ws.ts` is at that limit with the switch inside it.

## Existing functionality

1. The `never`-guard idiom on the server RPC dispatcher: `unhandledClientMethod` at `src/client/message.ts:99`, called from the `default` arm at `src/message/handler.ts:150`.
2. The same idiom on the remote frame dispatcher: `unhandledRemoteFrame` at `src/remote/frame/decode.ts:35`, called from `default` at `src/remote/frame/decode.ts:126`, with its explanatory comment at lines 31–34 to adapt.
3. The phantom-case test shape on the server side: `src/message/handler-exhaustive.test.ts:57` drives a dispatcher directly with a phantom cast to the union and expects the named throw, plus a handled-method case that still dispatches normally.
4. The narrow-port pattern this extraction follows: `NotificationEventListeners` at `web/src/shared/ws/notification-event-listeners.ts:5` owns the toast-family listener sets behind `toast`, `clear`, and `reveal` methods, and `RpcExchange` at `web/src/shared/ws/rpc-exchange.ts:22` owns reply settlement behind `settle`.
5. Partial-state merging already lives outside the client: `mergePartialState` at `web/src/shared/ws/tab-view-merge.ts:9`.

## Implementation steps

Land in one pass, keeping each checkpoint green. After each step, run `$janissary/scripts/run.mjs check-diff` and fix any failure before moving on.

1. Create `web/src/shared/ws/server-event-dispatch.ts` with the `ServerEventClient` interface, `layoutUpdateOf`, `unhandledServerEvent`, and `dispatchServerEvent` carrying the existing switch case for case, ending in `default: { return unhandledServerEvent(event); }`. The `state` case normalizes the dialog fields before publishing; the `collect-tree-state` case sends through the client's `send` with records from its `fileNavigatorSelections` method.
2. In `web/src/shared/ws/ws.ts`, delete the switch and `layoutUpdateOf`, add the private `ServerEventClient` adapter over the existing fields and methods, and reduce `onEvent` to the one-line delegation. Drop imports the moved code was the sole user of (`LayoutEvent`); keep `mergePartialState` for the adapter's partial publish.
3. Add the tests named below.

## Tests

- **`web/src/shared/ws/server-event-dispatch.test.ts`** (new): a fake `ServerEventClient` of `vi.fn()` methods whose `fileNavigatorSelections` returns a fixed record list. One case per requirement 1–10 asserting the event reaches exactly its sink method with the expected argument, including the state dialog normalization to `null` and the layout update without its `t`. For requirement 12, a phantom event cast to `ServerEvent` throws `Unhandled server event: <kind>` and calls no sink method.
- **`web/src/shared/ws/ws.test.ts`**: one added case driving a phantom event through the socket message handler and expecting the named throw. Every existing case must keep passing unchanged; they pin the preserved behavior listed above end to end through `JanusClient`.

## Out of scope

- Deciding what a future server event should do on the client. The guard forces that decision at build time; it does not make it.
- Forward compatibility with a newer server's events. Silently ignoring an unrecognized event is the behavior being removed, matching the server-side dispatchers.
- Any change to the wire union in `src/protocol/events.ts` or to the server dispatchers.
- Moving `JanusClient` state ownership (listeners, retained snapshot, PTY buffer) into the dispatch module. The adapter keeps ownership where it is.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm it is clean. Then confirm the guard bites: temporarily delete one `case` from the dispatch switch, run the diff check's typecheck, and confirm it fails on the `never` call; restore the case and confirm the check is clean again. A missing case that still compiles means the guard is not wired.
