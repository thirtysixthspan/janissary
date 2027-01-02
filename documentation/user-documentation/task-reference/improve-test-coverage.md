# <code>improve-test-coverage</code>

<img class="agent-float" src="/agents/selim-south-west.png" alt="" />

Write tests for one source file that doesn't have enough of them. Use it to fill gaps a file at a time, or to protect a file before you change it.

```
execute $janissary/ai/tasks/hygiene/improve-test-coverage.md [file]
```

## What to give it

Nothing is required. To choose the file, give its path or name, or describe it, such as `"the move-operations hook"`. The task covers the lines a named file still misses, even if its coverage is already high.

Without a file, it takes the one under `src/` with the lowest line coverage, skipping files already at 90% or more. When nothing is left there, it moves on to `web/src/`.

## What it does

1. Prepares the workspace with [`prepare-workspace`](/user-documentation/task-reference/prepare-workspace), which switches to an up-to-date `master`.
2. Runs the whole test suite with coverage, and the linter. It stops if a test fails or lint reports an error.
3. Writes tests for the file's uncovered lines.
4. Runs everything again and checks that the file's line coverage went up.
5. Reports the coverage before and after.

It runs on its own and doesn't ask questions.

## What it changes

<img class="agent-float left" src="/agents/aslan-south-east.png" alt="" />

Only test files. It adds up to three new ones, or adds tests to an existing one. It never edits your source code or rewrites a test you already have. If a new test suggests a bug in the source, the task reports the bug and doesn't fix it.

It doesn't commit the change.

## What it won't test

It skips `src/` files that deal with security, passwords, shell commands, terminals, or the network, and files that only run with a real browser or another program. If you name one of these, it tells you which rule blocked it and stops. Without a name, it tries the next file.

## What it needs

An npm project with `coverage` and `lint` scripts. The `coverage` script has to print a table of files with their uncovered lines.

## Related tasks

- [`improve-codebase`](/user-documentation/task-reference/improve-codebase): let the agent decide whether tests are the most useful thing to work on.
- [`fix-a-bug`](/user-documentation/task-reference/fix-a-bug): fix a bug the new tests turn up.
- [`merge-change-to-master`](/user-documentation/task-reference/merge-change-to-master): ship the new tests.
