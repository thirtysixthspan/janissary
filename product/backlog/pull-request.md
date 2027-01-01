<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* The new editor and plugin handler maps import their call-union types through the protocol aggregator instead of the modules that define them, unlike the new core handler map.
Severity: 2/10, Risk: 1/10
`src/message/core-rpc.ts` imports `CoreRpcCall` from `../protocol/core-rpc.js`, where `src/protocol/core-rpc.ts` defines it, but `src/message/editor.ts` imports `EditorRpcCall` from `../protocol.js` although `src/protocol/editor.ts` defines it, and `src/message/plugin.ts` imports `PluginRpcCall` from `../protocol.js` although `src/protocol/plugin.ts` defines it; the master `ai/guidelines/imports-and-barrel-files.md` rule for server code is to import a wire type "from its defining file where possible", and `ai/guidelines/architecture-principles.md` section 7 says the same, so the three maps created in one change use two different import shapes for the same kind of type. These are type-only imports, so no runtime test distinguishes them: `src/message/editor.test.ts` and `src/message/plugin.test.ts` exercise the handlers either way, and no case covers the import source itself.
Nothing breaks at runtime while the aggregator in `src/protocol.ts` re-exports these types; the cost is a small, lasting inconsistency at the exact seam this change introduces, where a reader copying the nearest map learns the aggregator shape for two domains and the defining-file shape for the third, and a future move of a call union has to update the aggregator import anyway.


* The resetAcp test accepts any tab lookup because its findIndex mock returns the asserted index whatever argument it receives.
Severity: 4/10, Risk: 4/10
This misses *Matchers as tight as the requirement*. In `src/message/core-rpc.test.ts`, the test "resetAcp returns the executeCommand promise with the ask-reset arguments" asserts that `executeCommand` was called with ('ask-reset', 'ask reset', 'shell1', 2) and that the result resolves to 'reset done', but neither resetAcp test asserts what `managers.tab.findIndex` was called with, and that mock is `vi.fn(() => 2)`, so it returns the asserted index for any argument. The code it exercises, `resetAcp` in `src/message/core-rpc.ts`, derives that index from `controller.managers.tab.findIndex(params.tab)`, and no other resetAcp test pins that lookup.
A change that looks up the wrong tab, or drops the lookup and hardcodes an index, would pass this test and reset the ACP session of the wrong tab while the tab the client named is left running.

