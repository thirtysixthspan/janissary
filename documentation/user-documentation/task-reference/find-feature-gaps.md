# <code>find-feature-gaps</code>

<img class="agent-float" src="/agents/selim-south-east.png" alt="" />

Compare the features you already have with the best version of each one in other products, and record where yours fall short. For example, it might compare your editor with VS Code's and note that yours has no go-to-definition. For features you don't have at all, use [`find-feature-ideas`](/user-documentation/task-reference/find-feature-ideas).

```
execute $janissary/ai/tasks/research/find-feature-gaps.md
```

## What it does

1. Updates `master` and reads the features backlog so it doesn't repeat an entry.
2. Reads every spec in `product/specs/` and matches each feature to the kind of product that does it best.
3. Searches the web for what those products offer, one feature area at a time.
4. Records up to 10 gaps, favoring the features people use most and spreading entries across areas where it can.

It runs on its own and doesn't ask questions. It doesn't build, test, or run your app.

The task's instructions and example comparisons are written for Janissary itself. In another project, expect the agent to adapt them to your specs, or keep your own copy of the task with comparisons that suit your product.

## What it records

<img class="agent-float left" src="/agents/bilal-south-east.png" alt="" />

Each entry goes at the end of `development` in `product/backlog/features.md`. It names the improvement, describes roughly what closing the gap would involve, names the product it was compared with, and says what could break. Complexity and risk are scored out of 10.

These are suggestions. Move the ones you want to `ready`, then plan them with [`plan-a-new-feature`](/user-documentation/task-reference/plan-a-new-feature).

## What it changes

Only the features backlog. The task commits the new entries on `master` and pushes them, with no pull request.

It needs a clean working tree. If there are modified or untracked files, it stops and lists them.

## What it needs

Specs in `product/specs/`, a `product/backlog/features.md` file, and an agent that can search the web.

## Related tasks

- [`find-feature-ideas`](/user-documentation/task-reference/find-feature-ideas): look for features you don't have yet.
- [`plan-a-new-feature`](/user-documentation/task-reference/plan-a-new-feature): turn an entry into a plan.
- [`find-bugs`](/user-documentation/task-reference/find-bugs): check whether features do what their specs say.
