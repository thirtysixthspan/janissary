<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Root a projected remote delegated child's file tools at its own run clone instead of the caller's workspace.

Existing Issue: For a delegated child projected onto the near side, relayed `open` and `edit` calls are rooted by `src/mcp/remote-file-port.ts` at the caller entry's workspace directory, while the child process actually runs in its own `RemoteRunClones` clone, so the child's file calls resolve against a different checkout than the one it sees. Severity: 6/10

Existing Risk: 6/10 - The child can open or save a file in the caller's clone instead of its own, silently editing the wrong working tree while the child's clone stays unchanged.

Proposal Risk: 2/10 - The file call would name the child's own tree, though the remote navigator still has to serve a session rooted there, so a mis-rooted session remains possible until that root is threaded through.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "root a projected delegated child's file tools at its run clone". In `src/remote/serve-delegation-launch.ts` set `cwd: directory` on the delegated child's `SpawnFrame`, so `RemoteProcessState.cwd` (`src/remote/process-state.ts`, validated in `src/remote/frame/decode-sessions.ts`) reports the run clone and the Attach inventory carries it. In `src/remote/child-tabs.ts` record that cwd with the projected child and expose it for the tab. In `src/mcp/remote-file-port.ts` root the port at the recorded child directory when the tab is a projected delegated child, instead of `entry.workspaceDir`, and in `src/mcp/file-executor.ts` refuse `open`/`edit` for such a tab with an explicit message if the far-side navigator cannot open a session rooted there, rather than resolving against the caller's workspace. Keep ordinary remote and joined tab behavior unchanged. Add a projection regression test in `src/remote/attach.test.ts` and a far-side delegation test in `src/remote/serve-mcp.test.ts` proving a projected child's file call never names the caller's workspace root.
