# Import file-navigator handler types from their defining module

**Complexity: 2/10** — ~2 added lines, 1 file, 4 requirements (p=3.76)

## Goal

Make the file-navigator handler map import its call-union and mutation-result types from the module that defines them, like every other handler map, so the map is no longer the sole outlier among the seven and no future move of the union has to update an aggregator re-export as well as the defining module.

## Requirements

1. The file-navigator handler map imports `FileNavigatorRpcCall` from the module that defines it, not through the protocol aggregator.
2. The file-navigator handler map imports `FileNavigatorMutationResults` from the module that defines it, not through the protocol aggregator.
3. `RpcResults` continues to be imported from the protocol aggregator, which defines it, as in every other handler map.
4. No runtime behavior changes: the import is type-only and the handler map, its `satisfies` check, and all routing remain unchanged.

## Design decisions

- Import `FileNavigatorRpcCall` and `FileNavigatorMutationResults` type-only from `../protocol/file-navigator.js` in `src/message/file-navigator.ts`, matching how the other six maps import their call unions from their defining modules.
- Keep the `RpcResults` import from `../protocol.js` unchanged, because `src/protocol.ts` defines `RpcResults`.
- Leave the aggregator's re-exports in `src/protocol.ts` unchanged, because client and other server consumers still import those wire types through it.

## Preserved behavior

1. The compile-time `wrongMoveReply` check in `src/message/file-navigator.test.ts` must keep rejecting an unrelated reply shape for `moveFileNavigatorItem`, pinning that the mutation-result types still flow through the handler map's `satisfies` clause. The regression that must never occur is the six mutations losing their mutation result types.
2. The routing case "routes pasteFileNavigatorItems through the deferred rpc-reply path with the batch result" in `src/message/file-navigator.test.ts` must keep passing, pinning that paste still returns its batch result through the handler map. The regression that must never occur is the direct-import change altering dispatch.
3. The through-`handle` dispatch cases in `src/message/handler.test.ts` must keep passing, pinning that the joined handler map still routes file-navigator calls. The regression that must never occur is the joined map losing the file-navigator entries.

## Assumptions

1. `src/protocol/file-navigator.ts:40` defines `FileNavigatorMutationResults`, quoted as `export type FileNavigatorMutationResults`, so the mutation-result import can come from that module directly.
2. `src/protocol/file-navigator.ts:55` defines `FileNavigatorRpcCall`, quoted as `export type FileNavigatorRpcCall`, so the call-union import can come from that module directly.
3. `src/protocol.ts:178` defines `RpcResults`, quoted as `export type RpcResults`, so that type stays with the aggregator.

## Existing functionality

1. `src/message/core-rpc.ts:2` imports `RpcResults` from `../protocol.js` and `src/message/core-rpc.ts:3` imports `CoreRpcCall` from `../protocol/core-rpc.js`; this two-import shape is reused for the file-navigator map.
2. `src/message/editor.ts:2` imports `EditorRpcCall` from `../protocol/editor.js`, the same defining-module pattern for a call union.
3. `ai/guidelines/imports-and-barrel-files.md:11` states server code imports a wire type from its defining file where possible, with `src/protocol.ts` as the client-facing exception; this change applies that rule to the remaining outlier.

## Implementation steps

1. In `src/message/file-navigator.ts`, split the single aggregator type import into an unchanged `RpcResults` import from `../protocol.js` and a type-only import of `FileNavigatorMutationResults` and `FileNavigatorRpcCall` from `../protocol/file-navigator.js`. Build with `$janissary/scripts/run.mjs check-diff`.

## Tests

No new tests: the change is type-only, so no runtime test distinguishes the import source, and an assertion on import text would test the file rather than behavior. The existing compile-time `wrongMoveReply` check and the routing cases in `src/message/file-navigator.test.ts` and `src/message/handler.test.ts` pin the preserved behavior above and must keep passing under `$janissary/scripts/run.mjs check-diff`.

## Out of scope

- Changing the aggregator re-exports in `src/protocol.ts` or any other consumer's imports.
- The other entries in `product/backlog/pull-request.md`.
- Any spec change: no user-visible behavior changes, and the specs describe behavior rather than import sources, so no spec file is updated.
- Any help or documentation change: no command, flag, or key binding changes.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm lint, typecheck, and the related tests pass. Then read the imports at the top of all seven handler maps in `src/message/` and confirm each call union comes from its defining protocol module while `RpcResults` comes from the aggregator; before the fix the file-navigator map is the one exception, after the fix there is none. A failure would show as a typecheck error on the `satisfies` clause or a lint import error in the diff check.
