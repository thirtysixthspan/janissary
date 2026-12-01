# Review a pull request

<img class="agent-float" src="/agents/ekrem-south.png" alt="" />

You can have an agent review an open pull request and write down every problem it finds, without changing the pull request itself. Pick `review-pull-request` from the [task picker](/user-documentation/command-bar/tasks), then add the pull request after it:

```
execute ./ai/tasks/feature/review-pull-request.md 232
```

The target can be a number (`232`), `#232`, a full pull request URL, or the head branch name. With no target, the agent uses the pull request for the branch you have checked out. If that finds nothing, it uses the only open pull request, and it stops and lists the candidates when there are none or several. It also stops if the pull request isn't open.

## Review a specific scope

Add a scope after the target to review one commit or a range of commits. For example:

```
execute ./ai/tasks/feature/review-pull-request.md 232 scope: commit 1a2b3c4
```

The scope takes one of these forms: `scope: commit <sha>`, `scope: range <base>..<head>`, or `scope: aggregate`. With no scope, the agent uses `aggregate` and reviews the whole pull request. `commit` reviews one commit against its parent. `range` reviews the changes from `<base>` to `<head>`.

A `commit` or `range` scope reads no plan and checks no promises. It judges only functionality gaps, technical debt, and security issues, and its report shows description fidelity and plan fidelity as out of scope. An `aggregate` review checks all five points in [What the review covers](#what-the-review-covers).

A scope the agent can't use falls back to `aggregate`, and the report names the value it ignored. That covers an unknown keyword, a missing commit, a value that isn't a commit identifier, a commit that doesn't exist or isn't on the pull request's branch, and a range that starts outside the pull request. A range may start at the commit the branch grew from, which reviews the branch from its start.

A `commit` or `range` scope with no changes is a clean review, so the agent records nothing. When a scope ends before the branch's latest commit, the agent reads each change as it stood at the end of that scope, without switching your checked-out branch. It drops a finding that a later commit on the branch has already resolved. A search term that starts with a dash is treated as text to find, not an option.

## What the review covers

The agent reads every line the pull request adds, changes, or removes, in every kind of file, and checks each file of a repeated pattern on its own. It also checks every promise the pull request makes: the goal, decisions, preserved-behavior entries (the behavior to keep, what must not happen with it, and the test that pins it), changes, tests, documentation edits, and verification steps in its plan, each fix plan a repair added, and each claim in the description. For each preserved-behavior entry, the agent checks the code for the behavior the plan says must not happen and records a finding when a test pins behavior the plan forbids. It judges all of that on five points:

- Does the description match what the code does?
- Does the code deliver the plan?
- What functionality is missing?
- What technical debt does the change add?
- What security issues does it add?

There is no limit on the number of findings, and a minor one is recorded with a low severity rather than dropped. A review that finds nothing says so and records nothing. Its report states how many changed files and promise items it covered.

Some pull requests have no plan of their own, which is normal for a hygiene or documentation change. The agent uses the description and the commit subjects as the statement of intent, judges plan fidelity against them, and says so in the report.

When the description states a change-set statistic that is wrong, such as a commit, file, or line count or a commit SHA, the agent proposes removing the claim instead of correcting the number. A correct statistic isn't a finding on its own.

Each `Behavior examples` transcript, `Screenshots` claim, and `Do`/`Expect` line in `How to verify` has to name the code path and line or test assertion that proves it. A claim with no anchor is a finding even when the claim itself reads as true. The agent records the finding without editing the description.

## Documentation in a review

Feature reviews leave user and developer documentation to the documentation workflow. A missing or stale page in either tree isn't a finding and never goes into the pull request backlog, even when the description mentions a user-visible change. Specs under `product/specs/` and in-app help under `help/` stay in scope, so a stale one is still a finding.

Both documentation trees become the main scope only when the pull request's own plan and title are about adding or updating user or developer documentation. Then they're judged as carefully as code. What the description mentions doesn't move that line: a feature pull request that describes a user-visible change is still a feature pull request.

When a recorded finding asks for a change in either documentation tree, the repair removes it from the pull request backlog, adds a ready item to `product/backlog/documentation.md`, and reports the work as out of scope rather than editing those pages.

## Where the findings go

<img class="agent-float left" src="/agents/fariz-south-west.png" alt="" />

Findings go into `product/backlog/pull-request.md` on the pull request's own branch. The agent commits and pushes that one file and leaves the pull request open. It doesn't fix anything, edit the title or description, post comments on GitHub, or merge.

It doesn't build or test either. It runs no install, lint, typecheck, or test command, so a branch that doesn't compile can still review clean. Run the checks yourself if that matters to you.

The file is one flat list with no status headings. Every entry is ready to work, and the order is the priority. New findings go on the end. To move an entry up, move it up in the file. To decline a finding, delete its entry.

Existing entries are kept as they are, and a finding that matches one already in the file isn't recorded again. If every finding was already on file, the report says nothing new was found rather than calling the pull request clean.

## Fix a finding

Each entry's `Proposal` starts with the command that repairs it, so you can copy it as written:

```
execute ./ai/tasks/feature/work-pull-request-issue.md 232 "correct the description's claim about binary frames"
```

This route is the same for all five points, security included. The repair needs an explicit number, `#number`, or pull request URL. A branch name doesn't work, and the agent won't guess a pull request from context. The text after it picks an entry by its title, a paraphrase, or a position such as "the second one".

With no text after the number, the agent takes the first entry rated below 7/10. If you name an entry rated 7/10 or higher, it stops instead of picking another.
The repair works on that pull request's branch, writes a fix plan, updates the specs and any help the change affects, and removes the resolved entry. A finding that asks for user or developer documentation is [refiled instead](#documentation-in-a-review). When the last entry goes, the file goes back to its empty form: the leading comment and the `# pull-request` heading. Then it commits and pushes to the same branch and leaves the pull request open.

## Reviews inside a feature build

<img class="agent-float" src="/agents/yusuf-south-east.png" alt="" />

Building a feature from a ready plan runs this loop for you. After the pull request opens, the whole pull request is reviewed against the finished plan. Each finding is repaired one at a time, in file order. If the repairs changed production code, the pull request is reviewed again. Repairs that only touch the description, plans, specs, help, or documentation don't trigger another review. It repeats until a review adds no findings and the backlog is empty, or a round of repairs changes no production code. Then the pull request is updated to match the final code. There are three parts to this: how the feature is staged, the focused and resolution reviews for each part, and the testing and final checks. The pull request stays open and nothing merges it for you.

### How a complex feature is staged

A feature can start from a ready plan rated anywhere from 1–10. A plan rated 1–5 stays intact as the single work unit, with no split and no duplicate plan. A plan rated 6–10 is split once into ordered subplans, each initially rated 1–4. If a subplan comes back rated above 4, the split is blocked until it's divided again. The builder accepts a final subplan rating below 7; a rating of 7 or higher blocks implementation and leaves the plans as they are.

All the improved subplans are published to one open pull request before any implementation begins. The feature's original plan moves to the completed plans in that same first commit, so it becomes the pull request's own plan.

On the single-plan route, the source plan is published first, then improved and built in place. It keeps its identity throughout, so a later update still finds it as the pull request's own plan. No second copy is made.

A subplan skips the three closing stages a standalone feature build runs: it doesn't open a pull request, run the review-and-repair cycle, or finish with its own update. The complex-feature workflow runs focused reviews as each subplan lands, updates the pull request before each follow-up review, and does one update for the whole feature at the end that folds the subplans into the feature's plan.

### Focused reviews and resolution reviews

Once a subplan's implementation is pushed, that commit gets a review against its subplan alone. The whole pull request isn't reviewed during these cycles. Every finding goes into the backlog and is repaired one at a time, in file order, before any other review runs. Each review in a cycle has a run number: the first review is run 1 and each later review in the same cycle is the next number, restarting for every subplan and for the full pull-request review. Before repairs begin, findings whose existing risk score is below the run number are removed from the backlog, so later rounds repair only increasingly risky findings. Run 1 removes nothing, and a finding whose risk can't be read is kept.

A resolution review follows when the repairs changed production code. It checks each repaired finding against what its entry proposed and looks for regressions the repairs introduced, without reviewing the subplan from scratch. Anything still unresolved, or broken by a repair, is recorded and repaired the same way, and another resolution review follows if those repairs changed production code. The next subplan starts only when a resolution review adds no findings or a round of repairs changes no production code, its predecessor and all its repairs are published, and the backlog is empty.

When every subplan has finished that cycle and the feature's own plan and description match the finished code, the whole pull request gets a full review. Its findings are also repaired one at a time before another full review, and the cycles repeat until a review adds none. When a round of repairs changes no production code, only the description, plans, specs, help, or documentation, the work moves on without another review, as long as the description shows each correction.

Whenever a round of repairs is followed by another review, a resolution review or a full review, the pull request is updated first. Its description, plan, specs, and help then match the repaired code before the next review reads them.

### Testing and final checks

After the update and full review, the feature is tested in a real browser, the same way as [Test a pull request](/user-documentation/workflows/testing-a-pull-request). Every finding is repaired separately in backlog order before testing runs again, and a description repair needs another test pass too. The cycle ends only when a completed test pass adds no findings and the backlog is empty. An unavailable browser, an incomplete run, a blocked repair, or a failed publication stops completion.

The pull request is updated again so its description and the feature's own plan reflect the repairs. Any code repair that update finds goes through testing before another final update. See [Update a pull request](/user-documentation/workflows/updating-a-pull-request) for what an update changes.

Before the feature is done, the published branch is checked for conflicts with the main branch, local validation failures, and failing GitHub checks. Conflicts go through conflict resolution on the same pull request, and a failing local or CI check goes through build repair in pull request mode. Recovery is limited to three verification sequences. Each sequence needs successful local validation and the configured GitHub checks for that branch or its current merge commit; a missing, stale, skipped, cancelled, inaccessible, or unfinished check doesn't count as success. If failures or conflicts remain after three sequences, the pull request stays open with a blocked report. The workflow never merges, closes, or replaces it.

A recovery that changes the branch doesn't end the work there. The feature runs through another test-and-repair cycle and one more update, then the new published head is validated again from scratch. Proof from the earlier head doesn't carry over. Recovery also stops when the pull request's base isn't a primary branch the workflow supports: it reports the mismatch instead of switching targets.
