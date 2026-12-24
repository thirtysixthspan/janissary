# Warn that the old task file still works while a move is unmerged

**Complexity: 1/10** — ~2 added lines, 1 edited file, 4 requirements (p=3.25)

## Goal

The task module guideline says a moved task's old bare name no longer finds it. That isn't true until the installation has the move too. An author who tries the old name or runs the agent lint can see success and miss a stale caller. This fix has the guideline say so, and say how to launch a task that reads itself from `master` before the move merges.

## Requirements

1. The guideline no longer says without qualification that the old bare name stops finding the task (backlog entry: "That holds only when the installation has moved too").
2. The guideline says the old bare name can quietly run the installation's old copy (backlog entry: "the old bare name quietly runs the old copy instead of failing").
3. The guideline says a stale `$janissary/` path can pass the agent lint in the same period (backlog entry: "a stale `$janissary/ai/tasks/<name>.md` reference passes while the installation holds the old file").
4. The guideline says to launch a task that reads itself from `master` by its old path until the move merges (backlog entry: "can't be found at its new path until the move merges").

## Design decisions

- **One new bullet in “Moving a task into a module”.** It covers the old name, the lint, and the launch path together, because all three come from the old file still being on `master` and in the installation. See [Assumptions](#assumptions) 1 to 4.
- **Correct the claim about the old bare name where it stands.** It becomes true once the installation has the move, so the sentence gets that condition.
- **The launch advice ends at the merge, not at the installation's update.** `master` has the new path from then on, and the review reads `master` first. See [Assumptions](#assumptions) 3.
- **Say nothing about a forwarding file.** The user declined one for the review.

## Preserved behavior

None found

## Assumptions

1. A bare name is looked up in the workspace and then in the installation: `src/agent/task-resolution.ts:67` `for (const source of ['project', 'janissary'] as const)`.
2. The agent lint also resolves a `$janissary/` path against the installation: `agent-lint/src/rules/missing-task-reference/rule.ts:50` `const environmentRoot = process.env.janissary`.
3. The review reads its own files from `master` first and the installation second: `ai/tasks/feature/review-pull-request/shared.md:35` "When `master` has no copy, read the installation's at `$janissary/<path>`".
4. A workspace's installation is the main checkout, which can lag behind the branch: `ai/guidelines/running-scripts.md:13` "points `$janissary` at the main checkout".

## Existing functionality

1. The sentence to correct: `ai/guidelines/task-modules.md:33` "so `agent execute <name>.md` no longer finds the task".

## Implementation steps

1. **Edit the section “Moving a task into a module”** in `ai/guidelines/task-modules.md` as the design decisions describe, following `ai/guidelines/human-writing-guidelines.md`. Build command: `$janissary/scripts/run.mjs check-diff`. Run `npm run lint:agents` as well, because the diff check selects nothing for Markdown files under `ai/`.

## Tests

None. This is a documentation-only change with no code, and files under `ai/` get no automated tests. It is checked by reading.

## Out of scope

- A forwarding file at a moved task's old path.
- Any change to task resolution or the agent lint. The “Task resolution” section of `product/specs/agent-command.md` already describes the lookup order.
- The other entries in the pull request backlog, including documentation pages, renaming a module, and the copied lint facts.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`. Neither may report an error, and the agent lint may not add a warning.
2. Read the section beside `findBareTask` in `src/agent/task-resolution.ts` and `tokenBases` in `agent-lint/src/rules/missing-task-reference/rule.ts`. A claim about the old name or the lint that differs from them means the section is wrong.
