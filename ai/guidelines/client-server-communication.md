# Client-server communication

Each method the web client calls on the server has one Zod schema for its params, and that schema gives both the server's check and the wire type. These are the rules for adding or changing a method. The [WebSocket RPC spec](../../product/specs/websocket-rpc.md) describes the envelope and errors.

## Schemas and types

- **One schema per method.** A method's params schema is an entry in its domain's table in `src/protocol-schemas/<domain>.ts`. The decoder and the `RpcCall` member both follow from that entry, so don't write either by hand.
- **Named types follow the schema.** A named protocol type that restates a method's params, or a literal union inside them, is an alias through `RpcParams` in `src/protocol-schemas/rpc-types.ts`, like `PasteMode`. Types for results, events and views stay hand-written.
- **No coercion, defaults or transforms.** The handler gets the original message, so it would never see a changed value. A refinement may compute from a value, such as testing a trimmed length, because it leaves the value alone.
- **Accept undeclared keys.** Use `z.object()` and never a strict form, so a client running ahead of the server still works.
- **Dispatch the original message.** Decoders call `.validate()`, which returns a boolean. Never dispatch a parsed copy.
- **Type-only imports on the browser side.** Any module the browser loads imports `zod` and `src/protocol-schemas/` with `import type` only, so Zod stays out of the web bundle. Lint enforces this in `src/protocol.ts`, `src/protocol/`, `src/tab/types.ts`, `src/tab/file-navigator-view.ts` and `web/src/`. It doesn't cover the other `src/` modules the web client loads, so check those yourself. Web client code still takes its wire types from `@shared/protocol`, as [Architecture principles](architecture-principles.md#7-one-wire-contract-shared--not-mirrored) requires.

## Adding a method

A new method needs each of these:

1. A schema entry in the domain's table in `src/protocol-schemas/`.
2. A handler entry named after the method in its domain's handler map in `src/message/` — `core-rpc.ts`, `editor.ts`, `plugin.ts`, `file-navigator.ts`, `monitor.ts`, `schedule.ts` or `sessions.ts` — returning the value a request answers with (`undefined` is sent as `null`) or, for a notification, simply doing the work, since notifications are never answered. `src/message/handler.ts` joins the domain maps into `rpcHandlers`, so an existing domain needs no edit there; spread a new domain map into that join if you create one. The map's `satisfies RpcHandlers<...>` over the domain's call union fails the build on a missing entry, and the decoders-equal-handlers case in `src/client-params/index.test.ts`, "holds exactly one decoder per handled method", fails at test time if the schema entry and the handler entry name different method sets.
3. Decoder test rows, with one accepted example and the refused ones, in the test file named after the domain's module in `src/client-params/`, so `core.test.ts` for `core.ts`. Create that file if the domain has none. Monitor rows are the exception and go in `MONITOR_CASES` in `editor.test.ts`. A method without params joins `NO_PARAMS_METHODS` in `src/client-params/index.test.ts` instead. Nothing fails if you skip this, so check it yourself.
4. The reply's shape in `RpcResults` in `src/protocol.ts`, if the client reads a result. A file navigator mutation uses `FileNavigatorMutationResults` in `src/protocol/file-navigator.ts` instead.

## JSON-RPC 2.0

Every message on the browser↔server WebSocket is a JSON-RPC 2.0 message (`jsonrpc: "2.0"`); there is no other envelope.

- **Requests carry an `id` and are answered exactly once** with a `result` or an `error` naming that `id` — no request is left unread. Until result schemas land, the result is the handler's value, with `undefined` sent as `null`.
- **Notifications omit `id` and are never answered**, whether they succeed or fail. Use a notification only for fire-and-forget calls whose caller reads no result.
- **Error codes:** `-32600` Invalid Request for a frame with a usable `id` that is not a valid request, `-32601` Method not found for an unregistered method, `-32602` for a recognized method whose params fail its schema (the message names the method: `Invalid <method> params`; the handler is not called), and `-32603` for a handler that throws or rejects (the message is the error text).
- **Server events are notifications** whose method is the event's kind and whose params are the event's remaining fields (`{}` for a fieldless event). A broadcast builds the notification string once and sends that string to every open socket; a single-socket send encodes the same way to that socket only. Neither path uses a per-client library notify.
