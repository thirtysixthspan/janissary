<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Build the memory usage text and the agent primer's syntax lines from one table so the two cannot drift.

Existing Issue: The seven-line usage text and the per-form syntax strings of the agent primer repeat the same command lines verbatim in two constants of one module, and only the usage text is pinned in full, so a change to one form's syntax can leave the printed usage and the syntax an agent is taught disagreeing. Severity: 2/10

Existing Risk: 3/10 - A later change to an option or a form updates the usage a person sees but not the syntax an ask or tell agent is taught, producing agent commands the parser answers with the usage text, a failure only a live agent run would show.

Proposal Risk: 1/10 - It is a pure refactor pinned by the existing exact-text assertion for the usage text and the primer cases, so a misstep would show as a changed line in one of those.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2291 "derive the memory usage text from the same table as the primer syntax lines". In src/memory/command.ts, make the ordered form table that `memoryPrimer` filters, `MEMORY_FORMS`, the single source of each form's syntax: add the `open` form to it, marked as not offered to agents so `memoryPrimer` and `MEMORY_PRIMER` still leave it out, and build `MEMORY_USAGE` from it with the leading `Usage: ` on the first line and the aligned indent on the rest, so the seven lines come out byte for byte as they do now. The existing assertion on `MEMORY_USAGE` in src/memory/command.test.ts and the primer cases in the same file must keep passing untouched. Add one case there asserting that every syntax line of the full-grant primer appears as a line of `MEMORY_USAGE`, so a future edit to one side fails the suite. Leave the sample lines in src/commands/memory.ts and the help page as they are, since they are examples rather than syntax.

