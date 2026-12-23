# Add a guideline for writing task modules

**Complexity: 2/10** — 4 requirements, ~25 added lines, 1 edited file and 1 new guideline (p=3.73)

## Goal

Agents who write or reorganize tasks need to know that a task can be a directory of files, when that is the right shape, and how the files inside refer to each other. This subplan adds that guideline and lists it in the repository guide.

This is subplan 4 of 4 of `product/plans/complete/task-modules.md`. It depends on `task-modules-1-list-modules.md`, whose behavior it describes, and `task-modules-3-move-the-review.md`, whose review module is the first example.

## Requirements

1. A guideline says when to use a module (user answer: "A guideline for writing task modules").
2. It says what `task.md` must hold (user answer: "A guideline for writing task modules").
3. It says how a module's files refer to each other (user answer: "A guideline for writing task modules").
4. The table in `AGENTS.md` lists the guideline, to be read when creating, moving, or reorganizing a task file (source plan, implementation step 4).

## Design decisions

- **The guideline is `ai/guidelines/task-modules.md`.** Its row in the `AGENTS.md` table is labeled “Task modules” and goes directly after the “Backlog entries” row. The trigger says a task file under `ai/tasks/`, because the “Plan template” row already uses "task" for a product work item. `CLAUDE.md` stays the one-line `@AGENTS.md` include and isn't edited.
- **What a module is:** one sentence says that a directory beneath `ai/tasks/` directly holding a file named exactly `task.md` is a module, and links to `product/specs/task-picker.md` for what the picker shows. The spec owns the listing rules, so the guideline doesn't repeat them.
- **When to use a module:** a task with files no other task needs. When not to: guidance several tasks share stays in `ai/shared/` or a `shared.md`. The guideline tells the two uses of `shared.md` apart: one beside ordinary tasks serves those tasks, and one inside a module, as in the review, serves only that module's files.
- **What `task.md` holds:** the whole task, meaning that an agent given only that file can finish the task. It may send the agent to other files in the module, as the review does for each dimension, and it says when to open each one.
- **`task.md` is the module's only entry point, and the rest of the module is private to it.** No task or guideline outside the module tells an agent to open or run another file in it. A person can still run a part by its explicit path when that part is written to allow it, as the review's dimension files are. The guideline states both, so nobody reads the rule as a reason to remove those direct runs.
- **How files refer to each other:** by full project path in backticks wherever a file is opened (user answer: "Full paths wherever a file is opened"). A mention that only names a sibling, such as "belongs to `security.md`", can stay a bare name. A Markdown link to a file outside the module, such as a guideline, keeps a destination relative to the linking file. See [Assumptions](#assumptions) 3.
- **Example paths are real or use an angle-bracket placeholder,** such as `ai/tasks/<folder>/<module>/task.md`. An invented path fails the agent lint. See [Assumptions](#assumptions) 2.

## Preserved behavior

None found

## Assumptions

1. Each guideline has a row in a two-column table: `AGENTS.md:9` `| Guideline | Read when |`.
2. The agent lint checks every `.md` path that contains a slash, unless the path holds a placeholder character: `agent-lint/src/markdown/referenced-paths.ts:7` `const PLACEHOLDER_CHARS = '<>*?{}'`.
3. The agent lint resolves a relative Markdown link from the linking file's own directory, so a full project path fails as a link destination: `agent-lint/src/rules/broken-relative-link/rule.ts:88` `path.dirname(file.absolutePath)`.

## Existing functionality

1. The first module, to name as the example: `ai/tasks/feature/review-pull-request/task.md`, delivered by `task-modules-3-move-the-review.md`.
2. A guideline that links to the spec owning its details, as this one does: `ai/guidelines/testing-practices.md:29` `[check runner spec](../../product/specs/testing.md)`.

## Implementation steps

1. **Write the guideline** `ai/guidelines/task-modules.md` as the design decisions describe, following `ai/guidelines/human-writing-guidelines.md`, and add its row to the table in `AGENTS.md`. Build command: `$janissary/scripts/run.mjs check-diff`. It selects no check for Markdown files under `ai/`, so run `npm run lint:agents` as well before committing.

## Tests

None. This is a documentation-only change, checked by reading.

## Out of scope

- Turning any other task into a module.
- A mention of modules in `help/tasks.md`, which the user declined.
- A spec edit. No spec lists the guidelines, and the earlier subplans already update the specs that describe modules.
- User and developer documentation, which `update-documentation.md` owns.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`. Neither may report an error, and the agent lint may not warn about the new guideline.
2. Read `ai/guidelines/task-modules.md` beside the review module and the “Listing” section of `product/specs/task-picker.md`. They must agree on what makes a directory a module, what the picker shows, and how a module's files are cited. A rule that the review module breaks, such as one that forbids its `shared.md` or its dimension files' direct runs, means the guideline is wrong.
3. Read the table in `AGENTS.md`. The new row must link to the guideline and name creating, moving, and reorganizing a task file.
