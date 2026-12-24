# Tell authors to update references when a task moves into a module

**Complexity: 2/10** — ~7 added lines, 1 edited file, 5 requirements (p=3.59)

## Goal

Moving a task into a module changes its path and its bare name, so every mention of the old ones goes stale. The guideline covers only the moved file's own relative links. This fix has it tell the author to find the other mentions, and say which ones the agent lint won't report.

## Requirements

1. The guideline says a move changes the task's path to `<name>/task.md` and its bare name to the directory name (backlog entry: "A move also changes the task's path from `<name>.md` to `<name>/task.md`" and "The task's bare name changes as well").
2. The guideline tells the author to search for the old path and the old bare file name, and to update what still uses them (backlog entry: "says nothing about the references elsewhere that still point at the old path").
3. The guideline names what the agent lint doesn't check (backlog entry: "The agent lint only partly guards against this").
4. The guideline says completed plans, research reports, and the changelog keep the old path (canonical plan: "Completed plans, research reports, and the changelog keep the old paths as a record of their time").
5. The guideline keeps its advice on the moved file's own relative links (current guideline: "update its relative links").

## Design decisions

- **A new last section, “Moving a task into a module”.** The existing sentence on relative links moves there from the last bullet of “How the files refer to each other”, so all the advice on a move is in one place.
- **Name the lint's gaps from its code.** It reads only Markdown under `ai/` and `AGENTS.md`. In those files it skips a file name with no folder, unless the name is a link destination, and it skips fenced code blocks. The backlog entry doesn't mention fenced code, but a task's example commands often sit in it. See [Assumptions](#assumptions) 2 to 4.
- **Leave `documentation/` to its owner.** The search the guideline asks for also finds pages there, and a feature pull request may not edit them. The guideline names `ai/tasks/update-documentation.md` as the task that updates them. See [Assumptions](#assumptions) 5.
- **Say nothing about a forwarding file.** The user declined one for the review.

## Preserved behavior

None found

## Assumptions

1. A bare name matches a module by its directory name, so the old file name stops resolving: `src/agent/task-resolution.ts:71` `row.name === filename`, and `product/specs/agent-command.md:25` `matches by its directory name`.
2. The agent lint reads only these files: `agent-lint.config.json:2` `"files": ["ai/**/*.md", "AGENTS.md"]`.
3. A path without a slash is skipped, and a link destination is left to the link rule: `agent-lint/src/markdown/referenced-paths.ts:90` `!token.includes('/')`, and `agent-lint/README.md:186` `A link or reference-definition destination`.
4. Fenced code isn't scanned: `agent-lint/src/rules/missing-task-reference/rule.ts:152` `maskFences(file.text)`.
5. A feature pull request doesn't edit user or developer documentation: `ai/tasks/feature/work-pull-request-issue.md:5` `User and developer documentation is owned by`.

## Existing functionality

1. The sentence that moves: `ai/guidelines/task-modules.md:21` `Moving a task into a module puts it one folder deeper, so update its relative links`.

## Implementation steps

1. **Add the section** to `ai/guidelines/task-modules.md` as the design decisions describe, following `ai/guidelines/human-writing-guidelines.md`. Build command: `$janissary/scripts/run.mjs check-diff`. Run `npm run lint:agents` as well, because the diff check selects nothing for Markdown files under `ai/`.

## Tests

None. This is a documentation-only change with no code, and files under `ai/` get no automated tests. It is checked by reading.

## Out of scope

- The two research reports the backlog entry names. They keep the old path as a record of their time.
- Any change to the agent lint or its configuration.
- The other entries in the pull request backlog: running a module's script, the `AGENTS.md` trigger, and shared folders.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`. Neither may report an error, and the agent lint may not warn about the guideline.
2. Read the new section beside `agent-lint.config.json`, `agent-lint/src/markdown/referenced-paths.ts`, and the “Task resolution” section of `product/specs/agent-command.md`. A claim about the lint or a bare name that differs from them means the section is wrong.
