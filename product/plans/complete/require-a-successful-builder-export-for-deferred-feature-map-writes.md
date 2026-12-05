# Require a successful builder export for deferred feature-map writes

**Complexity: 3/10** — Two workflow files, six requirements, and eleven reading scenarios (p=4.81).

## Goal

Keep a work unit's deferred facts out of shared memory unless its builder successfully loaded the feature map before implementation. An orchestrator with working memory access can continue publishing and reviewing the implementation when the builder's access is unavailable.

## Requirements

1. Give every delegated builder report an explicit initial export result, as requested by “make a successful usable initial export an explicit handoff condition.”
2. Treat a successful empty export as usable, as requested by “a worker export of `[]` followed by successful publication.”
3. Require one affirmative export result before carrying deferred candidates into reconciliation, as requested by “check that condition before reopening the map for the work unit.”
4. Verify each eligible candidate at the successfully published implementation commit and read a fresh parent export before writing, as requested by “uses the published evidence and a fresh parent export.”
5. Keep earlier confirmed writes and their create count after a later failure, as requested by “Preserve confirmed creates.”
6. Leave a usable initial export outcome intact after a later write failure, as requested by “distinguish a later write failure from failure to load the map.”

## Design decisions

- Add `Feature map export: usable`, `Feature map export: unavailable`, or `Feature map export: failed` to the delegated implementation report. Capture that outcome during the initial map load. Use the existing reason line for the specific failed or skipped operation. [Assumption 1](#assumptions).
- Include candidates only after a usable initial read. Have the orchestrator accept candidates only with one recognized, affirmative result and enforce the same gate at the post-push checkpoint. This closes the gap when a report carries candidates with an absent or invalid outcome. [Assumptions 2 and 3](#assumptions).
- Reuse the existing post-push evidence and reconciliation rules when both exports are usable. [Assumption 3](#assumptions).

## Preserved behavior

1. Filtered memory export returns complete matching records. Keep `returns every match with its full content when there are more than 50` in `src/memory/actions.test.ts` passing to guard against replacing full-record export with truncated search results.

## Assumptions

1. `ai/tasks/feature/build-a-feature.md:60` describes the “usable export” and explicitly permits an empty array. Step 2a skips writes when the initial read is unavailable, refused, failed, or malformed.
2. `ai/tasks/feature/build-a-complex-feature.md:86` receives “deferred feature-map candidates” with the builder's create count and reasons, before publication.
3. `ai/tasks/feature/build-a-complex-feature.md:94` calls for “one fresh filtered export for the batch” after the implementation push. The builder uses the parallel standalone checkpoint at `ai/tasks/feature/build-a-feature.md:131`.

## Existing functionality

1. `ai/tasks/feature/build-a-feature.md:74` says “Count only confirmed `record` calls” and uses `Feature map: <concrete reason>` for a write failure. Reuse the count and reason alongside the export outcome.
2. `ai/tasks/feature/build-a-complex-feature.md:90` reads `git rev-parse HEAD` after a successful push. Use that commit to check each deferred fact and its references.

## Implementation steps

1. In `ai/tasks/feature/build-a-feature.md`, define the initial outcome in Step 2a and require it in the delegated implementation report. Gate the candidate handoff on the usable outcome. In `ai/tasks/feature/build-a-complex-feature.md`, validate that same outcome in Step 4 and require it before a Step 5 deferred batch can use a fresh export. Carry the existing reason and count through both routes. A worker that reports unavailable while sending a candidate still proceeds to publication and review without a parent export for that batch. Build and verify with `$janissary/scripts/run.mjs check-diff`.
2. Update “Shared agent memory” in `product/specs/agent-guidance.md` to describe the two export checks and continued work after an unavailable read or failed write. Build and verify with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. Put the export outcome next to `Memory records created: <n>` in the delegated implementation report for both complex-build routes. On an unavailable or failed read, use the existing `Feature map: <concrete reason>` line to explain the cause. A later write failure uses that same reason line and keeps the initial outcome and confirmed count.

## Tests

This repair changes Markdown playbooks and a spec. Verify it through reading checks with no new automated tests.

- **Unavailable or failed worker export** (requirements 1 and 3). Read builder Step 2a and complex Steps 4 and 5 with a missing export action, a refused export, and malformed export data. Give the parent working store access and include a stray candidate in each report. Confirm that publication and review continue, the reason survives the handoff, and the parent performs no deferred export or write for the work unit. In Step 10, confirm that both counts are zero and the reason is reported with the work unit.
- **Missing or invalid outcome** (requirements 1 and 3). Walk a report carrying candidates with missing, unrecognized, or conflicting export status lines. Confirm the orchestrator discards the candidates and reports why.
- **Successful empty export** (requirements 2 and 4). Walk a builder response of `[]` and one candidate through a rejected push and successful retry. Check the final published SHA and refs, then a fresh parent read and verified write. Repeat with a failed parent read and with no successful push. In each of those cases the candidate stays out of memory. Apply the same steps to both complex build routes and confirm standalone Step 7 keeps its own initial and fresh read conditions.
- **Later write failure** (requirements 5 and 6). After a usable first read, confirm one builder create, then fail a builder update while holding eligible deferred candidates. Carry the usable outcome, the reason for the failed update, and the builder count of one. After publication and a fresh parent export, confirm one parent `record` call, update an eligible existing record, and fail a later parent `record` call. Both confirmed creates and the parent's update remain. Confirm Step 10 reports `Builder memory records created: 1` and `Deferred feature-map records created: 1` with the usable initial outcome and the failure reasons for the work unit.

## Out of scope

- PR identity and seeder records, reviewer lookup, and source-plan reference resolution.
- Changes to memory actions, record formats, help, or the PR description.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Read the builder's Step 2a, Maintain verified facts, and Step 7 alongside complex Steps 4, 5, and 10 and the updated shared-memory spec. Walk the four reading checks. Verification fails if the parent reopens the map after an unavailable builder export, accepts a candidate without one affirmative result, or changes the initial export outcome or either confirmed create count after a later write failure.
