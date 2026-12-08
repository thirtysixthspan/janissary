# Resolve a projected child's caller by its far-side process id within its own session

**Complexity: 4/10** — 7 requirements, 8 test scenarios, ~15 added lines across 2 files (p=4.95)

## Goal

A `child-created` frame and an Attach inventory entry carry the caller as the far host's process id for the caller's terminal (`record.caller.label` is the MCP identity's `sourceId`, which is the spawn id), but `RemoteChildTabs.callerTab` looks that value up as a near-side tab label and never checks which remote entry the tab belongs to. In production the direct lookup never matches, so every child falls back to the launch tab, and a value that does happen to name a tab can pull a child into another session's group. This fix maps the process id to the tab that owns it through the near-side PTY registry, accepts that tab only when it belongs to the same remote entry, and keeps the launch-tab fallback otherwise. Tests and the remote spec move to the production shape.

## Requirements

1. A child frame whose `caller` is the process id of a PTY registered to a tab on the same remote entry is projected into that tab's group (from the entry: "map the frame's `caller` process id to its owning tab through the near-side PTY registry for that entry").
2. A child frame whose `caller` is a process id registered to a tab that belongs to a different remote entry, or to no remote entry, is projected into the entry's launch tab's group (from the entry: "accept the tab only when `managers.remote` reports it belongs to the same entry, and otherwise fall back to `entry.launchLabel`").
3. A child frame whose `caller` names an existing near-side tab label rather than a process id is not resolved by that label; it falls back to the launch tab (from the entry: "a far host sending a name that matches another session's tab can attach the child to the wrong remote entry").
4. A child frame whose `caller` matches no registered process id is projected into the launch tab's group (fallback, as the entry proposes).
5. `PseudoterminalManager` answers which tab owns a registered non-transport PTY id, and answers nothing for an unknown id or for a transport (supports requirement 1).
6. The projection cases in `src/remote/attach.test.ts` use production-shaped process ids for `caller` (from the entry: "Change the `caller` values in the projection cases ... to production-shaped process ids").
7. `product/specs/remote-server.md` says the child frame and inventory entry carry the caller's far-side process id, not its label (from the entry).

## Design decisions

- Add one read method, `ownerOf(id)`, to `PseudoterminalManager`, because that manager owns the id-to-label registry (`ptys`) and already answers scoped questions from it (`isRunningFor`). It skips transports, matching `terminalIdFor` and `terminalsFor`, since a caller is a process, never an ssh transport.
- Scope the owner with `managers.remote.entryOf(owner) === entry`, the same entry identity the projection is keyed by (`WeakMap<RemoteEntry, ...>`), so a process id that collides across hosts cannot cross sessions. See Assumption 3.
- Keep the launch-tab fallback unchanged, including returning `undefined` when the entry has no launch label, so a caller the near side cannot resolve still lands where it does today.
- Leave `reconcile`'s `process.caller ?? entry.launchLabel ?? ''` default as is: a launch label is not a registered process id, so it resolves through the same fallback to the same tab.

## Preserved behavior

1. A created child lands in the caller (launch) tab's group without taking focus; must not regress to an extra tab or a focus change. Pinned by `adds one tab in the caller group without selecting it` in `src/remote/attach.test.ts`.
2. A replayed creation updates rather than duplicates; must not register a second PTY. Pinned by `updates rather than duplicates a replayed created frame` in `src/remote/attach.test.ts`.
3. A held child frame the inventory never named is projected when the attach settles; must not be dropped. Pinned by `projects a held child frame the inventory never named when the attach settles` in `src/remote/attach.test.ts`.
4. The Attach inventory restores children without duplicates; must not open duplicates on a second attach. Pinned by `restores two children from the Attach inventory and creates no duplicates on a second attach` in `src/remote/attach.test.ts`.
5. A replayed close during creation reaps the registered PTY; must not leave the child's PTY behind. Pinned by `reaps the PTY a replayed close orphans while the projected tab is being created` in `src/remote/attach.test.ts`.
6. `isRunningFor` keeps answering only for owned sessions. Pinned by `isRunningFor answers only for a session one of the given labels owns` in `src/pseudoterminal-manager.test.ts`.

## Assumptions

1. The far host names the caller by its process id: `src/remote/serve-delegation.ts:40` returns `{ label: identity.sourceId, ... }`, and `src/remote/serve-delegation-launch.ts:213` sends `caller: record.caller.label`.
2. The far-side process id is the near-side PTY id: `src/remote/serve-mcp.ts:96` records `sourceId: id` for the spawn id, and `src/pseudoterminal-manager.ts:115` registers a remote PTY under `recordedId ?? \`rpty${++this.remoteCounter}\``, which `createRemotePtySession` sends as the `spawn` frame's `id`. A projected child's own PTY is registered under `frame.id`, so a nested child's caller id resolves the same way.
3. `RemoteManager.entryOf(label)` at `src/remote/manager.ts:181` returns the entry a label holds, and `RemoteManager.attach` adds a projected child's label to its caller's entry, so every tab on an entry maps back to the same object.
4. The entry's launch label is set at creation: `src/remote/entry-factory.ts:212` `launchLabel: label`.

## Existing functionality

1. `PseudoterminalManager.ptys` and `isRunningFor` at `src/pseudoterminal-manager.ts:73` read the owner label from the registry; `ownerOf` reuses the same map.
2. `RemoteManager.entryOf` at `src/remote/manager.ts:181` gives the entry a tab label belongs to.
3. `RemoteChildTabs.callerTab` at `src/remote/child-tabs.ts:122` holds the launch-label fallback that stays.
4. The `setup()` fake in `src/remote/attach.test.ts:21` records registered PTYs in a `ptys` map that the fake `ownerOf` can read.

## Implementation steps

1. Add `ownerOf(id: string): string | undefined` to `PseudoterminalManager` in `src/pseudoterminal-manager.ts`, returning the tab label of a registered non-transport session and `undefined` otherwise. Add its cases to `src/pseudoterminal-manager.test.ts`. Build: `$janissary/scripts/run.mjs check-diff`.
2. Change `RemoteChildTabs.callerTab` in `src/remote/child-tabs.ts` to resolve `managers.pty.ownerOf(caller)`, accept the owner's tab only when `managers.remote.entryOf(owner) === entry`, and otherwise return the launch tab as today. In the same step, update `src/remote/attach.test.ts`: register the caller tab's PTY `r1` in the fake registry, expose `ownerOf` on the fake, switch every projection `caller: 'work'` to `caller: 'r1'`, adjust the PTY-reap assertion to check the child's id is gone rather than the whole map being empty, and add the new cases below. Correct the two stale comments that call the field a caller label: the version-53 note in `src/remote/protocol.ts` and the `caller` field note on `RemoteProcessState` in `src/remote/protocol-frames.ts`. Build: `$janissary/scripts/run.mjs check-diff`.
3. Update the version-53 paragraph of `product/specs/remote-server.md` so the creation frame and inventory entry carry the caller's far-side process id, and add one sentence to the projected-children paragraph saying the caller tab is the tab on the same session that owns that process, else the session's launch tab. Build: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/pseudoterminal-manager.test.ts`: `ownerOf` returns the owning label for a spawned and for a remote-registered PTY, and `undefined` for an unknown id, for a transport, and after `closeTab` reaps the session (Requirement 5).
- `src/remote/attach.test.ts`, delegated child projection:
  - A child whose caller is the process id of a joined tab on the same entry, in a different group, lands in that tab's group (Requirement 1).
  - A child whose caller is the process id of a PTY owned by a tab outside the entry lands in the launch tab's group (Requirement 2).
  - A child whose caller is another tab's label lands in the launch tab's group (Requirement 3).
  - Existing projection cases run with `caller: 'r1'` and keep passing (Requirements 4 and 6, Preserved behavior 1–5).

## Out of scope

- Refusing a child frame whose own process id collides with a live PTY (a separate backlog entry).
- Any change to the far host's frame shape or protocol version.

## Verification

Run `$janissary/scripts/run.mjs check-diff` (via `npm --silent run check:diff -- --quiet`). Manual check: read `src/remote/child-tabs.ts` `callerTab` and confirm a `caller` that names a tab label but no PTY id resolves to the launch tab, and read the version-53 paragraph of `product/specs/remote-server.md` to confirm it says process id rather than label. A failing case would show a projected tab whose group matches the foreign tab.
