<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Update the agent-memory spec's command section, which still describes five actions, seven forms, and export as out of scope

Existing Issue: product/specs/agent-memory.md says the `memory` command runs five actions and a person can run seven forms, and its Out of scope list still names `memory export`, while this commit ships an eighth command form that prints full records. Severity: 4/10

Existing Risk: 4/10 - A reader treating the spec as the command contract will rule out export, leave its query and ordering behavior undocumented, and may keep treating a shipped form as unsupported in downstream grant and help work.

Proposal Risk: 1/10 - The work is a prose-only edit to three statements in one spec file, so no source, test, or settings behavior changes; the only hazard is misstating the new form's optional-query and terminator grammar.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2311 "update the agent-memory spec's command section for the export form". In product/specs/agent-memory.md, rewrite the Command section's opening sentence to list six actions including `memory export`, add its `[[--] "<query>"]` grammar, and state that with no query it prints every record in ID order, with a query it prints full matching records in search rank order, and a bare `--` makes a query starting with two hyphens literal text. Change the sentence that says a person can run all seven forms to eight, and remove `memory export` from the Out of scope list while keeping `memory delete` and record counts in `memory list` there. Leave the Tool section's action list and the unknown-action refusal text alone; those belong to the tool-surface work and were handled by an earlier review. Verify by reading the edited Command section beside AGENT_MEMORY_FORMS in src/memory/forms.ts, MEMORY_USAGE in src/memory/command.ts, help/commands.md, help/memory.md, and the parse cases in src/memory/command.test.ts, and confirm the syntax string, form count, and order agree; the edit changes no behavior and needs no new test.
