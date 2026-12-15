<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Reuse the shared harness executor's launch-result and identity refusals in the remote role wrapper instead of restating them.

Existing Issue: The remote role launch wrapper restates the shared executor's launch branch, including the unresolvable-caller refusal and the receipt-or-refusal result mapping, so the two copies can diverge in the receipt shape a remote role launch returns. Severity: 3/10

Existing Risk: 3/10 - A change to how launch receipts are projected or to the unavailable-action refusal would land on explicit and local launches while remote role launches kept the old shape, and only a remote-role receipt assertion would notice.

Proposal Risk: 1/10 - Exporting the two existing helpers from the tool module and calling them from the wrapper changes no behaviour, and the wrapper's relay-resolution branch remains the only remote-specific logic.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2550 "reuse shared launch-result mapping in the remote role wrapper". In src/harness/delegation/tool.ts, export launchResult and identityRefusal instead of keeping them private, and in src/remote/serve-delegation.ts have the role wrapper return identityRefusal for an unresolvable caller and launchResult for the service launch outcome, deleting its inline receipt projection mapping and any imports that become unused. The wrapper must still resolve the role through the relay before admission, pass the per-launch resolver and callerRunId exactly as today, and delegate every non-role action untouched. The existing remote role refusal and receipt tests in src/remote/serve-mcp.test.ts and the shared executor tests must keep passing unchanged.
