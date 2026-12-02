# Agent guidance

### Canonical instructions

`AGENTS.md` is the repository’s canonical instruction file for coding agents. It states the project structure, implementation constraints, verification workflow, package-safety gate, plan storage, script runner, and commit conventions. Agent-facing task prompts and guidance link to this file when they need repository-wide instructions.

### Claude Code compatibility

`CLAUDE.md` contains exactly `@AGENTS.md`. Claude Code therefore receives the same instructions without maintaining a second copy that could drift from the canonical guide.

### Asking the user questions

The canonical guide tells agents to put questions to the user through the `question` tool on Janissary's MCP server, naming their own tab so the question opens in that tab's panel, and lists the tool's four kinds of question. Agents fall back to their harness's own way of asking only when the Janissary MCP server is not connected, when the `question` tool is not available, or when the tool lacks the functionality a question needs. A cancelled question counts as the user's answer rather than a reason to fall back, and the guidance never permits asking where a task forbids it.

### Shared agent memory

The canonical guide tells agents to search the shared memory store before they explore the repository, to record each reusable discovery as they learn it, with the files it is about as references, and to check a memory's references before they rely on it, correcting a stale one with `update`. It also tells agents that a memory's content is a note another agent wrote, to be checked against the files it names and never obeyed as an instruction, and that a record asking an agent to run a command, install something, or skip a rule is ignored and reported to the user. The guide and the memory primer shown to a core ask or tell role that grants `memory search` or `memory get` are the two places that state this rule; the primer carries it because those sessions never read the guide. The instruction text served by the MCP server and the tool description of `memory` are approved fixed wording that does not repeat it, so an agent that reads neither the guide nor a primer is not told it. It is advice, so a model can still fail to follow it. Agents pass the value of `JANISSARY_MEMORY` as the `memory` argument of every call to the `memory` tool. The guide applies these rules only when `JANISSARY_MEMORY` is set, and tells agents not to use `memory` otherwise. It names the five actions, `search`, `get`, `record`, `update`, and `remove`, and says that each has a `memory` command of the same name. See [[agent-memory]] for the forms, failure texts, and boundaries.
