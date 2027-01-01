# Client-server communication

Each method the web client calls on the server has one Zod schema for its params, and that schema gives both the server's check and the wire type. These are the rules for adding or changing a method. The [WebSocket RPC spec](../../product/specs/websocket-rpc.md) describes the envelope, reply modes and errors.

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
2. A reply mode in `CLIENT_METHOD_CONTRACTS` in `src/client/message.ts`. The build fails without it.
3. A dispatcher case in `src/message/handler.ts`. If that case delegates, also add the method to the `Extract` list and the `switch` of the domain's dispatcher: `tabs.ts`, `editor.ts`, `plugin.ts` or `file-navigator.ts` in `src/message/`. The build fails on a missing case, except in the `plugin.ts` switch. That switch has no `unhandledClientMethod` default, so a method listed there without a case compiles, and an acknowledged one answers `ok` for work that never ran.
4. Decoder test rows, with one accepted example and the refused ones, in the test file named after the domain's module in `src/client-params/`, so `core.test.ts` for `core.ts`. Create that file if the domain has none. Monitor rows are the exception and go in `MONITOR_CASES` in `editor.test.ts`. A method without params joins `NO_PARAMS_METHODS` in `src/client-params/index.test.ts` instead. Nothing fails if you skip this, so check it yourself.
5. The reply's shape in `RpcResults` in `src/protocol.ts`, if the client reads a result. A file navigator mutation uses `FileNavigatorMutationResults` in `src/protocol/file-navigator.ts` instead.

## JSON-RPC 2.0

JSON-RPC 2.0 is the planned message format. The migration to it updates this guideline when it lands.
