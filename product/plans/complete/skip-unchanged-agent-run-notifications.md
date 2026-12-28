# Skip WebSocket state notifications when an agent run update changes no tab

**Complexity: 3/10** — 10 added lines in one production file, 8 requirements and 8 scenarios (p=4.75).

## Goal

Keep the current snapshot when an agent run update changes no tab. This lets the sidebar reuse its entries instead of recalculating them for every ignored update.

## Requirements

1. The entry's “existing label” check must prevent a notification when the named tab is missing, even if another tab monitors the run.
2. The “plugin” check must prevent a notification when the named tab belongs to another plugin.
3. The “payload” check must prevent a notification when the monitor payload is invalid.
4. The “run ID” check must prevent a notification when the monitor belongs to another run.
5. The “stale” case must leave the listener count unchanged for a lower revision of the same run.
6. The “duplicate” case must leave the listener count unchanged for an equal revision of the same run.
7. “Accepted updates still copy the tab array” requires a new array for each accepted revision.
8. “Replace only that entry” requires every untouched tab to retain its object identity.

## Design decisions

- Find the eligible index in `mergeAgentRunRevision` before copying any tabs. Use the existing monitor ID, shared payload guard, run ID and revision checks.
- Return `undefined` when the search fails so `JanusClient.publishMerged` keeps the last snapshot and skips listener calls.
- Copy the array and replace the matching tab at its original index when an update applies.

## Preserved behavior

1. A matching monitor accepts its first projection and keeps it through stale or mismatched updates. “applies only newer run updates bound to the matching monitor tab” catches a lost projection or a rollback.
2. A malformed monitor payload cannot acquire a run projection. “ignores run updates when the monitor payload fails the shared guard” catches an invalid attachment.
3. Partial updates still reach the state merge. “publishes an agent-run update as a partial state update” catches a dropped event.
4. A late subscriber receives the latest snapshot immediately. “hands a listener that subscribes after a snapshot arrived the latest snapshot at once” catches a lost retained state.
5. A transcript update keeps unrelated tab references. “replaces only the named tab and keeps the rest of the snapshot” catches an unnecessary replacement.
6. A transcript update for an absent tab returns no snapshot. “returns undefined when the snapshot has no such tab” catches a spurious update.

## Assumptions

1. The server identifies one target by label in `src/protocol/events.ts:70` with `tab: string`.
2. The projection is optional in `src/protocol/tab.ts:191` with `agentRun?: AgentRunView`. A monitor can receive its first revision after the snapshot.
3. The sidebar memo in `web/src/useSidebarSelection.ts:21` depends on `[side, tabs]`.

## Existing functionality

1. Reuse `isAgentMonitorPayload` in `src/plugins/agent-monitor/shared.ts:6` to validate the binding.
2. Reuse the `StateEvent | undefined` result in `web/src/shared/ws/tab-view-merge.ts:11`.
3. Rely on `if (!merged) return` in `web/src/shared/ws/ws.ts:106` to suppress notifications.

## Implementation steps

1. In `web/src/shared/ws/agent-run-merge.ts`, have `mergeAgentRunRevision` locate the matching monitor before allocating a replacement array. A duplicate revision yields no snapshot. A newer revision replaces only the named tab. Run `$janissary/scripts/run.mjs check-diff`.
2. Extend the two run cases in `web/src/shared/ws/ws.test.ts` to count calls through `JanusClient.onState` and compare tab references. Run `$janissary/scripts/run.mjs check-diff`.
3. Describe the notification rule under State snapshots in `product/specs/websocket-rpc.md`. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- In `web/src/shared/ws/ws.test.ts`, send an initial snapshot, a first run projection and a newer revision. Check that both listeners receive each accepted update once, the monitor gets the new projection and the other tab keeps its reference.
- In the same case, check the count after a stale revision, a duplicate, a different run ID, a missing label and a non-monitor target. Check that a late subscriber gets the last accepted snapshot.
- In the invalid-payload case, verify that the listener receives only the initial snapshot and the tab has no run projection.
- Run `web/src/shared/ws/tab-view-merge.test.ts` and `web/src/shared/ws/server-event-dispatch.test.ts` for the existing missing-tab, identity and dispatch checks.

## Out of scope

Server broadcasts, plugin contracts, RPC requests and sidebar rendering.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and `npm run test:client -- web/src/shared/ws web/src/plugins/agent-monitor web/src/useSidebarSelection.test.ts`. Then send a snapshot and revisions 3, 2, 3 and 4 through a local `JanusClient` with a fake socket. Each listener should receive the snapshot and revisions 3 and 4. An extra callback, a missing revision or a replaced unrelated tab signals a regression.
