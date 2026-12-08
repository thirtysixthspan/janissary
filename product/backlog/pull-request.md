<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request


* Correct the pull request description's claim that an OpenCode child's model variant is applied and read back through its private session, which no launch can request.

Existing Issue: The description's design-decisions paragraph says the OpenCode child's model variant is applied through its own private session and read back, but `admitLaunch` refuses every OpenCode effort because both production run services supply `variantsFor` as a function returning undefined, so `selectOpenCodeSession` only ever receives an undefined effort. Severity: 3/10

Existing Risk: 3/10 - A reader plans around an OpenCode effort capability that cannot be requested, and the variant branch of the session adapter is never exercised by a real launch.

Proposal Risk: 1/10 - Correcting the description makes the limitation explicit, but OpenCode effort stays unavailable until a launch surface can enumerate the model's variants.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "correct the description's OpenCode variant claim". Rewrite that clause of the description to say the OpenCode child's model is applied through its private session and the measured model is read back, and that an OpenCode effort is refused at admission today because neither host enumerates model variants. Keep the `effort` field documented as the effort for Claude and Codex and as a variant only when the launching surface can validate it, matching `src/mcp/tools.ts` and `src/harness/delegation/admission.ts`. Add a sentence to the `selectOpenCodeSession` doc comment in `src/harness/delegation/opencode-session.ts` noting that admission refuses OpenCode effort until a surface supplies a variant list, so the adapter applies only the model in production. Change no launch behavior and leave the existing admission and session-selection tests in `src/harness/delegation/run.test.ts` passing unchanged.


* Root a projected remote delegated child's file tools at its own run clone instead of the caller's workspace.

Existing Issue: For a delegated child projected onto the near side, relayed `open` and `edit` calls are rooted by `src/mcp/remote-file-port.ts` at the caller entry's workspace directory, while the child process actually runs in its own `RemoteRunClones` clone, so the child's file calls resolve against a different checkout than the one it sees. Severity: 6/10

Existing Risk: 6/10 - The child can open or save a file in the caller's clone instead of its own, silently editing the wrong working tree while the child's clone stays unchanged.

Proposal Risk: 2/10 - The file call would name the child's own tree, though the remote navigator still has to serve a session rooted there, so a mis-rooted session remains possible until that root is threaded through.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "root a projected delegated child's file tools at its run clone". In `src/remote/serve-delegation-launch.ts` set `cwd: directory` on the delegated child's `SpawnFrame`, so `RemoteProcessState.cwd` (`src/remote/process-state.ts`, validated in `src/remote/frame/decode-sessions.ts`) reports the run clone and the Attach inventory carries it. In `src/remote/child-tabs.ts` record that cwd with the projected child and expose it for the tab. In `src/mcp/remote-file-port.ts` root the port at the recorded child directory when the tab is a projected delegated child, instead of `entry.workspaceDir`, and in `src/mcp/file-executor.ts` refuse `open`/`edit` for such a tab with an explicit message if the far-side navigator cannot open a session rooted there, rather than resolving against the caller's workspace. Keep ordinary remote and joined tab behavior unchanged. Add a projection regression test in `src/remote/attach.test.ts` and a far-side delegation test in `src/remote/serve-mcp.test.ts` proving a projected child's file call never names the caller's workspace root.
