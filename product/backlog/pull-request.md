<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Pin the OpenCode ordering that keeps the first delegated prompt behind the model and variant selection.

Existing Issue: The first prompt now starts only from the chain that follows selectSession, but no test tells that apart from starting at the started edge: the OpenCode launch case named for applying the model before the first prompt checks only the applied pair and the run status, and its fake terminal would silently swallow a write. Severity: 3/10

Existing Risk: 4/10 - A later refactor that starts delivery beside the selection instead of after it would run the first prompt under the wrong model or variant, a failure that is invisible on screen and hard to trace back.

Proposal Risk: 1/10 - The ordering gets a direct assertion, though it still rests on a fake session rather than the real OpenCode server.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "pin that the first OpenCode prompt waits for session selection". In src/harness/delegation/delivery.test.ts, extend the local launch helper to take a harness name and an openCodeSession provider; for the OpenCode case return a deferred OpenCodeSession that resolves only when the test allows it, with a pty.input spy on the fake Managers. Assert that nothing is written while the selection is pending, that the first prompt is written once it resolves, and that a refused selection writes nothing and settles the run failed. In src/harness/delegation/run.test.ts the existing OpenCode selection cases keep their coverage; leave them as they are.


* Verify the recorded child terminal is still the tab's terminal before a delegated write.

Existing Issue: deliveryTerminal writes to record.childProcessId but proves liveness only by checking that the tab has some non-transport terminal, so a tab whose recorded child PTY is gone while another terminal remains passes the check, and the write and its submit go nowhere while the tab's capture lets the loop mark them landed. Severity: 2/10

Existing Risk: 2/10 - If the recorded PTY is ever replaced, queued follow-ups are silently drained into the old id and the caller never learns they were not delivered.

Proposal Risk: 1/10 - The check becomes exact and nothing else about delivery changes.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "verify the recorded child PTY before a delivery write". In src/harness/delegation/local-delivery.ts, deliveryTerminal returns ptyId from record.childProcessId while only checking managers.pty.terminalIdFor(label) === undefined; replace that with managers.pty.isRunningFor(ptyId, [label]), the guard src/system-shell.ts and src/launch-shell.ts already use before writing to a recorded terminal, and return undefined when it fails. Update the fake Managers in src/harness/delegation/delivery.test.ts and the OpenCode local launch fake in src/harness/delegation/run.test.ts to provide isRunningFor, add a delivery case where it reports false and assert no write happens and the queue is retained, and keep the tab-close and drain cases passing.
