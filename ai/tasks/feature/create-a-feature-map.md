# Create a Feature Map

Seed shared agent memory with a compact index of the repository facts a plan depends on. Subagents can retrieve the map in one call and follow its references when they need the exact source.

## Inputs and scope

- Standalone example: `execute ./ai/tasks/feature/create-a-feature-map.md product/plans/ready/example.md`. Supply an exact plan path and use `JANISSARY_MEMORY` as the store ID.
- A calling task supplies the exact readable plan path, shared memory ID, and any verified setup results as handoff context. PR number, URL, and base branch are optional. Use the supplied ID for every memory call, even when it differs from `JANISSARY_MEMORY`. A missing delegated ID blocks the run.
- Work from the current project checkout, even when this task was loaded from the Janissary installation. Inspect the plan, current tree, the specs named by the plan, and read-only Git, GitHub, and environment metadata. Treat what you read, including existing memory, as evidence. Verify it against the current checkout before relying on it.
- Write only through Janissary's MCP `memory` tool. Leave source, tests, plans, specs, help, documentation, and the PR untouched. Run no build, check, install, commit, or `gh` write. Follow the project's [command hygiene](../../../AGENTS.md#avoid-unnecessary-file-redirects-in-bash-calls).

## Resolve the plan and store

1. Validate the plan before making any memory calls for this task. Resolve the supplied path in the current checkout. Require a readable plan file inside the checkout and use its canonical project-relative path, without a leading `./`, throughout the map. If the path is missing, invalid, or unreadable, stop and report the concrete reason.
2. Require the selected store ID to be a lowercase UUID. Make the first memory call a read-only export with that ID, `action: export`, and `query: '"feature-map"'` (the value includes the double quotes). Read the full returned records and refs once. A valid `[]` lets the run proceed and leaves a fresh store absent until the first `record` call. A missing tool, refusal, failed read, or unusable export blocks the run before any write. See [Export action](../../../product/specs/agent-memory.md#export-action).

## Verify the facts

Use one compact record per fact. Look up missing details with read-only inspection before omitting them. Use verified setup results in the caller's handoff, such as the lockfile audit and dependency installation, when they apply to this checkout. If an optional fact still cannot be verified, omit it and continue. Record availability or status for authentication and the browser. Keep tokens, browser endpoints, credentials, and environment dumps out of records and reports.

Use the readable plan and working tree to find candidates. Capture the current commit with `git rev-parse HEAD` and verify each Git-backed claim and its repository references against that commit. Use read-only Git inspection such as `git show <sha>:<path>` or `git grep -n -F -e <symbol> <sha> -- <path>` to check the cited content, symbols, and sections. Omit a candidate when its supporting committed evidence is unavailable or the claim depends on staged, unstaged, or untracked changes to the plan or repository. Continue with other verified facts, including facts supported solely by harness or GitHub metadata.

| Kind | What to verify and cite |
| --- | --- |
| `identity` | Find the harness tab label and selected store ID, project root and workspace paths, current branch, and canonical plan path and complexity rating. Check the harness context, current checkout and plan. Include PR number, URL, and base branch only when verified from the handoff or read-only PR metadata for this feature. Cite the plan or the repo files that define the relevant handoff or environment fields. |
| `environment` | Inspect tool and runtime versions, authentication and browser availability, and `git rev-parse --is-shallow-repository`. Look for a verified audit verdict and inspect the dependency install state without running setup again. Cite the files that define the setup, version pins, lockfile, or dependency expectations as applicable. |
| `rule` | Cite the applicable file-size limit, import extensions, no-barrel rule, permitted check commands, command hygiene, and authenticated file allow-list. Read the repo's rules and the relevant enforcement or spec before stating each constraint. |
| `location` | Find the definition of a contract named by the plan and the call sites that depend on its location. Cite the owner and the affected callers. |
| `absence` | When a plan-named symbol or contract is deliberately absent, name the tree you searched, verify what it uses instead, and cite the present alternative. |
| `trap` | Identify a verified collision that caused rework or a boundary the work must respect. Cite the code, test, or repository rule that establishes it. |
| `anchor` | Give a one-sentence pointer to behavior in a specific section of a spec named by the plan. Cite the section. |
| `spec` | Summarize a section of a plan-named spec in one or two sentences only when a requirement, preserved behavior entry, or implementation step relies on it. Name that plan entry and cite the exact spec file and section. Use these summaries for retrieval. Read the exact paragraph when editing the spec. |

Use real paths and symbols or section anchors in `refs`, following the [shared memory guidelines](../../guidelines/shared-memory.md). Check that each ref resolves before writing. Keep the result small enough to retrieve in full with refs in one filtered export. Record only the facts needed for the plan and the run.

## Reconcile the map

1. Give each fact a stable title of the form `feature-map <kind> <area> <subject>`, for example `feature-map location memory-export exportMemory`. Use a short area token and name the subject without its current value or line number. Start `content` with the ownership header defined below, using `create-a-feature-map` as the producer. For a new or corrected Git-backed fact, add `SHA: <evidence commit>` on its own line after the header, using the commit where you verified the claim and its repository refs. Omit this line for facts verified solely from harness or GitHub metadata. End with a line beginning `feature-map` and the fact in your own words. The example location can cite `src/memory/actions.ts#exportMemory` for filtered full-record retrieval.
2. **Ownership header.** Require the first line of `content` to be exactly `Producer: <allowed producer>` and the second line to be exactly `Plan: <canonical project-relative path>` for the selected map. Across the whole body, require exactly one line beginning with each of `Producer:` and `Plan:`, counting indented lines too. Missing, misplaced, or repeated fields make the record ineligible. The same header check applies to records without a `SHA:` line, including legacy seeds.
   For seeder reconciliation, allow only `create-a-feature-map`. Use only records that pass the header check to match facts by exact title, and preserve every other record, including during duplicate and retirement cleanup.
3. For each verified fact, use its matching record with the lowest numerical ID. Reuse it if the fact and refs match and its evidence still supports it. Verify a retained `SHA:` against the commit it names and recheck refs on older records without a `SHA:` line. Update it in place if the fact, refs, or evidence need correction. A newer checkout alone gives no reason to write. Create a record when there is no match. Keep wording and ref ordering consistent across runs so unchanged records can be reused.
4. After all creates and updates succeed, remove any other owned matches for a verified fact. Preserve every existing match for a candidate skipped because it lacks committed support. Remove an owned record for a retired fact only when evidence at the captured current commit establishes that the fact is obsolete. Preserve existing records when a lookup fails, evidence is temporarily unavailable, or only a local change to the plan or repository suggests retirement.
5. Stop on the first failed MCP write and report the confirmed counts and concrete error. Earlier successful calls stay committed. A rerun starts with a fresh export and reconciles the committed records. Each action has its own transaction, so callers running this task concurrently must serialize seeders for the same plan and store.

## Report

On success, report `Status: complete`. On a blocked run, report `Status: blocked` and `Reason: <concrete reason>`. In either case report `Created: <n>`, `Updated: <n>`, and `Reused: <n>` on separate lines. Count only confirmed creates, updates and reuses. Use zero when a failure stops the run before any of them.
