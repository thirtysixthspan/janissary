<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Run the OpenCode private-session model selection and measurement for a far-side delegated child before its first prompt, as the local launch does.

Existing Issue: `RemoteRunLaunch.spawnChild` starts delivery immediately after the running transition for every harness, and only `LocalLaunch` calls `openCodeSessionFor` and `selectOpenCodeSession`, so an OpenCode child launched on a remote host never applies or verifies its model through its private session even though the design requires the measured read-back and the harness spec describes that selection without limiting it to local children. Severity: 5/10

Existing Risk: 4/10 - A remote OpenCode child can run a model the caller never requested while the run record still reads as running, and its first prompt is delivered without the selection gate the local path guarantees.

Proposal Risk: 2/10 - Once wired, a slow or missing OpenCode session becomes a failed run with a reason instead of a silent mismatch; the residual cost is a bounded discovery timeout on a slow TUI.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "apply and verify the OpenCode child model on the far host". Generalize `openCodeSessionFor` in `src/harness/delegation/opencode-session.ts` so its terminal-liveness check and cwd lookup can be supplied as a small adapter instead of only `managers.pty` and `managers.tab`. In `src/remote/serve-delegation-launch.ts`, build that adapter from the far-side process table (the process id is live while `processes.states()` holds it, and the run clone directory is already in `this.directories`) and, in `spawnChild`, when the harness is `opencode` and a model was requested, await the same `selectOpenCodeSession` before `new Delivery(...).start()`, settling the run failed with the refusal or error text and killing the process on failure exactly as `LocalLaunch.failSelection` does. A late result must change nothing and the selection promise must carry a rejection handler. Add `src/remote/serve-mcp.test.ts` cases that launch an OpenCode child with a model through an injected OpenCode API runner and assert the model is applied and measured before the first prompt reaches the child, plus one where the measured model disagrees and the run settles failed.
