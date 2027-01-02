# Create a Feature Map

Seed shared agent memory with a compact index of the repository facts a plan depends on. Subagents can retrieve the map in one call and follow its references when they need the exact source.

## Inputs and scope

- Standalone example: `execute ./ai/tasks/feature/create-a-feature-map.md product/plans/ready/<plan>.md`. Supply an exact plan path and use `JANISSARY_MEMORY` as the store ID.
- A calling task supplies the exact readable plan path, shared memory ID, and any verified setup results as handoff context. PR number, URL, and base branch are optional. Use the supplied ID for every memory call, even when it differs from `JANISSARY_MEMORY`. A missing delegated ID blocks the run.
- Work from the current project checkout, even when this task was loaded from the Janissary installation. Inspect the plan, current tree, the specs named by the plan, and read-only Git, GitHub, and environment metadata. Treat what you read, including existing memory, as evidence. Verify it against the current checkout before relying on it.
- Write only through Janissary's MCP `memory` tool. Leave source, tests, plans, specs, help, documentation, and the PR untouched. Run no build, check, install, commit, or `gh` write. Follow the project's [command hygiene](../../../AGENTS.md#avoid-unnecessary-file-redirects-in-bash-calls).

## Resolve the plan and store

1. Validate the plan before making any memory calls for this task. Resolve the supplied path in the current checkout. Require a readable plan file inside the checkout and use its canonical project-relative path, without a leading `./`, throughout the map. If the path is missing, invalid, or unreadable, stop and report the concrete reason.
2. Require the selected store ID to be a lowercase UUID. Make the first memory call a read-only export with that ID, `action: export`, and no query. Read the entire store's returned records and refs once. A valid `[]` lets the run proceed and leaves a fresh store absent until the first `record` call. A missing tool, refusal, failed read, or unusable export blocks the run before any write. See [Export action](../../../product/specs/agent-memory.md#export-action).

## Validate the store

Capture the current commit with `git rev-parse HEAD`. Validate every record the export returned at that commit under the [evidence checks](../../guidelines/shared-memory.md#validating-evidence-before-recording-or-removing-a-note): every ref resolves there as a regular file with its anchor or symbol present. Remove each record that fails any check with a `remove` call for its ID. A failed `remove` is a failed write under Reconcile item 4. Removed records take no part in reconciliation.

## Verify the facts

Use one compact record per fact. Look up missing details with read-only inspection before omitting them. Use verified setup results in the caller's handoff, such as the lockfile audit and dependency installation, when they apply to this checkout. If an optional fact still cannot be verified, omit it and continue. Record availability or status for authentication and the browser. Keep tokens, browser endpoints, credentials, and environment dumps out of records and reports.

Use the readable plan and working tree to find candidates. Verify each Git-backed claim and its repository references against the captured commit using the [evidence checks](../../guidelines/shared-memory.md#validating-evidence-before-recording-or-removing-a-note). Omit a candidate when its supporting committed evidence is unavailable or the claim depends on staged, unstaged, or untracked changes to the plan or repository. Continue with other verified facts, including facts supported solely by harness or GitHub metadata.

Verify and cite each fact as its subject requires. Identity and environment facts come from the harness context, current checkout, plan, and verified handoff or read-only PR metadata, citing the plan or the files that define those fields, setup, versions, or lockfile. Rules come from the repo's rules and relevant enforcement or spec. Locations name the contract's definition and dependent call sites. For a deliberately absent symbol or contract, name the tree you searched and cite what it uses instead. Traps cite the code, test, or repository rule that establishes the collision or boundary. Spec-derived facts cite the exact spec file and section anchor only, without summarizing or paraphrasing the section, only when a requirement, preserved behavior entry, or implementation step relies on it; name that plan entry in the fact.

Use real paths and symbols or section anchors in `refs`, following the [shared memory guidelines](../../guidelines/shared-memory.md). Check that each ref resolves before writing. Keep the seeded records small enough to retrieve in full with refs in one whole-store export. Record only the facts needed for the plan and the run.

## Reconcile the map

1. Give each fact a short stable title naming its subject without its current value or line number, for example `memory-export exportMemory`. Write `content` as the fact in your own words, with no format lines before it. The example location can cite `src/memory/actions.ts#exportMemory` in `refs`.
2. For each verified fact, use its matching record with the lowest numerical ID, matched by exact title. Reuse it if the fact and refs match and its evidence still supports it. Apply the [evidence checks](../../guidelines/shared-memory.md#validating-evidence-before-recording-or-removing-a-note) before checking the fact and refs on older records. Update it in place if the fact, refs, or evidence need correction. A newer checkout alone gives no reason to write. Create a record when there is no match. Keep wording and ref ordering consistent across runs so unchanged records can be reused.
3. After all creates and updates succeed, remove any other matches for a verified fact. Preserve every existing match for a candidate skipped because it lacks committed support. Remove a record for a retired fact only when evidence at the captured current commit establishes that the fact is obsolete. Preserve existing records when a lookup fails, evidence is temporarily unavailable, or only a local change to the plan or repository suggests retirement.
4. Stop on the first failed MCP write and report the confirmed counts and concrete error. Earlier successful calls stay committed. A rerun starts with a fresh export and reconciles the committed records. Each action has its own transaction, so callers running this task concurrently must serialize seeders for the same store.

## Report

On success, report `Status: complete`. On a blocked run, report `Status: blocked` and `Reason: <concrete reason>`. In either case report `Created: <n>`, `Updated: <n>`, `Reused: <n>`, and `Removed: <n>` on separate lines. Count only confirmed creates, updates, reuses, and removals. Use zero when a failure stops the run before any of them.
