<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Cover the untested branches of the new post-spawn child stop, so the suite fails if a live run's handle is dropped or a rejected spawn after cancellation goes unstopped.

Existing Issue: The only coverage of the post-spawn stop is a cancelled run whose spawn resolves, so the suite still passes if provision stops the child unconditionally after a successful spawn, and it has no case at all for a spawn that registers a handle and then rejects after the run was already cancelled. Severity: 3/10

Existing Risk: 4/10 - A later edit that drops the terminal-status condition would stop every freshly spawned child in normal use with no failing test, and a refactor that moves the check into the success path would silently reopen the rejected-spawn orphan window the check was placed after the catch to close.

Proposal Risk: 1/10 - The new assertions pin branches that are already correct, so behavior cannot get worse; the rejected-spawn case still depends on the hook registering its handle before it throws, which the test itself supplies.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "pin both sides of the post-spawn child stop". In src/harness/delegation/run.test.ts, extend "spawns the child once the workspace is ready and stops it on a later cancel" to assert immediately after awaiting provision that record.stopChild is still defined and the recorded stop list is empty, so an unconditional stop fails there; the later cancel must then produce exactly one stop. Add a case beside "stops a child whose spawn finishes after the run was cancelled" whose spawnChild assigns a recording handle, awaits a deferred, and then throws: cancel the run while the spawn is pending, resolve the deferred, await provision, and assert the record stays cancelled and the handle ran exactly once. Both cases exercise the terminal-status check that follows the spawn try/catch in RunLifecycle.provision; no production change is expected, and every existing failure-path case must keep passing.
