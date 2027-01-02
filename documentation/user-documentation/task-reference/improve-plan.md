# <code>improve-plan</code>

<img class="agent-float" src="/agents/orhan-south-west.png" alt="" />

Check a draft plan against your real code and fix whatever could send the person or agent building it the wrong way. Use it on a plan you wrote yourself, or on one that has sat for a while as the code moved on.

```
execute $janissary/ai/tasks/planning/improve-plan.md [plan]
```

## What to give it

Name a plan in `product/plans/draft/`. With no name, the task takes the only draft there. If there are several, it lists them and stops so you can choose. If there are none, it says so and stops.

## What it does

1. Prepares the workspace with [`prepare-workspace`](/user-documentation/task-reference/prepare-workspace).
2. Checks every file, function, command, and behavior the plan mentions against the code.
3. Looks for gaps, such as places the plan forgot to change, vague steps, existing code it could reuse, missing tests, and no way to verify the result.
4. Edits the plan to close them.
5. Rates the improved plan with [`rate-plan-complexity`](/user-documentation/task-reference/rate-plan-complexity).

It runs on its own and doesn't ask questions. Where the plan left a technical choice open, such as a name, a file location, or how to handle an empty input, the task makes the choice and writes it in. Read the **Fixed** list in its report to see those decisions.

## What it changes

<img class="agent-float left" src="/agents/aslan-south-east.png" alt="" />

Only the plan file. It keeps your structure and wording where they already work, and it adds no code to the plan.

It doesn't change your goal. If the goal seems wrong or not worth doing, the report says so under **Open**. Gaps in your user documentation go there too, because plans don't cover documentation pages.

The plan stays in `draft/`. Moving it to `ready/` is your decision. The task doesn't commit or push.

## Related tasks

- [`improve-plan-with-minimalism`](/user-documentation/task-reference/improve-plan-with-minimalism): cut what the plan doesn't need to build. The two work well together.
- [`decompose-plan`](/user-documentation/task-reference/decompose-plan): split a large plan into smaller ones.
- [`plan-a-new-feature`](/user-documentation/task-reference/plan-a-new-feature): write a plan from a feature idea. It runs both improvement tasks for you.
