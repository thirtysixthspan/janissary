# Pass tab-view inputs by name
**Complexity: 5/10** — About 80 production lines across two files and eight requirements including preservation (p=5.43).

## Goal

Give the tab-view builder a named context so a new per-tab field can be supplied at its source and read by name in the projection.

## Requirements

1. Use the backlog's “tab plus that object” input for the base view, supplying collections, the path formatter, and optional lookups by name.
2. After the migration, route full and single-tab views through the same named inputs and test complete agreement for a tab with nonempty data from its managers. This gives a direct check for the backlog's risk of “a wrong or missing field”.

## Design decisions

- Define `BuildTabViewContext` beside the base projector. Its optional lookups let tests specify the states they need to cover.
- Colocate the two managed builders with the manager view adapters in `src/tab/view-operations.ts`. Give them a second context for manager-supplied sources so the base projector stays free of manager dependencies and within the file-size limit.
- Use a temporary positional test adapter while migrating production calls. Migrate the test calls and remove the adapter in the same change.

## Preserved behavior

1. The harness payload carries its recording path while retaining the rest of the payload. `mirrors the recording onto a harness tab's own payload, where its row reads it` and `leaves an existing harness payload otherwise untouched` in `src/tab/view.test.ts` exercise the two cases.
2. The plugin envelope carries its transcript. The absent transcript key stays absent until the transcript opens. See `omits the transcript key from a plugin tab whose transcript has not opened` in `src/tab/view.test.ts`.
3. `cwdDisplay` uses the workspace shortcut for a remote clone. Ordinary path abbreviation still serves all other consumers. See `reads a remote tab's clone prefix as $workspace/<name> via workspaceOf` in `src/tab/view.test.ts`.
4. The wire view excludes server-only data such as an unsaved editor draft. See `never includes editorDraft in the TabView sent to clients` in `src/tab/view.test.ts`.
5. The plugin snapshot cache stays on the server. See `never reaches the wire` in `src/plugins/snapshot-tab.test.ts`.
6. A tab-level termination record stays on the server while the harness member carries its own termination field. See `keeps the tab-level sessionTerminated off the wire while the harness view carries it` in `src/tab/view.test.ts`.

## Assumptions

1. `src/tab/view.ts:53` adds `agentRun` after base projection. The tab manager still supplies this through the managed builder.
2. `src/tab/view-operations.ts:34` resolves the requested tab label before projecting a single view. A missing tab continues returning `undefined`.

## Existing functionality

1. `src/tab/view.ts:29` has `buildManagedTabView`, the common projection for full and single-tab state.
2. `src/tab/view.ts:207` uses `narrowView` to select the actual wire member.
3. `src/tab/view.test.ts:775` checks editor reveal state in both managed projections.

## Implementation steps

1. Type and destructure the named context in `src/tab/view.ts`, retaining the existing comments about projection inputs and field semantics. Move `buildManagedTabView` and `buildTabViews` into `src/tab/view-operations.ts`, have both receive a named manager source context, and pass named values to the base projection. Keep a temporary positional adapter in `src/tab/view-test-fixture.ts` for the three direct test callers. Run `$janissary/scripts/run.mjs check-diff`.
2. Migrate the direct calls in `src/tab/view.test.ts`, `src/plugins/snapshot-tab.test.ts`, and `src/command-queue/support.test.ts` to named fields and remove the temporary adapter. Keep the existing assertions. Run `$janissary/scripts/run.mjs check-diff`.
3. Add the managed projection regression in `src/tab/view.test.ts` and document the existing full and single-tab consistency guarantee in `product/specs/websocket-rpc.md`. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. This internal change preserves the tab strip and metadata row, pending questions, and tab content.

## Tests

1. In `src/tab/view.test.ts`, give a managed tab distinct nonempty ACP, connection, schedule, queue, pending-question, and formatted working-directory values. Check the single-tab view has the expected fields and equals the entry in the full snapshot. This covers requirement 2.

## Out of scope

- Changes to the wire schema, tab-state ownership, and client rendering.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Compare the context mappings in `src/tab/view-operations.ts` with the destructured fields in `src/tab/view.ts` and the dedicated managed view test. Every value should have one named route into the projection. A positional production call, a differing tab in the two views, or a formerly withheld field appearing on the wire shows a regression.
