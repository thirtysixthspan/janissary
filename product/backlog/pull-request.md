<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Preserve detector identity in remote MCP readiness tests so delegation rechecks run in the fixtures.

Existing Issue: `mockTerminalBusy` returns a new detector on each lookup, so `subscribeProcessDelegation` drops all rechecks for the affected fixtures at its identity guard. Severity: 4/10

Existing Risk: 4/10 - Far-host delivery and question tests exercise a process table that silently skips live delegation rechecks, masking ordering or integration regressions that can occur with real detectors.

Proposal Risk: 1/10 - A fixture that applies its readiness override to the wrong process would show up in the existing test that toggles child readiness independently from caller readiness.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2669 "preserve detector identity in remote MCP readiness fixtures". Change `mockTerminalBusy` in `src/remote/serve-mcp.test.ts` to override `currentBusy` while preserving the identity of each live detector returned by `RemoteProcesses.detectionFor`. Keep the per-process dynamic readiness callback and allow a replaced detector to have its own identity. Verify a delegation signal reaches the same detector's `recheck` with the readiness override installed, and preserve the production identity guard in `src/remote/serve-processes-delegating.ts` and the removed and replaced detector cases in `src/remote/serve-processes.test.ts`.
