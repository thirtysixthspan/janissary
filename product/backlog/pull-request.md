<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Correct the spec's statement that a closed store is always one complete file with no write-ahead or shared-memory file beside it.

Existing Issue: The Store section of the agent memory spec says closing writes the log into the main file so a closed store is one complete file with no `-wal` or `-shm` file, but a store is shared by several agents, so when another connection to the same store is open the checkpoint cannot truncate the log and those files stay until the last connection closes. Severity: 3/10

Existing Risk: 3/10 - A reader (or a later backup or copy feature) that trusts the sentence copies only the main file while another agent's connection is open and silently loses records still in the log.

Proposal Risk: 1/10 - Only wording changes, and the reaping description in product/specs/state-directory.md already treats the log and shared-memory files as part of a store, so the two documents agree afterwards.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2291 "qualify the spec's claim that a closed memory store is one complete file". In product/specs/agent-memory.md, reword the sentence in the Store section about closing so it says that closing writes the log into the main file and removes the log and shared-memory files when it is the last open connection to the store, and that while another connection is open those files remain and belong to the store. Add the same qualification to the comment above the close function in src/memory/store.ts, which states the unconditional guarantee, and do not change the close behavior itself. Keep the existing close test, which covers the single-connection case, passing untouched, and optionally add a test in the store's test file that opens two handles on one store, closes one, and asserts the store still opens and reads correctly through the other.
