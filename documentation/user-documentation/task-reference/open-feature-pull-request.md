# <code>open-feature-pull-request</code>

<img class="agent-float" src="/agents/tahir-south-west.png" alt="" />

Turn finished but uncommitted work into a pull request with a full description, screenshots, and testing steps. Use it when you want a person to review a change before it merges.

```
execute $janissary/ai/tasks/workspace/open-feature-pull-request.md
```

## What to give it

Nothing. It packages every change in the working tree and any commits ahead of `master`, so check that nothing unrelated is there first.

## What it does

1. Runs the project's typecheck, lint, and tests. If your change broke something, it fixes the code and runs them again.
2. Creates a branch, commits everything to it, and pushes.
3. Writes the description and opens the pull request against `master`.
4. If the change is visible in the web UI, starts a separate copy of the app, takes a few screenshots, and adds them to the description.

It runs on its own and doesn't ask questions. It picks the branch name, commit message, and title itself.

## What the description contains

- **What:** a short summary, then a few paragraphs on what the change does, the problem it solves, and the decisions behind it.
- **Behavior examples:** command output or step-by-step flows, with before and after where that helps.
- **Screenshots:** captioned images, or one line saying why there are none.
- **How to verify:** setup, normal uses, and edge cases. Each step says what to do and what to expect, so a person or [`test-pull-request`](/user-documentation/task-reference/test-pull-request) can follow it.

A package upgrade sent here by [`update-package-outside-range`](/user-documentation/task-reference/update-package-outside-range) gets that task's own review sections, with no screenshots.

## What it changes

<img class="agent-float left" src="/agents/orhan-south-east.png" alt="" />

You get a new branch and an open pull request. The work is in one commit, and any screenshots are in a second one under `product/screenshots/`. Fixes needed to pass the checks are part of the first commit. The task never merges the pull request.

## When it stops

It stops if there's nothing to ship, or if it can't get the checks to pass. In both cases it opens no pull request. Missing screenshots never stop it.

## What it needs

An npm project with `typecheck`, `lint`, and `test` scripts, a GitHub remote named `origin`, and a login for the `gh` command. Screenshots also need a harness tab with an [attached browser](/user-documentation/advanced-agents/harness#giving-a-harness-a-browser).

## Related tasks

- [`review-pull-request`](/user-documentation/task-reference/review-pull-request): have an agent review the pull request.
- [`update-pull-request`](/user-documentation/task-reference/update-pull-request): bring the description back in line after more changes.
- [`merge-change-to-master`](/user-documentation/task-reference/merge-change-to-master): ship the change without a review.
