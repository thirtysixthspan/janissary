# Name MCP-launched harness workspaces by their 12-character run id and show them in the metadata bar

**Complexity: 6/10** — ~35 added production lines across 8 edited files, 12 requirements, 11 test scenarios (p=6.03)

## Goal

A harness launched through the MCP `harness` tool is a delegated child, and it must always be workspaced, on whichever host runs it. Locally that already holds in substance: the child's tab label is the last 12 characters of its run id and its workspace clone is foldered under that label. On a remote host it does not: the far side leases the child's run clone under the full run id, so the workspace folder carries the 36-character UUID, and the projected tab on the caller's side is created before anyone tells that side where the child runs, so its metadata row falls back to the caller's working directory and the caller's workspace instead of showing the child's own workspace. This change names the far-side run clone by the same 12-character id as the child's tab label, carries the child's run-clone directory on the projection frame, and shows that workspace as `$workspace/<12-character id>` in the projected tab's metadata row, so a strip of parallel delegated children reads the same locally and remotely. The first backlog issue (`shell --no-workspace on <host>`) was set aside for this one: a workspace-less remote provision touches the remote protocol, far-side provisioning, detached-peer parking, and session restore, and rates 7 or higher; this issue does not.

## Requirements

1. A harness launched over MCP always gets a workspace, locally and remotely: no launch path for a delegated child becomes workspace-less, and the local delegated launch keeps its explicit workspace setting. (Issue text: "harnesses launched over mcp should have workspaces…"; caller clarification: "mcp launched harnesses must always be workspaced.")
2. A locally launched delegated child's workspace folder is named by its tab label, which is the last 12 characters of its run id, subject only to the existing launch-name clash suffix when that label is already taken. (Issue text: "have workspaces named by their 12 character id.")
3. A remotely launched delegated child's run clone is labelled with the last 12 characters of its run id, so its folder under the far host's workspace base carries that id and not the full run id; the full run id remains the run record's and the process's identity everywhere else. (Issue text: "have workspaces named by their 12 character id.")
4. Creating, cancelling, and releasing a remote run clone all use that same 12-character label, so a finished or role-replaced attempt releases exactly the clone that attempt created and a later attempt may lease the same label again.
5. An occupied 12-character run-clone label — a live entry, the main workspace label, a tracked directory, or a leftover folder — refuses the clone with the existing already-exists refusal and settles the run failed; an occupied path is never borrowed or cleared. (Boundary case of Requirement 3.)
6. The far side's `child-created` announcement for a delegated child carries the directory the child was spawned in, as an optional field; a frame without it is valid and projects exactly as today. (Issue text: "That workspace should be shown on the harness tab metadata bar.")
7. A `child-created` frame whose directory is present but empty or not a string is malformed and refused by its decoder. (Error case of Requirement 6.)
8. A projected child's tab starts with its working directory set to the directory its creation frame carried, including when projection was deferred while the caller was being verified; a repeated creation frame carrying a directory updates the tab's working directory, and one without a directory leaves the known directory and working directory in place.
9. The projected tab's metadata row shows its own workspace with the workspace symbol — `$workspace/<12-character id>` at the clone root and `$workspace/<12-character id>/<rest>` below it — while the tab's working-directory value itself is unchanged for every other consumer. (Issue text: "That workspace should be shown on the harness tab metadata bar.")
10. A child projected from the Attach inventory after a reconnect shows the same `$workspace/<12-character id>` in its metadata row, from the run directory the inventory entry already carries.
11. No remote protocol version move: an older peer that never sends the directory projects as today, and a newer peer's directory field is simply not read by an older one, following the optional-field precedent for model, effort, role, and the launch flags. (Compatibility boundary of Requirement 6.)
12. The metadata display change is display-only: the entry workspace lookup that provisioning state, file navigators, and the file tools read is unchanged, so a projected child's file tools keep refusing while its directory lies outside the workspace the far-side navigator serves. (Preserved boundary behind Requirement 9.)

## Design decisions

- Label the far-side run clone with the existing `delegatedHarnessLabel(runId)` formatter, so the clone folder, the child's tab label, and the projected tab's title are one value from one helper and cannot drift.
- Keep the full run id as every keyed identity — lease map, directory map, process id, run record — and change only the label handed to the run-clone service and its release, so routing and settlement are untouched.
- Carry the run-clone directory as a new optional `directory` field on the existing `child-created` frame rather than a new frame, following the model/effort/role/flags precedent, so absence degrades to today's projection in both directions and the protocol version does not move.
- Source the announced directory from the spawn the far side just made (the child's working directory), not from a recomputation on the caller's side, so the projection cannot disagree with where the child actually runs.
- Retain the directory through the existing retained-child record and prefer the frame's directory over the separately passed inventory directory, so a deferred projection and a repeated frame converge on the same working directory.
- Compute the metadata row's `$workspace/<name>` prefix for a projected child from its own directory through a display-only lookup in the tab view context, leaving `RemoteManager.workspaceOf` — the entry's main workspace — as the answer for provisioning checks, file navigators, joins, and file-tool containment; widening that lookup would silently re-root those consumers at the child's clone.
- Leave the local launch untouched apart from pinning its naming with a test: its label, workspace folder, and metadata display already satisfy Requirements 1, 2, and 9.

## Preserved behavior

1. A local delegated launch still opens its child in the background with every delegated flag on and the caller keeping focus, guarded by `reports the tab and PTY without focusing it, keeping every delegated flag on` in `src/harness/tab-spawn.test.ts`; the regression it guards against is a naming change that focuses the child or drops a flag.
2. A child projected from the Attach inventory still gets its own run directory as its working directory and file-port root, guarded by `projects a child from the Attach inventory with its own run directory` in `src/remote/attach.test.ts`; the regression it guards against is the new frame field displacing the inventory directory.
3. A projected child whose run directory is not yet known still gets no file port rooted at the caller's workspace, guarded by `never roots a projected child's file port at the caller workspace before its run directory is known` in `src/remote/attach.test.ts`; the regression it guards against is the display lookup leaking into file serving.
4. An occupied run-clone path is still refused without being touched, guarded by `refuses an existing directory and an existing scratch sibling without touching them` in `src/remote/serve-run-clones.test.ts`; the regression it guards against is a 12-character label collision being borrowed or cleared instead of refused.
5. A remote tab's own clone still reads through the entry workspace lookup, guarded by `reads a remote tab's clone prefix as $workspace/<name> via workspaceOf` in `src/tab/view.test.ts`; the regression it guards against is the display-only lookup replacing the ordinary remote prefix.
6. A `child-created` frame still carries only projection identity fields and never progress, question, or answer text, guarded by `carries no progress, question, or answer text: child-created` in `src/remote/protocol.test.ts`; the regression it guards against is the new field becoming a channel for run content.

## Assumptions

1. The 12-character id is the run id's last 12 characters, per `return runId.slice(-12);` in `src/harness/delegation/child-label.ts:2`.
2. A local delegated child is always workspaced, per `workspace: true,` in `delegatedLaunch` at `src/harness/delegation/local-launch.ts:38`, and its default label is that id, per `delegatedHarnessLabel(invocation.runId)` in `src/harness/manager.ts:199`.
3. A local delegated workspace is foldered under the resolved label, per `managers.workspace.create(label, undefined, workspaceCloneOptions(HARNESS_CLONE_DEPTH))` in `src/harness/launch-dir.ts:32`.
4. A far-side run clone is today labelled with the full run id, per `const label = record.runId;` in `remoteWorkspaceRequest` at `src/remote/serve-delegation-attach.ts:164`, and the lease that later releases it is keyed by the same value, per `this.attach.lease(processId, record.runId);` in `src/remote/serve-delegation-launch.ts:157`.
5. Remote run clones refuse an occupied label without borrowing it, per `Remote run clone "${label}" already exists.` in `src/remote/serve-run-clones.ts:31` and the reservation check at `src/remote/serve-run-clones.ts:94`.
6. The `child-created` frame today carries no directory, per `type: 'child-created'; id: string; runId: string; title: string; harness: string; caller: string;` in `src/remote/frame/decode-child.ts:20`.
7. The retained projection record already has a directory slot, per `directory?: string;` in `RetainedChild` at `src/remote/child-parentage.ts:22`, and the projected-tab options already root the tab at it, per `cwd: directory ?? managers.tab.cwdOf(caller.label) ?? managers.tab.launchDir,` in `src/remote/child-tab-options.ts:18`.
8. The entry workspace lookup answers the caller's main workspace for every label on the entry, per `workspaceOf(label: string): string | undefined { return this.entries.get(label)?.workspaceDir; }` in `src/remote/manager.ts:125`, while the projected-child lookup is already exposed separately, per `projectedChildOf(label: string): ProjectedChild | undefined` in `src/remote/manager.ts:250`.
9. The metadata row's workspace symbol is derived from that lookup alone today, per `const workspacePrefix = tab.workspaceDir ?? (tab.remote ? workspaceOf?.(tab.label) : undefined);` in `src/tab/view.ts:118` and `cwdDisplay: abbreviateWorkspacePath(workspacePrefix, cwd),` at `src/tab/view.ts:169`.
10. The Attach inventory already carries the child's directory as its spawn working directory, per `...(frame.cwd !== undefined && { cwd: frame.cwd }),` in `spawnFrameState` at `src/remote/process-state.ts:27`, and the reconciler already passes it into projection, per `}, process.cwd);` in `src/remote/child-tabs.ts:57`.
11. Optional `child-created` fields extend the version-54 note without moving the constant, per `which extend this note without moving the constant` in `src/remote/protocol.ts:306`.

## Existing functionality

1. `delegatedHarnessLabel` in `src/harness/delegation/child-label.ts:1` is the one formatter for a delegated child's 12-character id; reuse it for the run-clone label rather than slicing at a second site.
2. `RemoteRunClones.create`/`release` in `src/remote/serve-run-clones.ts:57` already own reservation, occupancy refusal, and directory removal under a label; the rename needs no change there.
3. `decodeChildCreated` in `src/remote/frame/decode-child.ts:48` is the pattern for validating a new optional field and carrying only the fields present; extend it the same way.
4. `retainedChildOf` and `frameOfRetained` in `src/remote/child-parentage.ts:61` are the retain/rebuild pair for a deferred projection; carry the directory through both.
5. The existing-tab branch of `RemoteChildTabs.created` in `src/remote/child-tabs.ts:86` already applies a known directory to the tab's working directory; feed the frame's directory into that same branch.
6. `RemoteChildAttach.announce` in `src/remote/serve-delegation-attach.ts:137` is the one far-side point that sends `child-created`, and its caller in `RemoteRunLaunch.spawnChild` already holds the child's directory; add the value there, covering role-walk attempts through the same method.
7. `projectedChildOptions` in `src/remote/child-tab-options.ts:12` already accepts the directory and roots the new tab at it; no change is needed beyond supplying it.
8. `abbreviateWorkspacePath` in `src/paths.ts:41` already renders `$workspace/<name>/<rest>` from a clone directory and a target under it; the metadata fix supplies the child's directory as the prefix.
9. `RemoteManager.projectedChildOf` in `src/remote/manager.ts:250` already answers a projected child's directory by tab label; the tab view's display lookup reads it.

## Implementation steps

First rename the far-side run clone: in `remoteWorkspaceRequest` (`src/remote/serve-delegation-attach.ts`) derive the clone label with `delegatedHarnessLabel(record.runId)` and use it for the create, cancel, and release closures, and in `RemoteRunLaunch.spawnChild` (`src/remote/serve-delegation-launch.ts`) pass that same formatter value to `lease`, so release names the clone that was created; the directory and lease maps stay keyed by the full run id. Build with `$janissary/scripts/run.mjs check-diff`.

Next put the directory on the wire: add `directory` to `ChildCreatedFrame` and decode it in `decodeChildCreated` (`src/remote/frame/decode-child.ts`) as an optional non-empty string, refusing a present-but-empty or non-string value as malformed; extend `RemoteChildAttach.announce` to include the directory only when present and pass the spawned child's directory from `spawnChild`; extend the version-54 optional-fields note in `src/remote/protocol.ts` without moving `REMOTE_PROTOCOL_VERSION`. Build with `$janissary/scripts/run.mjs check-diff`.

Next spend it on the caller's side: have `retainedChildOf` prefer a frame-carried directory (`src/remote/child-parentage.ts`), include `record.directory` in `frameOfRetained`, and in `RemoteChildTabs.created` (`src/remote/child-tabs.ts`) pass the frame's directory into the retain/project path when the caller supplied no explicit directory, so both a fresh projection and a repeated frame land the tab on its clone. Build with `$janissary/scripts/run.mjs check-diff`.

Next show it in the metadata row: add a display-only projected-workspace lookup to `BuildTabViewContext` in `src/tab/view.ts`, prefer it over the entry workspace lookup when computing `workspacePrefix` for a remote tab, and supply it in `src/tab/view-operations.ts` from `managers.remote.projectedChildOf(label)?.directory`; leave `remoteProvisioning` and every other `workspaceOf` consumer reading the entry workspace. Build with `$janissary/scripts/run.mjs check-diff`.

Finally update the specs: the delegated-child paragraph of `product/specs/harness.md` (the workspace is named by the 12-character run id on both hosts, and a remote projected child shows that workspace in its metadata row) and the delegated-child projection passage of `product/specs/remote-server.md` (the creation frame and the inventory entry both carry the child's run directory); touch `product/specs/tabs.md`'s metadata-row passage only if its remote wording needs the projected-child case named. Build with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The only affected surface is the harness tab metadata row, and its layout does not change: the remote host chip still leads, followed by the working directory, which for a projected delegated child now reads `$workspace/<12-character id>` instead of the caller's directory or a raw far-side path, followed by the existing flags in their established order. The workspaced flag is unchanged (a remote tab already shows it), and the provisioning spinner is unchanged because it still reads the entry workspace lookup. No client code changes: the row already renders `cwdDisplay` when the server sends it.

## Tests

- `src/remote/protocol.test.ts`: a `child-created` frame carrying a directory round-trips with it (Requirements 6 and 11); a frame with an empty or non-string directory is refused as malformed (Requirement 7).
- `src/remote/serve-mcp.test.ts`: a far-side delegated launch under a UUID run id creates its run clone under the last-12 label, releases that same label when the child ends, and announces `child-created` with the clone's directory (Requirements 3, 4, and 6).
- `src/remote/attach.test.ts`: a `child-created` frame carrying a directory projects the tab with that directory as its working directory and as its recorded run directory (Requirements 8 and 10); a repeated frame without a directory leaves the known directory in place (Requirement 8).
- `src/tab/view.test.ts`: a remote tab whose display lookup returns a projected child's directory reads `$workspace/<id>` and `$workspace/<id>/<rest>` even though the entry workspace lookup returns a different clone, and its provisioning flag still follows the entry lookup (Requirements 9 and 12).
- `src/harness/tab-spawn.test.ts`: pin that a local delegated child's workspace directory ends with its 12-character label (Requirements 1 and 2), beside the preserved-behavior test named above.

## Out of scope

- `shell --no-workspace on <address>` and any workspace-less remote launch: rated 7 or higher in Step 1 and deliberately not attempted here.
- ACP and subagent run clones (`subagent-<runId>` labels and their remote run-clone frames): only harnesses launched through the MCP `harness` tool change.
- Serving a projected child's files through the remote file tools: the guard that refuses a child directory outside the entry workspace is preserved exactly (Requirement 12).
- A remote protocol version bump, for the reasons in Requirement 11.
- The existing launch-name clash suffix for local delegated labels, and ordinary typed `harness`/`shell` workspace naming on either host.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm lint, types, and the affected tests pass. Then, in a scratch instance, launch a delegated child through the MCP `harness` tool locally and again from a harness running on a remote host, and open each child's tab: the metadata row shows `$workspace/<id>` where `<id>` is the last 12 characters of the receipt's run id, the workspace folder under that name exists on the host running the child, and closing the child releases that clone. The visible failures this guards against are a folder named by the full run id, and a projected tab whose row shows the caller's workspace or working directory instead of the child's own.
