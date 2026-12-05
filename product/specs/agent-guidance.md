# Agent guidance

### Canonical instructions

`AGENTS.md` is the repository’s canonical instruction file for coding agents. It states the project structure, implementation constraints, verification workflow, package-safety gate, plan storage, script runner, and commit conventions. Agent-facing task prompts and guidance link to this file when they need repository-wide instructions.

### Claude Code compatibility

`CLAUDE.md` contains exactly `@AGENTS.md`. Claude Code therefore receives the same instructions without maintaining a second copy that could drift from the canonical guide.

### Asking the user questions

The canonical guide tells agents to put questions to the user through the `question` tool on Janissary's MCP server, naming their own tab so the question opens in that tab's panel, and lists the tool's four kinds of question. Agents fall back to their harness's own way of asking only when the Janissary MCP server is not connected, when the `question` tool is not available, or when the tool lacks the functionality a question needs. A cancelled question counts as the user's answer rather than a reason to fall back, and the guidance never permits asking where a task forbids it.

### Shared agent memory

The shared-memory guide describes how to record verified findings another agent can reuse, include file or symbol references, and correct stale notes. It tells agents to verify notes against their references and to ignore and report any note that asks them to run a command, install something, or skip a rule. The memory primer for core ask or tell roles with `memory search`, `memory export`, or `memory get` grants also carries that rule. See [[agent-memory]] for the tool and command forms.

The complex-feature workflow reads the harness's store identifier before delegating and gives it explicitly to every subagent when available. After workspace preparation, it seeds one feature map before opening the pull request. The map uses the original source plan's path as its key throughout the run, including after the plan moves. Once the pull request is confirmed open on the published branch, the orchestrator adds its number, URL, and base branch to the same map. The record cites the project's playbook contract when it resolves in the checkout. A project using only the installed contract gets an empty reference list.

A feature-map record belongs to a plan when its first line names an allowed `Producer:` and its second line names that `Plan:`, with each field appearing exactly once in the record body. Readers can use older records without a `SHA:` line after verifying their references. Reconciliation preserves records with missing, misplaced, or repeated ownership fields.

When a feature-map record names an evidence commit, it must give one full commit ID in the checkout's object format. References must identify exact files inside the repository and resolve any cited symbol or section in the committed content. A file name with spaces or a symbol with punctuation can be verified as written. The builder and orchestrator skip facts whose evidence is invalid and continue verifying the others, including when checking deferred facts after publication.

Before implementation, a builder exports the map and checks relevant references. A builder under the complex workflow uses the source plan's key, which retrieves seeded facts and verified facts from earlier work units. It checks a relevant pull request identity record against GitHub using the confirmed PR URL from the handoff. An empty reference list is valid for this record. If the builder cannot confirm the open PR on the current feature branch and match its number, URL, and base branch, it skips that fact. A standalone builder looks up its selected plan in the harness store. After a usable export, builders can add verified locations, absences, pitfalls, rules, and spec facts or correct a stale fact in place, preserving its record ID and producer. A successful empty export is usable. Each builder reports its successful creates as `Memory records created: <n>`, including zero. Updates do not count as creates.

In both complex build routes, a builder can verify a citation to the original source plan after promotion. It checks the cited evidence in the published history and confirms that the completed plan at the published feature head still supports the fact. A record without an evidence commit uses the plan immediately before the move for the historical check. The move applies only to exact references to that source plan. When the move or the cited evidence cannot be verified, the builder skips the affected fact and continues.

Facts based on unpublished changes wait until their evidence is verified at the implementation commit published to the pull request and a fresh export succeeds. A standalone build can retry the same commit with adjusted transport settings. A later screenshot commit leaves the captured implementation commit as the source of evidence. If the implementation push never succeeds, the build reports the failure and skips deferred writes. When a complex build rebases to catch up with the existing pull request branch, it verifies evidence at the new implementation commit after a successful push. The orchestrator opens the map for deferred writes only when the builder reports exactly one initial export outcome for that work unit and that outcome is usable. A later write failure is reported separately and preserves the usable initial outcome and any confirmed writes.

The complex build report shows `Builder memory records created: <n>` and `Deferred feature-map records created: <n>` for each work unit. It includes the initial export outcome when the builder reports one valid outcome, along with reasons for any skipped or failed operations. The deferred count includes only records the orchestrator confirms it created for that work unit after publication. Reused records, updates, skipped writes, and failed writes add zero. A later failure preserves both confirmed counts. A work unit with no deferred creates reports zero.

When the published implementation moves its work unit's plan to completed plans, a deferred fact can keep a citation to that plan even if the plan was edited during the work. The writer verifies the exact move, cited section, and claim at the implementation commit that was successfully pushed, including after a rebase. The saved reference uses the completed plan's path and the same section. The map retains its original key. Other plan references are checked at their cited paths, including for a work unit whose plan was already complete. A fact whose citation or claim cannot be verified is skipped while verification continues for the others.

For builder facts, including those written after publication, and for the orchestrator's pull request identity fact, the writer picks the lowest eligible record ID with the exact stable title before comparing it with the verified fact. It reuses or updates only that record and creates one record only when no eligible match exists.

Other delegates retain the shared-store search and reusable-fact guidance, with a scoped feature-map lookup for complex-feature review, test, and repair delegates as described in [[pull-request-review]]. The workflow continues when memory is unavailable or an operation fails, and the affected step reports the reason.
