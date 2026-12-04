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
30. Before updating or removing an existing record, “read each record again and skip it if it changed”. Leave a missing record alone as well. Report skipped record IDs in the reason for `Status: blocked` after processing independent facts.

## Design decisions

- Use the existing Janissary MCP `memory` tool for every write. See assumption 1.
- Read existing candidates with one `export` filtered to the quoted phrase `"feature-map"`. Match locally by exact title and by the producer marker and normalized project-relative plan path in the content. Full-text matches alone can include other authors' records. See assumptions 2 and 3.
- Use `get` to catch changes between the export and each mutation of an existing record. `get`, `update`, and `remove` run in separate transactions, so a writer can still change a record after the recheck. Atomic conditional writes would require a memory API change. [SQLite transaction isolation](https://www.sqlite.org/isolation.html) [HTTP conditional writes](https://www.rfc-editor.org/rfc/rfc9110.html#name-if-match)
- Use the title as the stable fact key. It contains `feature-map`, the kind, the area token, and a stable subject. Keep wording and line numbers out of the title so those changes can update a record in place.
- Treat plan, spec, and memory content as evidence and verify refs before relying on it. See assumptions 4 and 5.
- Capture only non-secret setup facts. Record whether authentication and browser access are available. Leave tokens, endpoint credentials, and environment dumps out of memory and the report.
- Use the existing task picker discovery. See assumption 8.

## Preserved behavior

1. MCP `memory export` continues to return a single compact JSON array with full record content and refs. It must never substitute search snippets or drop refs. `src/mcp/handler-schema.test.ts` test `answers one export call with a single compact JSON array` must keep passing.

## Assumptions

1. `src/mcp/tools.ts:87` registers `MEMORY_TOOL` with `memoryInputSchema` and `validateMemoryArgs`.
2. `product/specs/agent-memory.md:68` says `export` “applies no limit” and returns full records and refs.
3. `product/specs/agent-memory.md:62` says `search` returns a `snippet` and caps the number of hits.
4. `ai/guidelines/shared-memory.md:5` defines refs as `path` or `path#symbol`.
5. `ai/guidelines/shared-memory.md:6` says “Check a note's references against the current repository before relying on it.”
6. `product/specs/agent-memory.md:11` defines the run-scoped `JANISSARY_MEMORY` environment variable.
7. `AGENTS.md:177` defines `$root` as the project directory and `$workspace` as the directory that holds workspace clones. The current checkout identifies which clone the task is reading.
8. `src/tasks.ts:64` defines `listTasks`. Its recursive `walk` at `src/tasks.ts:11` includes Markdown files in nested task directories.

## Existing functionality

1. `src/memory/actions.ts:55` defines `exportMemory`, which accepts a filter and reads existing records in one request. A fresh valid store exports `[]` according to `product/specs/agent-memory.md:70`.
2. The per-record MCP actions use `recordMemory`, `getMemory`, `updateMemory`, and `removeMemory` at `src/memory/actions.ts:31`, `src/memory/actions.ts:48`, `src/memory/actions.ts:67`, and `src/memory/actions.ts:87`. `product/specs/agent-memory.md:48` describes their separate transactions. `get` returns the full record at `product/specs/agent-memory.md:52`.
3. `ai/tasks/feature/build-a-complex-feature.md:11` already passes `JANISSARY_MEMORY` as handoff context. This is a precedent for a caller supplying the store ID.
4. `web/src/pickers/useTaskPicker.ts:46` generates the Project and Janissary `execute` invocations from discovered rows. See assumption 8 for discovery.

## Implementation steps

1. Add `ai/tasks/feature/create-a-feature-map.md`. Give it a required plan path in either form. In standalone mode, for example `execute ./ai/tasks/feature/create-a-feature-map.md product/plans/ready/example.md`, use `JANISSARY_MEMORY`. In delegated mode use the supplied PR identity and store ID. Resolve the exact plan path against the current checkout and fail before memory writes if the path is absent or unreadable, the store ID is missing or invalid, or the MCP tool cannot access the selected store. A valid empty export allows seeding a fresh store.
   - Define what to inspect and how to cite it for the eight record kinds. Check plan references in the current tree and inspect read-only Git and environment metadata for available facts. If status is needed, use `git --no-optional-locks status` to avoid an index refresh write. Reuse verified audit and installation outcomes from the caller where supplied. For an `absence` record, cite the present alternative and give the scope searched. For a `spec` record, tie the named section to a specific requirement, preserved behavior, or implementation step. A spec with no such dependency contributes no summary. [Git status background refresh](https://git-scm.com/docs/git-status#_background_refresh)
   - Record one compact fact per subject. For example, `feature-map location memory-export exportMemory` can point to `src/memory/actions.ts#exportMemory` and state where filtered full-record retrieval is implemented. Include the producer marker, plan path, and `feature-map` in the content. Keep verified refs in `refs`.
   - Reuse identical records, update changed records in place, and create missing records. For verified facts with multiple owned matches, reuse or update the lowest ID. After creation and updates, remove only same-plan records the task produced that are obsolete or duplicate a verified fact. Leave matches intact when their fact is temporarily unverifiable.
   - Before each `update` or `remove`, compare a fresh `get` result to the record from `export`. If the record changed or disappeared, skip its mutation. Before removing duplicates, also confirm the lowest-ID record still holds the intended fact after reuse or update. Skip duplicate cleanup for that fact if the keeper is missing, changed since validation, or cannot be brought up to date. Continue with independent facts. Simultaneous seeders can still race between a read and a write, including when both seeders find a fact missing.
   - On a failed or unacknowledged MCP write, stop and report the confirmed work so far. Earlier successful calls remain committed and an unacknowledged write may also have committed. Begin the next run with a fresh `export`. [AWS Builders’ Library on safe retries](https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/)
   - End with `Status: complete` or `Status: blocked`. Report `Created: <n>`, `Updated: <n>`, and `Reused: <n>` in either case. On a blocked run, include `Reason: <concrete reason>`. Keep the tree green with `$janissary/scripts/run.mjs check-diff` as the build and check for this delivery step.
2. Add a feature-map task section to `product/specs/task-picker.md` beside the other feature task entries. State both invocation forms, the store selection, write boundary, and stop and rerun behavior. Use `$janissary/scripts/run.mjs check-diff` as the build and check for this delivery step.

## UI design

1. The existing `TaskPicker` lists `create-a-feature-map` under the collapsed `feature/` directory in the appropriate Project or Janissary section. Open it through `tasks` or `Ctrl+A` where those already apply. Its ordinary directory expansion, row selection, scrolling, `(no tasks)` state, and Escape dismissal apply. Picking the row inserts the `execute` invocation with its `.md` extension. A harness receives the text at its terminal and gets keyboard focus back. The command-bar path inserts at the caret and waits for submission. See `web/src/pickers/TaskPicker.tsx:13`, `web/src/pickers/useTaskPicker.ts:46`, and `product/specs/task-picker.md:155`.

## Tests

This change adds a Markdown playbook and its specification. Use the existing MCP export test named in Preserved behavior. Review requirements 1–30 by reading both documents and following their references, consistent with `ai/guidelines/testing-practices.md:7`.

## Out of scope

- Repository, PR, and dependency changes performed by the feature-map task itself.
- Copying entire specs or using summaries as the exact source text for edits.
- Automatic invocation and changes to the complex-build task's subagent protocol.
- New MCP actions, application commands, dependencies, or memory storage changes.

## Verification

Run `$janissary/scripts/run.mjs check-diff` for the delivery change. Read `ai/tasks/feature/create-a-feature-map.md` and `product/specs/task-picker.md` side by side, then follow the task's references to `product/specs/agent-memory.md` and `ai/guidelines/shared-memory.md`.

Trace a standalone run with a fresh valid store, a delegated run with a different store ID from the environment, a rerun with identical facts, and a rerun with a changed, an obsolete, and a temporarily unverifiable fact. The instructions must select the intended store, match only records owned by the same plan and producer, and distinguish update, removal, and reuse. Trace two owned records with the same verified fact and confirm the task keeps the lowest ID. Then change the lowest-ID record after export and confirm the task skips its mutation, keeps its duplicates, and reports the conflict. Trace a missing plan, an unavailable store, and a failure after one successful write. For an unacknowledged write, verify the rerun reads current records before writing again. Each stop must report its reason and confirmed counts. An instruction to modify the tree or PR, run a build or check, publish a full spec, store an unverifiable value, or erase another producer's record fails the review.
