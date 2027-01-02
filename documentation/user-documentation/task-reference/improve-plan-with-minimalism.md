# <code>improve-plan-with-minimalism</code>

<img class="agent-float" src="/agents/idris-south.png" alt="" />

Trim a draft plan so it builds no more than its goal needs. Use it when a plan feels heavier than the feature it describes.

```
execute $janissary/ai/tasks/planning/improve-plan-with-minimalism.md [plan]
```

## What to give it

Name a plan in `product/plans/draft/`. With no name, the task takes the only draft there. If there are several, it lists them and stops so you can choose. If there are none, it says so and stops.

## What it does

The task prepares the workspace, then reads the plan and the code around it. For each new piece the plan proposes, it asks these questions in order and stops at the first yes:

1. Can the goal be met without it? Then it's removed.
2. Does your code already do this? Then the plan reuses it.
3. Does the language's standard library do it?
4. Does the platform do it, such as the browser or the operating system?
5. Does a package you already installed do it?
6. Would a line or a few lines be enough? Then the plan describes the smaller version.

Anything that gets no yes stays as it was. The task then rates the trimmed plan with [`rate-plan-complexity`](/user-documentation/task-reference/rate-plan-complexity). It runs on its own and doesn't ask questions.

## What it won't cut

<img class="agent-float left" src="/agents/cavus-south-east.png" alt="" />

It keeps security, accessibility, checks on untrusted input, and error handling that prevents data loss. It also keeps anything your goal asks for and any design choice the plan gives a checkable reason for. When a cut would change what the goal promises, the report lists it under **Open** for you to decide.

If the plan takes a shortcut on purpose, the task adds a sentence on its limit and how to improve it later.

## What it changes

Only the plan file, and it adds no code to the plan. The plan stays in `draft/`, and the task doesn't commit or push.

## Related tasks

- [`improve-plan`](/user-documentation/task-reference/improve-plan): fix wrong references and unclear steps. This task doesn't look for those, so run both if you need both.
- [`plan-a-new-feature`](/user-documentation/task-reference/plan-a-new-feature): write a plan from a feature idea. It runs both improvement tasks for you.
