# Say what a shipped task module does without a project guideline

**Complexity: 1/10** — ~1 added line, 1 edited file, 2 requirements (p=2.80)

## Goal

A task module that ships with Janissary reads a guideline describing the project from the project alone. Many projects don't have that guideline, and the task module guideline doesn't say what happens then. An author can take the stop rule beside it as the answer and ship a module that stops in every such project. This fix says that the module goes on without the guideline.

## Requirements

1. The guideline says a shipped module goes on without a guideline describing the project when the project has none (backlog entry: "not what a shipped module does when the project has no such guideline").
2. The stop rule still covers a file the task can't be finished without, and can't be read as covering a missing project guideline (backlog entry: "the stop rule beside it can be read as covering that case").

## Design decisions

- **Add the answer to the sentence that raises the question.** A few words after “comes only from the project” settle the case before the reader reaches the stop rule, so the stop rule keeps its wording.
- **Match the review's own answer.** The bullet already points to the review's `shared.md` as the example. See [Assumptions](#assumptions) 1 and 2.

## Preserved behavior

None found

## Assumptions

1. The review goes on without a project guideline that is missing: `ai/tasks/feature/review-pull-request/shared.md:37` `When master has no copy, go on without it`.
2. The review stops only when its own task file or shared rules are missing: `ai/tasks/feature/review-pull-request/shared.md:39` `say so and stop`.
3. A new project starts with no guidelines: `src/project/init.ts:8` `'ai/guidelines'` is in the list of directories to create, and nothing is copied into it.

## Existing functionality

1. The bullet to change: `ai/guidelines/task-modules.md:19` `A module that ships with Janissary carries its own fallback`.

## Implementation steps

1. **Extend the project guideline sentence** in that bullet of `ai/guidelines/task-modules.md` as the design decisions describe, following `ai/guidelines/human-writing-guidelines.md`. Leave the rest of the bullet as it is. Build command: `$janissary/scripts/run.mjs check-diff`. Run `npm run lint:agents` as well, because the diff check selects nothing for Markdown files under `ai/`.

## Tests

None. This is a documentation-only change with no code, and files under `ai/` get no automated tests. It is checked by reading.

## Out of scope

- The wording of the stop rule and of the subagent sentence.
- Any change to the review module or to what `janus init` creates.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`. Neither may report an error, and the agent lint may not give a new warning.
2. Read the bullet beside the “Where instructions come from” section of `ai/tasks/feature/review-pull-request/shared.md`. If the two give different answers for a missing project guideline, or for a missing file the task needs, the bullet is wrong.
3. Compare the bullet with its previous version. Only the project guideline sentence may differ.
