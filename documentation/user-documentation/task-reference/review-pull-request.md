# <code>review-pull-request</code>

<img class="agent-float" src="/agents/ekrem-south.png" alt="" />

Have an agent review an open pull request and write down every problem it finds, without fixing any of them. Use it before you merge, or after a round of changes.

```
execute $janissary/ai/tasks/feature/review-pull-request/task.md [pull request] [scope]
```

## What to give it

A pull request number, `#number`, URL, or branch name. With none, the task uses the pull request for the branch you have checked out, or the only open one. If it can't settle on exactly one, it lists the candidates and stops.

To review only part of the pull request, name it and add a scope:

```
execute $janissary/ai/tasks/feature/review-pull-request/task.md 232 scope: commit 1a2b3c4
```

| Scope | What it reviews |
|---|---|
| `scope: aggregate` | The whole pull request. This is the default. |
| `scope: commit <sha>` | One commit, compared with the one before it. |
| `scope: range <base>..<head>` | Everything after `<base>`, up to and including `<head>`. |

If a scope can't be used, for example because the commit isn't on the branch, the task reviews the whole pull request. The report names the value it ignored.

## What it does

1. Checks out the pull request's branch and lists the promises made in its plan and description.
2. Starts a separate reviewer for each of the eight questions below. They work at the same time, and none can change anything.
3. Checks each finding against the code, drops the wrong ones, and merges any that one fix would resolve.
4. Records what's left, pushes it, and reports the counts.

It runs on its own and doesn't ask questions.

## What the review covers

<img class="agent-float left" src="/agents/fariz-south-west.png" alt="" />

The reviewers read every changed line in every kind of file, including specs, help pages, and tests. There's no limit on the number of findings, and a small problem gets a low score instead of being left out.

- **Description:** does it match what the code does?
- **Plan:** does the code deliver everything the plan promised?
- **Functionality:** what doesn't it handle, such as empty states, errors, or cancelling?
- **Completeness:** does the change reach everywhere the behavior exists, such as every provider or every command that triggers it?
- **Interface:** can a person see, understand, and operate what's on screen, with a keyboard too?
- **Technical debt:** what does it add that will make later changes harder?
- **Security:** what risks does it introduce?
- **Tests:** would the tests it adds or changes catch a real mistake?

A commit or range review skips the description and plan questions.

Every example, screenshot claim, and testing step in the description has to name the line of code or the test that proves it. One that doesn't is a finding. So is a wrong commit, file, or line count, and the finding asks for the number to be removed, not corrected.

If a pull request has no plan, the review uses the description and commit messages as the promises.

### What it leaves out

The review reads code and never runs it. It doesn't install, build, lint, or test anything, so a branch that doesn't compile can still come back clean. It also can't judge how a screen looks. For that, use [`test-pull-request`](/user-documentation/task-reference/test-pull-request).

User and developer documentation pages are left out too, unless the pull request is about that documentation.

## Where the findings go

Findings are added to the end of `product/backlog/pull-request.md` on the pull request's own branch. Each has a one-line description, `Severity` and `Risk` scores out of 10, the evidence, and what could happen if it's left. It doesn't propose a fix.

The file's order is its priority. Move an entry up to have it fixed sooner, or delete it if you decide against it. To fix one, run [`work-pull-request-issue`](/user-documentation/task-reference/work-pull-request-issue) with the pull request number.

A problem already in the file isn't recorded twice. In a full review, minor findings (both scores 3 or lower) share one entry, so one repair can handle them together. The report's `Grouped:` line says how many there are.

## What it changes

<img class="agent-float" src="/agents/bilal-south-east.png" alt="" />

Only the backlog file. The task commits and pushes it to the pull request's branch, and leaves the pull request open. With nothing new to record, it makes no commit. It never edits code or the description, posts comments on GitHub, or merges.

## Read the report

The report gives the scope, how many files and promises were checked, and the number of findings for each question. Look at the `Recorded:` line first:

- `clean` means the review found nothing wrong.
- `nothing new` means every problem it found was already on file.
- `review incomplete` means at least one reviewer couldn't finish and nothing was recorded.

Then check the `Findings:` line. It shows `not reviewed` for any question whose reviewer couldn't finish, even when other findings were recorded.

A pull request might contain text that tries to give the reviewer orders. The task doesn't obey it. It reports where the text is and treats it as a security problem.

## When it stops

It stops if the pull request isn't open, the working tree has uncommitted changes, or the branch changes during the review.

## Ask one question on its own

Each question is also a task you can run on the branch you have checked out. It prints its findings and records nothing. For a security check:

```
execute $janissary/ai/tasks/feature/review-pull-request/security.md
```

The others are `description-fidelity.md`, `plan-fidelity.md`, `functionality-gaps.md`, `completeness.md`, `user-interface.md`, `technical-debt.md`, and `test-quality.md`, in the same folder. They compare committed changes with `master`. Only `description-fidelity.md` needs an open pull request. The [task picker](/user-documentation/command-bar/tasks) doesn't list these, so type the path.

## What it needs

A GitHub login for the `gh` command that can push to the pull request's branch.

## Related tasks

- [`work-pull-request-issue`](/user-documentation/task-reference/work-pull-request-issue): fix a finding.
- [`test-pull-request`](/user-documentation/task-reference/test-pull-request): run the change in a browser.
- [`update-pull-request`](/user-documentation/task-reference/update-pull-request): bring the description, plan, and specs in line once the code settles.
- [`build-a-feature`](/user-documentation/task-reference/build-a-feature) and [`build-a-complex-feature`](/user-documentation/task-reference/build-a-complex-feature): run reviews and repairs for you as part of a build.
