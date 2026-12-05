# Select the lowest eligible feature-map record before reconciliation

**Complexity: 2/10** — Two executable task files, four requirements, and three reading scenarios (p=4.00).

## Goal

Make feature-map writes use the same eligible record on repeat runs, even when duplicate facts have different evidence. A current higher ID must never conceal a stale lower ID.

## Requirements

1. “Choose the lowest eligible ID for the exact stable title before comparing content, refs, and evidence” for builder facts and the orchestrator's PR identity fact.
2. “Reuse or update that record alone.” In a pair of eligible duplicates, correct the lower ID when its evidence is stale, or reuse the lower ID when its evidence is current. Leave the higher ID alone in both cases.
3. “Keep the deferred writes on the shared builder rule.” Reconcile post-publication facts under the same ordering as direct builder writes.
4. “Neither path increments the create count.” If no eligible exact-title record exists, the existing rule permits one new record and counts it only after a confirmed write.

## Design decisions

- Filter by ownership, permitted kind or producer, and exact stable title before selecting by numerical ID. Filtered export can return records in search rank order.
- Compare only the selected record with the verified fact. Update its content, references, or evidence as needed while keeping the ID, title, and ownership. The PR identity fact uses GitHub metadata as its evidence.
- Keep deferred reconciliation under the builder's shared rule. Standalone and complex builds both refresh their maps after the relevant implementation is published.

## Preserved behavior

1. An update preserves the existing record ID. Keep `keeps created, sets updated to the later clock, and returns the id` in `src/memory/actions.test.ts` passing so a correction cannot become a replacement record.

## Assumptions

1. `ai/tasks/feature/build-a-feature.md:60` admits the three recognized producers only after the “ownership header rule” passes for the selected plan.
2. `ai/tasks/feature/build-a-complex-feature.md:61` narrows reconciliation of `feature-map identity pull-request opened-pr` to the `build-a-complex-feature` producer.

## Existing functionality

1. `ai/tasks/feature/create-a-feature-map.md:39` already directs the seeder to use its “matching record with the lowest numerical ID” before comparing its fact and refs.
2. `ai/tasks/feature/build-a-complex-feature.md:92` already requires deferred writes to follow the builder's “record rules”.
3. `ai/tasks/feature/build-a-feature.md:74` says “Count only confirmed `record` calls.” Reuse this reporting rule for the duplicate cases.

## Implementation steps

1. In `ai/tasks/feature/build-a-feature.md`, state the selection order in Maintain verified facts and explicitly refer to it from the standalone post-publication write. Keep the existing fallback when no eligible match exists. Verify with `$janissary/scripts/run.mjs check-diff`.
2. In `ai/tasks/feature/build-a-complex-feature.md` Step 2, apply the same selection order to the PR identity write with its narrower producer filter. Verify that Step 5 still uses the shared builder rule for deferred writes. Verify with `$janissary/scripts/run.mjs check-diff`.
3. Update Shared agent memory in `product/specs/agent-guidance.md` to specify how both kinds of writes pick and reconcile an eligible duplicate. Verify with `$janissary/scripts/run.mjs check-diff`.

## Tests

This repair changes Markdown workflows and their spec. Use reading checks under `ai/guidelines/testing-practices.md`.

- **Stale lower ID (requirements 1–4).** Return current ID 12 before stale ID 3 in the export. For a direct builder fact, a deferred fact, and the PR identity fact, verify that only ID 3 is corrected, ID 12 is left alone, and the repair makes no create call.
- **Current lower ID (requirements 1–4).** Return stale ID 12 before current ID 3. Walk the same paths. ID 3 is reused, ID 12 is left alone, and the create count stays at zero.
- **No eligible exact-title match (requirements 1, 4).** Offer an exact-title record for a different plan and an eligible record for a different title. For the PR identity write, also offer an exact-title record from the seeder. Confirm a successful create adds one record and the ineligible records stay intact.

## Out of scope

- Seeder reconciliation, duplicate cleanup, and changes to the MCP memory tool.
- The standalone seeding evidence finding elsewhere in the pull request backlog.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Read Maintain verified facts and the standalone post-publication write alongside the complex builder's Step 2 and Step 5 and the Shared agent memory spec. Walk the three cases in Tests. The repair is incomplete if export order decides the record ID or a higher duplicate can change the decision to update, reuse, or create.
