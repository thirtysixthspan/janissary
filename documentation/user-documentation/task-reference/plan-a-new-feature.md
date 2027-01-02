# <code>plan-a-new-feature</code>

<img class="agent-float" src="/agents/selim-south-west.png" alt="" />

Work with an agent to turn a feature idea into a plan that's ready to build. The agent studies your project, asks you about each decision, and merges the finished plan. Use it before [`build-a-feature`](/user-documentation/task-reference/build-a-feature).

```
execute $janissary/ai/tasks/feature/plan-a-new-feature.md [feature]
```

## What to give it

Nothing is required. With no name, the task plans the first entry under `ready` in `product/backlog/features.md`. If there are no ready entries, it stops.

You can name a ready entry by its title, a paraphrase, or a position such as "the second one". You can also describe a feature that isn't listed. The task plans it from your words and doesn't add it to the backlog. Expect more questions, since there's no description to answer them in advance.

## What it does

1. Prepares the workspace and looks at the related code and specs.
2. Has a separate agent run [`research-a-feature`](/user-documentation/task-reference/research-a-feature) to find better ways to build it. If the research fails, planning continues without it.
3. Writes a first draft and asks you questions, updating the draft after each answer.
4. Improves the plan with [`improve-plan`](/user-documentation/task-reference/improve-plan), then trims it with [`improve-plan-with-minimalism`](/user-documentation/task-reference/improve-plan-with-minimalism).
5. Asks about anything still open.
6. Moves the finished plan to `product/plans/ready/` and merges it.

## What it asks you

<img class="agent-float left" src="/agents/demir-south-east.png" alt="" />

This task needs you there to answer. It asks one question at a time, with no limit on how many, until every decision is settled. Questions come in this order:

1. **Product:** what the user does and sees, edge cases, what to leave out, and exact wording.
2. **Interface:** where it appears, how it's used, its empty and error states, and its keys. This is skipped when the feature has no interface.
3. **Implementation:** where the code belongs and what it extends or replaces. Small features that resemble something you already have skip this.
4. **Anything left:** questions raised while improving the plan.

The agent also asks about any research suggestion it couldn't judge on its own, even for a small feature.

### How to answer

Most questions offer at least three numbered answers, plus **Other** for your own. One answer is marked as recommended and one as the lowest cost. They can be the same answer.

Two kinds of question use a checklist:

- **Behaviors to protect:** check the existing behaviors that must keep working. Recommended ones start checked. In a text checklist, reply with `defaults`, the names you want, or `none`. The plan then says what must not happen and names a test for each one.
- **Optional extras:** check the extras to include. They all start unchecked. In a text checklist, reply with the names you want or `none`.

## What it changes

It writes one plan and, if the feature came from the backlog, removes that entry. It doesn't write any code.

When the plan is complete, the task commits these changes, opens a pull request, and merges it into `master` with [`merge-change-to-master`](/user-documentation/task-reference/merge-change-to-master). It doesn't ask for approval first or wait for GitHub checks. If conflicts can't be resolved or the merge fails, the pull request stays open.

If an improvement step can't be completed, the plan stays in `product/plans/draft/`, and nothing is merged.

## What it needs

- GitHub access that can open and merge pull requests.
- A `product/backlog/features.md` file if you want to plan from the backlog.

## Related tasks

- [`build-a-complex-feature`](/user-documentation/task-reference/build-a-complex-feature): build a plan rated 6 or higher in smaller parts.
- [`find-feature-ideas`](/user-documentation/task-reference/find-feature-ideas): look for features worth planning.

For the whole path from idea to pull request, see [Product workflows](/user-documentation/getting-started/product-workflows).
