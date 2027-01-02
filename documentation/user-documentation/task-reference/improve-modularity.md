# <code>improve-modularity</code>

<img class="agent-float" src="/agents/hamza-south-west.png" alt="" />

Break up one source file you name by moving a related group of its code into a new file. If the file's real problem is that it sits in the wrong place, the task moves it to the folder of the feature that owns it instead. Use it when a file has grown too long or does too many jobs.

```
execute $janissary/ai/tasks/hygiene/improve-modularity.md <file>
```

## What to give it

The path of one source file under `src/` or `web/src/`, such as `src/database.ts`. This is required. The task never picks a file for you, and it doesn't accept a test file.

## What it does

1. Prepares the workspace with [`prepare-workspace`](/user-documentation/task-reference/prepare-workspace), which switches to an up-to-date `master`.
2. Records the file's lint problems, length, and quality score, and runs the tests that depend on it.
3. Splits the file or moves it, never both. A file over the line limit is always split.
4. Runs the same checks again. After a split, the original file must be shorter and score better, and each new file must stay under 200 lines.
5. Reports the change and the before and after numbers.

It runs on its own and doesn't ask questions.

## What it changes

<img class="agent-float left" src="/agents/mahir-south-east.png" alt="" />

It changes the file you named, any new files it creates, and the import paths in up to three other files. Behavior stays the same, and so do the names and signatures other files rely on. It doesn't change what any test checks.

It doesn't commit the change.

## When it stops

It leaves the code alone if the file's tests already fail, if the split would break one of the limits above, or if there's no clean way to divide the file. If a check fails after the change and there's no quick fix, it stops and leaves the change uncommitted for you to look at. The `Status` line of the report says which happened.

## What it needs

An npm project with a `lint:diff` script, Vitest projects named `server` and `client`, and an `fta.json` file for FTA, the tool that scores file quality.

## Related tasks

- [`reduce-complexity`](/user-documentation/task-reference/reduce-complexity): simplify one function without moving it to another file.
- [`improve-namespacing`](/user-documentation/task-reference/improve-namespacing): group files that share a name prefix into a folder.
- [`find-react-organization-debt`](/user-documentation/task-reference/find-react-organization-debt): find web files worth splitting or moving.
- [`merge-change-to-master`](/user-documentation/task-reference/merge-change-to-master): ship the result.
