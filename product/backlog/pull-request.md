<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Fix the far-side question wait so an abort that lands before its listener is registered still releases the clarification.

Existing Issue: In `askCaller` in src/remote/serve-delegation.ts the prompt is enqueued and the abort listener is registered with no recheck of `signal.aborted`, so an abort in the window after `beginClarification` resolves never calls `endClarification`, the answer promise never settles, and the run stays waiting_for_input; the local counterpart in src/harness/delegation/caller-question.ts guards exactly that window after delivery. Severity: 5/10

Existing Risk: 5/10 - the MCP question call hangs, delivery and any further question stay blocked, and only the run settling or being cancelled releases it.

Proposal Risk: 2/10 - the guard closes this window, but an abort still races the answer resolution in general, so a rare interleaving could remain.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "release a far-side caller question when its request aborts before the listener is registered". In `askCaller` in src/remote/serve-delegation.ts, after the caller write queue enqueues `callerQuestionPrompt` and before `signal.addEventListener('abort', onAbort)`, check `signal.aborted`; when it is set, call `endClarification(record, questionId)`, announce the resumed state, and return the cancelled answer text the same way the unreachable branch does. Mirror the check the local `askCaller` in src/harness/delegation/caller-question.ts already performs after delivery. Add a case to src/remote/serve-mcp.test.ts that aborts the question signal from the `send` callback on the blocked child-state frame, which deterministically hits this window, and asserts the pending clarification is cleared, the run is no longer waiting_for_input, and the call resolves with the cancelled text. The existing caller-question and delivery tests cover the local path and must keep passing.


* Close the delivery-gate gap: report a pending far-side question instead of hardcoding `needsInput` to false.

Existing Issue: `remoteTerminal` in src/remote/serve-delegation-terminal.ts returns `needsInput: false` for every process, so while a far-host harness waits for an answer to a relayed question the gate in src/harness/delegation/delivery.ts sees no pending input and can write a queued follow-up into the question UI, whereas the local adapter reports `managers.questions.pendingFor(label)`. Severity: 4/10

Existing Risk: 4/10 - a follow-up prompt or caller event typed over a question panel can be taken as the answer or corrupt the composer, which is confusing but recoverable.

Proposal Risk: 2/10 - a pending flag that is never cleared would delay delivery until the question settles, so the clear path needs its own test.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "block delegated delivery while a far-side harness has a question in flight". Thread a pending-question flag from the far-side question path to the process table: in src/remote/serve-mcp-executor.ts the question executor already wraps both the caller-targeted handler and the relay, so it can mark the asking process (`identity.sourceId`) pending for the duration of the call and clear it in a finally; give src/remote/serve-processes.ts a small registry with mark/clear/read that is cleared for a process id in `finish`, and expose it through the delegation wiring so `remoteTerminal` in src/remote/serve-delegation-terminal.ts returns it as `needsInput`. The gate in src/harness/delegation/delivery.ts already treats `needsInput` as blocking, so it needs no change. Add a serve-mcp test that launches a child, starts an ordinary relayed question, queues a follow-up through the harness `send` action, and asserts the follow-up is not written while the question is pending and drains after `mcpResult`. The existing delivery tests cover the gate itself.


* Close the model-validation gap: check a delegated model against the far host's catalog instead of accepting every name.

Existing Issue: `RemoteDelegation` in src/remote/serve-delegation.ts builds its RunService with `capabilities: { isKnownModel: () => true, variantsFor: () => {} }`, so any model name is admitted on the far host while the local executor in src/mcp/executor.ts refuses one the project catalog does not know, and the child then starts with an invalid `--model`. Severity: 3/10

Existing Risk: 3/10 - a typo or a model disabled for that harness launches a child that fails or silently falls back after the caller already holds a receipt.

Proposal Risk: 2/10 - the check is the same catalog lookup the local path uses, though the far host's catalog file could lag the near side's.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "validate delegated models against the far host's model catalog". Read the catalog on the far host with `readCatalog` from src/models/catalog-file.ts, using the far host's project directory (the same `process.cwd()` default ModelCatalogManager uses) so its own override is honored, and supply `isKnownModel(harness, model)` to the RunService in src/remote/serve-delegation.ts. Keep `variantsFor` as `() => {}` exactly as the local executor keeps it, so OpenCode effort is refused the same way on both sides, and say so in a short comment. Add a serve-mcp test that an unknown model is refused with the invalid_request refusal while a catalog model still launches.


* Serialize far-side delegated writes with human input through the write boundary.

Existing Issue: `remotePty` in src/remote/serve-delegation-terminal.ts returns a HarnessPty with only `input`, so `typeIntoHarness` in src/harness/input.ts writes the paste and the delayed Enter with no boundary and keystrokes forwarded by RemoteProcesses.input can land inside that span, while the local PseudoterminalManager holds and replays them through src/harness/write-boundary.ts. Severity: 3/10

Existing Risk: 3/10 - a person typing in the same remote tab can have keys swallowed into the submitted prompt or the prompt's text land in their composer during every automated write.

Proposal Risk: 1/10 - the boundary only adds hold and replay around the existing write path, and an invalidation mistake would at worst drop held keys the way a closed PTY already does.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "hold human input during far-side delegated writes". Give RemoteProcesses in src/remote/serve-processes.ts a WriteBoundary from src/harness/write-boundary.ts whose writer performs the raw PTY write, expose it as `boundary` from `remotePty`, route external `input` frames through `boundary.hold` with the raw write as the fallback, and invalidate the entry in `kill` and `finish` next to `disposeProcessResources`. `typeIntoHarness` then acquires the lease and the hold/replay behavior matches the local manager. Add a serve-processes test that types during an in-flight delegated write and asserts the keystrokes are replayed after Enter, plus one that a finished process invalidates the boundary. The existing write-boundary and pseudoterminal-manager tests cover the boundary itself.


* Share the caller-question wait between the local and far-side adapters instead of copying it.

Existing Issue: `askCaller` in src/remote/serve-delegation.ts is a near-verbatim copy of the local `askCaller` in src/harness/delegation/caller-question.ts with only the delivery step swapped, and the copy has already lost the local abort guard, so a fix applied to one no longer reaches the other. Severity: 3/10

Existing Risk: 3/10 - every future change to the question lifecycle has to be made twice, and the two paths drift further apart with each one.

Proposal Risk: 1/10 - extracting the shared core touches a tested local path, but both existing suites keep covering it.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "extract the shared caller-question wait used by the local and far-side adapters". Move the common part of `askCaller` (target lookup, `beginClarification`, the answer promise, the abort listener with its guard, `endClarification` on abort, and the finally cleanup) into src/harness/delegation/caller-question.ts as a helper taking the record, the request, the signal, and a deliver callback that writes the prompt and reports reachability. The local `askCaller` passes its managers-based delivery and the remote one in src/remote/serve-delegation.ts passes its process-table delivery, each formatting its own result. While moving it, drop the copied `unicorn/prefer-promise-with-resolvers` disable and its stale comment, since Promise.withResolvers is used elsewhere in the codebase without one. The caller-question, delivery, and serve-mcp suites cover both callers and must keep passing.


* Pin the lease-release error path of the far-side launch with a test.

Existing Issue: `RemoteRunLaunch.spawnChild` in src/remote/serve-delegation-launch.ts releases the run clone when the child spawn rejects, but no test exercises that path, so a regression that drops the release would leak a clone silently; the new tests cover only the normal exit, teardown, and cancelled-before-start paths. Severity: 2/10

Existing Risk: 2/10 - a future edit to the spawn error handling could strand a run clone until server shutdown with nothing failing.

Proposal Risk: 1/10 - the test pins existing behavior and changes no code.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "cover the far-side launch lease release when the child spawn fails". In the run-host lease suite in src/remote/serve-processes.test.ts, add a case where the child spawn rejects (make the mocked spawnPty throw for the delegated child) and assert `runClones.release` is called once for the run's label, no clone stays tracked, and the run settles failed. Keep the existing release-once, teardown, and never-started cases as they are.
