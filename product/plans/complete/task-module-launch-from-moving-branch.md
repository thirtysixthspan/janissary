# Say how to launch a moved task from the branch that moves it

**Complexity: 1/10** — ~2 added lines, 1 edited file, 4 requirements (p=3.25)

## Goal

The task module guideline says to launch a task that reads itself from `master` by its old path until the move merges. The author who needs that advice is usually on the branch that made the move, and that branch has no file at the old path. A direct launch there fails with an unknown task error, and a delegated reviewer given the new path finds no copy on `master` and stops. This fix has the guideline say how to make the launch work.

## Requirements

1. The guideline says the moving branch has no file at the old path (backlog entry: "that branch has deleted the old file").
2. The guideline says to launch such a task through a harness child whose command and `context` both name the old path (backlog entry: "in both its command and its `context`").
3. The guideline says the `context` tells the child to read `master`'s copy before it opens the task (backlog entry: "because the `context` makes the reviewer read `master`'s copy before it opens the task").
4. The guideline says the old path applies even where a guideline on the branch gives the new one (backlog entry: "A launch that follows both guidelines therefore sends the child to a path that neither `master` nor the installation has yet").

## Design decisions

- **Split the launch advice into its own bullet.** The bullet it ends today is about what a clean lint or a working old name proves, and it is already long. The launch is a separate instruction.
- **Link to the delegation guideline for how the child reads `master`'s copy.** That guideline owns the steps, so this one doesn't repeat them. See [Assumptions](#assumptions) 3.
- **Leave the delegation guideline alone.** The new path it names is right once the move merges.
- **Say nothing about a forwarding file.** The user declined one.

## Preserved behavior

None found

## Assumptions

1. An explicit project path has no fallback to the installation: `src/agent/task-resolution.ts:38` "throw taskError(`unknown task "${request}"`)".
2. A launch that names the old path in both places works from the moving branch: `product/plans/complete/task-modules-3-move-the-review.md:48` "in both its command and its `context`".
3. The delegation guideline owns how a review child reads its task: `ai/guidelines/harness-delegation.md:55` "A review child reads its task from `master`."
4. The agent lint doesn't check a link's fragment, so the anchor needs a check by hand: `agent-lint/README.md:155` "the fragment itself is not validated".

## Existing functionality

1. The sentence to replace: `ai/guidelines/task-modules.md:34` "Until the merge, launch a task that reads itself from `master`, as the review does, by its old path."

## Implementation steps

1. **Replace the last sentence of the bullet with a bullet of its own** in the section “Moving or renaming a task, module, or part” of `ai/guidelines/task-modules.md`, as the design decisions describe and following `ai/guidelines/human-writing-guidelines.md`. Build command: `$janissary/scripts/run.mjs check-diff`. Run `npm run lint:agents` as well.

## Tests

None. This is a documentation-only change with no code, and files under `ai/` get no automated tests. It is checked by reading.

## Out of scope

- Any change to `ai/guidelines/harness-delegation.md` or to task resolution.
- A forwarding file at a moved task's old path.
- The other two entries in the pull request backlog, about how a shipped script finds its files and about a project with no guideline.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`. Neither may report an error or a new warning.
2. Follow the new bullet's link. It must land on the section that holds “A review child reads its task from `master`”.
3. Read the new bullet beside that passage as an author on a branch that moved the review. If it leaves you unsure which path to put in the command or the `context`, the edit is incomplete.
