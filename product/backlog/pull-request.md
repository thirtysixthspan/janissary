<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Correct the shared-memory guideline's five-action list, which omits the new export action.

Existing Issue: The canonical shared-memory guideline states that the memory tool has five actions and that each has a matching command, while the tool now advertises six actions including export and the command form was added alongside the others. Severity: 3/10

Existing Risk: 3/10 - An agent reading the canonical memory guidance sees a five-action list presented as complete and has no cue that a whole-record export exists, so it keeps reading memory through partial search hits or one-id-at-a-time gets.

Proposal Risk: 1/10 - The edit is text-only and the tool schema and command vocabulary already pin six actions, so it cannot change behavior; the only residual risk is a wording drift that the contract tests would not catch.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2311 "correct the shared-memory guideline's five-action list to include export". Update the action-list sentence in ai/guidelines/shared-memory.md so it names all six actions, search, get, record, update, remove, and export, and says each has a `memory` command of the same name; add a short line noting that export returns complete records as compact JSON, optionally with the search query syntax. Confirm the wording against src/memory/tool.ts, where memoryInputSchema advertises the six actions and the shared query field, src/memory/forms.ts, where AGENT_MEMORY_FORMS carries the export syntax, and src/mcp/tools.test.ts and src/memory/validate.test.ts, which already pin the six-action contract and must keep passing untouched. Do not change the tool, command, or any test.


* Correct the agent-guidance spec's grant list for the memory primer's untrusted-content rule, which omits memory export.

Existing Issue: The shared-agent-memory section of the agent-guidance spec says the memory primer carries the untrusted-content rule for roles granted memory search or memory get, while the primer now also carries it for a role granted only memory export. Severity: 2/10

Existing Risk: 3/10 - A reader using that spec to learn which grants surface the untrusted-content guidance would conclude an export-only role lacks it, and could understate the exposure created when full record text is returned to a model.

Proposal Risk: 1/10 - Adding one grant name to a cross-reference sentence is text-only, and the primer behavior is already pinned by tests, so the corrected sentence cannot introduce a behavior change.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2311 "include memory export in the agent-guidance spec's untrusted-content grant list". Edit the Shared agent memory section of product/specs/agent-guidance.md so the sentence names memory export alongside memory search and memory get as grants whose primer carries the untrusted-content rule, matching the wording already used in product/specs/acp.md and product/specs/agent-memory.md. Confirm the behavior against src/memory/command.ts, where memoryContentRule adds the rule for an export grant, and src/acp/tool-table.test.ts, whose export-only grant test pins the primer text; leave both untouched. Change no source, test, help page, or other spec.
