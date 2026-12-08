<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Replace the internal "subplan" references left in delegation comments with the module or behavior that now carries the work.

Existing Issue: Seven comments in shipped delegation code explain behavior by pointing at numbered subplans of the build plan, which no reader of this repository can resolve now that the build is over, so they describe a process that no longer exists instead of the code. Severity: 2/10

Existing Risk: 2/10 - A maintainer following "subplan 23" or "subplans 8 and 9" finds nothing, and the comment rots further as the code around it changes.

Proposal Risk: 1/10 - Comment-only edits; the risk is a careless rewrite misdescribing the code, which reading the named module beside each comment prevents.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "replace the stale subplan references in delegation comments". Rewrite each comment to name what carries the work now: in `src/harness/delegation/run-pause.ts` the continuation in `continuation.ts`; in `src/harness/delegation/admission.ts` the deadline start, default, and pause behavior in `run-service.ts` and `run-lifecycle.ts`; in `src/harness/delegation/refusals.ts` the disconnected refusal applied by `admitLaunch` through its `LaunchLink`; in `src/harness/delegation/local-launch.ts` the admitted-request options; and in `src/harness/delegation/run-service.ts` three places: the caller-identity resolution behind `callerRun`, the provisioning, cancellation, and remote projection the service now hosts, and `tool.ts` with `refusals.ts` for the schema and refusal factory. No behavior changes: the delegation tests must keep passing unchanged, and no test asserts these comments.
