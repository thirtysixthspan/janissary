# Say what a task module does when the project lacks its files

**Complexity: 1/10** — ~1 added line, 1 edited file, 4 requirements (p=3.16)

## Goal

A task module that ships with Janissary can run in a project that has no copy of the module. The guideline tells authors to cite a module's files by project path, and those paths open nothing there. This fix has the guideline tell authors to write the fallback into the module itself, so each new module doesn't have to rediscover what the review already does.

## Requirements

1. The guideline says a module that ships with Janissary names the installed copy as the fallback in its own text (backlog entry: "the agent may not have this repository's rule for finding a shipped task").
2. The guideline links to the rule for finding a shipped task (backlog entry: "the new guideline neither states nor links it").
3. The guideline says such a module tells the agent what to do when a file it needs isn't found in either place (backlog entry: "its `task.md` says what to do when neither place has a copy. The guideline mentions neither habit").
4. The guideline says a Janissary subagent running an installed task gets only the text of `task.md` and can't open the module's other files (backlog entry: "For a Janissary subagent the fallback can't work at all").

## Design decisions

- **One new bullet in “How the files refer to each other”,** directly after the bullet on full project paths, because it says what happens when such a path opens nothing.
- **Link to the owners.** `ai/guidelines/shortcuts.md` owns the lookup order and `product/specs/subagent.md` owns the subagent limit. The bullet names each fact briefly and links to it. See [Assumptions](#assumptions) 1 and 2.
- **Ask for a fallback, not for a fixed first place to look.** The review reads from `master` before the installation on purpose, so the bullet cites it as an example of the fallback. See [Assumptions](#assumptions) 3.

## Preserved behavior

None found

## Assumptions

1. The lookup rule is the project first, then the installation: `ai/guidelines/shortcuts.md:11` `If the project doesn't have that file, use $janissary/ai/tasks/<path>`.
2. A subagent can't open an installed module's other files: `product/specs/subagent.md:61` `It cannot open the other files of an installed task module`.
3. The review module already carries both habits: `ai/tasks/feature/review-pull-request/task.md:9` `When neither has one, report that and stop`, and `ai/tasks/feature/review-pull-request/shared.md:39` `If neither place has a copy of your task file or of this file, say so and stop`.

## Existing functionality

1. The bullet this one follows: `ai/guidelines/task-modules.md:18` `Give the full project path in backticks wherever a file is opened`.

## Implementation steps

1. **Add the bullet** to `ai/guidelines/task-modules.md` as the design decisions describe, following `ai/guidelines/human-writing-guidelines.md`. Build command: `$janissary/scripts/run.mjs check-diff`. Run `npm run lint:agents` as well, because the diff check selects nothing for Markdown files under `ai/`.

## Tests

None. This is a documentation-only change with no code, and files under `ai/` get no automated tests. It is checked by reading.

## Out of scope

- Any change to the review module, which already does what the bullet asks.
- The other entries in the pull request backlog: references left behind by a move, running a module's script, the `AGENTS.md` trigger, and shared folders.
- Any change to how a subagent loads an installed module.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`. Neither may report an error, and the agent lint may not warn about the guideline.
2. Read the bullet beside `ai/guidelines/shortcuts.md`, the “Task prompt” section of `product/specs/subagent.md`, and the review module. A statement that differs from the first two, or a rule the review breaks, means the bullet is wrong.
