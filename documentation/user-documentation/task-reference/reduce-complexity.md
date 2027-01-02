# <code>reduce-complexity</code>

<img class="agent-float" src="/agents/yusuf-south.png" alt="" />

Make one function you name easier to follow without changing what it does. Use it when the linter flags a function for cognitive complexity, a score for how hard its branches and nesting are to read.

```
execute $janissary/ai/tasks/hygiene/reduce-complexity.md <function>
```

## What to give it

One function, which is required. The task never picks one for you. Any of these forms works:

- A function name: `parseConfig`
- A file and function: `"config.ts parseConfig()"`
- A file and line: `src/config.ts:42`

## What it does

1. Prepares the workspace with [`prepare-workspace`](/user-documentation/task-reference/prepare-workspace), which switches to an up-to-date `master`.
2. Records the function's complexity and the file's quality score, and runs the tests that depend on the file.
3. Simplifies the function, for example by moving a block into a small helper or returning early.
4. Checks that the complexity warning is gone, the tests still pass, and lint reports nothing new.
5. Reports the change and the before and after scores.

It runs on its own and doesn't ask questions.

## What it changes

<img class="agent-float left" src="/agents/ekrem-south-east.png" alt="" />

Normally only the file that holds the function. If the simpler version pushes that file over its line limit, the task runs [`improve-modularity`](/user-documentation/task-reference/improve-modularity) on it, which can create new files and update a few import paths.

The task never edits a test to make it pass or silences a warning. It doesn't commit the change.

The file's overall quality score can get slightly worse, by up to one point, because a new helper adds a few lines. The report marks that as accepted.

## When it stops

<img class="agent-float" src="/agents/hakim-south-east.png" alt="" />

It leaves the code alone if the name doesn't match exactly one function, if related tests already fail, or if there's no safe way to simplify the function within its file. If a check fails after the change, it stops and leaves the change uncommitted for you to look at.

## What it needs

An npm project with a `lint:diff` script, Vitest projects named `server` and `client`, and an `fta.json` file for FTA, the tool that scores file quality.

## Related tasks

- [`find-complex-code`](/user-documentation/task-reference/find-complex-code): find functions worth simplifying and record them.
- [`improve-modularity`](/user-documentation/task-reference/improve-modularity): split a file that is too long.
- [`merge-change-to-master`](/user-documentation/task-reference/merge-change-to-master): ship the result.
