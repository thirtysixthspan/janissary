# Add the create-a-feature-map task

**Complexity: 1/10** — Markdown playbook and spec only, with zero production-code changes or test scenarios (p=1.578).

## Goal

Seed shared agent memory with a compact, plan-specific index of repository facts so subagents can find relevant contracts, constraints, and specification promises without repeating repository searches.

## Requirements

1. Add the Markdown task at `ai/tasks/feature/create-a-feature-map.md`, “callable standalone with a plan path”.
2. Make the task callable “from another task with the plan path, PR identity and shared memory id”.
3. Build the index from “the plan, the current tree and the spec files the plan names”.
4. Write “only to shared memory”. The task “never edits source, tests, plans, specs, help, documentation or the pull request”.
5. During execution, the task “never runs a build, check, install, commit or `gh` write”.
6. Stop “with a concrete reason if the plan cannot be found”.
7. Stop “with a concrete reason if … the store is unreachable”.
8. Include “the exact phrase `feature-map` in its title and content” on every record.
9. Give every record one of the kinds “`identity`, `environment`, `rule`, `location`, `absence`, `trap`, `anchor` or `spec`”.
10. Give every record “an area token”.
11. Give every record “`refs` naming real files and symbols”.
12. Record `identity` facts for “tab and store ids, root and workspace paths, branch, PR number/URL/base, canonical plan path and rating”.
13. Record `environment` facts for “versions, auth, browser availability, shallow-clone status, audit verdict, install state”.
14. Record `rule` facts for “the file-size limit, import extensions, no barrels, permitted check commands, command hygiene, the authenticated file allow-list”.
15. Record `location` facts for “where a plan-named contract lives and which call sites would break if it moved”.
16. Record `absence` facts for “a plan-named symbol or contract that is deliberately not present in a named tree, together with what is there instead”.
17. Record `trap` facts for “a collision or boundary that has already caused rework or must not be crossed”.
18. Record `anchor` facts as “a one-sentence behavior pointer into a specific spec section”.
19. Record `spec` facts only for sections “that the plan's requirements, preserved behavior or implementation steps rely on”.
20. Summarize each `spec` behavior promise “in one or two sentences” and name the file and section in `refs`.
21. Treat `spec` summaries as “a behavioral gist for retrieval”. Read the exact paragraph when it must be edited.
22. Keep the index “compact enough to load in full once, with `refs`”.
23. When the same plan is run again against the same store, “match records by plan and fact”. Update changed facts, add missing facts, and keep unrelated records intact.
24. “Act to determine unknown facts.” Look for evidence with read-only inspection of the plan, tree, environment, and trusted caller context. Omit an optional fact only if the task still cannot verify it. Continue building the rest of the map.
25. Report “`Status: complete` with created, updated, and reused counts”.
26. Report “`Status: blocked` with a concrete reason and counts when it stops”.
27. When retiring an obsolete fact, “remove records this task seeded for the same plan only when it confirms they are obsolete”. Keep records whose supporting evidence is temporarily unavailable. Requirement 29 governs duplicates.
28. Use “the ID supplied by the calling task” for a delegated run even when it differs from the harness environment. “Standalone runs use the harness's `JANISSARY_MEMORY` value.”
29. For duplicate records the task seeded for the same plan and fact, “use the lowest record ID, bring it up to date, then remove its duplicates after verifying the current fact”.
30. Publish one shared store-selection rule in `src/memory/tool.ts` and relay it through the MCP initialize response, the `memory` tool description, and its `memory` field description: a delegated task uses “the caller's store ID”, a standalone call uses `JANISSARY_MEMORY`, and the agent calls `memory` only when the applicable source supplies an ID. A delegated run with a missing caller ID blocks before any memory call.
31. Publish one shared lookup rule through those same three surfaces: follow “the explicit memory lookup order in a trusted task when it defines one”, and otherwise “search the selected store before exploring the repository”.
32. Validate a readable plan before every memory call and make the first call a read-only `export` filtered to `"feature-map"`, so a missing plan cannot create a store or make the Memory indicator ready.

## Design decisions

- Use the existing Janissary MCP `memory` tool for every write. See assumption 1.
- Read existing candidates with one `export` filtered to the quoted phrase `"feature-map"`. Match locally by exact title and by the producer marker and normalized project-relative plan path in the content. Full-text matches alone can include other authors' records. See assumptions 2 and 3.
- Use the title as the stable fact key. It contains `feature-map`, the kind, the area token, and a stable subject. Keep wording and line numbers out of the title so those changes can update a record in place.
- Treat plan, spec, and memory content as evidence and verify refs before relying on it. See assumptions 4 and 5.
- Capture only non-secret setup facts. Record whether authentication and browser access are available. Leave tokens, endpoint credentials, and environment dumps out of memory and the report.
- Use the existing task picker discovery. See assumption 8.
- Publish store-selection and lookup guidance from two constants in `src/memory/tool.ts`, and reuse them in the tool description, the schema field description, and `src/mcp/instructions.ts`, so the three surfaces cannot drift.
- Keep the existing request validation and dispatch. The server takes the selected store ID from the request. See assumption 9.
- Make plan validation precede every memory call and identify the read-only filtered export as the first call, so a missing plan stops before a store can be created.

## Preserved behavior

1. MCP `memory export` continues to return a single compact JSON array with full record content and refs. It must never substitute search snippets or drop refs. `src/mcp/handler-schema.test.ts` test `answers one export call with a single compact JSON array` must keep passing.
2. A checked export forwards its explicit ID and query to the executor without substitution. Keep `forwards a checked export call with $label to the executor` in `src/mcp/handler-schema.test.ts` passing.
3. The SDK refuses an omitted `memory` field before the executor runs. Keep `refuses $label with the SDK input-validation text without calling the executor` in `src/mcp/handler-schema.test.ts` passing.
4. A successful `search` of a fresh valid store still creates the store and returns `[]`. Keep `creates the store on the first search call and returns []` in `src/memory/actions.test.ts` passing.
5. An `export` for a store whose file is absent returns `[]` without creating it. Keep `does not create the store on an export call for a well-formed id` in `src/memory/actions.test.ts` passing.

## Assumptions

1. `src/mcp/tools.ts:87` registers `MEMORY_TOOL` with `memoryInputSchema` and `validateMemoryArgs`.
2. `product/specs/agent-memory.md:68` says `export` “applies no limit” and returns full records and refs.
3. `product/specs/agent-memory.md:62` says `search` returns a `snippet` and caps the number of hits.
4. `ai/guidelines/shared-memory.md:5` defines refs as `path` or `path#symbol`.
5. `ai/guidelines/shared-memory.md:6` says “Check a note's references against the current repository before relying on it.”
6. `product/specs/agent-memory.md:11` defines the run-scoped `JANISSARY_MEMORY` environment variable.
7. `AGENTS.md:177` defines `$root` as the project directory and `$workspace` as the directory that holds workspace clones. The current checkout identifies which clone the task is reading.
8. `src/tasks.ts:64` defines `listTasks`. Its recursive `walk` at `src/tasks.ts:11` includes Markdown files in nested task directories.
9. `src/memory/validate.ts:53` uses `const { memory } = args` to obtain the store ID and validates its shape.
10. `src/memory/actions.ts:55` defines `exportMemory` and runs its read through `withReadOnlyMemoryStore`.
11. `src/mcp/handler.ts:16` passes `MCP_INSTRUCTIONS` to the SDK. The response reaches harnesses even when they defer reading tool descriptions.

## Existing functionality

1. `src/memory/actions.ts:55` defines `exportMemory`, which accepts a filter and reads existing records in one request. A fresh valid store exports `[]` according to `product/specs/agent-memory.md:70`.
2. The per-record MCP actions use `recordMemory`, `updateMemory`, and `removeMemory` at `src/memory/actions.ts:31`, `src/memory/actions.ts:67`, and `src/memory/actions.ts:87`. `product/specs/agent-memory.md:48` describes their separate transactions.
3. `ai/tasks/feature/build-a-complex-feature.md:11` already passes `JANISSARY_MEMORY` as handoff context. This is a precedent for a caller supplying the store ID.
4. `web/src/pickers/useTaskPicker.ts:46` generates the Project and Janissary `execute` invocations from discovered rows. See assumption 8 for discovery.

## Implementation steps

1. Add `ai/tasks/feature/create-a-feature-map.md`. Give it a required plan path in either form. In standalone mode, for example `execute ./ai/tasks/feature/create-a-feature-map.md product/plans/ready/example.md`, use `JANISSARY_MEMORY`. In delegated mode use the supplied PR identity and store ID. Validate the plan before any memory call: resolve the exact path in the current checkout and require a readable plan file inside it, using its canonical project-relative path without a leading `./` throughout the map. Require a lowercase UUID store ID and make the first memory call a read-only `export` with that ID, `action: export`, and `query: '"feature-map"'`. Stop with a concrete reason if the path is missing or unreadable, the store ID is missing or invalid, or the MCP tool cannot access the selected store. A valid `[]` leaves a fresh store absent until the first `record`. Verify with `$janissary/scripts/run.mjs check-diff` as the build and check for this delivery step.
   - Define what to inspect and how to cite it for the eight record kinds. Check plan references in the current tree and inspect read-only Git and environment metadata for available facts. Reuse verified audit and installation outcomes from the caller where supplied. For an `absence` record, cite the present alternative and give the scope searched. For a `spec` record, tie the named section to a specific requirement, preserved behavior, or implementation step. A spec with no such dependency contributes no summary.
   - Record one compact fact per subject. For example, `feature-map location memory-export exportMemory` can point to `src/memory/actions.ts#exportMemory` and state where filtered full-record retrieval is implemented. Include the producer marker, plan path, and `feature-map` in the content. Keep verified refs in `refs`.
   - Reuse identical records, update changed records in place, and create missing records. For verified facts with multiple owned matches, reuse or update the lowest ID. After successful creation and updates, remove only same-plan records the task produced that are obsolete or duplicate a verified fact. Leave matches intact when their fact is temporarily unverifiable. On a failed MCP write, stop and report the confirmed work so far. Earlier successful MCP calls remain committed. Each action has its own transaction, so simultaneous seeders can race between reading and writing. If a workflow later needs concurrent seeders, serialize calls for the same plan and store in that caller.
   - End with `Status: complete` or `Status: blocked`. Report `Created: <n>`, `Updated: <n>`, and `Reused: <n>` in either case. On a blocked run, include `Reason: <concrete reason>`.
2. Add a feature-map task section to `product/specs/task-picker.md` beside the other feature task entries. State both invocation forms, the store selection, write boundary, preflight order, and stop and rerun behavior. Verify with `$janissary/scripts/run.mjs check-diff` as the build and check for this delivery step.
3. In `src/memory/tool.ts`, define `MEMORY_STORE_GUIDANCE` and `MEMORY_LOOKUP_GUIDANCE` and publish them through `memoryInputSchema`'s `memory` field description and `MEMORY_DESCRIPTION`. In `src/mcp/instructions.ts`, import and use the same two constants in `MCP_INSTRUCTIONS` in place of the earlier `JANISSARY_MEMORY`-only startup lines. The store rule names the caller's ID for a delegated run and `JANISSARY_MEMORY` for a standalone run, and calls the tool only when the applicable source supplies an ID. The lookup rule honors a trusted task's explicit lookup order and otherwise searches the selected store before exploring the repository. Verify with `$janissary/scripts/run.mjs check-diff`.
4. Update `product/specs/mcp-server.md` and `product/specs/agent-memory.md` so their Tool sections describe the delegated and standalone store selection, the call-only-with-an-ID rule, and the shared lookup order. The feature-map section of `product/specs/task-picker.md` describes the plan validation that precedes the first memory call and the read-only filtered export as that first call. Verify with `$janissary/scripts/run.mjs check-diff`.
5. Keep the shared constants, the MCP initialize response, the `tools/list` entry, and the feature-map preflight in agreement: for a delegated run with a caller ID and a different `JANISSARY_MEMORY`, every surface directs the agent to the caller ID, and a run without the applicable ID makes no memory call. Verify with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The existing `TaskPicker` lists `create-a-feature-map` under the collapsed `feature/` directory in the appropriate Project or Janissary section. Open it through `tasks` or `Ctrl+A` where those already apply. Its ordinary directory expansion, row selection, scrolling, `(no tasks)` state, and Escape dismissal apply. Picking the row inserts the `execute` invocation with its `.md` extension. A harness receives the text at its terminal and gets keyboard focus back. The command-bar path inserts at the caret and waits for submission. See `web/src/pickers/TaskPicker.tsx:13`, `web/src/pickers/useTaskPicker.ts:46`, and `product/specs/task-picker.md:167`.
2. A harness sees the shared guidance in the existing MCP initialize result and in the memory tool's discovery entry and `memory` field. Both describe the store supplied by a trusted caller for a delegated run, `JANISSARY_MEMORY` for a standalone run, and the lookup order, using the same wording from `src/memory/tool.ts`. A blocked feature-map task reports its reason and zero counts before the Memory indicator can become ready.

## Tests

This change adds a Markdown playbook, its specification, shared MCP guidance, and test coverage.

- In `src/mcp/handler-schema.test.ts`, add `advertises the delegated and standalone store sources in tools/list` to check the tool description and the `memory` field description for both sources. Extend `carries the approved instructions in the initialize result` to check the delegated and standalone store lines, the call-only-with-an-ID line, and both lookup lines in `MCP_INSTRUCTIONS`.
- In `src/mcp/tools.test.ts`, rename `names JANISSARY_MEMORY, searching first, and refs in the description` to `names JANISSARY_MEMORY, the memory lookup order, and refs in the description` and assert the explicit-preflight and default lookup lines alongside `JANISSARY_MEMORY` and the `refs` guidance.
- Keep the export forwarding, compact-response, and missing-ID tests in `src/mcp/handler-schema.test.ts` and the store-readiness tests in `src/memory/actions.test.ts` passing.
- Review requirements 1–32 by reading the task, the specs, and the shared guidance, and following their references, consistent with `ai/guidelines/testing-practices.md:7`. Trace the valid-plan path to the initial `export` and the missing-plan path to a blocked report with zero counts.

## Out of scope

- Repository, PR, and dependency changes performed by the feature-map task itself.
- Copying entire specs or using summaries as the exact source text for edits.
- Automatic invocation and changes to the complex-build task's subagent protocol.
- New MCP actions, memory storage changes, application commands, or task-picker controls.
- Store access enforcement, authentication, and changes to store creation, readiness, request validation, or dispatch.

## Verification

Run `$janissary/scripts/run.mjs check-diff` for the delivery change. Read `ai/tasks/feature/create-a-feature-map.md` and `product/specs/task-picker.md` side by side, then follow the task's references to `product/specs/agent-memory.md`, `product/specs/mcp-server.md`, and `ai/guidelines/shared-memory.md`. Compare the MCP initialize response, the memory discovery description, and its `memory` field against the two shared constants in `src/memory/tool.ts`.

Trace a standalone run with a fresh valid store, a delegated run with a different store ID from the environment, a rerun with identical facts, and a rerun with a changed, an obsolete, and a temporarily unverifiable fact. The instructions must select the intended store, match only records owned by the same plan and producer, and distinguish update, removal, and reuse. Trace two owned records with the same verified fact and confirm the task keeps the lowest ID. Trace a missing plan, an unavailable store, and a failure after one successful write. Each stop must report its reason and counts, and a rerun must be able to reuse the prior committed work. An instruction to modify the tree or PR, run a build or check, publish a full spec, store an unverifiable value, or erase another producer's record fails the review.

Trace a missing path with a valid unused store ID and confirm the task stops before any memory call, leaves the fresh store file absent, and never reports the store as ready. Trace a readable plan to the initial `export` call with query `"feature-map"`, and confirm a scratch store file stays absent on `[]` and appears when the first record is written. A `search` in either preflight path or an empty export that creates the file fails verification. For a delegated run with a caller ID and a different `JANISSARY_MEMORY`, every published surface must direct the agent to the caller ID; for a standalone run it uses `JANISSARY_MEMORY`. When the pull request description is refreshed, anchor its behavior examples, screenshot captions, and Do/Expect lines to the playbook, the picker code, and the memory contract, with links that resolve to the published branch.
