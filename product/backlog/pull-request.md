<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Close the ownership change's test gap: pin the child-incarnation handoff and the refusal branches, not only the happy identities.

Existing Issue: The new authorization checks are tested only with identities attached by hand — the handler cases call attachRunChild directly, while the production handoff that records the child tab's runtime incarnation at the started edge and retires it on close, and the refusals after settlement, retirement, or label reuse, have no test. Severity: 5/10

Existing Risk: 5/10 - A regression that records a different tab's incarnation, drops the retirement, or removes a refusal would pass every existing test, so the boundary could silently widen or a child could lose its own run with no failing signal.

Proposal Risk: 2/10 - The handoff and the refusal matrix become pinned, but they are still tests a later change can delete, and the lazy incarnation minting stays duplicated until the helper is shared.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "pin the child-incarnation handoff and the ownership refusal branches". In src/tab/runtime.ts, add one tabIncarnation(tab) helper that performs the lazy `incarnation ??= randomUUID()` assignment, and use it from incarnationOf in src/mcp/manager.ts and childIncarnation in src/harness/delegation/local-launch.ts so ingress and launch cannot mint different values. In the delegated-launch suite in src/harness/manager.test.ts, assert after the child starts that service.get('run-1')?.childIncarnation equals tabRuntime(childTab).incarnation, then close the child tab and assert the field is gone. In src/mcp/handler.test.ts, add cases that the caller gets run_not_found for progress, that the child gets invalid_state from progress and complete once the run is terminal, and that a tab reusing the child's label with a fresh incarnation cannot complete the run. The existing harness cases must keep passing untouched.

* Remove the duplicated result-envelope helpers the dispatch split left in both halves of the harness tool.

Existing Issue: src/harness/delegation/run-action.ts re-declares refusalResult and projection verbatim from src/harness/delegation/tool.ts, so the two halves of one tool now build their replies with separate copies of the same envelope. Severity: 2/10

Existing Risk: 3/10 - A change to one copy, such as adding structured content to refusals or changing how the text is serialized, silently makes launch and run-addressed replies disagree, and no test compares the two envelopes.

Proposal Risk: 1/10 - The envelope becomes one implementation, but the two files still own different projections, so their payload shapes can drift even when the envelope does not.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "share the harness tool result helpers". Move refusalResult and projection out of src/harness/delegation/tool.ts and src/harness/delegation/run-action.ts into one small module in the same directory, such as src/harness/delegation/tool-result.ts, and import them from both; tool.ts must not gain a new dependency on run-action.ts beyond the dispatch it already uses. Change no behavior: the launch receipt, status, result, acknowledgement, and completion projections must stay identical, and the harness cases in src/mcp/handler.test.ts must keep passing untouched.
