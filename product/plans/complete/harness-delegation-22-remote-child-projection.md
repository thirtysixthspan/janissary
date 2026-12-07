# Harness delegation 22: project delegated child tabs on the caller's side

**Complexity: 4/10** — ~90 added lines, 5 requirements, 7 scenarios (p=5.21).

Source: `./product/plans/complete/harness-delegation.md`
Depends on: `harness-delegation-19-remote-frames.md`.

## Goal

The near side rebuilds one tab for each delegated child the far side reports, feeds its terminal from the existing PTY stream, puts it in the caller's group without selecting it, and reconciles the whole set whenever it attaches. A replayed frame must never create a second tab for the same run.

## Requirements

1. Child creation and terminal outcome are sent with the stable process and run IDs, the authoritative set of children is reconciled on Attach, and the channel's existing PTY stream carries their terminals. (Source design decision “Ordered updates on the caller's existing SSH channel.”)
2. The child identifiers are added to the existing Attach inventory. (Source implementation step 5.)
3. Output is delivered through the existing PTY stream. (Source implementation step 5.)
4. The projected child is placed in its caller's group without selecting it. (Source implementation step 5.)
5. A replayed creation frame never creates a duplicate child tab. (Source test 6.)

## Design decisions

- **Projection is keyed by run ID, with the process ID as its transport key.** A creation frame for an already-projected run updates the existing tab rather than creating another.
- **Attach reconciles, not just replays.** The Attach inventory names every live child for the session. Projection creates the missing ones, updates the matching ones, and closes the ones absent from the inventory.
- **The terminal is the existing remote PTY session.** The projected tab is an ordinary harness view whose PTY id is the far-side process id, so output, resize, input, and exit use the existing channel path with no second stream.
- **Placement is a group insert without activation.** The tab joins the caller's group; the active tab and focus stay put, exactly as the local background launch does.
- **Closure follows the terminal frame.** The child-closed frame releases the projected tab through the ordinary tab close walk, so the near-side workspace and MCP scope cleanup stay on their existing paths.

## Preserved behavior

None found. Existing Attach behavior for ordinary harnesses is unchanged.

## Assumptions

1. The projected tab's identity is its run ID plus the far-side process ID; a caller rename does not change either. `src/tab/types.ts:308` describes the never-reused incarnation the caller side keys on. (Source assumption 5.)

## Existing functionality

1. `src/remote/attach.ts` builds tabs from the Attach inventory. Extend its inventory handling rather than adding a second attach pass.
2. `src/remote/channel/sessions.ts:92` `record` and the spawn-frame map already associate a process ID with its tab. Reuse that association for the child projection.
3. `src/harness/spawn-options.ts:47` carries the remote resume fields and `src/harness/manager.ts:178` `attachRemote` reopens a tab for a process already running on a peer. The projected child uses that same shape.
4. `src/tab/cleanup.ts:14` `closeTabResources` is the close walk the projected tab uses.
5. `product/specs/remote-server.md:552` describes lifecycle and cleanup for remote tabs; follow it.

## Implementation steps

1. Extend the Attach inventory with the child run entries: run ID, process ID, title, harness name, and caller label.
2. Handle the child-created frame by creating or updating the projected tab in the caller's group without selecting it, and register its PTY listener.
3. Handle lifecycle frames by updating the tab's status fields, and the closed frame by closing the tab through the ordinary walk.
4. On Attach, reconcile the projected set against the inventory: add missing, update matching, remove absent.
5. Extend `src/remote/attach.test.ts` with the cases below.

Each numbered step ends with a green checkpoint: run `$janissary/scripts/run.mjs check-diff` and leave the tree green before the next step.

Scope additions found while implementing:

- `src/remote/child-tabs.ts` is the caller-side projection owner: the run-id-to-tab map, creation through the existing attach shape, lifecycle updates, closure through the ordinary tab walk, and inventory reconciliation. It is a module of its own because `src/remote/attach.ts` is already the entry/resource owner and the projection must stay under the 200-line production limit.
- `src/remote/entry-factory.ts` composes the channel's frame handlers, so it forwards unclaimed child frames and each `session-state-result` inventory to the projection instead of dropping or ignoring them.
- `src/remote/channel/sessions.ts`, `src/remote/channel/types.ts`, and `src/remote/channel/index.ts` carry an `onChildFrame` fallback: a child frame no process listener claimed reaches the projection, while the existing hold-and-replay behavior during an attach is unchanged.
- `src/remote/manager.ts` constructs the projection beside `RemoteMemoryTabs` and drops a projected tab's bookkeeping when its label is released.
- `src/harness/spawn-options.ts` and `src/harness/tab-spawn.ts` carry a projection launch: the tab adopts the far-side process id as its PTY on the caller's existing channel, so `attachRemote` opens it without a second SSH connection, without provisioning, and without registering a near-side MCP scope.
- `src/remote/protocol-frames.ts`, `src/remote/serve-processes-types.ts`, `src/remote/serve-processes.ts`, `src/remote/serve-processes-reads.ts`, and `src/remote/serve-delegation-launch.ts` add the child's run ID, title, harness name, and caller label to the far-side process state, which is the Attach inventory the near side reconciles.
- `src/remote/frame/decode-sessions.ts` validates and keeps those inventory fields on the near side; without it the decoder would drop them and an attach could not rebuild projected children.
- `product/specs/remote-server.md` documents the projected tab behavior beside the child frames it already describes.

## Tests

`src/remote/attach.test.ts`:

- A child-created frame adds one tab in the caller's group without changing the active tab.
- Output for the child appears through the existing PTY stream in that tab.
- Lifecycle edges update the tab's status in order.
- A child-closed frame closes the tab and releases its resources once.
- Attaching with two live children restores both, and attaching again creates no duplicates.
- An inventory without a previously projected child closes that child's tab.
- A replayed created frame for the same run updates rather than duplicates.

## Out of scope

- The frame definitions themselves (subplan `harness-delegation-19-remote-frames.md`).
- The reconnect grace window (subplan `harness-delegation-23-remote-reconnect.md`).
- The far-side run service (subplan `harness-delegation-20-remote-run-host.md`).

## Verification

`$janissary/scripts/run.mjs check-diff`

Then launch two remote children, attach a second time, and confirm two tabs are present with no duplicates, that neither attach changed the active tab, and that closing one child removes exactly one tab.
