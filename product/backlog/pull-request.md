<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* The file-navigator protocol module imports the assembled results record from the protocol aggregator, reversing the composition direction every other domain module follows.
Severity: 2/10, Risk: 1/10
`src/protocol/file-navigator.ts` now imports `RpcResults` type-only from `../protocol.js` to define `FileNavigatorMutationResults` as a `Pick` of six methods from it, while `src/protocol.ts` imports `FileNavigatorRpcCall` from `./protocol/file-navigator.js`, so the domain module and the aggregator that composes it now depend on each other (type-only, so no runtime cycle). Every other domain module derives its named result types from its own domain's schema table without the aggregator: `SuggestHunk` in `src/protocol/editor.ts` and `DefaultMenuEntry` in `src/protocol/plugin.ts` come from `RpcResult<typeof EDITOR_RESULT_SCHEMAS, ...>` and the plugin equivalent, and this same file already defines a local `Results<Method>` alias over `FILE_NAVIGATOR_RESULT_SCHEMAS` that the pick could be taken from directly, keeping the domain module self-contained as `src/protocol.ts`'s header describes the composition. The import is type-only and erased, so no runtime test distinguishes the sources: the compile-time `wrongMoveReply` check in `src/message/file-navigator.test.ts` and the result-schema cases in `src/client/rpc-server.test.ts` pass either way, and no case covers the import direction itself.
Nothing runs differently today while the import stays type-only; the cost is a lasting wrong-direction dependency in the wire-contract composition, where a future runtime import added in either direction becomes a real cycle, and a change to how `RpcResults` is assembled in the aggregator silently redefines this domain's mutation results instead of its own results table.



