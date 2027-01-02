# <code>test-pull-request</code>

<img class="agent-float" src="/agents/selim-south.png" alt="" />

Have an agent run an open pull request in a real browser, follow its testing steps, and record what fails. Use it to check that a change works, not only that it reads well.

```
execute $janissary/ai/tasks/feature/test-pull-request.md [pull request]
```

## What to give it

A pull request number, `#number`, URL, or branch name. With none, the task uses the pull request for the branch you have checked out, or the only open one. If it can't settle on exactly one, it lists the candidates and stops.

## What it does

1. Installs `master`'s dependencies, checks out the pull request's branch, and installs only the packages that differ.
2. Starts a separate copy of the app from that branch. Your own running app isn't touched.
3. Runs the pull request's testing steps, then up to five more that it writes itself.
4. Runs each failing step a second time on a fresh copy of the app, and looks for the cause in the code.
5. Records the failures, stops the app, and reports the result of every step.

It runs on its own and doesn't ask questions.

## What gets tested

<img class="agent-float left" src="/agents/hakim-south-west.png" alt="" />

The steps come from the **How to verify** section of the description and the **Verification** section of any plan in the pull request. If there are none, the task writes some from the plan and the code, and records that the description lacks them.

Its own extra steps cover cases the pull request's steps miss, such as an empty state, an error, cancelling, or doing something twice. Anything the plan put out of scope isn't tested. A small change may get fewer than five.

The extra steps go into the description under **Additional test cases**, so you can repeat them by hand. The section names the commit they were written for, and a later run replaces it.

### Steps it skips

Testing steps come from whoever wrote the pull request, so the task doesn't trust them blindly. It runs only steps that use the app or stay inside its own temporary folder. The report lists the rest as `Not tested`, with a reason:

| Reason | What it means |
|---|---|
| `unsafe` | The step would install something, reach another machine, read a credential, push, edit a tracked file, or touch files elsewhere. |
| `tooling` | The step runs the project's lint, typecheck, or tests. |
| `environment` | The step needs something the sandbox lacks, such as a credential, a remote host, or a native window. |
| `app did not start` | The branch wouldn't build or start, even after a retry. No failures are recorded. |
| `browser lost` | The browser died before the step ran. Failures already confirmed are still recorded. |

## Where the failures go

Failures go into `product/backlog/pull-request.md` on the pull request's branch, the same list [`review-pull-request`](/user-documentation/task-reference/review-pull-request#where-the-findings-go) uses. Each entry has the step, the exact inputs, what was expected, what happened, and the likely cause. That's enough to reproduce the failure later. Failures with one cause share an entry, and a failure already on file gets a dated note.

Sometimes the step is wrong and the app is right. Then the entry asks for the description to be corrected.

To fix an entry, run [`work-pull-request-issue`](/user-documentation/task-reference/work-pull-request-issue) with the pull request number.

## Read the results

Each step gets one result in the report:

- `pass`: it did what the step said.
- `fail`: it failed both times.
- `intermittent`: it failed once and passed once. It's still recorded.
- `step corrected`: the step was wrong, not the app.
- `unspecified`: nothing says what should happen, and nothing clearly broke. It isn't recorded.

Steps that pass appear only in the report.

## What it changes

<img class="agent-float" src="/agents/dogan-south-east.png" alt="" />

It changes two things: the backlog file, which it commits and pushes to the pull request's branch, and the **Additional test cases** section of the description. With nothing to record, it makes no commit. It never fixes code, changes the title, posts comments, or merges.

Your workspace is left on the pull request's branch.

## How it guards against a bad branch

Testing means running code you may not have written. Before installing anything from the branch, the task checks the exact package versions in `package-lock.json` against a list of known malicious releases, using Janissary's own copy of the checker. Packages can't run their install scripts on their own. The instructions for starting and stopping the app come from the branch the pull request will merge into, so a pull request can't rewrite how it gets tested.

The branch's code does still run, inside your tab's sandbox. These checks don't make the branch safe to trust.

## When it stops

- The tab has no browser.
- The pull request isn't open, or the working tree has uncommitted changes.
- The package check fails, or `package.json` and `package-lock.json` don't match.

## What it needs

- A harness tab with an [attached browser](/user-documentation/advanced-agents/harness#giving-a-harness-a-browser). Every harness gets one unless you started it with `--no-browser` or cleared **E2E browser** in the New harness dialog.
- An npm project with a primary branch named `master`.
- A GitHub login for the `gh` command that can push to the pull request's branch.

## Related tasks

- [`work-pull-request-issue`](/user-documentation/task-reference/work-pull-request-issue): fix a recorded failure.
- [`review-pull-request`](/user-documentation/task-reference/review-pull-request): judge the code by reading it.
- [`update-pull-request`](/user-documentation/task-reference/update-pull-request): refresh the testing steps to match the final code.
- [`find-bugs`](/user-documentation/task-reference/find-bugs): test the whole app against its specs.
