# <code>remove-duplication</code>

<img class="agent-float" src="/agents/malik-south-east.png" alt="" />

Find one block of code that appears twice and replace both copies with a single shared function. Use it to work through duplicates one at a time, or to remove one you've just noticed.

```
execute $janissary/ai/tasks/hygiene/remove-duplication.md [target]
```

## What to give it

Nothing is required. To choose the duplicate, name the two files, one file, or the repeated code, such as `"the lastIndexOf('/') basename split"`. A duplicate you name can be too small for the detector to report. If the task can't find it in the code, it stops.

Without a target, it takes the largest duplicate inside a single file, because those are the safest. If there are none, it takes the largest one shared between two files.

## What it does

1. Prepares the workspace with [`prepare-workspace`](/user-documentation/task-reference/prepare-workspace), which switches to an up-to-date `master`.
2. Runs the tests, lint, and duplicate report. It stops if a test already fails.
3. Moves the repeated code into one function, in the same file, in the file that owns it, or in a new shared file.
4. Checks that the tests pass, lint is no worse, and the duplicate is gone. If the tests can't be fixed quickly, it restores the original code.
5. Reports the duplication before and after.

It runs on its own and doesn't ask questions.

## What it changes

<img class="agent-float left" src="/agents/hakim-south.png" alt="" />

At most three source files, including any new one. It may add an exported function, but it won't rename, remove, or change an existing one. It never edits a test or a configuration file.

It doesn't commit the change.

## What it won't touch

It skips duplicates in `src/controller.ts`, in tests, and in security, password, shell, terminal, network, or browser code. It also skips code shared between `src/` and `web/src/`. If you name one of these, it tells you which rule blocked it and stops.

## What it needs

An npm project with `test`, `lint`, and `duplication` scripts. The `duplication` script runs jscpd, the duplicate detector.

## Related tasks

- [`remove-deadcode`](/user-documentation/task-reference/remove-deadcode): delete code that nothing uses.
- [`improve-modularity`](/user-documentation/task-reference/improve-modularity): split a file that does too much.
- [`merge-change-to-master`](/user-documentation/task-reference/merge-change-to-master): ship the result.
