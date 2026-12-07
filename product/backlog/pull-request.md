<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Reconcile the remote server spec's run-clone lifetime statements with the reconnect-window cancellation it now documents.

Existing Issue: `product/specs/remote-server.md` now says a reconnect-window expiry cancels every outstanding run and releases its run clone, while its channel-lifetime section still says additional run clones are never released when a channel ends and its Run clones section says a detached far side keeps its run clones on disk until it shuts down. Severity: 5/10

Existing Risk: 5/10 - A reader trusting the older statements expects delegated runs and their clones to survive a lost link or Detach indefinitely, when the run host cancels them after 60 seconds and the work is lost; the contradiction also misleads whoever investigates a released clone or plans a detach.

Proposal Risk: 1/10 - After reconciliation the documented lifetime matches the code; the residual uncertainty is only how precisely the shutdown-time ownership of already-finished clones is described.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "reconcile the remote-server run-clone lifetime with the reconnect window". In `product/specs/remote-server.md`, update the channel-lifetime paragraph "Any additional run clones ... never released when a channel ends" and the Run clones paragraph ending "A far side that outlives a lost channel therefore keeps its run clones on disk until it shuts down" so they agree with the new "Delegated runs on the far side" paragraph and the code: a lost link or an intentional Detach starts the shared 60-second window in `src/harness/delegation/run-link.ts`, wired by `RemoteDelegation.linkChanged` in `src/remote/serve-delegation.ts`; on expiry `RunService.cancelAll` cancels the outstanding runs, which stops their children and releases each run clone through `RemoteRunLaunch`'s lease release in `src/remote/serve-delegation-launch.ts` when the process finishes, or through the workspace request's cancel while it is still provisioning. Keep what remains true: the far-side workspace and clone service keep running while the session is parked, and what is still owned at shutdown is drained there. `src/remote/serve-processes.test.ts` pins the provisioning case and must keep passing.
