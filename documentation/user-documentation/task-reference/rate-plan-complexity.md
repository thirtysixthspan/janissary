# <code>rate-plan-complexity</code>

<img class="agent-float" src="/agents/mahir-south.png" alt="" />

Score how complex a plan will be to build, and write the score at the top of the plan. Use it to decide whether a plan can be built in one go or needs splitting first.

```
execute $janissary/ai/tasks/planning/rate-plan-complexity.md [plan]
```

## What to give it

Name a plan file in any status folder under `product/plans/`. With no name, the task rates the only plan in `product/plans/draft/`. If there are several drafts, it lists them and stops so you can choose. If there are none, it says so and stops.

## What it does

1. Prepares the workspace with [`prepare-workspace`](/user-documentation/task-reference/prepare-workspace).
2. Reads the plan and the code it will change.
3. Counts five things: lines to add, existing files to edit, requirements, test scenarios, and new units such as modules, functions, and types. Lines, files, and units count production code only.
4. Puts the counts through a fixed formula to get the score.
5. Writes the score under the plan's title, with a short reason, and reports the five counts behind it.

It runs on its own and doesn't ask questions.

## Read the score

<img class="agent-float left" src="/agents/tahir-south-east.png" alt="" />

Scores run from 1 to 9. The formula never gives a 10. It predicts the size of the whole pull request, including tests and docs, so two runs on the same plan should land close together.

Use a score to compare plans, not to predict an exact number of lines. Neighboring scores overlap a lot. In the pull requests behind the formula, a typical 3 changed about 108 lines, a 5 about 243, and a 7 about 1,377.

## What it changes

Only the plan's complexity line, which it adds or updates in place. It doesn't move the plan, commit, or push. If the plan's goal looks wrong, the report says so and the goal stays as you wrote it.

## Related tasks

- [`improve-plan`](/user-documentation/task-reference/improve-plan): correct a draft plan, then rate it.
- [`improve-plan-with-minimalism`](/user-documentation/task-reference/improve-plan-with-minimalism): trim a draft plan, then rate it.
- [`decompose-plan`](/user-documentation/task-reference/decompose-plan): split a plan into smaller ones.
