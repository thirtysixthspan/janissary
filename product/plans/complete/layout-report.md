# Share one named layout report across the browser and server
**Complexity: 4/10** — About 32 added lines across 7 production files and 14 test scenarios (p=5.03).

## Goal

Give the four measurements in a layout report one definition and carry them by name from the browser to the cache that supplies `layout show`. This makes the distinction between the two percentages explicit at each resize.

## Requirements

1. Cover “a reconnect case with distinct sizes” in the hook. After a server update to widths 340 and 260, upper share 75 and split 62, reconnect must report those four values once.
2. Add “a wire assertion” for an open socket. A report with those measurements must send one `reportLayout` RPC with exactly those fields and values.

## Design decisions

- Define `LayoutSizes` beside the RPC and derive the optional sizes of `LayoutUpdate` from it. Keep focus fields specific to updates.
- Use one browser conversion from lower reporting height to upper tab share. Pass a full snapshot with the changed measurement to that conversion on each drag. Read the latest snapshot on reconnect.

## Preserved behavior

1. A left drag changes only the left width in the report. The hook test “a completed sidebar-left drag reports the new sizes to the server” guards against swapping sides.
2. A right drag preserves the left width. “a completed sidebar-right drag reports the new sizes to the server” guards against reporting the right width twice.
3. A lower height of 40 produces an upper share of 60. “a completed reporting-height drag converts back to tabAreaPct (100 - heightPct)” catches an inverted share.
4. A split drag preserves both sidebars and the upper share. “reports a manual split divider drag with the other held sizes” catches a misplaced split value.
5. A partial push triggers no outgoing report. “a server-pushed layout event updates state without reporting back (no echo)” catches a feedback loop.
6. A partial push preserves the other sidebar. “a partial layout event leaves the other sidebar width unchanged” in the app test catches a reset.
7. The initial connection and reconnect each report the current sizes. “reports its initial layout on mount and again when the client reconnects” catches missing reports.
8. Invalid measurements are refused. “rejects malformed reportLayout params” catches missing or nonfinite fields.
9. Dispatch passes the complete report to the controller. “routes reportLayout through the controller façade” catches dropped fields.
10. A partial command retains other cached sizes. “merges only the sizes carried by a layout event into the held report” catches a replacement.
11. The most recent client wins. “returns the most recently reported layout, last report wins” catches stale reports.
12. The command prints rounded, reusable sizes. “prints the current sizes in re-runnable order, rounded to whole numbers” catches a wrong percentage or order.

## Assumptions

1. `src/protocol/core-rpc.ts:59` requires all four measurements for `reportLayout`.
2. `src/protocol/events.ts:40` defines `LayoutUpdate` as a partial update with optional focus.
3. `web/src/useLayoutState.ts:40` uses `100 - event.tabAreaPct` for the lower share.

## Existing functionality

1. `web/src/useLayoutState.ts:33` uses `useLatestRef` to keep the connection listener current.
2. `src/message/handler.ts:116` passes `message.params` directly to the controller.
3. `src/controller/events.ts:23` calls `patchClientLayout` for command updates.
4. `src/commands/layout.ts:56` uses `100 - layout.tabAreaPct` to print the lower share.

## Implementation steps

1. Define LayoutSizes in `src/protocol/core-rpc.ts` for the report and export it through `src/protocol.ts`. Use partial sizes in `src/protocol/events.ts` and the full type in `src/controller.ts` and `src/client/layout.ts`. Check with `$janissary/scripts/run.mjs check-diff`.
2. Change JanusClient.reportLayout in `web/src/shared/ws/ws.ts` to accept the named report. In `web/src/useLayoutState.ts` use one conversion for the connection listener and the four resize handlers. Update the existing assertions and use LayoutUpdate in `web/src/useLayoutState.test.tsx`. Check with `$janissary/scripts/run.mjs check-diff`.
3. Add the distinct reconnect and socket cases below. Check with `$janissary/scripts/run.mjs check-diff`.
4. Clarify when the window reports sizes in the layout section of `product/specs/application-commands.md`. Check with `$janissary/scripts/run.mjs check-diff`.

## Tests

- In `web/src/useLayoutState.test.tsx` check the four drag reports, mount, reconnect, no echo and the latest distinct sizes after a pushed update.
- In `web/src/shared/ws/ws.test.ts` inspect the serialized report on the fake socket.
- Run the partial update checks in `web/src/App.test.tsx`, the validators in `src/client-params/core.test.ts`, the routing check in `src/message/handler.test.ts`, the cache cases in `src/client/layout.test.ts` and the output cases in `src/commands/layout.test.ts`.

## Out of scope

Window resizing, drag limits, command syntax and arbitration between windows.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Inspect the distinct report in the socket test and trace it through `layoutLines` for a visible split. The sidebar commands must read left 340 and right 260, followed by `layout split 62` and `layout reporting 25`. A reversed width or a reporting value of 75 indicates a mapping error.
