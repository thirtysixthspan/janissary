# fix(remote): root a projected child's file tools at its run clone

**Complexity: 5/10** — ~44 added lines, 6 files, 7 requirements (p=5.410)

## Goal

A delegated child projected onto the near side runs in its own `RemoteRunClones` clone on the far host, but its relayed `open` and `edit` calls are currently rooted at the caller entry's workspace directory. The child can therefore open or silently save a file in the caller's checkout while its own clone stays unchanged. This plan records the child's run clone with the projection, roots the file-tool port there instead of the caller's workspace, and refuses `open`/`edit` with an explicit message when the far-side navigator cannot serve a session rooted at that directory.

## Requirements

1. A delegated child's far-side spawn frame reports its run clone directory as `cwd`, so `RemoteProcessState.cwd` and the Attach inventory describe where the child actually runs. Quoted from the work item: "set `cwd: directory` on the delegated child's `SpawnFrame`, so `RemoteProcessState.cwd` ... reports the run clone and the Attach inventory carries it."
2. The caller-side projection records a child's directory from the Attach inventory and exposes it with the projected child. Quoted: "In `src/remote/child-tabs.ts` record that cwd with the projected child and expose it for the tab."
3. A projected child's tab is created, and later refreshed, with the child's run clone as its working directory when the inventory has one; a child projected from a live creation frame, whose directory is not yet known, keeps the existing caller-derived tab directory.
4. The remote file-tool port for a projected child roots at the recorded child directory instead of `entry.workspaceDir`. Quoted: "root the port at the recorded child directory when the tab is a projected delegated child, instead of `entry.workspaceDir`."
5. When the projected child's run directory is not yet recorded, the file-tool port is not built at all, so no `open` or `edit` call can fall back to the caller's workspace root.
6. `open` and `edit` on a projected child tab are refused with an explicit error when the far-side navigator serves only the caller's workspace and therefore cannot open a session rooted at the child's run clone. Quoted: "refuse `open`/`edit` for such a tab with an explicit message if the far-side navigator cannot open a session rooted there, rather than resolving against the caller's workspace."
7. Ordinary remote tabs and joined tabs keep their current root and port behavior unchanged. Quoted: "Keep ordinary remote and joined tab behavior unchanged."

## Design decisions

- The child directory travels through the existing process-state path rather than a new child frame. `spawnFrameState` already copies an optional spawn `cwd` into `RemoteProcessState`, `decode-sessions` already validates it, and the Attach inventory already carries every process state. The plan's child-projection rule that the three child frames carry only identity and edges stays intact.
- `ProjectedChild` gains an optional `directory`; it is the single record of a child's run clone on the near side. `RemoteManager.projectedChildOf(label)` exposes it so the file-tool layer can tell a projected child from an ordinary remote tab without reaching into the projection's private map.
- `remoteFileToolPort` resolves the root as the child directory when the tab is projected, and as `entry.workspaceDir ?? workspaceOf(label)` otherwise. A projected child with no recorded directory yields no port; it never falls back to the caller's workspace.
- The port's navigator session keeps its existing workspace promise (the caller entry's workspace). Only the port's `root` moves to the child directory. Swapping the session's workspace too would make child-relative paths look caller-relative and reintroduce the silent wrong-tree write.
- Whether the far-side navigator can serve the child root is decided lexically: the navigator serves one workspace, the entry's directory, so the child directory is serviceable only when it lies inside it. A run clone is normally a sibling, so the ordinary outcome is the explicit refusal. The check lives with the executor that applies it.
- The refusal is a single exported constant in `file-executor.ts`, worded as a fact about the child and the navigator rather than as advice.

## Preserved behavior

1. An ordinary remote harness's file tools still resolve against its remote workspace. Guarded by `src/remote/mcp-relay.test.ts` "reads a remote harness file through the port and saves edits back to the source host".
2. A shared channel's port still writes back after one harness label closes. Guarded by `src/mcp/remote-file-port.test.ts` "keeps a still-attached shared channel port able to write back after the harness closes".
3. A projected child tab still closes and releases its PTY once on the terminal frame. Guarded by `src/remote/attach.test.ts` "closes the tab and releases it once on the terminal frame".
4. A delegated child still spawns its PTY in the leased run clone. Guarded by `src/remote/serve-mcp.test.ts` "launches a child here in a fresh run clone with this host's memory id".

## Assumptions

1. The child already spawns in the run clone: `src/remote/serve-delegation-launch.ts:125` passes `workspaceDir: directory` to `processes.spawn`, and `src/remote/serve-processes.ts:168` reads `const workspaceDir = options.workspaceDir ?? this.workspaceDir;`.
2. The spawn frame's `cwd` is the only field the process state can project it from: `src/remote/process-state.ts:24` has `...(frame.cwd !== undefined && { cwd: frame.cwd })`.
3. The near-side decoder accepts an optional non-empty `cwd`: `src/remote/frame/decode-sessions.ts:26` has `!(cwd === undefined || nonEmptyString(cwd))`.
4. The far-side navigator serves one root, the provisioned workspace: `src/remote/serve-provision.ts:110` constructs `new RemoteFileNavigators(emit, result.dir, ...)`, and `src/remote/serve-file-navigator.ts:70` binds `root: this.root` into every operation.
5. The projected tab currently takes the caller's directory: `src/remote/child-tabs.ts:114` has `cwd: this.managers.tab.cwdOf(caller.label) ?? this.managers.tab.launchDir`.
6. The port currently takes the caller entry's workspace: `src/mcp/remote-file-port.ts:44` has `const root = entry.workspaceDir ?? managers.remote.workspaceOf(label);`.
7. The port's path mapping is relative to its navigator workspace: `src/file-navigator/remote/port-paths.ts:7` has `path.posix.relative(await this.workspace, path.posix.resolve(root, relPath))`.

## Existing functionality

1. `spawnFrameState` in `src/remote/process-state.ts:9` already builds a process description from a spawn frame, field by field and only when present; adding `cwd` to the delegated child's frame needs no new plumbing.
2. `RemoteChildTabs.reconcile` in `src/remote/child-tabs.ts:30` already walks the Attach inventory by run id and feeds the same creation path the live frames use; it can hand over each process's `cwd`.
3. `RemotePortPaths` in `src/file-navigator/remote/port-paths.ts:6` already maps a caller-supplied root onto the navigator's workspace, so a root outside that workspace becomes a `..` path the far side refuses instead of a silent caller-workspace read.
4. `remoteFileToolPort` in `src/mcp/remote-file-port.ts:38` already caches one port per label, keyed by channel and root, and releases it on tab close.

## Implementation steps

1. **Far-side spawn frame.** In `src/remote/serve-delegation-launch.ts`, add `cwd: directory` to the `SpawnFrame` built in `spawnChild`, beside `id`, `mode`, and `harness`. Update the `cwd` comment in `src/remote/protocol-frames.ts` so it no longer claims to be shell-only: a delegated child names its run clone there so the Attach inventory describes where it runs. Checkpoint: `$janissary/scripts/run.mjs check-diff`.
2. **Projection record.** In `src/remote/child-tabs.ts`, extend `ProjectedChild` with an optional `directory`. `reconcile` passes `process.cwd` into `created`. `created` stores the directory on a new child and, for an existing one, fills it in and calls `managers.tab.setCwd` before refreshing. `options` uses the directory when present, falling back to the caller's directory exactly as now. Add `childOf(entry, label)` returning the projected child for a tab label. Checkpoint: `$janissary/scripts/run.mjs check-diff`.
3. **Manager exposure.** In `src/remote/manager.ts`, add `projectedChildOf(label)` that resolves the label's entry and asks `childTabs.childOf`. Checkpoint: `$janissary/scripts/run.mjs check-diff`.
4. **Port root.** In `src/mcp/remote-file-port.ts`, resolve `root` from `managers.remote.projectedChildOf(label)?.directory` for a projected child, keeping the current expression otherwise. Checkpoint: `$janissary/scripts/run.mjs check-diff`.
5. **Executor refusal.** In `src/mcp/file-executor.ts`, add the exported `CHILD_WORKSPACE_UNAVAILABLE` message and the `navigatorServesRoot(workspaceDir, root)` lexical containment check, then refuse a projected child's `open`/`edit` with that message when its directory is not yet recorded or the navigator cannot serve it. Keep `REMOTE_UNAVAILABLE` for an ordinary unavailable remote tab. Checkpoint: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/remote/attach.test.ts` (projection regression): "projects a child from the Attach inventory with its own run directory" sends a `session-state-result` whose child process carries `cwd: '/remote/run-1'`, then asserts `projectedChildOf` names that directory, `setCwd` was called with it, and `remoteFileToolPort(...).root` is `/remote/run-1`, not the entry's `/remote/work`. "never roots a projected child's file port at the caller workspace before its run directory is known" sends a live `child-created` frame, then asserts the child is projected with no directory and the port is `undefined` even though the entry has a workspace.
- `src/remote/serve-mcp.test.ts` (far side): "describes the delegated child's run clone as its process cwd" launches a child and asserts the Attach inventory entry for `run-1` has `cwd` equal to the leased clone path and not the process table's `/remote/workspace` root.
- `src/remote/mcp-relay.test.ts`: extend `remoteFileFixture`'s fake `managers.remote` with `projectedChildOf` and `workspaceOf`, keep the existing ordinary-remote test passing unchanged, and add "refuses a projected child's file call when the navigator serves only the caller workspace", asserting `CHILD_WORKSPACE_UNAVAILABLE` is answered with no file read.

## Out of scope

- Threading a per-session root into the far-side navigator (`RemoteFileNavigators`) so it can genuinely serve the child's run clone. The work item itself records this as remaining: "the remote navigator still has to serve a session rooted there, so a mis-rooted session remains possible until that root is threaded through."
- Any change to child projection frames, protocol version, or the fields they carry.
- Carrying the directory on live `child-created` frames; the live projection keeps its caller-derived tab directory until an Attach inventory names the run clone.

## Verification

`$janissary/scripts/run.mjs check-diff` for the automated gate, then a manual check: from a near-side session attached to a far host with a projected delegated child, call `open` on that child's tab with a path that exists only in the caller's workspace and confirm the answer is `CHILD_WORKSPACE_UNAVAILABLE` and no editor opens on the caller's copy. After an attach that supplies the child's `cwd`, confirm the projected tab's cwd reads the run clone and the port root follows it. A missing refusal, or an editor opening the caller's file, shows the fix is incomplete.
