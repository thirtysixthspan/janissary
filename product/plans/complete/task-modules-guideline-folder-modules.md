# Count modules among a folder's tasks in the task modules guideline

**Complexity: 1/10** — ~1 added line, 1 edited file, 2 requirements (p=2.80)

## Goal

The task modules guideline lets guidance sit in a folder only when the folder's ordinary tasks share it. The agent guidance spec, which owns the rule, allows it for any of the folder's tasks, and a module is one of them. An author whose guidance is shared by the pull request review and its neighbors gets two different answers. This change makes the guideline agree with the spec.

## Requirements

1. The guideline lets guidance sit beside the tasks in one folder when a module is among the tasks that share it (work item: "guidance that a module shares with its neighbors in one folder is left out").
2. The guideline still says that a `shared.md` inside a module serves only that module's files (caller instruction: "Keep the sentence that a `shared.md` inside a module serves only that module's files").

## Design decisions

- **Only the second bullet under “When to use a module” changes** in `ai/guidelines/task-modules.md`. It is the one place the guideline limits the rule to ordinary tasks.
- **The bullet says outright that modules count.** Dropping “ordinary” would match the spec, but the bullet opens by keeping shared guidance out of a module, so a reader could still take “tasks” to leave modules out. See [Assumptions](#assumptions) 1 and 2.
- **The bullet gets no longer** (caller instruction: "make it no longer than it is now").

## Preserved behavior

None found

## Assumptions

1. The spec sets no limit on the kind of task: `product/specs/agent-guidance.md:9` `Guidance that only the tasks in one folder follow can sit beside them instead`.
2. The task listing returns a module as a task row beside ordinary tasks: `src/tasks.ts:34` `const isModule = isTaskModule(children);`.
3. The listing hides shared files whichever kind of task uses them: `src/tasks.ts:93` `const SHARED_NAMES = new Set(['shared.md', 'shared'])`.

## Existing functionality

1. The bullet already links to the section that owns the rule: `ai/guidelines/task-modules.md:8` `[agent guidance spec](../../product/specs/agent-guidance.md#shared-instruction-templates)`.

## Implementation steps

1. **Reword the bullet's third sentence** in `ai/guidelines/task-modules.md` as the design decisions describe, following `ai/guidelines/human-writing-guidelines.md`. Build command: `$janissary/scripts/run.mjs check-diff`. Run `npm run lint:agents` as well, because the diff check selects nothing for Markdown files under `ai/`.

## Tests

None. This is a documentation-only change, checked by reading. The listing behavior it relies on is already covered in `src/tasks.test.ts`.

## Out of scope

- A spec edit. `product/specs/agent-guidance.md` already states the rule in full.
- Creating a shared file or folder, or moving any shared guidance.
- Any other bullet in the guideline, including its facts about the agent lint and its rules for running a module's script.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`. Neither may report an error, and the agent lint may not add a warning.
2. Read the bullet beside the “Shared instruction templates” section of `product/specs/agent-guidance.md`. Both must allow folder guidance for every task in the folder. A limit that appears in only one of them means the edit is incomplete.
