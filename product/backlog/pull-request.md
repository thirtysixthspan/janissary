<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Remove the duplicated result-envelope helpers the dispatch split left in both halves of the harness tool.

Existing Issue: src/harness/delegation/run-action.ts re-declares refusalResult and projection verbatim from src/harness/delegation/tool.ts, so the two halves of one tool now build their replies with separate copies of the same envelope. Severity: 2/10

Existing Risk: 3/10 - A change to one copy, such as adding structured content to refusals or changing how the text is serialized, silently makes launch and run-addressed replies disagree, and no test compares the two envelopes.

Proposal Risk: 1/10 - The envelope becomes one implementation, but the two files still own different projections, so their payload shapes can drift even when the envelope does not.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "share the harness tool result helpers". Move refusalResult and projection out of src/harness/delegation/tool.ts and src/harness/delegation/run-action.ts into one small module in the same directory, such as src/harness/delegation/tool-result.ts, and import them from both; tool.ts must not gain a new dependency on run-action.ts beyond the dispatch it already uses. Change no behavior: the launch receipt, status, result, acknowledgement, and completion projections must stay identical, and the harness cases in src/mcp/handler.test.ts must keep passing untouched.
