# <code>find-react-organization-debt</code>

<img class="agent-float" src="/agents/tahir-south.png" alt="" />

Check how the React code in `web/src/` is organized and record the places where its structure makes future changes harder. Use it when features have become tangled together or components are doing too much. This task doesn't change any code.

```
execute $janissary/ai/tasks/research/find-react-organization-debt.md
```

## What it does

1. Updates `master` and reads the technical debt backlog so it doesn't repeat an entry, including ones you declined.
2. Compares `web/src/` with the React code organization guideline.
3. Drops anything that breaks a rule but costs nothing in practice, and anything too large to finish in one sitting.
4. Records up to 10 findings, starting with the ones that spread as code is added.

It runs on its own and doesn't ask questions. It works by reading, so it doesn't run your linter, tests, or build.

## What it looks for

- One feature's files scattered across the tree, or one feature importing from another.
- Shared code that only one feature uses or that contains one feature's rules.
- Index files that only re-export other files.
- Components that contain business rules, and hooks that mix unrelated jobs.
- Service code that's tied to React, can't be replaced in a test, or never cleans up after itself.

## What it records

<img class="agent-float left" src="/agents/fariz-south-east.png" alt="" />

Each entry goes at the end of `development` in `product/backlog/technical-debt.md`. It names the files and the guideline section, describes the change and the tests that protect it, and says what the problem costs you now. Complexity and risk are scored out of 10.

When the fix is to extract code from a single file, the entry names [`improve-modularity`](/user-documentation/task-reference/improve-modularity) as the task to run. Larger moves don't name a task, so [`resolve-technical-debt`](/user-documentation/task-reference/resolve-technical-debt) plans them itself.

## What it changes

Only the technical debt backlog. The task commits the new entries on `master` and pushes them, with no pull request.

It needs a clean working tree. If there are modified or untracked files, it stops and lists them.

## What it needs

A React app in `web/src/`, and `product/backlog/technical-debt.md`.

## Related tasks

- [`find-technical-debt`](/user-documentation/task-reference/find-technical-debt): look for debt across the whole codebase.
- [`find-namespaces`](/user-documentation/task-reference/find-namespaces): find files in `src/` that belong in a folder together.
