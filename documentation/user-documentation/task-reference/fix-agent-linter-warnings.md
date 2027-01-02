# <code>fix-agent-linter-warnings</code>

<img class="agent-float" src="/agents/hamza-south.png" alt="" />

Clean up the instruction files you write for agents, without changing what they tell an agent to do. The task runs the agent linter, which checks Markdown instructions for problems such as filler phrases and repeated text, and fixes every warning it safely can.

```
execute $janissary/ai/tasks/fix-agent-linter-warnings.md [target]
```

## What to give it

With nothing added, the task works through every warning. To narrow it, name a file, a rule, or a line, or describe a group such as "the filler phrases in the hygiene tasks". If there are no warnings for your target, it says so and stops.

## What it does

1. Prepares the workspace and runs `npm run lint:agents`.
2. Sorts the warnings into ones it can fix safely and ones to leave alone.
3. Makes one small edit at a time, then rereads the passage to confirm the meaning hasn't changed.
4. Runs the linter again and undoes any edit that caused an error.
5. Reports each fix, and each warning it left with the reason.

It runs on its own and doesn't ask questions. When it isn't sure an edit keeps the meaning, it leaves the text as it was.

## Fixes that involve several files

<img class="agent-float left" src="/agents/mahir-south-west.png" alt="" />

Most fixes touch only the file with the warning. Two kinds reach further. When several files repeat the same guidance, the task moves it into a shared file under `ai/shared/` and points the originals to it. When one file overrides part of another's instructions, the task moves that variation into the file being overridden.

## What it changes

Only the Markdown instruction files involved in a fix. It never changes the linter, its settings, or its rules to make a warning go away.

It doesn't commit the changes, so you can review them first.

## When it stops

The task fixes warnings, not errors. If the linter reports even one error, it stops without editing anything. This matters in Janissary's own repository, where every rule is currently set to report errors. To use the task there, a rule has to be set to `warn` first.

It also stops if the linter can't run.

## What it needs

An npm script called `lint:agents` and the linter it runs, in an `agent-lint/` folder with an `agent-lint.config.json` file. Janissary's own repository has these. Most projects don't.

## Related tasks

- [`merge-change-to-master`](/user-documentation/task-reference/merge-change-to-master): ship the edits once you've reviewed them.
- [`quick-commit`](/user-documentation/task-reference/quick-commit): commit and push them without a pull request.
