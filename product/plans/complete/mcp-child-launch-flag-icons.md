# Show launch flag icons on MCP-launched remote child tabs

**Complexity: 6/10** — ~70 added production lines across 9 edited files plus one extracted module, 9 requirements, 10 test scenarios (p=6.04, re-rated after the line-limit extraction)

## Goal

A harness launched through the MCP `harness` tool starts with the E2E browser, MCP, memory, Auto-approve, and Auto-resume enabled where the harness supports them, and its tab should show the corresponding metadata icons. That holds for a child running on the local host, but not for a child running on a remote host and shown on the caller's side as a projected tab: the projection carries only the harness name, model, effort, and role, and the projected tab is created with every launch flag off, so its metadata row shows none of the five icons. This fix carries the far side's actual launch flags to the projected tab so its metadata row tells the same story however the child was launched.

## Requirements

1. A remote projected child launched with auto-approve on shows the Auto-approve flag (`autoApprove`, or `autoApproved` once it clears a prompt); a child launched with it off shows no such flag.
2. A remote projected child launched with auto-resume on shows the Auto-resume flag (`autoResume`, or `autoResuming` while a resume is scheduled); a child launched with it off — including a harness the far side does not auto-resume — shows no such flag.
3. A remote projected child launched with the E2E browser on shows the E2E browser flag (`browser`, or `browserInUse` while a browser runs); a child launched with it off shows no such flag.
4. A remote projected child launched with MCP config on shows the MCP flag (`mcp`, or `mcpInUse` once it first asks a question); a child launched with it off shows no such flag.
5. A remote projected child launched with memory on shows the Memory flag under the existing remote rules (`memory`, `memoryAbsent`, or `memoryDisconnected` according to connection and store state); a child launched with it off shows no such flag.
6. A remote projected child restored from the Attach inventory after a reconnect shows the same five flags as it showed when its projection frame first arrived.
7. A repeated creation frame for an already-projected tab is authoritative for the five flags: it sets the flags it carries and clears the ones it does not.
8. A `child-created` frame or a session-state process entry carrying a non-boolean value for any of the five flags is malformed and refused by its decoder; a frame or entry without those fields is valid and means no flag is shown for that value.
9. A peer that predates this change still connects and projects tabs with no launch flags, and such a peer ignores the new fields from a newer peer, so the remote protocol version does not move.

## Design decisions

- Carry the five launch flags as new optional boolean fields on the existing `child-created` frame, rather than adding a new frame, so absence is a graceful "no flag" in both directions and no protocol version bump is needed, following the model/effort/role precedent.
- Add the missing `browser` flag to `RemoteProcessState` beside the four flags it already carries, and carry it in `spawnFrameState`, so the Attach inventory can restore the browser flag for a projected child exactly as it restores the other four.
- Have the one far-side announcement point put the spawn frame's actual flag values on the `child-created` frame it already sends, taking them from the frame the child was spawned with rather than recomputing them on the caller's side, so the projection cannot drift from the launch the far host actually made.
- Retain the flags beside the child's other projection identity while its caller is still being verified, so a projection deferred by verification still creates its tab with the flags.
- Pass the flags through the existing `SpawnTabOptions.autoApprove`/`autoResume`/`browser`/`mcp`/`memory` into the tab record, where the existing view derivation already turns them into flag names, so no client code changes.
- Treat a repeated creation frame for an already-projected tab as authoritative for the five tab flag fields, setting the values it carries and clearing the ones it does not, as `refresh` already does for model, effort, and role.

## Preserved behavior

1. A local delegated launch still keeps every delegated flag on the child tab without focusing it, guarded by `reports the tab and PTY without focusing it, keeping every delegated flag on` in `src/harness/tab-spawn.test.ts`.
2. A projected delegated child still opens one tab in its caller's group without taking focus, guarded by `adds one tab in the caller group without selecting it` in `src/remote/attach.test.ts`.
3. A `child-created` frame without the new fields still carries only the projection identity fields and never progress, question, or answer text, guarded by `carries only the projection fields, never progress, question, or answer text` in `src/remote/protocol.test.ts`.
4. The metadata row's flag derivation from the tab's launch fields is unchanged, guarded by `includes 'autoApprove' in flags when the tab has autoApprove set` in `src/tab/view.test.ts`.

## Assumptions

1. The projected tab is created with every launch flag off, per `autoApprove: false, autoResume: false, browser: false` in `src/remote/child-tabs.ts:212` and the absence of any `mcp`/`memory` field in that options object.
2. The far side already launches a delegated child with the five flag values on its spawn frame, per `browser: true` and `autoApprove: supportsHarnessAutoApprove(harness)` and `autoResume: supportsHarnessAutoResume(harness)` and `mcp: true, memory: true` in `src/remote/serve-delegation-launch.ts:150`.
3. `RemoteProcessState` already carries four of the five flags but not `browser`, per `autoApprove?: boolean;` through `memory?: boolean;` in `src/remote/protocol-frames.ts:318`, and `spawnFrameState` copies those four and drops `browser`, per `...(frame.autoApprove !== undefined && { autoApprove: frame.autoApprove })` in `src/remote/process-state.ts:17` with no browser line.
4. The projection frame today carries no launch flags, per `type: 'child-created'; id: string; runId: string; title: string; harness: string; caller: string` in `src/remote/frame/decode-child.ts:21`.
5. The tab view already derives all five flags from the tab's launch fields, per `...autoApproveFlag(tab)` through `...memoryFlag(tab, remoteConnectedOf)` in `src/tab/view.ts:225`, so no view or client change is needed once the fields are set.
6. `SpawnTabOptions` already accepts all five flags for a projected tab, per `autoApprove: boolean;` in `src/harness/spawn-options.ts:22` and `mcp?: boolean;` / `memory?: boolean;` taken as the recorded launch on a projection, per `src/harness/spawn-options.ts:32`.
7. The spec already promises a delegated child starts with the browser, MCP, memory, Auto-approve, and Auto-resume enabled, per `starts with the E2E browser, MCP, memory, Auto-approve, and Auto-resume enabled` in `product/specs/harness.md:593`.

## Existing functionality

1. `spawnFrameState` in `src/remote/process-state.ts:9` builds the `RemoteProcessState` description of a spawn frame for both the session record and the Attach inventory answer, leaving out any field the frame left out; extend it with `browser` rather than adding a second description.
2. The session-state decoder's `optionalBooleansValid` check and `flagFields` in `src/remote/frame/decode-sessions.ts:11` are the pattern for validating and carrying the new process-state field.
3. `decodeChildCreated` in `src/remote/frame/decode-child.ts:43` is the pattern for validating new optional `child-created` fields and carrying only those present.
4. The projection's tab creation chain — `RemoteChildTabs.options` in `src/remote/child-tabs.ts:202` into `attachRemote` in `src/harness/manager.ts:230` into the ordinary spawner — already accepts all five flags in `SpawnTabOptions`; only the values need to reach it.
5. `RemoteChildAttach.announce` in `src/remote/serve-delegation-attach.ts:131` is the one far-side point that sends `child-created`, and its one caller in `RemoteRunLaunch.spawnChild` already holds the spawn frame carrying the five values.

## Implementation steps

First extend the wire shapes and their decoders, keeping the server and client contracts aligned: add the five optional booleans (`autoApprove`, `autoResume`, `browser`, `mcp`, `memory`) to `ChildCreatedFrame` in `src/remote/frame/decode-child.ts` and decode each as present-only boolean, refusing a non-boolean as malformed; add `browser?: boolean` to `RemoteProcessState` in `src/remote/protocol-frames.ts` and carry it in `spawnFrameState` in `src/remote/process-state.ts` from the spawn frame's `browser`; validate and carry `browser` in the session-state decoder in `src/remote/frame/decode-sessions.ts`; and extend the optional-fields note in `src/remote/protocol.ts` without moving `REMOTE_PROTOCOL_VERSION`. Build with `$janissary/scripts/run.mjs check-diff`.

Next have the far side announce them: `RemoteChildAttach.announce` in `src/remote/serve-delegation-attach.ts` includes the launched flags on the `child-created` frame only when present, and its one caller in `RemoteRunLaunch.spawnChild` in `src/remote/serve-delegation-launch.ts` passes the values from the spawn frame it just built, which also covers role-walk attempts because they spawn through the same method. Build with `$janissary/scripts/run.mjs check-diff`.

Next spend them on the caller's side: retain the fields on `RetainedChild` through `retainedChildOf`, `frameOfRetained`, and the parentage merge in `src/remote/child-parentage.ts`, sharing one `launchFlagFields`/`mergeLaunchFlags` helper there for the five fields; build the reconciled frame in `RemoteChildTabs.reconcile` in `src/remote/child-tabs.ts` from the process state's five flags; pass them into `SpawnTabOptions` in the projected-tab options builder (extracted to `src/remote/child-tab-options.ts` when `child-tabs.ts` crossed the line limit), replacing the hard-coded `false` values; and apply them authoritatively to an existing tab's flag fields in `RemoteChildTabs.refresh`. Build with `$janissary/scripts/run.mjs check-diff`.

Finally update the delegated-launch paragraph of `product/specs/harness.md` so it states that a remote projected child shows the launch flags its far-side launch carried, and the metadata-row section of `product/specs/tabs.md` only if its remote-flag wording needs the same sentence. Build with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The only affected surface is the harness tab metadata row, and it does not change: the existing Auto-approve, Auto-resume, E2E browser, MCP server, and Memory icons appear in their established order when the projected tab's launch fields are set, each absent when its flag was off, with the existing tooltips and lit/unlit states (including the muted Memory absent/disconnected states for a remote tab). No client code changes.

## Tests

- `src/remote/protocol.test.ts`: a `child-created` frame carrying all five flags round-trips with each one; a frame with a non-boolean flag value is refused as malformed; a `session-state-result` process carrying `browser` and the other flags round-trips with them, and one with a non-boolean `browser` is refused (Requirements 1–6 and 8).
- `src/remote/attach.test.ts`: a `child-created` frame carrying the five flags projects a tab whose launch fields carry all five (Requirements 1–5); a session-state inventory entry carrying them projects a tab with the same fields (Requirement 6); a repeated creation frame without a flag clears that flag on the existing tab (Requirement 7).
- `src/remote/serve-mcp.test.ts`: the far-side announcement for a delegated child carries the spawn frame's five flag values on the `child-created` frame, including `autoResume: false` for a harness the far side does not auto-resume (Requirements 1–5).
- `src/remote/process-state.test.ts`: the process-state description of a spawn frame carrying `browser` carries it, and of a frame without it carries no `browser` field (Requirements 3 and 6).
- `src/harness/tab-spawn.test.ts`: no new test; the local half is pinned by the preserved-behavior test named above.

## Out of scope

- The sessions-tab reattach path that rebuilds an ordinary remote harness tab after a park, including learning its browser flag from the far side; that path and its documented "learns of a browser only when one starts" limitation are unchanged, and this change does not alter the session record's stored fields.
- The local delegated launch's flag values in `src/harness/delegation/local-launch.ts`, which already show all five icons locally.
- A remote protocol version bump; the new fields are optional in both directions and their absence is meaningful, following the model/effort/role precedent.
- Any client change; the metadata row already renders every flag the server projects.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm lint, types, and the affected tests pass. Then, from a harness running on a remote host, launch a delegated child through the MCP `harness` tool and open the child's projected tab on the caller's side: confirm the metadata row shows the Auto-approve, E2E browser, MCP server, and Memory icons (with Memory muted until its store exists), plus Auto-resume for a harness that supports it such as Codex or OpenCode, and no Auto-resume icon for Claude. The visible failure this guards against is a remote projected child tab whose metadata row shows none of the five icons.
