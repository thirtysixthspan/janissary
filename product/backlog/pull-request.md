<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Align the memory tool's store guidance with the delegated feature map requirement.

Existing Issue: The feature map requires the caller's store ID to win over `JANISSARY_MEMORY`, while the MCP tool description instructs an agent to use the environment's ID and forbids the call when that variable is absent. Severity: 5/10

Existing Risk: 6/10 - A delegated agent following the tool guidance can seed the harness store instead of the caller's store or block a valid handoff entirely.

Proposal Risk: 2/10 - Guidance can still be cached by a running harness, so verification should read the tool declaration from the changed code and use a newly launched harness when checking the handoff.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2313 "align memory tool guidance with the delegated store handoff". Update the tool description and `memory` schema field description in `src/memory/tool.ts` plus the Tool subsection of `product/specs/agent-memory.md` to state that a trusted workflow's explicit shared store ID is used for that handoff and that standalone calls default to `JANISSARY_MEMORY`. Preserve the existing request validation and store access behavior in `src/memory/validate.ts` and `src/memory/actions.ts`. Verify an explicit ID that differs from the environment is documented consistently from the tool declaration through `ai/tasks/feature/create-a-feature-map.md` and `product/specs/task-picker.md`. Keep the existing export forwarding and compact response tests in `src/mcp/handler-schema.test.ts` passing.
