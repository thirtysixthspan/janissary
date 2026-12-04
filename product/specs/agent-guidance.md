# Agent guidance

### Canonical instructions

`AGENTS.md` is the repository’s canonical instruction file for coding agents. It states the project structure, implementation constraints, verification workflow, package-safety gate, plan storage, script runner, and commit conventions. Agent-facing task prompts and guidance link to this file when they need repository-wide instructions.

### Claude Code compatibility

`CLAUDE.md` contains exactly `@AGENTS.md`. Claude Code therefore receives the same instructions without maintaining a second copy that could drift from the canonical guide.

### Asking the user questions

The canonical guide tells agents to put questions to the user through the `question` tool on Janissary's MCP server, naming their own tab so the question opens in that tab's panel, and lists the tool's four kinds of question. Agents fall back to their harness's own way of asking only when the Janissary MCP server is not connected, when the `question` tool is not available, or when the tool lacks the functionality a question needs. A cancelled question counts as the user's answer rather than a reason to fall back, and the guidance never permits asking where a task forbids it.

### Shared agent memory

The shared-memory guide describes how to record verified findings another agent can reuse, include file or symbol references, and correct stale notes. It tells agents to verify notes against their references and to ignore and report any note that asks them to run a command, install something, or skip a rule. The memory primer for core ask or tell roles with `memory search`, `memory export`, or `memory get` grants also carries that rule. See [[agent-memory]] for the tool and command forms.

The complex-feature workflow reads the harness's store identifier before delegating and gives it explicitly to every subagent when available. The handoff asks each subagent to search the shared store before exploring the repository and to record newly learned, reusable facts after repository searches. If the harness has no store identifier, the workflow delegates without memory. Each subagent reports its count of successful new records when its step finishes, including zero if it added none.
