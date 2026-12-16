# fix(remote): launch a nested child's metadatabar actions in its own workspace

**Complexity: 6/10** — ~200 added production lines across 16 files, 6 requirements, 11 test scenarios (p=6.28)

## Goal

When a nested tab is shown — a delegated child projected from a remote host under its caller — the file navigator, shell, and diff icons in its metadatabar launch with respect to the child tab's own run-clone workspace, not the parent caller's workspace. Today the client correctly names the child tab (`web/src/harness/harness-tab-intents.ts:47`), but every server-side resolution of that label lands on the shared remote entry: the file navigator roots at `workspaceOf(childLabel)`, which is the entry workspace the caller owns (`src/file-navigator/open.ts:83`, `src/remote/manager.ts:125`); a joined shell starts at the entry workspace because the child's clone is not inside it (`src/plugins/launch-tab-remote-reuse.ts:72`); and the diff tab reads the entry workspace's change set (`src/plugins/origin-workspace-records.ts:22`). The child's run-clone directory is already known near-side (`RemoteManager.projectedChildOf`, `src/remote/manager.ts:250`) and already wins for the metadata row's workspace name and for MCP file-port roots (`src/mcp/remote-file-port.ts:21`). This plan extends that same precedence to the three launch actions, including the far-side serving a navigator/diff session rooted in the child's clone.

## Requirements

1. With a nested projected child shown, the file-navigator icon opens (or retargets) a navigator rooted at the child's run-clone directory, showing the child's files, with the child clone as its upper boundary.
2. With a nested projected child shown, the new-shell icon opens a shell whose terminal starts in the child's run-clone directory.
3. With a nested projected child shown, the diff icon opens the diff tab for the child's run clone: the change set is read from the child clone, and opening a changed file materializes it from the child clone.
4. When the child's run-clone directory is not yet known, all three actions behave exactly as today (the caller's entry workspace), so no action breaks while a child is still projecting.
5. The far side serves an explicitly rooted filesystem session only when the requested root lies under its workspace base; a root outside that base opens no session and its requests are refused.
6. Ordinary local tabs, ordinary remote tabs, and a remote tab's own metadatabar actions are unchanged.

## Design decisions

- The projected child's directory, when known, is that tab's workspace for every launch resolution — the one precedence the metadata row (`src/tab/view-operations.ts:41`) and the MCP file port (`src/mcp/remote-file-port.ts:25`) already apply. It is read through `managers.remote.projectedChildOf(label)?.directory`, never stored on the tab record, because the record's `workspaceDir` field means a local clone.
- A remote filesystem session may carry its own root. The near-side port is constructed with that root, sends it on `filesystem-open`, and maps paths relative to it; the far side scopes that session's operations, watchers, and git reads to it. One root per session keeps the existing containment gate (`src/remote/serve-file-navigator.ts:131`) meaningful without a second path rule per operation.
- The far side validates a requested session root against its workspace base (the directory holding every clone), not against the entry workspace: a child's clone is a sibling of the entry clone under that base, so entry containment would refuse exactly the roots this feature needs.
- The diff tab's own root travels with its reads. The change-set reader already receives the tab's root (`src/plugins/diff/tab-state.ts:26`); the remote reader forwards it, and remote file materialization takes it as an optional argument, so a diff tab rooted in a child clone reads and materializes from there while every other remote diff tab is untouched.
- No protocol version bump: `filesystem-open` gains an optional `root` field whose absence means today's entry root, following the note at `src/remote/protocol.ts:304` for optional fields a peer that never heard of them simply leaves out.

## Preserved behavior

1. An ordinary remote source's navigator still re-roots onto the entry workspace when its handshake settles — `re-roots onto the workspace once the handshake settles` in `src/file-navigator/open.test.ts` must keep passing, guarding against a child's session root leaking into the ordinary remote path.
2. A far-side filesystem request naming a path outside its session root is still refused without running — `refuses a glob-paths dir that escapes the workspace as an error` in `src/remote/serve-file-navigator.test.ts` must keep passing, guarding the containment gate the per-session root reuses.
3. `originTab()` with no label still answers the invoking tab — `still answers the invoking tab when called with no label` in `src/plugins/context.test.ts` must keep passing, guarding against the projected-child precedence changing ordinary origins.
4. The harness metadata row still dispatches all three actions with the shown tab's label — `dispatches openFileNavigatorFor with the tab label when the metadata button is clicked` (and its shell/diff siblings) in `web/src/harness/HarnessTab.test.tsx` must keep passing; this plan changes no client code.

## Assumptions

1. `src/remote/manager.ts:250` — `projectedChildOf(label)` returns the projected child with its optional `directory`, and is undefined for an ordinary tab; it is the one near-side source for a child's run clone.
2. `src/remote/child-tab-options.ts:18` — a projected child's tab cwd starts at its run-clone directory when the frame carries one, so the child's cwd and `projectedChildOf().directory` agree once known.
3. `src/remote/serve-provision.ts:111` — the far side constructs its file navigators with the entry clone; that clone's parent directory is the workspace base holding sibling clones, including a child's run clone.
4. `src/file-navigator/remote/port-paths.ts:6` — the near-side port maps every path relative to the workspace its `ready` promise resolves, so construction with a session root can map relative to that root instead.
5. `src/plugins/diff/session.ts:102` — a remote workspace diff tab is built from the join's `start.workspaceDir` when present; the origin workspace the diff plugin resolved is available on the same call.

## Existing functionality

1. `src/tab/view-operations.ts:41` — `projectedWorkspaceOf: (label) => managers.remote.projectedChildOf(label)?.directory` already resolves a projected child's clone for display; the launch resolutions reuse the same accessor.
2. `src/mcp/remote-file-port.ts:21` — `remoteFileToolPort` already roots a projected child's port at `child.directory` ahead of the entry workspace; the metadatabar navigator follows it.
3. `src/file-navigator/open.ts:112` — `updateRemoteRoot` already re-roots a waiting navigator onto a resolved root and boundary after the handshake; a session root plugs into it as the resolved value.
4. `src/plugins/diff/tab-state.ts:26` — `ChangeSetReader` already hands the remote reader the tab's root; only the remote reader's forwarding is missing.

## Implementation steps

1. **Origin workspace precedence.** In `src/plugins/origin-workspace-records.ts`, `remoteWorkspace` returns the projected child's directory (label and `$workspace/<name>` display derived the way `channelWorkspace` derives them) ahead of the channel workspace, so the diff plugin's origin, and every other `originTab()` reader, resolves a projected child to its own clone. Build command: `$janissary/scripts/run.mjs check-diff`.
2. **Session-rooted remote port.** In `src/remote/protocol-frames.ts` add the optional `root` to `filesystem-open`; decode it in `src/remote/frame/decode-filesystem.ts`; extend the note in `src/remote/protocol.ts`. In `src/file-navigator/remote/port.ts` accept an optional session root, map paths relative to it, and send it on `filesystem-open`. Build command: `$janissary/scripts/run.mjs check-diff`.
3. **Far-side session roots.** In `src/remote/serve-file-navigator.ts` track each session's root (default the entry root), validate an explicit root against the workspace base passed at construction (defaulting to the entry root's parent, which is the base in the real layout), and scope dispatch, refusal, watchers, git, and paste sources to the session root. Pass the base from `src/remote/serve-provision.ts` and the frame's root from `src/remote/serve.ts`. Build command: `$janissary/scripts/run.mjs check-diff`.
4. **File navigator root.** In `src/file-navigator/open.ts`, when the source label is a projected child with a known directory, root the navigator there: fresh opens carry it as the session root, boundary, and post-handshake root; retargets re-root there with a session-rooted port. Without a known directory the existing entry-workspace path is unchanged. Build command: `$janissary/scripts/run.mjs check-diff`.
5. **Joined shell cwd.** In `src/plugins/launch-tab-remote-reuse.ts`, accept the source tab's cwd as the joined tab's start directory when it equals the source's projected-child directory, beside the existing inside-the-entry-workspace check. Build command: `$janissary/scripts/run.mjs check-diff`.
6. **Diff root plumbing.** Prefer the origin workspace directory over the join's start directory when building a remote workspace diff tab (`src/plugins/diff/session.ts`); forward the tab root through the remote change-set reader (`src/plugins/diff/session.ts`, `src/plugins/diff/remote-change-set.ts`, `src/plugins/api-remote-workspace.ts`); make `readWorkspaceChangeSet` and `materializeRemoteFile` root-aware in `src/plugins/remote-capabilities.ts` with session-rooted ports from `src/plugins/remote-resources.ts`; pass the tab root from `src/plugins/diff/tab-state.ts` when materializing. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/file-navigator/open.test.ts`: a remote source whose `projectedChildOf` names a directory opens its navigator rooted there with that directory as boundary and session root, on both the fresh and retarget paths (requirements 1 and 4); a remote source with no projected child keeps the existing re-root behavior (requirement 6, preserved behavior 1).
- `src/remote/serve-file-navigator.test.ts`: a session opened with a root under the workspace base serves that root's listing and git metadata (requirements 1 and 3); a session opened with a root outside the base is never opened and its requests are refused (requirement 5); a session opened without a root behaves as today (requirement 6).
- `src/file-navigator/remote/port.test.ts`: a port constructed with a session root sends `filesystem-open` carrying it and maps a read-directory path relative to that root (requirement 1).
- `src/remote/protocol.test.ts`: the `filesystem-open` frame round-trips its optional root (requirement 5).
- `src/plugins/context.test.ts`: `originTab('child')` for a projected child answers the child's directory as its workspace while the caller's own origin still answers the entry workspace (requirements 3 and 6, preserved behavior 3).
- `src/plugins/launch-tab-remote.test.ts` (or the joined-launch cases beside it): a joined tab launched from a projected child starts at the child's directory even though it is outside the entry workspace (requirement 2).
- `src/plugins/diff/remote-change-set.test.ts`: the remote reader forwards the tab root to `readWorkspaceChangeSet` (requirement 3).
- `src/plugins/diff/activate.test.ts`: a remote workspace diff opened from a child-shaped origin is rooted at the origin's directory, not the join's entry directory (requirement 3).

## Out of scope

- The transcript icon on a nested tab (the next backlog issue) and the MCP file tools' existing refusal for a child clone outside the entry workspace (`src/mcp/file-executor.ts:59`) keep their current behavior.
- A shell launched from the child keeps the entry workspace as its payload workspace record, as every joined shell does today; only its starting directory is the child's clone.
- The `files in <tab>` command's root resolution (`src/file-navigator/remote-cwd.ts`) is unchanged; this plan covers the metadatabar actions the issue names.

## Verification

Build with `$janissary/scripts/run.mjs check-diff` after each step. Manual check: on a remote session, launch a delegated child so it nests under its caller, show the child, and press each icon — the file navigator opens at the child's clone (its header names the child's workspace, and a file created by the child is listed), the new shell's prompt starts inside the child's clone directory, and the diff tab lists the child's changes rather than the caller's; showing the caller again and pressing the same icons reaches the caller's workspace exactly as before.
