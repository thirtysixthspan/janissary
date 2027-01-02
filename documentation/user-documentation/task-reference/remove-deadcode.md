# <code>remove-deadcode</code>

<img class="agent-float" src="/agents/fariz-south.png" alt="" />

Delete code that nothing uses: unused files, exports, types, and dependencies. It relies on Knip, a tool that finds them, and clears everything that's safe to remove in one run.

```
execute $janissary/ai/tasks/hygiene/remove-deadcode.md [target]
```

## What to give it

Nothing is required. To limit the run, name a file, an export, or a dependency, or describe a group such as `"the unused theme helpers"`. If Knip reports nothing for that target, the task says so and stops.

## What it does

1. Prepares the workspace with [`prepare-workspace`](/user-documentation/task-reference/prepare-workspace), which switches to an up-to-date `master`.
2. Checks that the project compiles and that lint and tests pass. It stops if they don't.
3. Runs Knip and sorts each finding into "remove" or "leave alone."
4. Removes the safe ones, then checks everything again. If a removal breaks something, it puts that code back.
5. Reports what it removed, what it skipped, and why.

It runs on its own and doesn't ask questions.

## What it changes

<img class="agent-float left" src="/agents/demir-south-west.png" alt="" />

It deletes unused code and the imports left over from it. Removing a dependency also updates `package.json` and `package-lock.json`. It never adds or rewrites logic, edits a test, or changes Knip's settings to hide a finding.

It doesn't commit the change.

The task makes `.bak` copies while it works and deletes them at the end. That cleanup matches every `.bak` file in the project root and under `src/`, so move any of your own first.

## What it leaves alone

These stay in place and appear in the report, even if you name one:

- Anything in `src/controller.ts`.
- Security, password, shell, terminal, network, and browser code.
- Code that could only go by editing a test, or by touching more than about five files.
- Names used indirectly, such as in a string, a dynamic import, or another repository.

## What it needs

An npm project that uses TypeScript, with `test`, `lint`, and `knip` scripts.

## Related tasks

- [`remove-duplication`](/user-documentation/task-reference/remove-duplication): merge repeated code instead of deleting unused code.
- [`remove-an-existing-feature`](/user-documentation/task-reference/remove-an-existing-feature): take out a feature that is still in use.
- [`merge-change-to-master`](/user-documentation/task-reference/merge-change-to-master): ship the result.
