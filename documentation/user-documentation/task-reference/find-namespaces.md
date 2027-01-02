# <code>find-namespaces</code>

<img class="agent-float" src="/agents/yusuf-south-west.png" alt="" />

Find groups of files that share a name prefix and would be easier to browse in a folder of their own. For example, `src/acp-loop.ts`, `src/acp-manager.ts`, and `src/acp-runner.ts` could become `loop.ts`, `manager.ts`, and `runner.ts` in `src/acp/`. This task records the groups and doesn't move any files.

```
execute $janissary/ai/tasks/research/find-namespaces.md
```

## What it does

1. Updates `master` and reads the technical debt backlog so it doesn't repeat an entry.
2. Lists the TypeScript files at every level of `src/` and groups them by folder and prefix.
3. Reads the files to check that they really belong together, and drops groups that only share a word by chance.
4. Looks for anything that would block the move, such as two files ending up with the same name or a build script that names an old path.

A new folder needs at least three related files. If a matching folder already exists, one file is enough. There's no limit on how many groups it records.

It runs on its own and doesn't ask questions.

## What it records

<img class="agent-float left" src="/agents/ahmed-south.png" alt="" />

Entries go in `product/backlog/technical-debt.md`. A group that can move now goes under `development`. A blocked group goes under `deferred`, with what has to change first.

Each entry lists the files, the new folder, and roughly how many other files need their imports updated. It also names the [`improve-namespacing`](/user-documentation/task-reference/improve-namespacing) task, which does the move.

## What it changes

Only the technical debt backlog. The task commits the new entries on `master` and pushes them, with no pull request. If it finds nothing new, it doesn't commit.

It needs a clean working tree. If there are modified or untracked files, it stops and lists them.

## What it needs

TypeScript code in `src/`, and `product/backlog/technical-debt.md`. Files under `web/src/` aren't searched for groups, only for imports that would need updating.

## Related tasks

- [`improve-namespacing`](/user-documentation/task-reference/improve-namespacing): move one group into its folder.
- [`resolve-technical-debt`](/user-documentation/task-reference/resolve-technical-debt): work through recorded entries, including these.
- [`find-react-organization-debt`](/user-documentation/task-reference/find-react-organization-debt): review how `web/src/` is organized.
