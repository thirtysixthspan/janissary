# Say what a task module does when the agent can't run its script

**Complexity: 1/10** — ~1 added line, 1 edited file, 3 requirements (p=3.00)

## Goal

The task module guideline tells an author to give the exact command for a module's script. It doesn't say what the task does when the agent can't run that command. An unattended agent may have nobody to approve it, and a Janissary subagent has no shell. This fix has `task.md` stop and report in that case, so a missing script run never turns into a skipped step or an invented result.

## Requirements

1. The guideline tells the author to have `task.md` stop and report when the agent can't run the script (backlog entry: "doesn't say what the task does when the agent can't run it").
2. The guideline tells the author to have `task.md` forbid skipping the script or making up its result (backlog entry: "have the agent skip the script and improvise its result").
3. The guideline says a Janissary subagent has no shell, so it can't run a module's script at all, wherever the module is (backlog entry: "so it can read the script there but never run it").

## Design decisions

- **Rewrite the script bullet instead of adding one.** The guideline has grown with each repair, so the bullet stays about as long as it was. The background on the runner is shortened to make room.
- **Use the same stop rule as the fallback bullet.** That bullet already has `task.md` stop and report when the agent can't open a file it needs, so an author learns one pattern for both cases.
- **Name missing approval as a reason to stop, and offer no way around it.** The bullet doesn't call a module's script trusted or approved in advance. See [Assumptions](#assumptions) 3.
- **State the subagent limit without tying it to an installed module.** A subagent has no shell in its own workspace either. See [Assumptions](#assumptions) 1 and 2.

## Preserved behavior

None found

## Assumptions

1. A Janissary subagent has no shell: `src/acp/internal-tools.ts:47` `Standard harness tools such as bash and shell are not enabled in this session`.
2. A subagent can open the other files of a module in its workspace, so it can read a script it can't run: `product/specs/subagent.md:57` `can therefore open the module's other files beside its`.
3. Only the scripts in `scripts/` are called trusted: `ai/guidelines/running-scripts.md:15` `are considered trusted`.
4. An unattended task has nobody to ask: `ai/shared/agents.md:11` `do not ask the user questions or wait for feedback at any step`.

## Existing functionality

1. The bullet to rewrite: `ai/guidelines/task-modules.md:20` `Give the exact command wherever a script is run`.
2. The stop rule to match: `ai/guidelines/task-modules.md:19` `also says to stop and report when the agent can't open a file it needs`.

## Implementation steps

1. **Rewrite the script bullet** in `ai/guidelines/task-modules.md` as the design decisions describe, following `ai/guidelines/human-writing-guidelines.md`. Keep the exact command, the installed fallback, the rule against the script runner even by passing it a path, the advice on scripts other tasks could use, and the note about the agent lint. Build command: `$janissary/scripts/run.mjs check-diff`. Run `npm run lint:agents` as well, because the diff check selects nothing for Markdown files under `ai/`.

## Tests

None. This is a documentation-only change with no code, and files under `ai/` get no automated tests. It is checked by reading.

## Out of scope

- The other entries in the pull request backlog, including the one about what an installed script can load and the one about `ai/guidelines/running-scripts.md`.
- Giving a subagent a shell, or any change to an agent permission file.
- Any change to a spec, because no application behavior changes.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`. Neither may report an error, and the agent lint may not give a new warning.
2. Read the bullet beside `ai/guidelines/running-scripts.md` and the “Autonomous tool loop” section of `product/specs/acp.md`. A claim either one contradicts, a way around a permission prompt, or a statement that a module's script is trusted means the bullet is wrong.
3. Compare the bullet with its previous version. It must be about as long, and every other line of the guideline must be unchanged.
