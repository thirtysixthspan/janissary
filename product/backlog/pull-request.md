<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Make OpenCode session selection asynchronous so it cannot freeze the server while the CLI runs.

Existing Issue: runOpenCodeApi performs each private-session request with execFileSync and a ten-second timeout, and one selection makes up to four such requests on the server's event loop, so a delegated OpenCode launch blocks every tab, PTY, and client message for as long as those CLI calls take. Severity: 5/10

Existing Risk: 5/10 - A slow or wedged opencode binary freezes the entire application for up to forty seconds, and the freeze presents as an unexplained hang for every other tab.

Proposal Risk: 2/10 - An asynchronous runner adds ordering and cancellation work at the started edge, but the run's terminal latch and abort signal already define what a late result may do.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "make OpenCode session selection asynchronous so it cannot block the server event loop". Change OpenCodeApiRunner in src/harness/delegation/opencode-session.ts to an asynchronous runner backed by execFile or spawn from node:child_process, thread the run's AbortSignal through every adapter call, and await selection from src/harness/delegation/local-launch.ts while ignoring any result that arrives after the run settled. Keep the ten-second per-call timeout, the argv-only invocation with no shell, and the child cwd, and kill the CLI process on abort. Convert the fakes in src/harness/delegation/run.test.ts to promises, add a case proving a pending session call does not delay another message-bus event, and a case proving cancellation abandons the call without changing a settled run.

* Close the admission guard that silently skips model and variant validation when harness capabilities are absent.

Existing Issue: admitLaunch takes optional LaunchCapabilities and its model and effort checks return success when the value is missing, while RunServiceOptions.capabilities is optional too, so a launch surface that omits it admits unknown models and unsupported OpenCode variants even though product/specs/harness.md's Delegated child launch section says the combination is checked before the run exists. Severity: 5/10

Existing Risk: 5/10 - A future caller constructs RunService without capabilities and the promised refusal silently disappears, so an invalid model or variant is discovered only after a workspace clone and child tab exist, or by the harness binary itself.

Proposal Risk: 2/10 - Requiring capabilities whenever a model or effort is supplied can refuse launches from a surface that has not been updated yet, but that refusal is visible and fixable rather than silent.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "make model and effort admission refuse instead of skipping validation when harness capabilities are absent". In src/harness/delegation/admission.ts, keep the blank-value checks, then return invalidLaunch when either model or effort is supplied and capabilities is undefined, so the catalog and variant checks can never be skipped when they are needed. In src/harness/delegation/run-service.ts, make the same requirement visible at the RunService boundary rather than defaulting to no capabilities. Add cases to src/harness/delegation/run.test.ts for a supplied model with no capabilities and for an OpenCode effort with no capabilities, asserting an invalid_request refusal and no run record, and keep the existing capability-backed admission cases unchanged.
