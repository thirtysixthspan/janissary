# Update the Adding a method list for the handler maps

**Complexity: 1/10** — 0 production lines added, 0 production files edited, 5 requirements, 2 scenarios (p=3.25)

## Goal

Replace the stale reply-mode and dispatcher instructions in the Adding a method list in `ai/guidelines/client-server-communication.md` with the wiring this change actually uses — a schema entry, a handler entry in the method's domain handler map, decoder test rows, and a result shape where the client reads one — so the next contributor adding an RPC method is not sent into deleted files and switches.

## Requirements

1. The guideline no longer instructs adding a reply mode in `CLIENT_METHOD_CONTRACTS` in `src/client/message.ts`, a dispatcher case in `src/message/handler.ts`, or `Extract` list and `switch` entries in a domain dispatcher, and no longer warns about a `plugin.ts` switch with no `unhandledClientMethod` default.
2. The list instructs adding a handler entry named after the method to the domain's handler map in `src/message/` — `core-rpc.ts`, `editor.ts`, `plugin.ts`, `file-navigator.ts`, `monitor.ts`, `schedule.ts` or `sessions.ts` — and says `src/message/handler.ts` joins the domain maps into `rpcHandlers` with no edit needed there for an existing domain, while a newly created domain map must be spread into that join.
3. The list states the checks that now pin the wiring: the map's `satisfies RpcHandlers<...>` clause over its domain's call union fails the build on a missing handler entry, and the decoders-equal-handlers case in `src/client-params/index.test.ts` fails at test time when the schema entry and the handler entry name different method sets.
4. The remaining steps keep their current substance and order — the schema entry first, then decoder test rows, then the result's shape in `RpcResults` (or `FileNavigatorMutationResults` for a file navigator mutation) when the client reads a result — renumbered to close the gap left by the deleted steps.
5. The intro's pointer to the WebSocket RPC spec no longer sends the reader there for reply modes, and the JSON-RPC 2.0 section's request, notification and error-code rules are left unchanged.

## Design decisions

- Replace the old steps 2 and 3 with a single handler-map step naming the seven domain map files, rather than naming a replacement table, because admission into dispatch is now the map entry itself: `satisfies` closes the map over its call union at compile time, `handler.ts` spreads the maps into `rpcHandlers`, and `src/client/rpc-server.ts` registers every entry of that join with the JSON-RPC server.
- State both pinning checks in the step — the `satisfies` build failure and the decoders-equal-handlers test — because neither alone covers the other's half: the schema side of a new method is not in the handler map's union until its schema entry exists, and the test compares the assembled decoder and handler name sets at run time.
- Keep the decoder-test and result-shape steps word for word apart from renumbering, because both still match the live code in `src/client-params/` and in `RpcResults` and `FileNavigatorMutationResults`, and the result-schema rebuild that changes them is owned by `json-rpc-websocket-9-result-schemas.md`.

## Preserved behavior

1. The case "holds exactly one decoder per handled method" in `src/client-params/index.test.ts` must keep passing, pinning that the decoder table and the handler maps name the same methods. The regression that must never occur is a method gaining a schema entry with no handler, or a handler with no decoder, without a failing check.
2. The case "answers invalid requests without making the socket unusable" in `src/index.test.ts` must keep passing, pinning the `-32600`, `-32601` and `-32602` answers the guideline's unchanged JSON-RPC 2.0 section describes. The regression that must never occur is the guideline edit drifting from the adapter's live answers while claiming to describe them.

## Assumptions

1. `ai/guidelines/client-server-communication.md:19` still says `A reply mode in CLIENT_METHOD_CONTRACTS in src/client/message.ts. The build fails without it`, and line 20 still says `A dispatcher case in src/message/handler.ts` delegating through `Extract` lists and switches.
2. `src/client/message.ts:12` defines only `classifyJsonRpcFrame` and `src/client/message.ts:32` defines only `encodeServerEventNotification`, with the `JsonRpcFrameClassification` type at line 7; no reply-mode table or helper remains there.
3. `src/message/handler.ts:9` exports only `export const rpcHandlers = {` spreading the seven domain maps, and the `src/message/` listing has no `tabs.ts`.
4. `src/message/editor.ts:28`, `src/message/plugin.ts:19`, `src/message/file-navigator.ts:90`, `src/message/core-rpc.ts:126`, `src/message/monitor.ts:10`, `src/message/schedule.ts:6` and `src/message/sessions.ts:7` each close their map with a `satisfies RpcHandlers<...>` clause over the domain's call union, with no `Extract` list or `switch` in any of them.
5. `src/message/rpc-handlers.ts:13` defines `RpcHandlers` as a mapped type over `Call['method']`, so a map missing a method of its call union does not satisfy the clause.
6. `src/client/rpc-server.ts:20` registers every entry of the joined map with `server.addMethod(method, ...)`, and lines 31-33 send `result: null` when a request's result is `undefined`, which is the whole of the reply settling a new method needs.
7. `src/client-params/index.test.ts:15` defines "holds exactly one decoder per handled method" comparing `CLIENT_PARAMS_DECODERS` keys with `rpcHandlers` keys at lines 17-18.

## Existing functionality

1. `src/message/handler.ts:9` already joins the seven domain maps into `rpcHandlers`; this change keeps it as the single join a new domain map must enter and names it as needing no edit for an existing domain.
2. `src/message/rpc-handlers.ts:13` already makes each domain map compile-time complete over its call union through `satisfies`; this change keeps that clause as the build failure the guideline cites for a missing handler entry.
3. `src/client-params/index.test.ts:15` already pins decoder/handler name equality at test time; this change keeps that case as the test-time failure the guideline cites for a schema/handler mismatch.
4. `src/protocol.ts:178` already declares `RpcResults` and `src/protocol/file-navigator.ts:40` already declares `FileNavigatorMutationResults`; this change keeps the existing result-shape step pointing at them unchanged.

## Implementation steps

1. Edit only `ai/guidelines/client-server-communication.md`: drop "reply modes" from the intro's spec pointer, replace steps 2 and 3 of Adding a method with the single handler-map step of requirement 2 and the pinning checks of requirement 3, renumber the decoder-test and result-shape steps, and leave the Schemas and types bullets and the JSON-RPC 2.0 section untouched. Build with `$janissary/scripts/run.mjs check-diff`.
2. Remove the resolved first entry — the guideline entry quoting steps 2 and 3 — from `product/backlog/pull-request.md`, leaving every other entry byte for byte unchanged, and move this plan from `product/plans/ready/` to `product/plans/complete/`. Build with `$janissary/scripts/run.mjs check-diff`.

## Tests

No new tests: this is a documentation-only change to a guideline under `ai/`, which testing practices exempt from automated coverage, so verification is by reading the guideline against the code and by the diff check. The two scenarios the existing tests must keep covering are the preserved ones: the decoders-equal-handlers case in `src/client-params/index.test.ts` (a schema entry and a handler entry naming different sets fails) and the invalid-request answers in `src/index.test.ts` (the `-32600`, `-32601` and `-32602` codes the unchanged JSON-RPC section states).

## Out of scope

- The other entries in `product/backlog/pull-request.md`: each is left untouched for its own repair.
- Result schemas and the later guideline extension they bring — the rebuilt `RpcResults`, the `pluginIntent` exception and the spec's reply-contract wording — which `json-rpc-websocket-9-result-schemas.md` owns.
- Any production code, test or spec change: no behavior changes, and `product/specs/websocket-rpc.md` already describes the JSON-RPC envelope, invalid frames and dispatch errors this guideline points to.
- Any help or user/developer documentation change: no command, flag or key binding changes, and that documentation is owned by `update-documentation.md`, not by this repair.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and confirm lint, typecheck and the related tests pass.
2. Read the edited guideline end to end and confirm every file and symbol it names exists on this branch: the schema tables in `src/protocol-schemas/`, the seven handler maps and the `rpcHandlers` join in `src/message/handler.ts`, the `RpcHandlers` mapped type in `src/message/rpc-handlers.ts`, the equality case in `src/client-params/index.test.ts`, and `RpcResults` and `FileNavigatorMutationResults`.
3. Search the guideline for `CLIENT_METHOD_CONTRACTS`, `clientReplyMode`, `unhandledClientMethod`, `Extract` and "dispatcher case" and confirm no hit remains; an incomplete edit would leave one of those deleted names standing as an instruction.
