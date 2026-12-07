<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Count far-side pending-question marks per process so a second concurrent question keeps delivery blocked.

Existing Issue: The new PendingQuestions registry in src/remote/serve-pending-questions.ts is a Set that src/remote/serve-mcp-executor.ts marks once per question call and clears in a finally, so when one harness has two question calls in flight the first to settle clears the mark while the second still waits and remoteTerminal in src/remote/serve-delegation-terminal.ts reports needsInput false. Severity: 4/10

Existing Risk: 3/10 - delivery can type a queued follow-up or caller event into the second, still-open question UI, the corruption the mark exists to prevent, but it takes two overlapping question calls from one process.

Proposal Risk: 1/10 - a count removes the under-reporting, while a leaked count over-blocks delivery only until the process finishes, where finish already clears the id.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "count far-side pending question marks per process". In src/remote/serve-pending-questions.ts back the registry with a Map<string, number>: mark increments, a new release decrements and deletes the entry at zero, and has reports a positive count; keep clear(id) as the unconditional delete that RemoteProcesses.finish calls in src/remote/serve-processes.ts. In src/remote/serve-mcp-executor.ts call release in the finally instead of clear, so two overlapping calls keep the process marked until the last one settles. Add a case to src/remote/serve-mcp.test.ts that starts two relayed questions from one child identity, answers the first with mcpResult, and asserts a queued follow-up is still not written while the second is pending, then drains after the second result; keep the existing "blocks a queued follow-up while a relayed question is pending, then drains it" case passing.
