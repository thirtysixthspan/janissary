# <code>build-a-complex-feature</code>

<img class="agent-float" src="/agents/cavus-south-west.png" alt="" />

Deliver a large feature from one ready plan on one open pull request. The task splits a big plan into smaller ones, builds and reviews each in turn, then reviews and tests the whole feature in a browser. Use it for a plan rated 6 or higher, or for a smaller plan that deserves the extra testing.

```
execute $janissary/ai/tasks/feature/build-a-complex-feature.md <plan name or path>
```

## What to give it

Name one plan in `product/plans/ready/`. The task never picks a plan for you. The plan must state its goal, scope, tests, verification, and complexity rating, or the run stops.

## What it does

1. Checks the plan, prepares the workspace, and records a [feature map](/user-documentation/task-reference/create-a-feature-map#the-feature-map-in-a-complex-feature-build) for its agents to share.
2. Splits a plan rated 6 to 10 into ordered subplans. A plan rated 1 to 5 stays whole.
3. Publishes the plans and opens the pull request before any code is written.
4. Builds each subplan, then reviews and repairs it before starting the next.
5. Updates the pull request, then reviews and repairs the whole feature.
6. Tests the feature in a browser, repairs what fails, and tests again.
7. Updates the pull request once more, then checks for conflicts and failing builds.

It runs on its own and doesn't ask questions. Separate agents do the building, reviewing, testing, and repairing.

## How the plan is split

A large plan is split once by [`decompose-plan`](/user-documentation/task-reference/decompose-plan). Each subplan aims for a rating of 1 to 5. A subplan whose rating grows when it's improved is reported, not split again. Your original plan moves to `product/plans/complete/` and stays as the record of the whole feature.

A subplan sometimes needs a file it didn't name. The task adds the file to the subplan, says why, and continues. It won't take on work that belongs to a later subplan or that your plan left out of scope. If that's the only way forward, it stops and reports the mismatch. This also applies to a plan that wasn't split.

## How each part is reviewed

<img class="agent-float left" src="/agents/aslan-south-east.png" alt="" />

Each subplan goes through a focused review of only the code it added. The task first declines findings that belong to a later subplan or that your plan left out of scope. It then repairs the rest one at a time, including findings rated 7 or higher for complexity, which [`work-pull-request-issue`](/user-documentation/task-reference/work-pull-request-issue) would refuse on its own.

If those repairs changed production code, a resolution review checks only the repairs for new problems. The next subplan starts once every finding is dealt with and published.

After the last subplan, the task confirms that every requirement in your plan was delivered and works on any that are missing. The whole pull request is then reviewed, and its findings repaired one at a time. Another full review runs only if repairs changed production code, or if a requested correction to the description is missing.

Each set of reviews raises the bar as it goes. Before repairs start, findings with a `Risk` score below the review's number are removed. The first review removes nothing, and the third removes risks of 1 and 2. The count starts again for each subplan and for the full review. A finding whose risk can't be read is kept. Findings from browser testing are never removed this way.

## Testing and final checks

The feature is tested in a real browser with [`test-pull-request`](/user-documentation/task-reference/test-pull-request). Every failure is repaired, and testing repeats until a complete pass finds nothing new. Any repair leads to another test pass, even one that only changes the description.

The task then checks the published branch for merge conflicts, local check failures, and failing GitHub checks. It repairs conflicts with [`resolve-conflicts`](/user-documentation/task-reference/resolve-conflicts) and failures with [`fix-build`](/user-documentation/task-reference/fix-build). After such a repair, it tests and updates the pull request again, then checks the new version from the start.

It makes at most three of these recovery passes. A GitHub check that is missing, skipped, cancelled, or unfinished doesn't count as a success.

## What it changes

- **Files:** source code, tests, specs, help pages, and plans. The finished subplans are folded into your original plan and their files removed.
- **Git:** it creates one branch and pushes each subplan, repair, and update as its own commit. Resolving a conflict rebases that branch and rewrites its history.
- **Pull request:** it opens one and leaves it open. It never merges, closes, or replaces it.

## When it stops

<img class="agent-float" src="/agents/hamza-south.png" alt="" />

The task reports `Status: blocked` with a reason when it can't finish. Any open pull request and recorded findings are kept. Common reasons include:

- It can't launch other agents. It checks this first and changes nothing. The messages are listed under [`build-a-feature`](/user-documentation/task-reference/build-a-feature#when-it-stops).
- Your working tree has uncommitted changes.
- A subplan's checks won't pass, or a repair is blocked.
- A review is blocked twice, or runs on a different scope from the one requested.
- The browser is missing, or a test run can't finish.
- Conflicts or failing checks remain after three recovery passes.
- The pull request's base isn't the primary branch the recovery tasks support.

## What it needs

- A [harness tab](/user-documentation/advanced-agents/harness) connected to Janissary's MCP server.
- An [attached browser](/user-documentation/advanced-agents/harness#giving-a-harness-a-browser) for the test agents.
- An npm project with a `check:diff` script.
- GitHub access, with checks configured on the repository. Without successful GitHub checks, the run ends as blocked.

## The final report

The report gives the plan, commits, review counts, test results, and pull request link. Three lines show where the result may differ from what you expected:

- `Declined:` lists each finding that wasn't repaired, and why.
- `Expanded:` lists subplans that needed extra files.
- `Unreviewed:` appears only when a review couldn't cover one of its areas, such as security. That gap doesn't stop the run.

## Related tasks

- [`build-a-feature`](/user-documentation/task-reference/build-a-feature): build a plan without splitting it or testing it in a browser.
- [`plan-a-new-feature`](/user-documentation/task-reference/plan-a-new-feature): write the plan this task builds.
- [`review-pull-request`](/user-documentation/task-reference/review-pull-request): see what each review covers.
- [`update-pull-request`](/user-documentation/task-reference/update-pull-request): see what each update corrects.
