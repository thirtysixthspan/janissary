# Send agents who edit or cite a task file to the task modules guideline

**Complexity: 1/10** — ~1 added line, 1 edited file, 3 requirements (p=3.00)

## Goal

The table in `AGENTS.md` is what brings an agent to a guideline. The “Task modules” row covers creating, moving, and reorganizing a task file, but the guideline also has rules for someone who only edits a task or mentions a module's file from somewhere else. This fix widens the row so those agents read the rules too.

## Requirements

1. The row's trigger covers editing a task file under `ai/tasks/` (backlog entry: "leaves out editing an existing one, which the guideline's rules also govern").
2. The row's trigger covers citing a module's file from outside the module (backlog entry: "adds a citation of a file in that module to `ai/tasks/feature/build-a-feature.md` or `ai/guidelines/harness-delegation.md`").
3. The row still names creating, moving, and reorganizing a task file (`product/plans/complete/task-modules-4-write-the-guideline.md`, requirement 4: "to be read when creating, moving, or reorganizing a task file").

## Design decisions

- **The new trigger is “Creating, editing, moving, or reorganizing a task file under `ai/tasks/`, or citing a task module's file from elsewhere”.** It keeps the current wording and adds one verb and one short clause, in the style of the neighboring rows. See [Assumptions](#assumptions) 1 and 2.
- **Citing gets its own clause.** The file that holds the citation may be a guideline or a spec, so no wording about editing a task file covers it. See [Assumptions](#assumptions) 3.
- **Only the row changes.** The guideline's rules are right as written, and `CLAUDE.md` stays the one-line include.

## Preserved behavior

None found

## Assumptions

1. The current trigger: `AGENTS.md:24` `Creating, moving, or reorganizing a task file under`.
2. Neighboring rows name a plain edit: `AGENTS.md:17` `Writing, changing, planning, or reviewing tests`, and `AGENTS.md:23` `Writing, updating, reading, or integrating an entry`.
3. The guideline has rules for a plain edit and for files outside a module: `ai/guidelines/task-modules.md:18` `Give the full project path in backticks wherever a file is opened`, and `ai/guidelines/task-modules.md:13` `No task or guideline outside the module tells an agent to open or run another file in it`.

## Existing functionality

1. The row to change: `AGENTS.md:24` `[Task modules](ai/guidelines/task-modules.md)`.

## Implementation steps

1. **Reword the trigger** in the “Task modules” row of the table in `AGENTS.md` as the design decisions say. Build command: `$janissary/scripts/run.mjs check-diff`. Run `npm run lint:agents` as well, because it reads `AGENTS.md`.

## Tests

None. This is a documentation-only change with no code. It is checked by reading.

## Out of scope

- Any other row of the table, and the text above it.
- The guideline itself, including the backlog entry about shared folders.
- A spec edit. `product/specs/agent-guidance.md` says that `AGENTS.md` directs agents to the guidelines, and doesn't list the triggers.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`. Neither may report an error or a new warning.
2. Read the row beside `ai/guidelines/task-modules.md`. An agent that adds a step to a module's file, or cites one from another task or a guideline, must match the trigger. If either doesn't, or if creating, moving, or reorganizing is no longer named, the edit is incomplete.
