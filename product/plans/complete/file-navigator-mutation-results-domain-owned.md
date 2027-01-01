# Derive file-navigator mutation results from their own domain results table

**Complexity: 2/10** — ~6 added lines, 1 file, 5 requirements (p=4.15)

## Goal

Make `FileNavigatorMutationResults` derive from the file-navigator domain's own results table instead of importing the assembled `RpcResults` record from the protocol aggregator, restoring the composition direction the aggregator's header describes and every other domain module already follows.

## Requirements

1. `src/protocol/file-navigator.ts` does not import `RpcResults` or any other symbol from `../protocol.js`; `FileNavigatorMutationResults` is derived from the domain's own `FILE_NAVIGATOR_RESULT_SCHEMAS` through the file's local `Results<Method>` alias.
2. `FileNavigatorMutationResults` still names exactly the six mutation methods it names today (`moveFileNavigatorItem`, `moveFileNavigatorItems`, `pasteFileNavigatorItems`, `renameFileNavigatorItem`, `undoFileNavigatorItem`, `redoFileNavigatorItem`), each paired with the same result shape it has today.
3. The aggregator's composition is unchanged in behavior: `RpcResults` in `src/protocol.ts` is still assembled from the five domain results tables including `FILE_NAVIGATOR_RESULT_SCHEMAS`, and its re-export of `FileNavigatorMutationResults` stays, so existing consumers through `@shared/protocol` and server imports need no edits.
4. The adding-a-method guidance in `ai/guidelines/client-server-communication.md` no longer says the six mutation results are picked from `RpcResults`; it states they are derived in the domain module from its own results table.
5. No runtime behavior changes: the change is type-only, the handler map, result schemas, middleware result check, and client request helper are unchanged.

## Design decisions

- Replace the `Pick` over the imported `RpcResults` with a derivation over the six method names through the local `Results<Method>` alias already defined in `src/protocol/file-navigator.ts` over `FILE_NAVIGATOR_RESULT_SCHEMAS`, and delete the `RpcResults` import line.
- Keep the six method names listed once in the domain module, so a seventh mutation still has to be added deliberately in exactly one place.
- Leave `src/protocol.ts` untouched apart from no edit at all: it already assembles `RpcResults` from `FILE_NAVIGATOR_RESULT_SCHEMAS` and re-exports `FileNavigatorMutationResults`, and both stay correct once the domain module stops depending back on it.
- Update the one guideline sentence that describes the old derivation, because it would otherwise instruct future work to follow the reversed direction.

## Preserved behavior

1. The compile-time `wrongMoveReply` check in `src/message/file-navigator.test.ts` must keep rejecting an unrelated rename-conflict reply for `moveFileNavigatorItem`, pinning that the six handlers still resolve to their mutation result shapes through the map's `satisfies` clause. The regression that must never occur is the domain-owned derivation silently widening a mutation reply to an unrelated shape.
2. The case "preserves the method-specific reply contract through the client request" in `web/src/file-navigator/file-navigator-request.test.ts` must keep passing, including its `BulkMoveResult`, `RenameFileNavigatorResult`, and `UndoRedoResult` type equalities and its `@ts-expect-error` refusal of a rename reply for a move. The regression that must never occur is a mutation entry resolving to a different method's result shape.
3. The case "accepts the $method conflict or empty result form" in `src/client/rpc-server.test.ts` must keep passing for the five mutation methods it drives, pinning that the result schemas and middleware check still accept the conflict and empty forms. The regression that must never occur is the type derivation change disturbing the schema-driven result check.
4. The routing cases in `src/message/file-navigator.test.ts` (rename, paste, and the other mutation and reply cases) must keep passing, pinning that dispatch through the handler map is unchanged.

## Assumptions

1. `src/protocol/file-navigator.ts:8` defines the local alias quoted as `type Results<Method extends keyof typeof FILE_NAVIGATOR_RESULT_SCHEMAS>`, so each mutation result can be taken from it without the aggregator.
2. `src/protocol/file-navigator.ts:37` defines `FileNavigatorMutationResults` by picking the six quoted method names from `RpcResults`, so those six names are the complete set to preserve.
3. `src/protocol-schemas/file-navigator-results.ts:21` exports `FILE_NAVIGATOR_RESULT_SCHEMAS` containing all six mutation entries, so the domain-owned derivation covers the same set.
4. `src/protocol.ts:189` assembles `RpcResults` with `ResultTable<typeof FILE_NAVIGATOR_RESULT_SCHEMAS>` among its five tables, so each `RpcResults` mutation entry today is already the same `RpcResult` over this table that the local `Results` alias computes.
5. `ai/guidelines/client-server-communication.md:21` states the six results are "picked from `RpcResults` as `FileNavigatorMutationResults`", so that sentence is the documentation of the old direction and must change with the code.

## Existing functionality

1. `src/protocol/editor.ts:9` derives `SuggestHunk` as `RpcResult<typeof EDITOR_RESULT_SCHEMAS, 'editorSuggest'>[...]` with no aggregator import; the same own-table derivation applies here through the existing local alias.
2. `src/protocol/plugin.ts:33` derives `DefaultMenuEntry` from `PLUGIN_RESULT_SCHEMAS` the same way, confirming domain modules do not import the assembled record.
3. `src/protocol.ts:4` states the composition direction: domain declarations live in per-domain modules and this module composes them, which the current back-import reverses.
4. `ai/guidelines/imports-and-barrel-files.md:11` states server code imports a wire type from its defining file where possible, with `src/protocol.ts` as the client-facing exception; the mutation results are defined by the domain's schema table, so they belong with the domain module.

## Implementation steps

1. In `src/protocol/file-navigator.ts`, delete the type-only `RpcResults` import from `../protocol.js` and redefine `FileNavigatorMutationResults` over the six existing method names using the local `Results<Method>` alias, keeping the explanatory comment above it accurate. Build with `$janissary/scripts/run.mjs check-diff`.
2. In `ai/guidelines/client-server-communication.md`, replace the sentence saying the six mutation results are picked from `RpcResults` with a statement that they are derived in `src/protocol/file-navigator.ts` from the domain's own results table. Build with `$janissary/scripts/run.mjs check-diff`.

## Tests

No new tests: the change is type-only and erased, so no runtime test distinguishes the derivation source, and an assertion on import text would test the file rather than behavior. The preserved compile-time checks in `src/message/file-navigator.test.ts` and `web/src/file-navigator/file-navigator-request.test.ts`, and the result-schema cases in `src/client/rpc-server.test.ts`, pin the shapes above and must keep passing under `$janissary/scripts/run.mjs check-diff`; a wrong derivation (a swapped method, a missing entry, or a widened shape) fails those typechecks.

## Out of scope

- Changing `RpcResults` assembly, the aggregator re-exports, or any consumer's imports in `src/message/file-navigator.ts`, `web/src/file-navigator/file-navigator-request.ts`, or elsewhere.
- Folding `FileNavigatorMutationResults` into `RpcResults` or otherwise changing which methods answer with which shapes.
- Any spec change: no user-visible behavior changes, and the specs describe behavior rather than import sources, so no spec file is updated.
- Any help change: no command, flag, or key binding changes.
- The completed plans that recorded the old derivation (`json-rpc-websocket-9-result-schemas.md` and its source plan) stay as historical record and are not rewritten.

## Verification

Run `$janissary/scripts/run.mjs check-diff` after each step and confirm lint, typecheck, and the related tests pass. Then read the imports at the top of `src/protocol/file-navigator.ts` and confirm no import remains from `../protocol.js`, and read the other domain modules under `src/protocol/` and confirm file-navigator now matches them in deriving named result types from its own schema table. A failure would show as a typecheck error in the `wrongMoveReply` check, the client request type equalities, or an unused-import lint error. No manual interaction applies, because nothing user-visible changes.
