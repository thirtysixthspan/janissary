# Describe separate feature-map create counts in the PR reading check
**Complexity: 1/10** — 0 production files and 0 production scenarios for the description repair (p=1.578).

## Goal

Make the partial-failure reading check in PR #2315 verify that the complex build reports both confirmed create counts and the reason a later deferred write failed.

## Requirements

1. Extend the existing Do line with “a successful builder create, a successful deferred create, and a later failed deferred write for the same work unit.”
2. In the Expect line, show `Builder memory records created: 1` for that work unit.
3. In the Expect line, show `Deferred feature-map records created: 1` for that work unit.
4. Include “the failure reason” alongside those counts.
5. “Cite Steps 4, 5, and 10” of the complex build workflow and verify those citations against the published head.
6. “Keep the standalone report example and unrelated description text intact.” Verify the title and the rest of the body against the live version read before the edit.

## Design decisions

- Extend the Do and Expect lines under “Defer facts until the evidence is published” and keep the existing failed-push, retry, and candidate checks in those lines. Cite the builder's count handoff, the deferred write, and the final report at the points they support. [Assumptions 1–3](#assumptions).
- Use a timeout for the hypothetical second deferred write so the reader has a concrete reason to find in the report.

## Preserved behavior

None found

## Assumptions

1. `ai/tasks/feature/build-a-complex-feature.md:94` says “Retain the builder's count” and starts the deferred count at zero.
2. `ai/tasks/feature/build-a-complex-feature.md:110` says “Keep both counts and any earlier confirmed writes when a write fails.”
3. `ai/tasks/feature/build-a-complex-feature.md:190` puts the two counts and `Feature map: <concrete reason>` in the same work unit's final report.
4. `product/specs/agent-guidance.md:31` says “A later failure preserves both confirmed counts” and already describes the behavior the example checks.

## Existing functionality

1. `ai/tasks/feature/build-a-feature.md:81` reports `Memory records created: <n>` beside the initial export outcome when the orchestrator handles publication.
2. `ai/tasks/feature/work-pull-request-issue.md:148` says “Read the current body” and applies description changes after publishing the repair commit.

## Implementation steps

1. Trace the existing deferred-write reading check through the builder and orchestrator. Use `$janissary/scripts/run.mjs check-diff` to verify the completed plan and backlog removal before publication.
2. After pushing, read the live description and edit only the Do and Expect lines for “Defer facts until the evidence is published.” Reread the live description and check its citations at the published head. Use `$janissary/scripts/run.mjs check-diff` for the checkout verification.

## UI design

1. Keep the existing GitHub PR description's Markdown layout and path-and-line citation style. Add the counts and reason to the Expect line of edge case 5.

## Tests

This description repair adds no automated tests. Trace the builder's one confirmed create, the orchestrator's one confirmed deferred create, and its later timeout for the same work unit against Steps 4, 5, and 10. Compare the published body with the prior body to verify that only the two target lines changed.

## Out of scope

- Application and workflow behavior, functional specs, help, and the PR title.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Read the published description and follow its revised citations in `ai/tasks/feature/build-a-complex-feature.md` at the published head. The reading check is incomplete if the final example omits either count, credits the builder's create to the orchestrator, or omits the timeout reason. Confirm that the standalone report example and other body text are intact, the PR is open at the pushed head, and the backlog matches the master skeleton.
