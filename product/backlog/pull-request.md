<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Cover the sibling form of reorderTabTo through a real tab manager so a dispatch mistake cannot hide behind test doubles at every layer.

Existing Issue: The string-argument branch added to TabManager.reorderTabTo in src/tab/manager.ts, which routes three identity strings to reorderTabToSibling, is never exercised through a real TabManager: src/message/handler.test.ts and src/controller/tab-adapter.test.ts mock the layers around it, src/tab/operations.test.ts calls the operation on a fake port, src/tab/arrange.test.ts reaches it via arrangeTab, and the real-manager numeric calls in src/controller.test.ts and src/tab/hidden-lifecycle.integration.test.ts cover only the two-number form. Severity: 3/10

Existing Risk: 4/10 - A later edit that swaps or drops an argument in that one-line dispatch silently breaks sibling reordering over the wire while every existing test stays green, because each neighboring layer's test doubles the layer containing the mistake.

Proposal Risk: 1/10 - Once pinned, the remaining hazard is only this test's own fixture, whose explicit sibling-order assertions would expose a mistake immediately, and no production code changes.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2536 "add a real TabManager test for the string form of reorderTabTo". In src/tab/arrange.test.ts, whose setup already builds a real TabManager over nested parent and child fixtures, add a test that calls manager.reorderTabTo with the parent, source, and destination identities as three strings (computing them with tabIdentityOf, from src/tab/view.ts or from src/tab/runtime.ts if the identity move above has landed) and asserts the resulting sibling order matches the forward-move expectation of the operations-level tests in src/tab/operations.test.ts. Leave production code unchanged; the numeric form's existing real-manager coverage in src/controller.test.ts and src/tab/hidden-lifecycle.integration.test.ts must keep passing untouched.
