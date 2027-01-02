# <code>decompose-plan</code>

<img class="agent-float" src="/agents/hamza-south-west.png" alt="" />

Split one plan into smaller plans, called subplans, that can be built and checked one after another. Use it when a plan is too large to build and review in one piece.

```
execute $janissary/ai/tasks/planning/decompose-plan.md [plan]
```

## What to give it

Name a plan in `product/plans/draft/` or `product/plans/ready/`. With no name, the task takes the only plan in `ready/`. If there are several, it lists them and stops so you can choose. If there are none, it says so and stops. It refuses a plan that is already complete or deferred.

The plan doesn't need a complexity rating. The task splits whatever you give it, whatever the rating.

## What it does

1. Prepares the workspace with [`prepare-workspace`](/user-documentation/task-reference/prepare-workspace).
2. Lists every requirement and edge case in your plan.
3. Writes the subplans in build order, aiming for a complexity of 1 to 5 each. The project still builds after each one.
4. Rates each subplan with [`rate-plan-complexity`](/user-documentation/task-reference/rate-plan-complexity).
5. Improves each one with [`improve-plan`](/user-documentation/task-reference/improve-plan), using a separate agent per subplan, all at the same time.
6. Checks that the subplans agree with each other and that every requirement landed in one.

It runs on its own and doesn't ask questions.

## What you get

<img class="agent-float left" src="/agents/malik-south.png" alt="" />

The subplans end up in `product/plans/ready/`, named after your plan with a number and a short description, such as `my-plan-2-add-settings.md`. A plan with no sensible smaller pieces becomes a single subplan that covers all of it.

A subplan's rating can rise when it's improved. The task doesn't split it again, even above 5. The report shows the first and final rating of each subplan, what it depends on, and which subplan covers each requirement.

## What it changes

Only files in `product/plans/`. It adds the subplans and moves your original plan, text unchanged, to `product/plans/complete/`, where it stays as the record of the whole feature. That folder doesn't mean the feature is built yet.

It writes no code, doesn't commit, and opens no pull request.

## When it stops

<img class="agent-float" src="/agents/selim-south-west.png" alt="" />

If a subplan can't be improved after three attempts, or two subplans still disagree after two more rounds of fixes, the task stops and reports the problem. Your original plan and the drafts stay where they are.

## Related tasks

- [`build-a-feature`](/user-documentation/task-reference/build-a-feature): build a ready plan.
- [`build-a-complex-feature`](/user-documentation/task-reference/build-a-complex-feature): build a whole plan on one pull request. It splits plans rated 6 or higher for you.
