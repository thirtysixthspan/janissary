# Tell authors to record stale documentation pages when a task moves

**Complexity: 1/10** — ~4 added lines, 2 edited files, 3 requirements (p=3.38)

## Goal

The task modules guideline leaves stale pages under `documentation/` to `ai/tasks/update-documentation.md`. That task works only from items recorded in its backlog, so a page nobody records stays stale. This fix tells the author to record the pages, and records the one this pull request's own move leaves behind.

## Requirements

1. The guideline tells the author to add a `ready` Work Item to `product/backlog/documentation.md` for the stale pages (backlog entry: "The guideline doesn't tell the author to add an item there or to report the pages found").
2. The guideline says why: the documentation task works only from recorded items (backlog entry: "That task doesn't look for stale paths").
3. The documentation backlog has a `ready` Work Item for the page that still gives the review's old path, and the item says the change belongs after the merge (backlog entry: "The gap already shows in the move the guideline uses as its example").

## Design decisions

- **Reword the last bullet of “Moving a task into a module” in place.** It already names the documentation task, so the reason joins that sentence and one short sentence gives the instruction. The guideline has grown with each repair, so nothing else is added. See [Assumptions](#assumptions) 1.
- **Link the item's format instead of describing it.** The backlog guideline owns the shape of a Work Item. See [Assumptions](#assumptions) 2.
- **Tie the recorded item to the merge.** The old path is right for readers until this pull request merges, so the item says to change the page after that.

## Preserved behavior

None found

## Assumptions

1. The documentation task takes the first recorded item and stops when there is none: `ai/tasks/update-documentation.md:66` `Your item is the **first** bullet in`.
2. A Work Item is a bullet, a complexity line, and a plan paragraph: `ai/guidelines/backlog.md:54` `### Work Item`. The documentation backlog accepts that type: `product/backlog/documentation.md:3` `Accepts Work Items`.
3. Only one page still gives the old path, in two example commands: `documentation/user-documentation/workflows/pull-request-review.md:8` `execute ./ai/tasks/feature/review-pull-request.md 232`, and line 18 of the same page.
4. The task's name in the picker is unchanged, so mentions of `review-pull-request` alone are still right: `product/specs/agent-command.md:25` `matches by its directory name`.

## Existing functionality

1. The same handoff in another task: `ai/tasks/feature/work-pull-request-issue.md:132` `append a ready Work Item`.

## Implementation steps

1. **Reword the bullet** in `ai/guidelines/task-modules.md` as the design decisions describe, following `ai/guidelines/human-writing-guidelines.md`. Build command: `$janissary/scripts/run.mjs check-diff`. Run `npm run lint:agents` as well, because the diff check selects nothing for Markdown files under `ai/`.
2. **Append the Work Item** to the end of the `ready` section of `product/backlog/documentation.md`, leaving every other line as it is. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

None. This is a documentation-only change with no code, and files under `ai/` get no automated tests. It is checked by reading.

## Out of scope

- Editing anything under `documentation/`. `ai/tasks/update-documentation.md` does that.
- Changing `ai/tasks/update-documentation.md` to look for stale paths itself.
- The other entries in the pull request backlog, including renaming a module and the copied facts about the agent lint.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`. Neither may report an error, and the agent lint may not give a new warning.
2. Read the reworded bullet beside Step 2 of `ai/tasks/update-documentation.md`. The bullet is wrong if that task would find a stale page nobody recorded.
3. Search `documentation/` for `review-pull-request.md`. The new Work Item must name every page the search finds.
