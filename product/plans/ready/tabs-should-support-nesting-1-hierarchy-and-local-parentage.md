# Establish tab hierarchy and local delegated parentage

**Complexity: 6/10** — ~130 added lines, 6 existing files edited, 5 requirements, 21 scenarios (p=5.93)

## Goal

Give every tab an optional stable parent reference and publish display-only tab and parent identities, and resolve local MCP-delegated parentage from the verified caller incarnation, so delegation, remote projection, close, placement, and the client strips in later subplans can all read one hierarchy. Source plan: `./product/plans/complete/tabs-should-support-nesting.md`. This subplan depends on no earlier subplan. The main strip still shows every tab in this subplan; showing only roots is `tabs-should-support-nesting-5-root-only-strip.md`.

## Requirements

1. “Local … MCP launches.” A local harness launched through the MCP `harness` tool nests under its immediate launching harness when that harness has an identifiable live tab. Parentage is resolved from the caller incarnation the local launch already carries, not from a reusable label alone.
2. “A delegated child can launch its own nested child.” The local arm of this requirement: a nested harness that is itself live can be the verified caller of a further delegated child, giving a grandchild whose parent is the child, not the root.
3. “Keep a visible parent’s children in creation order until they are reordered.” A new child appends to its parent’s sibling list, and direct children read in tab-array order — creation order, because `insertTabInGroup` appends each new tab at its group’s end. Later subplans preserve this order on close and branch moves and change it only through sibling reorder.
4. The projection arm of “Existing display names.” Each tab’s view carries stable display-only identities for itself (`tabIdentity`) and, when it has a parent reference, for its parent (`parentIdentity`), derived on the server from incarnations with no new identity store. Absent `parentIdentity` means an independent root. A display alias never changes a tab’s routing label.
5. No parent is created for an ordinary typed harness launch, for a launch whose caller is gone, closing, or a stale incarnation, for a launch carrying no caller incarnation, for a replacement tab that merely reuses the caller’s label, or for a self-parent or cycle. Such a launch still opens as an independent root, exactly as today.

## Design decisions

- Keep one optional stable parent reference on each tab record, `parentIncarnation`, holding the parent tab’s incarnation. The existing ordered tab array determines sibling order. Relationship queries scan that array for an individual strip, close, or placement; build a temporary lookup only if profiling later shows repeated ancestry walks are costly. This is the source plan’s normalized-state decision, and its queries live in a new focused `src/tab/hierarchy.ts` module.
- Resolve a candidate parent only while it names a live tab matched by incarnation, never by label, that tab is not closing (`runtime.closing`, set when `closeTabResources` begins its release walk), is not the child itself, and creates no ancestry cycle. A reference whose incarnation no longer resolves is treated as no parent, never as a label match.
- Parentage is set only on the delegated background launch path that already carries the caller incarnation. Ordinary launches never gain a parent from their creator tab.
- Display identities in the wire projection are the SHA-256 hex digests, via Node’s `createHash`, of a tab’s incarnation (`tabIdentity` on `TabViewBase`) and of its stored parent reference (`parentIdentity`). The own identity derives through `tabIncarnation`, the minting getter read paths already use, so every published tab view carries one, stable for the tab’s life; `parentIdentity` is omitted when the tab has no parent reference. The identities are never accepted back from a client as authority for parentage. The authentication binding stays on the server.
- Publish order, placement, and membership together through the existing state path, so the first tab update for a delegated child already includes its parent identity.

## Preserved behavior

1. A delegated launch stays in the background. Adding a nested child must never change the displayed harness or take keyboard focus. Keep `src/harness/tab-spawn.test.ts` → “reports the tab and PTY without focusing it, keeping every delegated flag on” passing.
2. Named actions can target each individual harness. Nesting or display aliases must never redirect a literal label to another harness body. Keep `src/tab/lookup.test.ts` → “finds a tab by its exact label” passing.

## Assumptions

1. `src/tab/runtime.ts:15` defines `tabIncarnation`, the identity of a live tab instance.
2. `src/harness/delegation/local-launch.ts:59` defines `LocalLaunch`, the local delegated harness launch path.
3. `src/harness/delegation/local-launch.ts:92` passes `record.caller.incarnation` in the invocation, which identifies the exact admitted caller even if a label is reused.
4. `src/harness/manager.ts:216` defines `HarnessManager.openDelegated`, the entry point that keeps the caller active for a delegated launch.
5. `src/harness/manager.ts:156` resolves the creator tab by `invocation.caller.label`, so the raw label alone does not prove the caller incarnation is still that tab.
6. `src/harness/spawn-options.ts:10` defines `SpawnTabOptions`, the decisions object carried from launch to tab creation.
7. `src/tab/view.ts:82` defines `buildTabView`, the existing server projection used by state and individual view updates.
8. `src/protocol/tab.ts:137` defines `TabViewBase`, the shared wire base every tab view extends.

## Existing functionality

1. `src/tab/runtime.ts:15` — `tabIncarnation` mints and returns the never-reused incarnation a parent reference and the display identities derive from.
2. `src/tab/types.ts:349` — the `Tab` record is the server-owned home for the new optional parent reference, beside its runtime incarnation.
3. `src/tab/utils.ts:31` — `insertTabInGroup` appends a new tab at the end of its group, which is how a new child appends to its sibling list in array order.
4. `src/harness/manager.ts:216` — `openDelegated` is the delegated entry point whose background launch already suppresses activation and focus.
5. `src/harness/delegation/local-launch.ts:92` — the invocation already carries `record.caller.incarnation` to that entry point.
6. `src/harness/tab-spawn.ts:71` — `HarnessTabSpawn.spawnTab` creates the tab from `SpawnTabOptions` and inserts it before the first broadcast; follow its existing block of per-tab field assignments before the insert when setting `parentIncarnation`.
7. `src/tab/view.ts:82` — `buildTabView` is the single projection to extend, so state broadcasts and individual tab updates carry the same identities.
8. `src/protocol/tab.ts:137` — `TabViewBase` is the one wire definition the client reads the identities through.
9. `src/tab/types.ts:291` — `closing` on `TabRuntime`, set true at `src/tab/cleanup.ts:25` when `closeTabResources` begins the release walk; hierarchy validation reads it to refuse a closing candidate parent.
10. `src/harness/delegation/local-delivery.ts:37` — the `tabIncarnation(tab) !== caller.incarnation` guard is the existing incarnation-not-label caller check that local parentage resolution mirrors.

## Implementation steps

1. Add the hierarchy queries in the new `src/tab/hierarchy.ts`: `parentTabOf` (the live tab a tab’s `parentIncarnation` resolves to), `directChildrenOf` (direct children in tab-array order), `ancestorsOf` (nearest-first), `rootTabOf`, and `validateParentCandidate`, which rejects the child itself, a candidate with `runtime.closing` set, a candidate whose ancestors include the child, and a reference no live tab’s incarnation matches. Add the optional `parentIncarnation` field to the `Tab` record in `src/tab/types.ts`. Keep the queries as scans over the ordered array. Verify with `$janissary/scripts/run.mjs check-diff`.
2. Resolve local parentage inside `HarnessManager.open()`, the shared launch path `openDelegated` delegates to: only a background launch (`background !== undefined`) may nest, only when `invocation.caller.incarnation` is present, and only when the creator tab’s `tabIncarnation(creator)` still equals it — the same guard shape as `src/harness/delegation/local-delivery.ts:37`. Carry the resolved reference through a new optional `SpawnTabOptions.parentIncarnation`; `spawnTab` sets it on the created tab with its other per-tab field assignments, before `insertTabInGroup` and the first broadcast, so the first tab update includes it. The launch-declared creator used for group and cwd stays the existing creator resolution; it does not by itself create parentage. Verify with `$janissary/scripts/run.mjs check-diff`.
3. Add optional `tabIdentity` and `parentIdentity` to `TabViewBase` in `src/protocol/tab.ts` and derive them in `buildTabView` on the server: `tabIdentity` is the SHA-256 hex digest of `tabIncarnation(tab)`, so it is present and stable even when the tab had no incarnation yet; `parentIdentity` is the same digest of `tab.parentIncarnation`, omitted when the tab has no parent reference. Use Node’s `createHash` from `node:crypto`, as `src/file-navigator/file-cache.ts:27` already does. If the identity derivation would push `src/tab/view.ts` or `src/harness/tab-spawn.ts` beyond the 200-line limit, extract it into a cohesive focused module beside its owner and import it, per the file-size rule. Keep helpers imported through the shared client alias free of server runtime dependencies. Verify with `$janissary/scripts/run.mjs check-diff`.

## Tests

- New colocated `src/tab/hierarchy.test.ts`: parent resolution, direct children in creation order after unrelated tabs intervene, ancestors nearest-first, root finding, and rejection of self, cycle, closing (`runtime.closing` set), stale, and missing candidates.
- `src/harness/manager.test.ts` and `src/harness/tab-spawn.test.ts`: a local delegated child nests under its live caller during provisioning and after it starts; a grandchild nests under the child; a child created after prior reorders still appends; no nesting from a normal launch, from a same-label replacement caller, or when the caller is gone.
- `src/tab/view.test.ts`: own identity present and stable across repeated views even when the tab had no incarnation yet, parent identity equal to the parent tab’s own identity, absent parent identity for a root, and routing labels unchanged.

## Out of scope

- Remote delegated parentage, which is `tabs-should-support-nesting-2-remote-parentage.md`.
- Closing a subtree, quit eligibility, branch placement, and every client strip change.
- Manual nesting, nesting from ordinary tab creation or typed harness launches, and persisting hierarchy across an application restart.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a scratch app, open a root harness and have it launch a child through the MCP `harness` tool: the root stays displayed and focused, the child appears in the background as today, and the child’s first tab update already carries the parent relationship the later subplans render.
