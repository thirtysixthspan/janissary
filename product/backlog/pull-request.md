<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Correct the pull request's bare-terminator behavior example to expect the query refusal.

Existing Issue: The Behavior examples show `[]` for `memory export <store-id> -- "--no-verify note"`, but a leading `--` is an operandless minus and the query language refuses it. Severity: 3/10

Existing Risk: 2/10 - A reviewer reproducing that transcript sees a different answer and doubts the terminator behavior, even though the command parses the text as a query and the export itself works.

Proposal Risk: 1/10 - A missed second occurrence would still confuse a reader, but no code path or exported data changes when the expected line is corrected.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2311 "Correct the bare-terminator export example". In the description's Behavior examples, the transcript `memory export 3f2a9c1e-7b4d-4e8a-9f10-2c5d6e7f8a9b -- "--no-verify note"` claims `[]`. Reproduced at c86d1632 from the scratch app's command bar: the answer was `Invalid memory search: dangling operator. Example: "exact phrase" OR prefix* AND NOT term`. The How to verify step 3 only requires that the text after `--` be read as the query, and that part passed: the leading hyphens reached the query parser rather than being read as an option. `product/specs/agent-memory.md` says a minus with no operand before it, such as one at the start of a query, is refused with `dangling operator`; `src/memory/query.ts` (`parseMemoryQuery`) and `src/memory/command.test.ts` ("exports a query that starts with two hyphens after a bare terminator") pin the parse. Change only that example's expected line to the refusal text, leaving the command, How to verify step 3, and every other transcript byte-for-byte unchanged. A regression check should assert the example's expected output equals the text `runMemoryAction` returns for that parsed query.
