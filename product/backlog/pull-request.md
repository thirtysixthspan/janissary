<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Remove or derive the dead RemoteChildIdentity type so it cannot drift from the child-created frame it describes.

Existing Issue: src/remote/frame/decode-child.ts exports RemoteChildIdentity with a processId field while ChildCreatedFrame carries the same identity as id, and no module in the tree imports it. Severity: 2/10

Existing Risk: 3/10 - The next consumer that reaches for the identity type gets a shape that does not match the wire frame, so a projection can compile while reading a field the frame never carries.

Proposal Risk: 1/10 - Deriving the alias from the frame leaves no second shape to drift; the only residual risk is a consumer that wanted a distinct pre-validation identity, which nothing wants today.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "derive the child identity type from the child-created frame". In src/remote/frame/decode-child.ts, declare ChildCreatedFrame first, then replace the hand-written RemoteChildIdentity (processId, runId, title, harness, caller) with export type RemoteChildIdentity = Omit<ChildCreatedFrame, 'type'> if the projection still wants a named identity, or delete it outright when no consumer needs the alias. No importers exist, so no other file changes. Verification: git grep -n RemoteChildIdentity shows only the derived declaration, and the child projection codec cases in src/remote/protocol.test.ts and src/remote/serve-mcp.test.ts keep passing unchanged.


* Cover the child-created decoder's untested harness and runId validation branches with negative cases.

Existing Issue: decodeChildCreated in src/remote/frame/decode-child.ts refuses a record whose harness or runId is missing or empty, but the negative cases in src/remote/protocol.test.ts cover only a missing id, an empty title, and a missing caller, so either check can be deleted with the suite still green. Severity: 2/10

Existing Risk: 2/10 - A later edit drops one validation line and a malformed child-created frame reaches the near-side projection, which then trusts fields the wire never guaranteed.

Proposal Risk: 1/10 - Two table rows pin behavior the decoder already has; the only risk is a row asserting an empty-string rule the contract does not actually intend, which is exactly the question the row makes visible.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "add negative codec cases for the child-created decoder's harness and runId checks". In the child projection codec describe block of src/remote/protocol.test.ts, add rows to the existing refusal table for a child-created record with an empty harness and one with an empty runId, alongside the present missing-id, empty-title, and missing-caller rows. Keep the assertions on the shared Malformed remote frame error text, exactly as the neighboring rows do. Verification: the two new rows fail if either nonEmptyString check is removed from decodeChildCreated, and every existing codec case keeps passing.
