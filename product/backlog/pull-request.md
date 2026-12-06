<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Close the admission guard that silently skips model and variant validation when harness capabilities are absent.

Existing Issue: admitLaunch takes optional LaunchCapabilities and its model and effort checks return success when the value is missing, while RunServiceOptions.capabilities is optional too, so a launch surface that omits it admits unknown models and unsupported OpenCode variants even though product/specs/harness.md's Delegated child launch section says the combination is checked before the run exists. Severity: 5/10

Existing Risk: 5/10 - A future caller constructs RunService without capabilities and the promised refusal silently disappears, so an invalid model or variant is discovered only after a workspace clone and child tab exist, or by the harness binary itself.

Proposal Risk: 2/10 - Requiring capabilities whenever a model or effort is supplied can refuse launches from a surface that has not been updated yet, but that refusal is visible and fixable rather than silent.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "make model and effort admission refuse instead of skipping validation when harness capabilities are absent". In src/harness/delegation/admission.ts, keep the blank-value checks, then return invalidLaunch when either model or effort is supplied and capabilities is undefined, so the catalog and variant checks can never be skipped when they are needed. In src/harness/delegation/run-service.ts, make the same requirement visible at the RunService boundary rather than defaulting to no capabilities. Add cases to src/harness/delegation/run.test.ts for a supplied model with no capabilities and for an OpenCode effort with no capabilities, asserting an invalid_request refusal and no run record, and keep the existing capability-backed admission cases unchanged.
