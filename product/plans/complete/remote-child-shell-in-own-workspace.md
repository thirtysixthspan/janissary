# fix(remote): open a nested child's new shell in the child's own workspace

**Complexity: 5/10** — ~60 added production lines, 6 files, 7 requirements (p=5.67)

## Goal

When a nested delegated child projected from a remote host is shown, the new-shell button in its metadatabar opens a shell tab in the child's own run-clone workspace, not the parent caller's entry workspace. The earlier nested-child launches fix made the near side ask for the child's directory as the joined shell's start directory, but the shell still lands in the parent: the far side resolves any shell working directory outside the entry workspace back to the entry root and confines the terminal to the entry workspace, and the near side still records the entry workspace as the joined shell's workspace. This plan completes that path end to end — far-side place resolution under the workspace base, the joined tab's workspace record, and the near-side terminal confinement that routes the spawn — so the shell the button opens starts in, is confined to, and is recorded against the child's clone.

## Requirements

1. With a nested projected child shown and its run-clone directory known, the metadatabar new-shell button opens a shell whose terminal starts in the child's run-clone directory on the remote host.
2. That shell tab's workspace is the child's clone: its recorded workspace directory names the child clone, and the terminal is confined to the child clone on the far side rather than to the caller's entry workspace.
3. When the source tab's working directory lies inside the child's run clone, the opened shell starts in that directory, still in the child's workspace.
4. Until the child's run-clone directory is known, the button behaves exactly as today against the caller's entry workspace.
5. The far side accepts a shell start directory only inside its entry workspace or inside a sibling clone under the workspace base (the entry clone's parent directory); a directory outside the base, or the base itself, still starts at the entry workspace root confined to the entry workspace.
6. An ordinary remote tab that is not a projected child keeps today's behavior: the new shell starts at the source directory when it lies inside the entry workspace, otherwise at the entry root, in the entry workspace.
7. Local tabs, including a local delegated child with its own clone, are unchanged.

## Design decisions

- The projected child's directory, when known, is the joined shell's workspace as well as its start directory — the same precedence `remoteWorkspace` already applies for a projected child, extended from the start directory (the earlier fix) to the workspace the launch records and confines to.
- The far side derives both the start directory and the confinement workspace from the requested shell directory against the workspace base, mirroring the file-navigator session roots: inside the entry workspace is the entry clone, inside a sibling clone under the base is that clone, anything else is the entry workspace. No new wire field: the spawn frame already carries the requested `cwd`.
- The near-side confinement accepts the child's directory when it is the source tab's remote workspace — the labelled remote workspace of the opening tab still matches first for ordinary joins, and the source tab's remote workspace is consulted only when the requested directory names it and a preset label is known to route the spawn remotely.
- No protocol version bump: the far side's acceptance widens within the existing optional `cwd` field, following the optional-field note in the remote protocol.

## Preserved behavior

1. A joined shell from an ordinary remote source still starts in the source cwd when it is inside the remote workspace — `starts a joined shell in the source cwd when it is inside the remote workspace` in `src/plugins/launch-tab-remote.test.ts` must keep passing, guarding against the child precedence leaking into ordinary remote joins.
2. A far-side shell directory outside the workspace base still falls back to the entry workspace root — `falls back to the workspace when a shell cwd escapes it` in `src/remote/serve-processes.test.ts` must keep passing (with its escape path moved outside the base), guarding against accepting arbitrary host directories.
3. `originTab()` with no label still answers the invoking tab — `still answers the invoking tab when called with no label` in `src/plugins/context.test.ts` must keep passing, guarding against the workspace precedence changing ordinary origins.
4. The harness metadata row still dispatches `launchShellFor` with the shown tab's label — `dispatches launchShellFor with the tab label when the launch-agent button is clicked` in `web/src/harness/HarnessTab.test.tsx` must keep passing; this plan changes no client code.

## Assumptions

1. `src/remote/serve-processes-cwd.ts:4` — `processShellCwd` returns the requested directory only when `containedAbsolute(workspaceDir, cwd)` holds and otherwise the entry workspace; this clamp is why the earlier fix's start directory never took effect far-side.
2. `src/plugins/launch-tab-remote-reuse.ts:72` — the joined launch reads `managers.tab.cwdOf(sourceLabel)` and `managers.remote.projectedChildOf(sourceLabel)?.directory` at `:76`; the child's tab cwd equals its clone directory once the directory is known.
3. `src/plugins/origin-workspace-records.ts:24` — `remoteWorkspace` already answers a projected child's directory ahead of the channel workspace, so the origin the shell plugin reads already names the child clone.
4. `src/remote/serve-file-navigator.ts:31` — a remote filesystem session's workspace base defaults to `path.dirname(root)` and an explicit root must lie under it; `src/remote/serve-provision.ts:116` passes `workspacePath('')` as that base in production.
5. `src/remote/protocol-spawn-frame.ts:37` — the spawn frame's optional `cwd` already carries the requested shell directory far-side.
6. `src/tab/manager.ts:224` — `remoteWorkspaceOf(label)` answers `managers.remote.workspaceOf(label)`, the entry workspace, for every label on the channel today.

## Existing functionality

1. `src/plugins/origin-workspace-records.ts:24` — `remoteWorkspace` resolves a projected child to its own clone ahead of the entry workspace; the launch resolutions reuse the same precedence.
2. `src/remote/serve-file-navigator.ts:51` — `serveRoot` validates an explicit session root against the workspace base and refuses the base itself; the shell place resolution follows the same boundary.
3. `src/plugins/launch-tab-remote-reuse.ts:76` — the joined launch already admits the child's directory as the start directory beside the inside-the-entry check; this plan extends that admission to the workspace record and drops the equality condition on the source cwd.
4. `src/tab/terminal-workspace.ts:24` — `terminalConfinement` routes a terminal remotely when the requested workspace matches the labelled remote workspace; the source tab's remote workspace joins that match under the conditions above.

## Implementation steps

1. **Far-side shell place.** In `src/remote/serve-processes-cwd.ts`, add a resolution that returns both the start directory and the confinement workspace for a requested shell directory: inside the entry workspace is the entry clone; otherwise a directory strictly under the workspace base is the sibling clone holding it (the base's first path segment below the base); anything else is the entry workspace root in the entry workspace. In `src/remote/serve-processes.ts`, `RemoteProcesses` gains a workspace base defaulting to the entry workspace's parent, and a shell spawn uses the resolution for both its cwd and its spawn workspace while non-shell spawns keep the options workspace or the entry. In `src/remote/serve-provision.ts`, pass `workspacePath('')` as the base beside the file navigators' base. Build command: `$janissary/scripts/run.mjs check-diff`.
2. **Joined workspace precedence.** In `src/plugins/launch-tab-remote-reuse.ts`, when the source is a projected child with a known directory, the joined factory's workspace is that directory and the start directory is the source cwd when it lies inside the child clone, otherwise the child directory; without a known directory the entry workspace and today's inside-the-entry rule are unchanged. Build command: `$janissary/scripts/run.mjs check-diff`.
3. **Confinement source match.** In `src/tab/manager.ts`, `remoteWorkspaceOf` answers a projected child's directory ahead of the entry workspace for its label. In `src/tab/openers.ts`, the resource window also resolves the source tab's remote workspace and uses it for confinement when the requested directory names it and a preset label is known; every other case keeps the labelled remote workspace match. Build command: `$janissary/scripts/run.mjs check-diff`.
4. **Specs.** Update the remote shell spawn paragraph in `product/specs/remote-server.md`: a requested directory in a sibling clone under the workspace base starts there confined to that clone, and a directory outside the base starts at the workspace root. Clarify in `product/specs/tabs.md` that the nested child's new shell is recorded in the child's workspace, not only that it starts there. Build command: `$janissary/scripts/run.mjs check-diff`.

## UI design

No new surface and no changed chrome. The affected surface is the existing new-shell button in the harness metadata row and the shell tab it opens: the button keeps its tooltip (`New shell in this workspace` for a workspaced tab, `Waiting for the workspace` while provisioning) and its disabled-while-provisioning state. The opened shell tab's metadata row now names the child's workspace through its existing workspaced flag and workspace display, because its recorded workspace directory is the child clone; a shell opened from the caller still names the caller's workspace exactly as before.

## Tests

- `src/remote/serve-processes.test.ts`: a shell spawn naming a sibling run clone under the base starts at that clone confined to it (requirements 1, 2 and 5); a spawn naming a directory inside that clone starts there confined to the clone (requirement 3); a spawn naming a directory inside the entry workspace is unchanged (requirement 6); a spawn naming a directory outside the base falls back to the entry root and workspace (requirement 5, preserved behavior 2).
- `src/plugins/launch-tab-remote.test.ts`: a joined launch from a projected child starts at the child's directory with the child's directory as its workspace even when the source cwd is elsewhere (requirements 1 and 2); a source cwd inside the child clone starts there (requirement 3); a projected child with no known directory keeps the entry workspace behavior (requirement 4); an ordinary remote join is unchanged (requirement 6, preserved behavior 1).
- `src/tab/opening-state.test.ts`: a plugin tab opened with a preset label from a projected-child source may spawn a remote terminal confined to the child's directory, routed over the channel (requirement 2); opening without a preset label still refuses a remote workspace (preserved behavior in `refuses a remote workspace when opening without a preset label`).
- `src/plugins/context.test.ts` and `web/src/harness/HarnessTab.test.tsx` keep passing unchanged (preserved behavior 3 and 4).

## Out of scope

- The file-navigator and diff metadatabar actions for a nested child, fixed earlier, and the transcript action.
- A sibling shell opened from a shell tab that was itself opened from the child: it joins through its own tab's channel workspace as every joined shell does today.
- Local delegated children, whose metadatabar shell already opens in the child's own clone through the origin workspace.
- Any client change: the client already names the shown child tab.

## Verification

Build with `$janissary/scripts/run.mjs check-diff` after each step. Manual check: on a remote session, launch a delegated child so it nests under its caller, show the child, and press the new-shell button — the shell prompt starts inside the child's run-clone directory, the shell tab's metadata names the child's workspace, and a file created there is the child's; showing the caller again and pressing the same button opens a shell in the caller's workspace exactly as before. Failure looks like a prompt at the caller's workspace root while the child is shown.
