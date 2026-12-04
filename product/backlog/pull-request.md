<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Keep feature-map preflight read-only when the harness supplies its normal memory lookup guidance.

Existing Issue: MCP startup and discovery direct a harness to search the selected store before reading the feature-map plan, but a valid `search` creates an absent store and publishes readiness before the task can reject a missing plan. Severity: 4/10

Existing Risk: 4/10 - Running the task with a fresh store and a bad plan path can leave an empty store and a ready indicator despite the blocked run's no-write guarantee.

Proposal Risk: 1/10 - The path still depends on the agent following the published order, which a fresh-store trace can check without altering memory behavior.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2313 "keep feature-map preflight read-only under MCP memory guidance". In `src/memory/tool.ts` and `src/mcp/instructions.ts`, keep the general search-before-exploration rule for workflows without their own lookup sequence and use any explicitly specified preflight for a trusted workflow. State in `ai/tasks/feature/create-a-feature-map.md` that plan validation precedes all memory calls for this run and that the filtered read-only export is its initial lookup. Keep `product/specs/mcp-server.md` consistent with the guidance, and pin the published lookup order in `src/mcp/handler-schema.test.ts` and the description assertion in `src/mcp/tools.test.ts`. Keep `searchMemory` and `withMemoryStore` unchanged since existing callers rely on store creation and readiness for search. Trace a fresh selected ID with a missing plan and confirm it never calls memory, then trace a valid plan to confirm its first call is the quoted export and an empty export leaves the store absent until the first record write. Add the missing-plan expectation to the PR verification step so the promised preflight side effect is observable.
