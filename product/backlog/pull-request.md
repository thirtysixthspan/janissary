<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Correct the MCP server spec's claim that the `complete` action answers only a bare acknowledgement, which the tool's full result reply contradicts.

Existing Issue: `product/specs/mcp-server.md` says `send`, `answer`, `progress`, and `complete` answer an acknowledgement carrying at most the run ID and the changed field, while `complete` in `src/harness/delegation/run-action.ts` answers the full result projection with status, reason, update time, answer, and the terminal run link. Severity: 3/10

Existing Risk: 3/10 - A delegated child or a client author trusting the sentence treats `complete` as a bare acknowledgement, so the terminal status and `harness://runs/<runId>` link it returns are ignored, and a later change to the reply shape goes unnoticed because the spec never described it.

Proposal Risk: 1/10 - After the spec and code agree, the remaining risk is choosing the wrong side of the contract; the existing assertion in `src/mcp/handler.test.ts` pins the delivered result shape, so flipping it later fails a test rather than drifting silently.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "correct the spec's description of the complete action's reply". Reconcile the `harness` section of `product/specs/mcp-server.md` with `src/harness/delegation/run-action.ts`: `send`, `progress`, and `answer` return the acknowledgement from `projectHarnessAcknowledgement`, but `complete` returns `projectRunResult` of the settled record, which carries `runId`, `status`, `reason`, `updatedAt`, optional `resumeAt`, `answer`, and `runLink` once terminal. Correct the spec sentence to describe `complete` that way, since `src/mcp/handler.test.ts` already asserts `runId`, `status: completed`, `answer`, and `runLink` for it; if a bare acknowledgement is instead the intended contract, change the `complete` case in `run-action.ts` to return the acknowledgement with `answer` and update that test, but do not do both. Leave the `result` and `cancel` descriptions untouched.


* Reconcile the remote server spec's run-clone lifetime statements with the reconnect-window cancellation it now documents.

Existing Issue: `product/specs/remote-server.md` now says a reconnect-window expiry cancels every outstanding run and releases its run clone, while its channel-lifetime section still says additional run clones are never released when a channel ends and its Run clones section says a detached far side keeps its run clones on disk until it shuts down. Severity: 5/10

Existing Risk: 5/10 - A reader trusting the older statements expects delegated runs and their clones to survive a lost link or Detach indefinitely, when the run host cancels them after 60 seconds and the work is lost; the contradiction also misleads whoever investigates a released clone or plans a detach.

Proposal Risk: 1/10 - After reconciliation the documented lifetime matches the code; the residual uncertainty is only how precisely the shutdown-time ownership of already-finished clones is described.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "reconcile the remote-server run-clone lifetime with the reconnect window". In `product/specs/remote-server.md`, update the channel-lifetime paragraph "Any additional run clones ... never released when a channel ends" and the Run clones paragraph ending "A far side that outlives a lost channel therefore keeps its run clones on disk until it shuts down" so they agree with the new "Delegated runs on the far side" paragraph and the code: a lost link or an intentional Detach starts the shared 60-second window in `src/harness/delegation/run-link.ts`, wired by `RemoteDelegation.linkChanged` in `src/remote/serve-delegation.ts`; on expiry `RunService.cancelAll` cancels the outstanding runs, which stops their children and releases each run clone through `RemoteRunLaunch`'s lease release in `src/remote/serve-delegation-launch.ts` when the process finishes, or through the workspace request's cancel while it is still provisioning. Keep what remains true: the far-side workspace and clone service keep running while the session is parked, and what is still owned at shutdown is drained there. `src/remote/serve-processes.test.ts` pins the provisioning case and must keep passing.
