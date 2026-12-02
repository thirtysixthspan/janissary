<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Correct the memory spec's Command section, which says record and search take their content or query as the last word while the command also accepts options after it.

Existing Issue: The Command section of the agent memory spec says `record` and `search` take their content or query as the last word, but the command's option reader accepts `--title`, `--ref`, and `--limit` after the content or query as well, and its tests pin that order, so the spec describes a stricter grammar than the one that ships. Severity: 2/10

Existing Risk: 2/10 - A reader of the spec who writes the options after the content assumes the line will be refused, or a later change that enforces the spec's wording rejects lines the parser tests deliberately accept.

Proposal Risk: 1/10 - Only spec wording changes and no behavior moves, so the remaining hazard is a sentence that again drifts from the option reader if its grammar changes without the spec being updated.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2291 "correct the memory spec's Command section so it does not say content or query must be the last word". In `product/specs/agent-memory.md`, the Command section's first paragraph says `record` and `search` take their content or query as the last word. The option reader in `src/memory/command-args.ts` collects options and one positional in any order, and `src/memory/command.test.ts` asserts that `--ref` and `--title` may follow a record's content, and the same reader applies to a search's `--limit`. Reword the sentence so it says the content or query is the one word that is not an option or an option's value, that options may come before or after it, and that a bare `--` makes everything after it the content or query. Change nothing in `src/memory/command-args.ts`, `src/memory/command.ts`, or the usage text, whose forms put the options first by convention only. No test changes are needed, and `src/memory/command.test.ts` and `src/commands/memory.test.ts` must keep passing untouched.
