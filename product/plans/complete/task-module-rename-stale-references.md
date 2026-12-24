# Cover moving or renaming a task module and its parts

**Complexity: 1/10** — ~4 added lines, 1 edited file, 4 requirements (p=3.36)

## Goal

The task module guideline tells an author how to find stale references only when a task moves into a module. Moving or renaming a whole module, or one of its part files, leaves stale references too, and most of them are inside the module. This fix widens the same section to cover those moves.

## Requirements

1. The section's heading and its advice cover moving or renaming a module or one of its files, as well as moving a task into a module (backlog entry: "covers only a task moving into a module, and not renaming or moving a module or one of its part files").
2. The section says that moving or renaming a module changes the full paths its own files use for each other (backlog entry: "changes every full project path its files use for each other").
3. The section says that renaming a part leaves bare mentions of it in its siblings (backlog entry: "Renaming one part file leaves its siblings' bare mentions stale").
4. The section keeps every rule it has now, and grows by no more than about 30 words (caller's constraint).

## Design decisions

- **Widen the heading and the present wording.** The search, the lint's gaps, the unmerged move, and the records to leave alone are the same for every kind of move, so a second set of rules would only repeat them.
- **Add one sentence for what differs.** It joins the bullet on updating the old path or name, just before the instruction to search, because it names two more places where the old one survives. The next bullet already says the lint skips bare names. See [Assumptions](#assumptions) 1 and 2.
- **Search for the old directory name too.** A module's bare name is its directory name, so that is what goes stale when the module is renamed. See [Assumptions](#assumptions) 3.

## Preserved behavior

None found

## Assumptions

1. Files in a module open each other by full project path, and may name a sibling by its bare name: `ai/guidelines/task-modules.md:18` `Give the full project path in backticks wherever a file is opened`, and line 20 of the same file, `A mention that only names a sibling can stay a bare name`.
2. The agent lint ignores a name without a slash: `agent-lint/src/markdown/referenced-paths.ts:90` `!token.includes('/')`.
3. A bare name matches a module by its directory name: `product/specs/agent-command.md:25` `matches by its directory name`.
4. Nothing in `ai/`, `AGENTS.md`, or `product/specs/` links to the section's old anchor, so the new heading breaks no link: a search for `moving-a-task-into-a-module` finds nothing.

## Existing functionality

1. The section to widen: `ai/guidelines/task-modules.md:30` `## Moving a task into a module`.

## Implementation steps

1. **Edit the section** in `ai/guidelines/task-modules.md` as the design decisions describe, following `ai/guidelines/human-writing-guidelines.md`. Build command: `$janissary/scripts/run.mjs check-diff`. Run `npm run lint:agents` as well, because the diff check selects nothing for Markdown files under `ai/`.

## Tests

None. This is a documentation-only change with no code, and files under `ai/` get no automated tests. It is checked by reading.

## Out of scope

- The other entries in the pull request backlog: shared guidance in a folder, the copied facts about the agent lint, and `ai/guidelines/running-scripts.md`.
- Any change to the agent lint, such as reporting a bare name that matches no sibling.
- Completed plans that name the section by its old heading. They are a record of their time.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`. Neither may report an error, and the agent lint may not give a new warning.
2. Read the section as someone renaming `ai/tasks/feature/review-pull-request/security.md`, then as someone moving the whole review to another folder. The edit is incomplete if either reader isn't told to update the review's own files.
3. Compare the section with its earlier text. A rule that is missing, or growth well past 30 words, means the edit went too far.
