# Refuse a projected child frame whose process id is already registered

**Complexity: 2/10** — ~2 added lines in 1 file, 4 requirements, 3 scenarios (p=3.76)

## Goal

A `child-created` frame or Attach inventory entry carries a far-supplied process id, and the near side registers the projected child's terminal under that id with no check that it is already in use. A frame naming the caller's own process id (or any other live PTY id) silently replaces that tab's channel listener and PTY entry, and closing the bogus child tab then kills the caller's own process. The near side must refuse such a projection and leave every existing tab untouched, while still projecting genuinely new children.

## Requirements

1. A `child-created` frame for a run not yet projected, whose process id is already registered to a near-side PTY, opens no tab ("refuse a frame whose `id` the near-side PTY manager already has registered to a different tab").
2. The refused frame leaves the existing tab's PTY registration and channel listener unchanged: output for that id still reaches the original tab's terminal ("leaving existing tabs untouched").
3. An Attach inventory entry for an unprojected run whose process id is already registered is refused the same way, since inventory reconciliation projects through the same creation path ("a `child-created` frame or inventory entry naming the caller's own process id").
4. A creation frame for a run already projected keeps updating that run's tab, as before; the refusal applies only to opening a new projected tab.

## Design decisions

- The check lives in `RemoteChildTabs.created` in `src/remote/child-tabs.ts`, after the already-projected branch and before the label is minted, the run is recorded in the projection map, `managers.remote.attach`, and `managers.harness.attachRemote`. Both frame delivery and inventory reconciliation route through `created`, so one check covers both (Assumption 1).
- "Already registered" is answered by `PseudoterminalManager.isRunning`, which reports any registered id, transports included, rather than `ownerOf`, which hides transports. A far id colliding with a near transport id would replace the transport's entry just as badly (Assumption 2).
- At creation time the projected tab's label does not exist yet, so any registered owner is by definition a different tab; no owner comparison is needed.
- A refused frame is dropped silently, matching how `created` already drops a frame whose caller cannot be resolved (Assumption 3). No new frame, error, or notice is added.

## Preserved behavior

1. A replayed creation frame for an already-projected run updates its tab without registering a second PTY; regression: the new check firing on the replay because the run's own id is registered. Test: `src/remote/attach.test.ts` "updates rather than duplicates a replayed created frame".
2. Reconnect reconciliation keeps a still-live projected child without re-registering it and closes the missing one; regression: the refusal closing or skipping the still-live child. Test: `src/remote/attach.test.ts` "reconciles the projected child set after a reconnect without duplicates".
3. A held created frame replayed when the attach settles is still projected; regression: refusing a fresh child id. Test: `src/remote/attach.test.ts` "projects a held child frame the inventory never named when the attach settles".
4. A replayed close during creation still reaps the orphaned PTY; regression: leaving a PTY behind. Test: `src/remote/attach.test.ts` "reaps the PTY a replayed close orphans while the projected tab is being created".

## Assumptions

1. `src/remote/child-tabs.ts:41` — `reconcile` calls `this.created(entry, { type: 'child-created', id: process.id, ... }, process.cwd)` for each inventory entry, so inventory and frames share one creation path.
2. `src/pseudoterminal-manager.ts:65` — `isRunning(ptyId: string): boolean { return this.ptys.has(ptyId); }` answers for every registered id, while `ownerOf` (`src/pseudoterminal-manager.ts:163`) returns `undefined` for a transport.
3. `src/remote/child-tabs.ts:79` — `if (caller === undefined) return;` drops an unplaceable frame silently.
4. `src/pseudoterminal-manager.ts:111` — `registerRemotePty` sets `this.ptys.set(id, ...)` for a `recordedId` without checking for an existing entry, and the projection passes `resumePtyId: options.projection.processId` (`src/harness/tab-spawn.ts:121`).

## Existing functionality

1. `PseudoterminalManager.isRunning` (`src/pseudoterminal-manager.ts:65`) — reused as the collision check.
2. The `setup()` harness in `src/remote/attach.test.ts:22` keeps a `ptys` map with the caller registered as `['r1', tab.label]` and an `ownerOf` reader; it gains an `isRunning` reader over the same map.

## Implementation steps

1. In `RemoteChildTabs.created`, after the `existing` branch, return early when `this.managers.pty.isRunning(frame.id)` is true. Build command: `$janissary/scripts/run.mjs check-diff`. Add `isRunning: (id) => ptys.has(id)` to the `setup()` PTY fake in `src/remote/attach.test.ts` in the same step so existing projection tests keep resolving.
2. Add the regression tests below. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Update the delegated-child paragraph in `product/specs/remote-server.md` to state that a creation naming a process id this side already holds opens no tab and leaves that tab untouched.

## Tests

All in `src/remote/attach.test.ts`, `delegated child projection` block:

- Requirements 1 and 2: a `child-created` frame whose `id` is the caller's own `r1` opens no tab, `registerRemotePty` is not called, `h.ptys.get('r1')` is still the caller's label, and an `output` frame for `r1` still reaches the bus as `r1` data.
- Requirement 3: a `session-state-result` inventory entry with a run id and `id: 'r1'` opens no tab and leaves `r1` owned by the caller.
- Requirement 4: covered by preserved behavior 1.

## Out of scope

- Changing `registerRemotePty` itself to refuse replacement; the resume path relies on adopting a recorded id.
- Reporting or logging the refused frame to the user.
- Far-side changes to how process ids are chosen.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Manually: the new tests fail with the check removed (a second tab appears and `r1` is re-registered to `opencode-run-1`) and pass with it in place.
