# <code>improve-namespacing</code>

<img class="agent-float" src="/agents/idris-south.png" alt="" />

Move a group of files or folders that share a name prefix into a folder of their own. For example, `src/acp-loop.ts` and `src/acp-tools.ts` become `src/acp/loop.ts` and `src/acp/tools.ts`. Use it when a folder has become a long flat list.

```
execute $janissary/ai/tasks/hygiene/improve-namespacing.md [group]
```

## What to give it

Nothing is required. To choose the group, give a prefix (`acp`), a pattern (`"src/remote/channel-*"`), a file or folder in the group, or a description such as `"the monitor files"`. If that matches several groups, or none, the task reports it and stops.

Without a group, it picks the most closely related one it finds under `src/` or `web/src/`. It prefers a folder that already exists, or a new one that would hold three to six items.

## What it does

1. Prepares the workspace with [`prepare-workspace`](/user-documentation/task-reference/prepare-workspace), which switches to an up-to-date `master`.
2. Checks that the project compiles and its tests pass.
3. Moves the group, along with its tests, and drops the prefix from each name.
4. Updates every import that pointed at a moved file.
5. Checks types, tests, lint, and quality scores again, and looks for leftover references to the old paths.

It runs on its own and doesn't ask questions.

## What it changes

<img class="agent-float left" src="/agents/tahir-south-west.png" alt="" />

Files move, and import paths change to match. Nothing else in any file is edited, so the code does exactly what it did before. The task doesn't commit the change.

Commit or set aside your own work before you start. If the move goes wrong, the task undoes it with `git reset --hard HEAD` and `git clean -fd src web`. Together those discard every uncommitted change to a tracked file, and any untracked file under `src` or `web`, including yours.

## When it stops

It stops if the project doesn't compile or a test fails before the move. It also won't move a group if two files would end up with the same name, if the move needs a change to the code's logic, or if a configuration file or build script contains one of the old paths. If you named the group, it reports the reason and stops. Otherwise it tries the next group.

## What it needs

An npm project with `typecheck`, `lint`, `test`, and `quality` scripts, and TypeScript code under `src/` or `web/src/`.

## Related tasks

- [`find-namespaces`](/user-documentation/task-reference/find-namespaces): find groups worth moving and record them without changing code.
- [`improve-modularity`](/user-documentation/task-reference/improve-modularity): split or move a single file.
- [`merge-change-to-master`](/user-documentation/task-reference/merge-change-to-master): ship the result.
