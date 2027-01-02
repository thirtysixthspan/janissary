# <code>remove-an-existing-feature</code>

<img class="agent-float" src="/agents/hakim-south-east.png" alt="" />

Remove a feature, or part of one, without breaking the rest of the app. The agent settles the scope with you, removes the code, tests, specs, and documentation, and opens a pull request. Use it for anything from a whole tab to a single command option.

```
execute $janissary/ai/tasks/feature/remove-an-existing-feature.md [feature]
```

## What to give it

Name the feature in your own words, or use its spec or command name, such as "the audio player" or `schedule`. If you name nothing, or the name isn't clear, the agent asks which feature you mean. It never guesses.

## What it does

1. Confirms that you have no uncommitted changes, then prepares the workspace.
2. Runs your project's checks, so it knows everything works before the removal.
3. Finds everything that belongs to the feature and everything that touches it.
4. Settles the scope with you and writes a removal plan.
5. Removes the feature and adjusts the features that used it.
6. Removes code that nothing uses any more because of the removal.
7. Checks that the remaining features work, then opens a pull request.

## What it asks you

<img class="agent-float left" src="/agents/fariz-south.png" alt="" />

This task needs you there to answer. It recommends an answer to each question and keeps asking until the scope is settled. The questions cover:

- what counts as part of the feature
- how each remaining feature should behave without it
- whether to keep code or documentation that other features share
- which labels, menus, and messages need new wording

If another feature can't work without the one you're removing, you choose whether to remove both, keep the part it needs, or stop. The agent also comes back to you if it finds something the plan didn't cover.

## What it changes

- **Files:** the feature's code, tests, styles, specs, help, documentation, and dependencies. Backlog entries about only that feature are deleted. The removal plan is saved in `product/plans/complete/`.
- **Git:** it commits to a new branch and pushes it.
- **Pull request:** it opens one and leaves it open. It never merges it. If users lose something they can see, the title marks a breaking change with `feat!`.

### What happens to the old feature

A removed command or key acts as if it never existed. There's no message about the removal and no transition period, even for an extension contract that plugins rely on. Settings and data already on people's machines aren't migrated or cleaned up.

Completed plans and changelog entries stay as they are. Unused code that was there before the removal is reported and left alone.

## How it checks the result

<img class="agent-float" src="/agents/ekrem-south-west.png" alt="" />

The agent runs a quick check after each step, then the full type check, linter, and tests. If documentation pages changed, it builds the documentation too. Finally, it tries out each feature it had to adjust in a temporary copy of the app. If it can't try one, it reports why and doesn't count it as a pass.

## When it stops

It stops before removing anything if you have uncommitted changes, your project has no test command, or its type check, linter, or tests already fail. You can also stop it while it's asking about scope.

If it has to stop after the removal has started, it undoes everything. You're never left with half a removal.

## What it needs

- A test command. The type check, linter, unused code scan, and documentation build are used if your project has them, and the report names any that are missing.
- GitHub access that can push branches and open pull requests.
- An [attached browser](/user-documentation/advanced-agents/harness#giving-a-harness-a-browser) to try out a web app's remaining features.

## Related tasks

- [`remove-deadcode`](/user-documentation/task-reference/remove-deadcode): remove unused code that was already there.
- [`review-pull-request`](/user-documentation/task-reference/review-pull-request): have the removal reviewed before you merge it.
- [`plan-a-new-feature`](/user-documentation/task-reference/plan-a-new-feature): plan something to take its place.
