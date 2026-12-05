# Report confirmed deferred feature-map creates

**Complexity: 2/10** — One workflow file, five requirements, and four reading scenarios (p=4.21).

## Goal

Show how many feature-map records the builder and the complex orchestrator each created for a work unit, including when the orchestrator publishes part of a deferred batch before a write fails.

## Requirements

1. Keep the builder's confirmed work-unit count from its implementation report, as requested by “distinguish the builder’s confirmed count from the parent’s deferred create count.”
2. Give each work unit its own deferred create count, as requested by “report it with the relevant work unit’s memory outcome.” A batch with no confirmed creates reports zero.
3. Increment the deferred count only on a successful parent `record` response, as requested by “increment the latter only after each successful record response.” Reuses, updates, and failed writes add zero.
4. Keep both counts after a later failure, as requested by “Preserve both counts on later failure.”
5. Report both counts with the work unit's initial export outcome and reasons for skipped or failed memory operations, as requested by “report it with the relevant work unit’s memory outcome.”

## Design decisions

- Keep the builder's reported count and start the deferred count at zero for each work unit. Counting only the orchestrator's confirmed Step 5 creates keeps the builder's count from being counted twice.
- Use the existing final report for both counts and the existing reason lines. Report the numbers under the completed work unit's path so partial results stay with the work unit that produced them.

## Preserved behavior

1. An unavailable initial builder export skips parent reconciliation even when the parent can access the map and the report includes a candidate. Keep the existing **Unavailable or failed worker export** reading check in `product/plans/complete/require-a-successful-builder-export-for-deferred-feature-map-writes.md` passing.

## Assumptions

1. `ai/tasks/feature/build-a-complex-feature.md:92` requires `Memory records created: <n>` from the builder, including zero.
2. `ai/tasks/feature/build-a-complex-feature.md:104` gates deferred writes on `Feature map export: usable` from the same work unit.
3. `src/memory/actions.ts:15` returns a successful create response with a record ID.

## Existing functionality

1. `ai/tasks/feature/build-a-complex-feature.md:106` already says “Keep earlier confirmed writes when a write fails.” Keep that reconciliation path and capture its confirmed creates.
2. `ai/tasks/feature/build-a-complex-feature.md:186` already reports a `Feature map: <concrete reason>` line for skipped or failed operations. Use those reason lines with the work-unit counts.

## Implementation steps

1. In complex build Steps 4 and 5, retain the builder's count and give each work unit a separate deferred count. Increment the deferred count only after a successful parent `record` response. Preserve both counts when a later write fails. In Step 10, report the two counts and any reasons with the work unit's path. Build and verify with `$janissary/scripts/run.mjs check-diff`.
2. Expand the **Later write failure** reading check in `product/plans/complete/require-a-successful-builder-export-for-deferred-feature-map-writes.md` to verify the parent count alongside the existing builder check. Build and verify with `$janissary/scripts/run.mjs check-diff`.
3. Document per-work-unit counting and failure reporting in “Shared agent memory” in `product/specs/agent-guidance.md`. Build and verify with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. In the complex build's final text report, put `Builder memory records created: <n>` and `Deferred feature-map records created: <n>` under each completed work unit's plan path. Show zero when there were no confirmed creates. Place the recognized `Feature map export: <usable|unavailable|failed>` and any existing `Feature map: <concrete reason>` lines for that work unit with its counts.

## Tests

This repair changes Markdown workflow instructions and a spec. Verify it by reading the affected instructions and following their references.

- **Partial deferred batch** (1–5). Follow a usable builder export with one builder create. After publication and a fresh parent export, trace one confirmed create, one update, and a failed create. Confirm the final report shows one for each count and the write failure reason.
- **Unavailable initial export** (2, 5 and preserved behavior). Give the parent working map access and a stray candidate from a builder whose initial export was unavailable. Confirm no deferred export or write occurs, both counts show zero, and the reason accompanies them.
- **Independent work-unit counts** (1–3, 5). After a decomposed work unit confirms a parent create, trace a second work unit whose fresh parent export fails. Confirm that the second deferred count is zero and its reason stays with that unit. Check that the sole work unit on the single-plan route uses the same report fields.

## Out of scope

- Seeder and pull request identity writes, standalone builder reporting, and changes to memory actions or evidence rules.
- Pull request description and help changes.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Read complex build Steps 4, 5, and 10 with the builder's create-count rules, the updated shared-memory spec, and the revised **Later write failure** check. Follow the three reading checks above. A count that includes an update, credits the builder's create to the parent, loses confirmed creates after failure, or carries over to a second work unit fails verification.
