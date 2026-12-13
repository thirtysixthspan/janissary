<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Move tab identity calculation into the tab runtime module so core tab operations no longer import the view projection module.

Existing Issue: The sibling reorder added in this commit makes src/tab/operations.ts and src/tab/arrange.ts import tabIdentityOf from src/tab/view.ts, so core tab logic now depends on the projection module that builds tab views and pulls in its command-queue, file-navigator, and background-reply graph for a pure hash of the tab incarnation owned by src/tab/runtime.ts. Severity: 4/10

Existing Risk: 4/10 - As that projection graph grows a back-edge into tab operations, the inversion becomes an import cycle whose initialization failure surfaces far from its cause and can take down the tab subsystem at startup.

Proposal Risk: 1/10 - After the move the only remaining hazard is a missed import site, which the typechecker and the existing view, operations, and arrange tests would catch at once because the identity values are unchanged.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2536 "move tabIdentityOf from the view module to the tab runtime module". Move tabIdentityOf and its private incarnationIdentity helper, with their node:crypto createHash import, from src/tab/view.ts into src/tab/runtime.ts beside tabIncarnation, which already owns incarnation access per ai/guidelines/architecture-principles.md section 2. Update the direct imports: src/tab/view.ts imports tabIdentityOf from runtime for its TabViewBase construction, and src/tab/operations.ts, src/tab/arrange.ts, and the new import in src/tab/operations.test.ts import it from runtime instead of view. Add no re-export or barrel. Behavior must not change: the identity remains the sha256 hex of tabIncarnation(tab), and src/tab/view.test.ts, src/tab/operations.test.ts, and src/tab/arrange.test.ts must keep passing with only import paths changed.


* Cover the sibling form of reorderTabTo through a real tab manager so a dispatch mistake cannot hide behind test doubles at every layer.

Existing Issue: The string-argument branch added to TabManager.reorderTabTo in src/tab/manager.ts, which routes three identity strings to reorderTabToSibling, is never exercised through a real TabManager: src/message/handler.test.ts and src/controller/tab-adapter.test.ts mock the layers around it, src/tab/operations.test.ts calls the operation on a fake port, src/tab/arrange.test.ts reaches it via arrangeTab, and the real-manager numeric calls in src/controller.test.ts and src/tab/hidden-lifecycle.integration.test.ts cover only the two-number form. Severity: 3/10

Existing Risk: 4/10 - A later edit that swaps or drops an argument in that one-line dispatch silently breaks sibling reordering over the wire while every existing test stays green, because each neighboring layer's test doubles the layer containing the mistake.

Proposal Risk: 1/10 - Once pinned, the remaining hazard is only this test's own fixture, whose explicit sibling-order assertions would expose a mistake immediately, and no production code changes.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2536 "add a real TabManager test for the string form of reorderTabTo". In src/tab/arrange.test.ts, whose setup already builds a real TabManager over nested parent and child fixtures, add a test that calls manager.reorderTabTo with the parent, source, and destination identities as three strings (computing them with tabIdentityOf, from src/tab/view.ts or from src/tab/runtime.ts if the identity move above has landed) and asserts the resulting sibling order matches the forward-move expectation of the operations-level tests in src/tab/operations.test.ts. Leave production code unchanged; the numeric form's existing real-manager coverage in src/controller.test.ts and src/tab/hidden-lifecycle.integration.test.ts must keep passing untouched.
