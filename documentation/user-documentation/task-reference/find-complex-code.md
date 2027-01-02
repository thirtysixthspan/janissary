# <code>find-complex-code</code>

<img class="agent-float" src="/agents/dogan-south-west.png" alt="" />

Find the functions that are hardest to follow and record them as technical debt. Use it to choose targets for [`reduce-complexity`](/user-documentation/task-reference/reduce-complexity), which simplifies one function at a time. This task doesn't change any code.

```
execute $janissary/ai/tasks/research/find-complex-code.md
```

## What it does

1. Updates `master`, installs dependencies, and reads the technical debt backlog so it doesn't repeat an entry.
2. Runs your project's `lint` and `quality` scripts once each to get complexity scores. The score it uses, cognitive complexity, rises as a function gains branches and nesting.
3. Reads each flagged function in `src/` and `web/src/` to see where the complexity comes from. Test files are left out.
4. Drops any function that can't be simplified inside its own file.
5. Records up to five functions, starting with those furthest over the limit.

It runs on its own and doesn't ask questions. Finding nothing is a normal result.

## What it records

<img class="agent-float left" src="/agents/mahir-south.png" alt="" />

Each entry goes at the end of `development` in `product/backlog/technical-debt.md`. It names the function and its file, gives its score against the limit, suggests how to simplify it, and says what could break. It also names the `reduce-complexity` task, so [`resolve-technical-debt`](/user-documentation/task-reference/resolve-technical-debt) knows to run it.

Functions in sensitive code, such as security, shell, terminal, or network code, are still recorded. Their entries say so and get a risk score of at least 4 out of 10.

## What it changes

Only the technical debt backlog. The task commits the new entries on `master` and pushes them, with no pull request.

It needs a clean working tree. If there are modified or untracked files, it stops and lists them.

## What it needs

- `product/backlog/technical-debt.md`.
- An npm project with code in `src/` or `web/src/`.
- A `lint` script that reports the `sonarjs/cognitive-complexity` rule, and a `quality` script that prints FTA scores. FTA is a tool that rates how hard each file is to maintain.

## Related tasks

- [`reduce-complexity`](/user-documentation/task-reference/reduce-complexity): simplify one function.
- [`improve-modularity`](/user-documentation/task-reference/improve-modularity): split a file when the function can't be simplified in place.
- [`find-technical-debt`](/user-documentation/task-reference/find-technical-debt): look for other kinds of debt.
