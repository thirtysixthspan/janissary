<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* The resetAcp test accepts any tab lookup because its findIndex mock returns the asserted index whatever argument it receives.
Severity: 4/10, Risk: 4/10
This misses *Matchers as tight as the requirement*. In `src/message/core-rpc.test.ts`, the test "resetAcp returns the executeCommand promise with the ask-reset arguments" asserts that `executeCommand` was called with ('ask-reset', 'ask reset', 'shell1', 2) and that the result resolves to 'reset done', but neither resetAcp test asserts what `managers.tab.findIndex` was called with, and that mock is `vi.fn(() => 2)`, so it returns the asserted index for any argument. The code it exercises, `resetAcp` in `src/message/core-rpc.ts`, derives that index from `controller.managers.tab.findIndex(params.tab)`, and no other resetAcp test pins that lookup.
A change that looks up the wrong tab, or drops the lookup and hardcodes an index, would pass this test and reset the ACP session of the wrong tab while the tab the client named is left running.

