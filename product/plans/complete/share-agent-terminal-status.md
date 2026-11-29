# Share agent terminal statuses across runs and records
**Complexity: 7/10** — About 125 lines across 28 production files, with 15 scenarios covering status and control preservation (p=6.79).

## Goal

Use one map for agent outcomes and their displayed terminal statuses. A new outcome should require a mapping before the program compiles and should reach the run, persisted record, Connections tab, and monitor together.

## Requirements

1. Implement the backlog's “one exported mapping and one terminal-status set” with a narrow predicate backed by that set.
2. Verify that `setStatus` “cannot overwrite a terminal status” for each of the four outcomes.
3. Keep the Connections shared contract import-free. Its record guard must accept every mapped terminal status by using the canonical predicate.
4. Keep the same terminal statuses in both clients, as requested by “keeping each call site's own text and disabled-button behavior unchanged”.

## Design decisions

- Define the outcome vocabulary in `src/agent/outcome.ts` and make its table exhaustive over the outcome union. Derive the terminal status type and runtime membership from the table.
- Give the connection status-bearing types and guard factory an agent status parameter. Bind the guards at the lazy Connections entries to the same predicate through the server and client APIs. Type aliases in the two Connections features bind to the same type. The shared contract stays import-free, and neither host imports Connections guards at runtime.
- Preserve both existing non-agent interpretations. A retained ACP record may close as `Closed`, and the agent monitor disables termination when the run enters `Cleaning up`.

## Preserved behavior

1. Durable runs keep the first terminal label and their exact answer text. Later completions and late activity do not overwrite the record. See `settles %s once with %j` in `src/agent/record-feed.test.ts`.
2. Persisted ACP records allow `Closed`; agent-specific outcomes remain reserved for agent records. See `accepts Partial only for agent records and preserves every prior outcome` in `src/acp-records/validation.test.ts`.
3. A Connections live row remains `Open`. It rejects a terminal status even when the equivalent agent record would accept it. See `accepts a Partial terminal agent row while rejecting Partial on a live row` in `src/plugins/connections/shared.test.ts`.
4. A retained agent connection clears a pending termination on completion. The record keeps its focus action and the Terminate control disappears. See `clears a pending termination when the record ends Partial, keeping Focus tab and dropping Terminate` in `web/src/plugins/connections/ConnectionTab.test.tsx`.
5. The agent monitor's Terminate control stays visible and disabled from cleanup onward. It never issues an intent from a disabled button. See `renders a Partial shared terminal projection with termination disabled` in `web/src/plugins/agent-monitor/view.test.tsx`.

## Assumptions

1. `src/agent/run.ts:10` lists the four `AgentOutcome` keys. Each spelling is already used by runtime callers.
2. `src/plugins/connections/shared.ts:1` defines `CONNECTIONS_PAYLOAD_SCHEMA_VERSION` as 2. This refactor uses the same payload shape and values.
3. `src/acp-records/types.ts:17` has a separate `Closed` record outcome for ACP and preserves it for agent records.

## Existing functionality

1. `src/agent/run.ts:179` uses `finish` to fix and publish a run's first outcome.
2. `src/agent/record-feed.ts:39` uses `AgentRecordFeed.finish` to close the durable record.
3. `src/plugins/connections/shared.ts:138` validates each live or recorded connection row.
4. `web/src/plugins/connections/ConnectionTab.tsx:27` advances pending controls through `recordUpdated`.

## Implementation steps

1. Add `src/agent/outcome.ts`. Route the run and record feed through its mapping, update imports of the moved type, and let the agent run and ACP record types use its derived terminal status union. Use the predicate in record validation and publish the pure predicate and type from the allowed server API and protocol surfaces. Run `$janissary/scripts/run.mjs check-diff`.
2. Bind the import-free Connections guard factory in thin local payload modules via the corresponding published APIs. Migrate existing server and client consumers of the Connections status-bearing types and guards to the concrete local aliases. Preserve the client registry's lazy loading test and guard identity assertion. Make the two client termination checks use the predicate. Run `$janissary/scripts/run.mjs check-diff`.
3. Add lifecycle, payload, and monitor coverage for all mappings. Update the Connections spec and record the additive export in the tab-plugins spec's API v3 section. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The Connections and agent-monitor tabs show the same terminal labels for the same run. The existing button placement, action conditions, and disabled states are preserved.

## Tests

1. In `src/agent/run.test.ts`, finish independent runs with each of the four outcomes and check the exact terminal status. Try changing each terminal status to Running and confirm the final status and response remain unchanged. Confirm an update carrying the same terminal status still accepts a response. Covers requirements 1 and 2.
2. In `src/plugins/connections/shared.test.ts`, verify the bound guard accepts the four terminal labels on records and rejects an unknown label. Keep the fixtures for live-row status, legacy records, and invalid payloads. Covers requirement 3.
3. In `web/src/plugins/agent-monitor/view.test.tsx`, exercise all four terminal labels and verify each disables Terminate. Keep the existing browser tests for running, cleaning up, and Connections controls. Covers requirement 4.

## Out of scope

- Changing stored JSON, wire versions, lifecycle ordering, or wording of statuses and answers.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Run `npm run build:web` and verify the Connections payload guard stays in the lazy entry. Compare the status map in `src/agent/outcome.ts` with `src/agent/run.ts`, `src/agent/record-feed.ts`, and the two client termination controls. Each classifies the same four terminal labels through the owner. A copied terminal list, a changed record label, or a new import in the Connections shared contract shows a regression.
