<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Resolve a nested delegated child's caller by run identity so its projected tab joins its direct parent's group and working directory.

Existing Issue: When a delegated child launches its own child, the far side names the parent child's process id as the new child's caller, but `RemoteChildTabs.callerTab` resolves callers only by near-side tab label and then falls back to the entry's launch label, so the grandchild is attached to the root caller and takes the root's working directory when the Attach inventory has not named its run clone. Severity: 3/10

Existing Risk: 3/10 - Nested delegation, a promised capability, renders a misleading tab: a user who moved the parent child to another group sees the grandchild reappear beside the root, and the grandchild's tab starts in the root's directory rather than its parent's clone.

Proposal Risk: 1/10 - The lookup change only affects labels that already represent projected children; if the far-side process id ever stopped equaling the run id the new lookup would simply miss and the current fallback would apply.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "resolve a nested delegated child's caller by run identity for its projected tab". In `src/remote/child-tabs.ts`, `callerTab(entry, caller)` tries `managers.tab.byLabel(caller)` and then `byLabel(entry.launchLabel)`. The far side sends the launching harness's process id, and `RemoteRunLaunch.spawnChild` sets a delegated child's process id to its run id, which is exactly the key of the `projected` map, so first look up `this.children(entry).get(caller)` and, when found, return `managers.tab.byLabel(projected.label)`. The resolved tab feeds both `group`/`groupColor` and the `cwd` fallback in `options`, so the nested tab joins its direct parent's group and starts from the parent's directory. The top-level case is unchanged because a top-level caller is a process, not a projected run, so the new lookup misses and the launch-label fallback still runs. Add one case to the delegated-child projection tests in `src/remote/attach.test.ts` that projects a first child, moves its tab to a group different from the root's, then sends a second `child-created` whose `caller` is the first child's process id, asserting the second tab takes the first child's group and cwd. The existing projection tests must keep passing.


* Contain a failing PTY write in the delegated delivery and caller-write loops so a run's prompt queue never wedges and the error cannot escape a timer.

Existing Issue: `Delivery.tick` and `CallerWriteQueue.tick` set their in-flight latch before calling `typeIntoHarness`, and neither catches a synchronous PTY write failure, so the latch stays set with no written timestamp and the exception propagates out of a timer; the write boundary releases its own lease, but the queue never takes another prompt. Severity: 5/10

Existing Risk: 5/10 - A PTY that disappears during a paste leaves the run's follow-ups undelivered forever and can take the whole Janissary process down through an uncaught exception, which the repository's own input test treats as a realistic failure.

Proposal Risk: 2/10 - After the fix the write can still be lost, but the documented drop policy applies (the turn is released) and the run keeps delivering its remaining prompts; the residual risk is a partially written paste that no capture can settle.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "contain a failing PTY write in the delegated delivery loops". In `src/harness/delegation/delivery.ts` `Delivery.tick` and `src/harness/delegation/caller-writes.ts` `CallerWriteQueue.tick`, wrap the `typeIntoHarness` call in `try`/`catch`: on a throw reset `inFlight` (and `writtenAt` in the caller queue), leave the prompt dropped rather than re-queued because the plan's out-of-scope note says retry policy belongs to the caller, and re-kick the loop so the next prompt can start. Also close the delayed-submit hole in `src/harness/input.ts`: both the boundary and no-boundary branches schedule the Enter in a `setTimeout` that can throw, so catch that error there and report it through the existing `onDropped` callback instead of rethrowing from the timer. Add a case to `src/harness/delegation/delivery.test.ts` where `pty.input` throws on the paste and on the submit, asserting `delivery.inFlight` is false afterwards and a later prompt is still delivered, and keep the existing boundary tests passing.


* Run the OpenCode private-session model selection and measurement for a far-side delegated child before its first prompt, as the local launch does.

Existing Issue: `RemoteRunLaunch.spawnChild` starts delivery immediately after the running transition for every harness, and only `LocalLaunch` calls `openCodeSessionFor` and `selectOpenCodeSession`, so an OpenCode child launched on a remote host never applies or verifies its model through its private session even though the design requires the measured read-back and the harness spec describes that selection without limiting it to local children. Severity: 5/10

Existing Risk: 4/10 - A remote OpenCode child can run a model the caller never requested while the run record still reads as running, and its first prompt is delivered without the selection gate the local path guarantees.

Proposal Risk: 2/10 - Once wired, a slow or missing OpenCode session becomes a failed run with a reason instead of a silent mismatch; the residual cost is a bounded discovery timeout on a slow TUI.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "apply and verify the OpenCode child model on the far host". Generalize `openCodeSessionFor` in `src/harness/delegation/opencode-session.ts` so its terminal-liveness check and cwd lookup can be supplied as a small adapter instead of only `managers.pty` and `managers.tab`. In `src/remote/serve-delegation-launch.ts`, build that adapter from the far-side process table (the process id is live while `processes.states()` holds it, and the run clone directory is already in `this.directories`) and, in `spawnChild`, when the harness is `opencode` and a model was requested, await the same `selectOpenCodeSession` before `new Delivery(...).start()`, settling the run failed with the refusal or error text and killing the process on failure exactly as `LocalLaunch.failSelection` does. A late result must change nothing and the selection promise must carry a rejection handler. Add `src/remote/serve-mcp.test.ts` cases that launch an OpenCode child with a model through an injected OpenCode API runner and assert the model is applied and measured before the first prompt reaches the child, plus one where the measured model disagrees and the run settles failed.


* Return the documented "needs a delegated child session" refusal when a far-side caller-routed question has no resolved caller identity.

Existing Issue: `RemoteDelegation.callerQuestion` passes `remoteCaller(identity)`, which is undefined for a shared-token call, into `waitForCallerAnswer`, whose first check answers `audience caller needs a delegated child tab.`; the spec says a call with no resolved caller identity answers `audience caller needs a delegated child session.` while the tab message is for an identity that has no child run. Severity: 2/10

Existing Risk: 2/10 - A caller using the shared token on a remote host is told its tab is wrong when the real problem is that it presented no delegation identity, sending it to inspect a tab that is not at fault.

Proposal Risk: 1/10 - The two messages are already constants; the risk is only that a future no-run case gets the session wording by mistake, which a test pins.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "return the no-caller message for a far-side caller question". In `src/remote/serve-delegation.ts`, resolve `const caller = remoteCaller(identity)` before calling `waitForCallerAnswer`, and when it is undefined answer the question tool with the same no-caller text the local executor uses (`QUESTION_ERROR.noCaller` in `src/mcp/question-tool.ts`, `audience caller needs a delegated child session.`) instead of passing undefined through. Keep `waitForCallerAnswer`'s tab message for a resolved caller that owns no run. Add a `src/remote/serve-mcp.test.ts` case calling the far-side question executor with `audience: 'caller'` and no identity and asserting the session message. Existing far-side caller-question tests must keep passing.
