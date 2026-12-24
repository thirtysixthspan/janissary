# Say what a task module does when a subagent can't open its files

**Complexity: 1/10** — ~2 added lines, 1 edited file, 3 requirements (p=3.09)

## Goal

A Janissary subagent running an installed task module gets only the text of `task.md`. The guideline states that limit as background and gives the author nothing to do about it, so authors keep moving required steps into files the subagent can't open. This fix turns the sentence into two instructions: `task.md` stops and reports when it can't open a file it needs, and a module meant to work for such a subagent keeps its required steps in `task.md`.

## Requirements

1. The guideline tells the author to have `task.md` stop and report when it can't open a file it needs (backlog entry: "to have `task.md` stop and say it can't run this way").
2. The guideline tells an author who wants the installed module to work for a subagent to keep every required step in `task.md` (backlog entry: "The author isn't told to keep the steps a subagent needs in `task.md`").
3. The rule that an agent given only `task.md` can finish the task agrees with that limit, and `task.md` may still send the agent to other files in the module (backlog entry: "The limit also sits badly with the rule under “What `task.md` holds”").

## Design decisions

- **Rewrite the background sentence as an instruction.** The guideline has grown with each repair, so the bullet stays about as long as it was.
- **The stop rule replaces “what to do if neither has one”.** A file missing from both places is one case of a file the agent can't open. The rule covers only a file the task needs, so a task can still go on without an optional one, as the review does for a project guideline. See [Assumptions](#assumptions) 3.
- **Splitting a task into files stays allowed.** Keeping the required steps in `task.md` is a condition for working with a subagent that runs the installed copy, not a rule for every module.
- **Qualify the “given only that file” sentence instead of removing it.** `task.md` still holds the whole task, provided the agent can open the files it's sent to.

## Preserved behavior

None found

## Assumptions

1. A subagent running an installed task can't open any other installed file: `product/specs/subagent.md:61` `the subagent receives only the text of the task file itself`.
2. The `$janissary` fallback doesn't help such a subagent: `product/specs/subagent.md:57` `its file commands refuse that path`.
3. The review stops when a file it needs is missing and goes on without an optional one: `ai/tasks/feature/review-pull-request/shared.md:39` `say so and stop`, and `ai/tasks/feature/review-pull-request/shared.md:37` `go on without it`.

## Existing functionality

1. The bullet to rewrite: `ai/guidelines/task-modules.md:19` `A module that ships with Janissary carries its own fallback`.
2. The sentence to qualify: `ai/guidelines/task-modules.md:12` `An agent given only that file can finish the task`.

## Implementation steps

1. **Rewrite both bullets** in `ai/guidelines/task-modules.md` as the design decisions describe, following `ai/guidelines/human-writing-guidelines.md`. Keep the fallback, the project guideline rule, the pointer to the review's `shared.md`, and the link to the subagent spec. Build command: `$janissary/scripts/run.mjs check-diff`. Run `npm run lint:agents` as well, because the diff check selects nothing for Markdown files under `ai/`.

## Tests

None. This is a documentation-only change with no code, and files under `ai/` get no automated tests. It is checked by reading.

## Out of scope

- The other entries in the pull request backlog, including the one about a script the agent can't run.
- Giving a subagent read access to the installation.
- Any change to the subagent spec or to the review module.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`. Neither may report an error, and the agent lint may not give a new warning.
2. Read both bullets beside the “Task prompt” section of `product/specs/subagent.md` and the “Where instructions come from” section of `ai/tasks/feature/review-pull-request/shared.md`. A claim the spec contradicts, or a rule that forbids the review's separate files, means the guideline is wrong.
3. Compare the fallback bullet with its previous version. It must be about as long, and every other bullet except the first under “What `task.md` holds” must be unchanged.
