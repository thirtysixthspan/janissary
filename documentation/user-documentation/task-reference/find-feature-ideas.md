# <code>find-feature-ideas</code>

<img class="agent-float" src="/agents/hakim-south.png" alt="" />

Research similar products and record features yours is missing or has only half finished. Use it when you want fresh ideas for the backlog. To look more closely at the features you already have, use [`find-feature-gaps`](/user-documentation/task-reference/find-feature-gaps).

```
execute $janissary/ai/tasks/research/find-feature-ideas.md
```

## What it does

1. Updates `master` and reads the features backlog so it doesn't repeat an entry.
2. Reads every spec in `product/specs/` to learn what your app does today.
3. Searches the web for comparable products and confirms how their features work.
4. Records up to 10 ideas, favoring ones that extend something you already have.

It runs on its own and doesn't ask questions. It doesn't build, test, or run your app.

The task describes the product it's researching as a terminal workspace for AI coding agents, because it was written for Janissary. For a different kind of product, keep your own copy of the task and change that description.

## What it records

<img class="agent-float left" src="/agents/demir-south-west.png" alt="" />

Each idea goes at the end of `development` in `product/backlog/features.md`. It names the feature, describes roughly how it would work in your app, names a real product that has it, and says what you'd gain and what could break. Complexity and risk are scored out of 10.

These are suggestions. Move the ones you want to `ready`, then plan them with [`plan-a-new-feature`](/user-documentation/task-reference/plan-a-new-feature).

## What it changes

Only the features backlog. The task commits the new entries on `master` and pushes them, with no pull request.

It needs a clean working tree. If there are modified or untracked files, it stops and lists them.

## What it needs

Specs in `product/specs/`, a `product/backlog/features.md` file, and an agent that can search the web.

## Related tasks

- [`find-feature-gaps`](/user-documentation/task-reference/find-feature-gaps): find where existing features fall short.
- [`plan-a-new-feature`](/user-documentation/task-reference/plan-a-new-feature): turn an idea into a plan.
- [`research-a-product-question`](/user-documentation/task-reference/research-a-product-question): answer one specific question instead.
