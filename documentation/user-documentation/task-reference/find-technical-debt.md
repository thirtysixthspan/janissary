# <code>find-technical-debt</code>

<img class="agent-float" src="/agents/aslan-south-west.png" alt="" />

Read through your code and record the problems that make it harder or riskier to change. Use it for a broad review when you don't have a particular problem in mind. This task doesn't fix anything.

```
execute $janissary/ai/tasks/research/find-technical-debt.md
```

## What it does

1. Updates `master` and reads the technical debt backlog so it doesn't repeat an entry.
2. Reads broadly across `src/` and `web/src/`, using the agent's judgment rather than an analysis tool.
3. Records up to 10 findings, starting with those most likely to cause bugs or slow you down.

It runs on its own and doesn't ask questions.

## What it looks for

- Files and functions that are too long or do too many things.
- The same logic repeated in several places, or the same problem solved in different ways.
- Leftover `TODO` and `FIXME` notes, commented-out code, and outdated comments.
- Modules that depend on each other's internals, or code that no longer matches its spec.
- Places where types are bypassed.
- Risky code with few tests or none.

## What it records

<img class="agent-float left" src="/agents/hamza-south-west.png" alt="" />

Each entry goes at the end of `development` in `product/backlog/technical-debt.md`. It describes one change small enough to finish in one sitting, with the files involved, the reason to do it, and what could break. Complexity and risk are scored out of 10.

## What it changes

Only the technical debt backlog. The task commits the new entries on `master` and pushes them, with no pull request.

It needs a clean working tree. If there are modified or untracked files, it stops and lists them.

## What it needs

Code in `src/` or `web/src/`, and `product/backlog/technical-debt.md`.

## Related tasks

- [`resolve-technical-debt`](/user-documentation/task-reference/resolve-technical-debt): fix the first entry that's simple enough.
- [`find-complex-code`](/user-documentation/task-reference/find-complex-code): find complicated functions using measured scores.
- [`find-react-organization-debt`](/user-documentation/task-reference/find-react-organization-debt): review how the React code is organized.
- [`find-packages-to-update`](/user-documentation/task-reference/find-packages-to-update): find outdated packages worth upgrading.
