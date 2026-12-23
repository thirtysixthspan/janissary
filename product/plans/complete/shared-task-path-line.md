# Build the task path line of both run prompts in one place

**Complexity: 2/10** — ~6 added lines, 2 edited files, 2 requirements, 4 test scenarios (p=3.86)

## Goal

"The subagent prompt builds its task path line from its own copy of the template that the ordinary agent prompt already uses." A later change to how a run is told its task's location can be made in one prompt and missed in the other. This refactor gives the line and the text beneath it one definition. No prompt changes.

## Requirements

1. The wording of the task path line, and the task text beneath it, is defined once and used by both prompts ("Nothing shares the wording").
2. A test compares the ordinary agent prompt with a literal string and shows that it names the task by its absolute path when a workspace-relative path is also known ("Every prompt must stay exactly as it is, character for character").

## Design decisions

- **The caller chooses the path.** The two prompts name different paths on purpose. The ordinary agent has native tools and gets the absolute path. The subagent's file commands accept only workspace-relative paths, so it gets that form when there is one. The shared function takes the chosen path and the text, not a snapshot.
- **The function lives in `src/subagent/primer.ts`.** `src/agent/command-tools.ts` already imports from that module, so no new dependency or cycle appears. See [Assumptions](#assumptions) 1.
- **The inline branch stays as it is.** It has no path line, and its placeholder has its own backlog entry.

## Preserved behavior

1. A subagent task outside the workspace must never lose its absolute path line or the note before it. Pinned by "says the files beside a task named by its absolute path may not open, then names the path directly above the text" in `src/subagent/primer.test.ts`.
2. A subagent task inside the workspace must never be named by its absolute path. Pinned by "names a task inside the workspace by its workspace-relative path" in `src/subagent/primer.test.ts`.
3. An inline assignment must never gain a path line. Pinned by "places an inline assignment verbatim and only once, with no task path" in `src/subagent/primer.test.ts`.

## Assumptions

1. The agent module already depends on the subagent primer: `src/agent/command-tools.ts:10` `import { isSubagentCommandLine } from '../subagent/primer.js'`. The primer's only import from `src/agent/` is a type: `src/subagent/primer.ts:2` `import type { AgentSnapshot }`.
2. No test pins the ordinary agent prompt with a literal: `src/agent/execute.test.ts:81` builds its expected value with `commandTools.agentPrimer(run.snapshot)`.

## Existing functionality

1. The ordinary agent's copy: `src/agent/command-tools.ts:18` `Task (${snapshot.taskPath})`.
2. The subagent's copy: `src/subagent/primer.ts:33` `Task (${task.workspaceTaskPath ?? task.taskPath})`.

## Implementation steps

1. **Pin the ordinary agent prompt, then share the line.** Everything lands in one commit. Build command: `$janissary/scripts/run.mjs check-diff`.
   - Add the literal test for `agentPrimer` and confirm it passes before the source changes.
   - In `src/subagent/primer.ts`, export a function `taskSection` that takes a path and a task text and returns the path line with the text beneath it. Use it in `subagentTaskPrompt`.
   - In `src/agent/command-tools.ts`, use the same function in `agentPrimer` with `snapshot.taskPath`.

   Both prompts still contain, for example:

   ```text
   Task (/clone/ai/tasks/review/task.md):
   <task text>
   ```

## Tests

- `src/agent/command-tools.test.ts`: the exact ordinary agent prompt for a snapshot that has both an absolute and a workspace-relative path (requirement 2). It fails if the agent is given the relative path or if its wording changes.
- Requirement 1 has no visible effect. The exact subagent prompt tests under [Preserved behavior](#preserved-behavior) and the new agent test show that sharing the line changed neither prompt.

## Out of scope

- The `inline` placeholder in `taskPath`, which has its own backlog entry.
- Run titles, which `task-modules-2-title-module-runs.md` covers.
- Any change to which path a prompt names, and any spec change, since the specs already describe the unchanged prompts.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`. It must report no error.
2. Search the production code in `src/` for `` `Task (${ ``. It must appear once, in `src/subagent/primer.ts`. A second match means the wording is still duplicated.
