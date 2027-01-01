# Import editor and plugin call unions from their defining modules

**Complexity: 2/10** — 2 added import lines, 2 files edited, 2 requirements (p=3.47)

### Goal

Make the new editor and plugin handler maps import their call-union types from the modules that define them, matching the core handler map, so all three maps created in one change use the defining-file import shape that the server import rule prescribes for wire types.

### Requirements

1. `src/message/editor.ts` imports `EditorRpcCall` from `../protocol/editor.js`, where `src/protocol/editor.ts` defines it, instead of from the `../protocol.js` aggregator.
2. `src/message/plugin.ts` imports `PluginRpcCall` from `../protocol/plugin.js`, where `src/protocol/plugin.ts` defines it, instead of from the `../protocol.js` aggregator.

### Design decisions

- Split each affected import line so the call-union type comes from its defining module while `RpcResults` stays imported from `../protocol.js`, because `RpcResults` is defined in the aggregator and has no defining domain module.
- Change nothing else: handler bodies, the `satisfies RpcHandlers<...>` clauses, and the aggregator's re-exports stay as they are, because the entry is only about the import source of the two call-union types.

### Preserved behavior

1. Editor handler routing and refusal behavior must continue unchanged; a wrong import edit that broke the `satisfies` check would lose the compile-time link between `editorHandlers` and the editor schemas. The existing test "routes editorSync to the controller" in `src/message/editor.test.ts` pins the routing and must keep passing.
2. Plugin handler routing and refusal behavior must continue unchanged; a wrong import edit that broke the `satisfies` check would lose the compile-time link between `pluginHandlers` and the plugin schemas. The existing test "hands a plugin intent its tab, intent, and payload untouched" in `src/message/plugin.test.ts` pins the routing and must keep passing.

### Assumptions

1. `src/protocol/editor.ts:10` defines the type as `export type EditorRpcCall = RpcCalls<typeof EDITOR_SCHEMAS>;`.
2. `src/protocol/plugin.ts:33` defines the type as `export type PluginRpcCall = RpcCalls<typeof PLUGIN_SCHEMAS>;`.
3. `src/protocol.ts:178` defines `export type RpcResults = {`, so it remains an aggregator import in both files.

### Existing functionality

1. `src/message/core-rpc.ts:3` already imports its call union from the defining module — `import type { CoreRpcCall } from '../protocol/core-rpc.js';` — while keeping `RpcResults` from `../protocol.js` on line 2; the editor and plugin maps copy this shape.

### Implementation steps

1. In `src/message/editor.ts`, move `EditorRpcCall` to a type-only import from `../protocol/editor.js`, leaving `RpcResults` imported from `../protocol.js`. Build with `$janissary/scripts/run.mjs check-diff`.
2. In `src/message/plugin.ts`, move `PluginRpcCall` to a type-only import from `../protocol/plugin.js`, leaving `RpcResults` imported from `../protocol.js`. Build with `$janissary/scripts/run.mjs check-diff`.

### Tests

No new tests: the change is type-only import sources with no runtime effect, so no runtime test can distinguish the old and new shapes. The existing suites pin the handlers' behavior and the `satisfies` clauses pin the types at compile time:

1. `src/message/editor.test.ts` — editor handler routing, including "routes editorSync to the controller", continues to pass.
2. `src/message/plugin.test.ts` — plugin handler routing, including "hands a plugin intent its tab, intent, and payload untouched", continues to pass.

### Out of scope

- Removing or narrowing the aggregator's re-exports in `src/protocol.ts`; clients and other server code still import through it where the rules allow.
- Any other import-shape cleanup elsewhere in the tree.
- Spec and help changes: no user-visible behavior changes, so no functional spec or help page describes anything different after this fix.

### Verification

Run `$janissary/scripts/run.mjs check-diff` (the `check:diff` gate) after each step; the typecheck confirms the split imports still satisfy `RpcHandlers<EditorRpcCall, RpcResults>` and `RpcHandlers<PluginRpcCall, RpcResults>`, and the editor and plugin handler tests confirm routing is unchanged. No manual interaction applies, because nothing user-visible changes.
