<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Reconcile the harness spec's claim that `waiting_for_input` and a blocked event cover any pending question with the implementation, which reports them only for caller-routed questions and usage-limit pauses.

Existing Issue: `product/specs/harness.md` § Delegated prompt delivery says `waiting_for_input` and `waiting_for_usage_limit` are "reported while a question or a resume is pending", and § Delegated run events says a blocked event is queued when the run "starts waiting for an answer", but a question opened through the ordinary panel on the child's tab only blocks prompt delivery: `src/harness/delegation/caller-question.ts` is the sole producer of `waiting_for_input`, and `deliveryBlocked` in `src/harness/delegation/delivery.ts` reads a panel question as a gate condition without transitioning the run. Severity: 3/10

Existing Risk: 3/10 - A caller polling `status` believes the child is working while it is blocked on the human, and a future change that trusts the sentence could add a second, conflicting transition for panel questions.

Proposal Risk: 1/10 - The spec then matches the deliberate split the code already makes; the alternative, transitioning the run on panel questions, would have to coordinate with the caller-routed hold and the usage-limit pause, which is a design change this proposal does not assume.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "scope the waiting_for_input spec sentences to caller-routed questions". In `product/specs/harness.md` § Delegated prompt delivery, state that `waiting_for_input` is reported while a caller-routed question is held on the run and `waiting_for_usage_limit` while a resume is pending, and that a panel question open on the child's own tab blocks prompt delivery without changing the run's status. Scope the blocked-event sentence in § Delegated run events the same way. Verify by reading both sections against `beginClarification` in `src/harness/delegation/caller-question.ts` and `deliveryBlocked` in `src/harness/delegation/delivery.ts`; the existing delivery tests already pin both behaviors and must stay unchanged.


* Scope the harness spec's memory-id sentences to launches that do not supply a store id, matching the delegated-child rule the same spec and agent-memory.md document.

Existing Issue: `product/specs/harness.md` § Memory store id still says a harness gets "a new random lowercase UUID", that "Every fresh launch gets a new id", and that the far host "mints the id for its harness", while § Delegated child launch in the same file says a child uses the caller's supplied `memoryId`, and `product/specs/agent-memory.md` now says a launch without a supplied store id mints one. Severity: 2/10

Existing Risk: 3/10 - A reader implementing or testing the memory decision from the first paragraph alone would pin the wrong rule and treat a correctly supplied id as a bug or mint a second store.

Proposal Risk: 1/10 - Wording only; the two sections must be read together afterwards so the supplied-id exception stays consistent between them.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "scope the harness memory-id spec to launches without a supplied id". In `product/specs/harness.md` § Memory store id, qualify the opening claim with "unless the caller supplies one", change "Every fresh launch gets a new id" to "Every fresh launch without a supplied store id mints a new one", and change the far-host sentence to say the far host uses the supplied id or mints one, only when the request carries both MCP and memory. Leave § Delegated child launch's supplied-id sentence as the cross-reference. Verify by reading both sections and `product/specs/agent-memory.md` § Scope of a run; no test change is needed.


* Replace the internal "subplan" references left in delegation comments with the module or behavior that now carries the work.

Existing Issue: Seven comments in shipped delegation code explain behavior by pointing at numbered subplans of the build plan, which no reader of this repository can resolve now that the build is over, so they describe a process that no longer exists instead of the code. Severity: 2/10

Existing Risk: 2/10 - A maintainer following "subplan 23" or "subplans 8 and 9" finds nothing, and the comment rots further as the code around it changes.

Proposal Risk: 1/10 - Comment-only edits; the risk is a careless rewrite misdescribing the code, which reading the named module beside each comment prevents.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "replace the stale subplan references in delegation comments". Rewrite each comment to name what carries the work now: in `src/harness/delegation/run-pause.ts` the continuation in `continuation.ts`; in `src/harness/delegation/admission.ts` the deadline start, default, and pause behavior in `run-service.ts` and `run-lifecycle.ts`; in `src/harness/delegation/refusals.ts` the disconnected refusal applied by `admitLaunch` through its `LaunchLink`; in `src/harness/delegation/local-launch.ts` the admitted-request options; and in `src/harness/delegation/run-service.ts` three places: the caller-identity resolution behind `callerRun`, the provisioning, cancellation, and remote projection the service now hosts, and `tool.ts` with `refusals.ts` for the schema and refusal factory. No behavior changes: the delegation tests must keep passing unchanged, and no test asserts these comments.
