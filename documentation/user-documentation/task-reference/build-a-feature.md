# <code>build-a-feature</code>

<img class="agent-float" src="/agents/orhan-south-east.png" alt="" />

Turn a finished plan into a working feature on an open pull request. The task writes the code and tests, has the result reviewed, repairs what the review finds, and leaves the merge to you. Use it when a plan is waiting in `product/plans/ready/`.

```
execute $janissary/ai/tasks/feature/build-a-feature.md [plan]
```

## What to give it

Name a plan by its file name, a paraphrase of its title, or a position such as "the second one". A name that matches nothing stops the run.

With no name, the task takes the ready plan with the lowest complexity rating. Ties go to the first plan name alphabetically. A plan of any rating can be built.

## What it does

1. Prepares the workspace with [`prepare-workspace`](/user-documentation/task-reference/prepare-workspace) and reads the plan.
2. Carries out the plan's steps in order, checking the code after each one.
3. Writes the tests and updates the functional specs.
4. Moves the plan to `product/plans/complete/` and opens a pull request with [`open-feature-pull-request`](/user-documentation/task-reference/open-feature-pull-request).
5. Has the pull request reviewed and every remaining finding repaired.
6. Updates the pull request to match the final code, then reports.

It runs on its own and doesn't ask questions. It settles later decisions from the plan, your repository's instructions, the specs, and how the app already behaves.

## How the review rounds work

<img class="agent-float left" src="/agents/tahir-south-west.png" alt="" />

Separate agents do the reviewing and repairing, so the code isn't judged by the agent that wrote it. The first review compares the whole pull request with the finished plan. Findings are then repaired one at a time, in the order they're recorded.

If the repairs changed production code, the whole pull request is reviewed again. Repairs that only touch the description, plans, specs, help, or documentation don't trigger another review. The rounds end when a review leaves nothing to repair, or when a round of repairs changes no production code.

Each round raises the bar, so the loop doesn't run forever. Before repairs start, the task removes any finding whose `Risk` score is below the number of that review. The first review removes nothing. The third removes findings with a risk of 1 or 2, even if their `Severity` is high. A finding whose risk can't be read is kept and repaired.

The final report lists each removed finding on its `Declined:` line. If a review couldn't cover one of its areas, such as security, an `Unreviewed:` line says so. That gap doesn't trigger another review.

## What it changes

- **Files:** source code, tests, specs, and the plan's location. The closing update can also correct help pages. User and developer documentation is left to [`update-documentation`](/user-documentation/task-reference/update-documentation).
- **Git:** it commits and pushes to a new branch. Review findings, repairs, screenshots, and the final update are pushed to that same branch.
- **Pull request:** it opens one and leaves it open. It never merges or closes it.

## When it stops

<img class="agent-float" src="/agents/mahir-south.png" alt="" />

The task stops if there are no ready plans, or if the plan turns out to need a file it didn't name. It reports the missing file instead of widening the work without telling you.

It also stops if the push keeps failing, or if a review, repair, or update is blocked. Once the pull request is open, a blocked run leaves it open and reports the reason.

Before it prepares anything, it checks that it can launch other agents. If it can't, it stops with one of these messages and changes nothing:

- `Status: blocked — the Janissary harness tool is unavailable (no janissary MCP server, or no harness tool on it)`
- `Status: blocked — JANISSARY_HARNESS is unset, so the caller's harness is unknown`

## What it needs

- A [harness tab](/user-documentation/advanced-agents/harness) connected to Janissary's MCP server, which lets the task launch its reviewers.
- A plan in `product/plans/ready/`.
- An npm project with a `check:diff` script.
- GitHub access that can push branches and open pull requests.
- An attached browser if you want screenshots. Without one, the pull request gives the reason there are none.

If the tab has [shared memory](/user-documentation/advanced-agents/agent-memory), the task also reads and adds to the plan's [feature map](/user-documentation/task-reference/create-a-feature-map). The build continues without it.

## Related tasks

- [`plan-a-new-feature`](/user-documentation/task-reference/plan-a-new-feature): write the plan this task builds.
- [`build-a-complex-feature`](/user-documentation/task-reference/build-a-complex-feature): split a large plan into parts, then test the result in a browser.
- [`review-pull-request`](/user-documentation/task-reference/review-pull-request): see what each review covers.
- [`work-pull-request-issue`](/user-documentation/task-reference/work-pull-request-issue): repair one finding yourself.
- [`update-pull-request`](/user-documentation/task-reference/update-pull-request): see what the final update corrects.
