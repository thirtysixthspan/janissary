<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Pin the settled-capture requirement of the delivery landing check so removing it cannot silently reintroduce merged prompts.

Existing Issue: The landing predicate now clears an in-flight write only for a settled capture, but every test that reaches a successful landing supplies a settled one, so the new clause has no case that fails when it is removed. Severity: 3/10

Existing Risk: 4/10 - A later refactor that drops or weakens the settled clause stays green, and two delegated prompts can merge into one garbled instruction with two submits while the caller holds acknowledgements for both.

Proposal Risk: 1/10 - The negative case pins the clause against a synthetic capture, while a real screen that never settles is still covered only by the positive path.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "pin the settled-capture requirement of the delivery landing check". In src/harness/delegation/delivery.test.ts, extend the delivery loop suite with a case built on the existing drain helper: write the first prompt, advance the injected clock past the submit delay, set an empty capture timestamped after the submit that is not marked settled, tick once, and assert that record.delivery.inFlight is still true, that record.delivery.prompts still holds the second prompt, and that the input spy was not called with it; then mark the same capture settled and assert the second prompt is written. Keep the existing pre-submit and post-submit cases unchanged, and confirm the new case fails when the capture.settled clause is removed from writeLanded in src/harness/delegation/delivery.ts.
