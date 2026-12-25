# Move the documentation tasks into ai/tasks/documentation

**Complexity: 2/10** — ~20 changed lines, 4 files with working references, 5 requirements (p=4.19)

## Goal

Group the tasks that write, illustrate, and audit the documentation in `ai/tasks/documentation/`, beside `record-demo-from-script`. Two of them sit at the top level of `ai/tasks/` and one is under `research/`, so the task picker scatters related work. The issue asks to move the three "into ai/tasks/documentation/ updating references and documentation as required".

## Requirements

1. `take-documentation-screenshots.md`, `update-documentation.md`, and `find-user-documentation-gaps.md` are in `ai/tasks/documentation/`, and none remains at its old path.
2. Every relative link inside the moved tasks opens its target.
3. Every full path to a moved task in guidelines, tasks, and specs names the new location.
4. Each task keeps its file name, so launching one by its bare name still works.
5. Completed plans keep the old paths as a record.

## Design decisions

- **Leave bare-name mentions alone.** Many tasks say documentation "is owned by `update-documentation.md`". That names an owner without opening a file, and the name doesn't change.
- **Write full project paths where a moved task opens another task.** The task module guideline prefers this, and a short path such as `workspace/prepare-workspace.md` would no longer resolve from the new folder.
- **Leave nothing at the old paths.** The architecture principles rule out migration scaffolding.

## Preserved behavior

1. The task picker must still list tasks inside folders, so the moved tasks never disappear from it: `recurses into a non-special subdirectory, listing it as a dir row followed by its children` in `src/tasks.test.ts`.

## Assumptions

1. Bare names are matched recursively: `product/specs/agent-command.md:25`, "A bare task name is matched recursively".
2. No page under `documentation/` or `help/` names a moved task or its path, so none needs an edit or a backlog item.

## Existing functionality

1. The folder and its first task: `ai/tasks/documentation/record-demo-from-script/task.md`.
2. The agent lint rules `broken-relative-link` and `missing-task-reference` check the moved links and paths.

## Implementation steps

Move the three files with `git mv`. Correct the relative links in each, then the full paths in `ai/guidelines/task-modules.md` and `product/specs/docs-screenshots.md`. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

This changes documents only, so it adds no tests. The agent lint and a repository search verify it.

## Out of scope

- Changing what any of the tasks does.
- Moving other documentation-related files, such as the guidelines.

## Verification

Run `$janissary/scripts/run.mjs check-diff`, then `npm run lint:agents`, which must report no errors. Search for `ai/tasks/update-documentation`, `ai/tasks/take-documentation-screenshots`, and `research/find-user-documentation-gaps`: only completed plans may match. Any other match is a missed reference.
