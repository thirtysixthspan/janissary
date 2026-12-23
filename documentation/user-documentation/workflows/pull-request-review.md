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

A `commit` or `range` scope reads no plan and checks no promises. It judges only functionality gaps, completeness, the user interface, technical debt, security issues, and the tests, and its report shows description fidelity and plan fidelity as out of scope. An `aggregate` review checks all eight points in [What the review covers](#what-the-review-covers).

A scope the agent can't use falls back to `aggregate`, and the report names the value it ignored. That covers an unknown keyword, a missing commit, a value that isn't a commit identifier, a commit that doesn't exist or isn't on the pull request's branch, and a range that starts outside the pull request. A range may start at the commit the branch grew from, which reviews the branch from its start.

A `commit` or `range` scope with no changes is a clean review, so the agent records nothing. When a scope ends before the branch's latest commit, the agent reads each change as it stood at the end of that scope, without switching your checked-out branch. It drops a finding that a later commit on the branch has already resolved. A search term that starts with a dash is treated as text to find, not an option.

## Review only some types

Add a list of types to run only part of the review. This one looks for security issues and weak tests, and nothing else:

```
execute ./ai/tasks/feature/review-pull-request.md 232 types: security, tests
```

The types are `description`, `plan`, `functionality`, `completeness`, `interface`, `debt`, `security`, and `tests`, one for each point in [What the review covers](#what-the-review-covers). With no list, the agent runs every type the scope allows. You can combine `types:` with `scope:`, in either order.

The report's `Types:` line names what you asked for, and its `Findings:` line shows `not requested` for the rest. If the list is empty, has a name the agent doesn't know, or names only types the scope leaves out, the agent runs every type the scope allows and the report names the value it ignored. Text in the pull request that tries to give the agent instructions is recorded as a security finding whichever types you pick.

## What the review covers

The agent reads every line the pull request adds, changes, or removes, in every kind of file, and checks each file of a repeated pattern on its own. It also checks every promise the pull request makes: the goal, decisions, preserved-behavior entries (the behavior to keep, what must not happen with it, and the test that pins it), changes, tests, documentation edits, and verification steps in its plan, each fix plan a repair added, and each claim in the description. For each preserved-behavior entry, the agent checks the code for the behavior the plan says must not happen and records a finding when a test pins behavior the plan forbids. It judges all of that on eight points:

- Does the description match what the code does?
- Does the code deliver the plan?
- What functionality is missing?
- Is the change complete? Does it hold everywhere the behavior exists, such as on a remote host, with every provider, and from every command or button that triggers it?
- Can a person see, understand, and operate what it puts on screen, with the keyboard as well as the mouse?
- What technical debt does the change add?
- What security issues does it add?
- Are the tests it adds or changes good enough to catch a mistake?

The last point covers only the tests the pull request touches. When it touches none, the report says `tests none to judge` in place of a count. A pull request that changes nothing on screen gets `interface none to judge` the same way.

The agent judges the interface by reading the code, so it can't tell you how a screen looks. [Test the pull request](/user-documentation/workflows/testing-a-pull-request) to have it checked in a browser.

There is no limit on the number of findings, and a minor one is recorded with a low severity rather than dropped. A review that finds nothing says so and records nothing. Its report names the scope it reviewed and how many changed files it covered. Only an aggregate review reports a promise-item count, since commit and range reviews check no promises.

Some pull requests have no plan of their own, which is normal for a hygiene or documentation change. The agent uses the description and the commit subjects as the statement of intent, judges plan fidelity against them, and says so in the report.

When the description states a change-set statistic that is wrong, such as a commit, file, or line count or a commit SHA, the agent records the claim as one to remove, not a number to correct. A correct statistic isn't a finding on its own.

Each `Behavior examples` transcript, `Screenshots` claim, and `Do`/`Expect` line in `How to verify` has to name the code path and line or test assertion that proves it. A claim with no anchor is a finding even when the claim itself reads as true. The agent records the finding without editing the description.

## Documentation in a review

Feature reviews leave user and developer documentation to the documentation workflow. A missing or stale page in either tree isn't a finding and never goes into the pull request backlog, even when the description mentions a user-visible change. Specs under `product/specs/` and in-app help under `help/` stay in scope, so a stale one is still a finding.

Both documentation trees become the main scope only when the pull request's own plan and title are about adding or updating user or developer documentation. Then they're judged as carefully as code. What the description mentions doesn't move that line: a feature pull request that describes a user-visible change is still a feature pull request.

When a recorded finding asks for a change in either documentation tree, the repair removes it from the pull request backlog, adds a ready item to `product/backlog/documentation.md`, and reports the work as out of scope rather than editing those pages.

A feature plan names only the specs and help pages it touches, never a page in either documentation tree. A user-documentation gap found while planning or building is a separate follow-up feature, not a plan requirement.

## Where the findings go

<img class="agent-float left" src="/agents/fariz-south-west.png" alt="" />

Findings go into `product/backlog/pull-request.md` on the pull request's own branch. The agent commits and pushes that one file and leaves the pull request open. It doesn't fix anything, edit the title or description, post comments on GitHub, or merge.

It doesn't build or test either. It runs no install, lint, typecheck, or test command, so a branch that doesn't compile can still review clean. Run the checks yourself if that matters to you.

The file is one flat list with no status headings. Every entry is ready to work, and the order is the priority. New findings go on the end. To move an entry up, move it up in the file. To decline a finding, delete its entry.

Each entry is a one-line description of the problem, a line with its `Severity` and `Risk` scores out of 10, a paragraph of evidence, and a paragraph on what happens if the problem is left. It doesn't propose a fix: the repair plans that. [Testing a pull request](/user-documentation/workflows/testing-a-pull-request#where-the-failures-go) writes failures to the same file in the same shape.

Findings that one fix would resolve share an entry. A full review also puts its minor findings, those scored 3 or lower for both `Severity` and `Risk`, into one entry at the end, so one repair handles them all. The report's `Grouped:` line says how many there are. Commit and range reviews don't group findings.

Existing entries are kept as they are, and a finding that matches one already in the file isn't recorded again. If every finding was already on file, the report says nothing new was found rather than calling the pull request clean.

## Fix a finding

Run the repair task with the pull request number and the description of the entry you want fixed:

```
execute ./ai/tasks/feature/work-pull-request-issue.md 232 "the description claims the guard rejects binary frames"
```

This route is the same for all eight points, security included. References to other tasks provide detection guidance only. They do not redirect implementation to another task or substitute a human-only handoff. The repair needs an explicit number, `#number`, or pull request URL. A branch name doesn't work, and the agent won't guess a pull request from context. The text after it picks an entry by its title, a paraphrase, or a position such as "the second one".

With no text after the number, the agent takes the first entry rated below 7/10. If you name an entry rated 7/10 or higher, it stops instead of picking another. If every entry rates 7 or higher and you named none, it reports them and stops rather than substituting one. A missing or empty backlog stops it only when you named no work item, and a bare position that names no entry stops too. It never falls back to ordinary issue work on `master`. It adds commits to the branch instead of rewriting published history, and never force-pushes; a failed push keeps the local work and is reported as outstanding rather than as success.
The repair works on that pull request's branch, writes a fix plan, updates the specs and any help the change affects, and removes the resolved entry. A finding that asks for user or developer documentation is [refiled instead](#documentation-in-a-review). When the last entry goes, the file goes back to its empty form: the leading comment and the `# pull-request` heading. Then it commits and pushes to the same branch and leaves the pull request open.

## Reviews inside a feature build

<img class="agent-float" src="/agents/yusuf-south-east.png" alt="" />

Building a feature from a ready plan runs this loop for you. The build task runs autonomously: after the plan is ready it asks nothing and resolves later decisions from the plan, the repository's instructions, specs, and existing behavior. After the pull request opens, the whole pull request is reviewed against the finished plan. Findings are repaired one at a time, in file order. If the repairs changed production code, the pull request is reviewed again, but only for the types that are still finding something. Repairs that only touch the description, plans, specs, help, or documentation don't trigger another review. It repeats until a review leaves nothing to repair, a round of repairs changes no production code, or no types are left to run. Then the pull request is updated to match the final code. There are three parts to this: how the feature is staged, the focused and resolution reviews for each part, and the testing and final checks. The pull request stays open and nothing merges it for you.

Each review round raises the bar for what gets repaired, so the loop doesn't run forever. The first review is run 1, and each review after it is the next number. Before repairs start, the build removes any finding whose `Risk` score is below the run number. Run 1 removes nothing. Run 3 removes findings with a risk of 1 or 2, even if their `Severity` is high. A finding whose risk can't be read is kept and repaired. The build publishes the removal, and its final report lists each removed finding on the `Declined:` line with the run number.

Later rounds also cover fewer types. Run 1 runs all of them. A type that finds nothing, or has nothing to judge, isn't run again in that cycle. If run 1 finds only functionality gaps and technical debt, run 2 runs with `types: functionality, debt`. A type stays in when its reviewer couldn't finish, or when its findings were later declined or removed for low risk. When a review drops duplicates of findings already on file, every type it ran stays in for the next round.

The build runs each step as a separate agent. Before it prepares its own workspace, it checks that it can launch those agents and that it knows which harness it runs in. If either check fails, it stops as blocked without preparing a workspace, pushing a branch, or opening a pull request. It reports `Status: blocked — the Janissary harness tool is unavailable (no janissary MCP server, or no harness tool on it)` when no harness tool is connected, or `Status: blocked — JANISSARY_HARNESS is unset, so the caller's harness is unknown` when it can't tell which harness it runs in. It doesn't fall back to running those steps itself.

### How a complex feature is staged

A feature can start from a ready plan rated anywhere from 1–10. A plan rated 1–5 stays intact as the single work unit, with no split and no duplicate plan. A plan rated 6–10 is split once into ordered subplans. Decomposition improves each subplan and promotes it with its final rating, even when that rating grows after improvement. A subplan is never split again, and growth is reported rather than treated as a reason to divide it again. Point the decomposition at a plan in `draft/` or `ready/`, or it takes the only ready plan; several ready plans or none stop it, and a plan already complete or deferred is refused. A plan with no smaller coherent pieces becomes a single subplan carrying its full scope. It targets initial ratings of 1–5. Its report lists the exact ready paths in order, each one's initial and final rating, dependencies, any growth, and a map from each requirement to the subplan that delivers it.

All the improved subplans are published to one open pull request before any implementation begins. The feature's original plan moves to the completed plans in that same first commit, so it becomes the pull request's own plan.

On the single-plan route, the source plan is published first, then improved and built in place. It keeps its identity throughout, so a later update still finds it as the pull request's own plan. No second copy is made.

A subplan skips the three closing stages a standalone feature build runs: it doesn't open a pull request, run the review-and-repair cycle, or finish with its own update. The complex-feature workflow runs focused reviews as each subplan lands and does one update for the whole feature at the end.

### When a subplan needs another file

A subplan can need a file its plan didn't name to deliver its own requirements or pass its own checks. The workflow expands that subplan's scope only as far as that need goes. It updates the plan first, naming each added file and why, then publishes the updated plan with the implementation. The subplan keeps its rating and isn't split again. An expansion never takes on work a later subplan owns or work the plan excluded from the feature. If unblocking the subplan needs either, the work is preserved and the scope mismatch is reported as a blocker. The final report names each expanded subplan and the files it added. This applies to a feature built from a single plan too.

### Focused reviews and resolution reviews

Once a subplan's implementation is pushed, that commit gets a `commit`-scope review of just that commit, without comparing it to its subplan. The whole pull request isn't reviewed during these cycles. Every finding goes into the backlog. Before any repair starts, the workflow declines findings whose remedy is work a later subplan owns or work the plan left out of the feature, removes them from the backlog, and publishes the removal. The final report names each declined finding with the subplan that owns it, or as out of scope. The rest are repaired one at a time, in file order, before any other review runs. Those repairs use the same repair task as a standalone fix, with one override: its 7/10 cutoff is lifted for recorded review findings, so an entry rated 7 or higher is still repaired rather than abandoned for its rating. The standalone cutoff in [Fix a finding](#fix-a-finding) is unchanged.

Each cycle numbers its reviews. A subplan's focused review is run 1, and each resolution review after it is the next number. The full pull-request review works the same way: its first review is run 1, and each follow-up full review is the next number. The count restarts for every cycle, and so does the list of types to run. After a review, any finding whose risk score is below that run's number is removed from the backlog before any repair starts, so run 1 removes nothing and later rounds repair only increasingly risky findings. The workflow publishes the removal, and the final report names each finding removed this way with the run number. A finding whose risk can't be read is kept and repaired. Behavioral test findings are never removed this way.

A resolution review follows when the repairs changed production code and at least one type is still finding something. It uses a `range` scope over only the repair commits and looks for regressions and new defects, without checking each repaired finding against its entry and without reviewing the subplan from scratch. A step's checks and its focused review measure from where the step's first attempt started, so work an earlier failed attempt published is never skipped. When the step published more than one commit, the focused review covers all of them as a range. Anything still unresolved, or broken by a repair, is recorded and repaired the same way, and another resolution review follows under the same conditions. Before the workflow works findings from a focused or resolution review, it confirms from the review's report that the review ran in the scope it was given. A report can shorten a commit identifier as long as it's the start of the identifier the workflow passed. A review that reports a different scope, including a fallback to `aggregate`, blocks the work: none of its findings are worked, and the pull request and its backlog are preserved. The next subplan starts only when a resolution review adds no findings or no further resolution review is needed, its predecessor and all its repairs are published, and the backlog is empty.

Every review and repair in these cycles runs as a separate agent, so they depend on the build's startup checks. Before it prepares its workspace, the build confirms it can launch agents and that it knows which harness it runs in. If either check fails, it stops as blocked before opening a pull request, and none of these reviews run. The blocked messages are in [Reviews inside a feature build](#reviews-inside-a-feature-build).

When every subplan has finished that cycle and the feature's own plan and description match the finished code, the whole pull request gets a full review. Its findings are also repaired one at a time before another full review, and the cycles repeat until a review adds none. When a round of repairs changes no production code, only the description, plans, specs, help, or documentation, the work moves on without another review, as long as the description shows each correction. The same goes when no types are left to run. If a correction is missing, another review runs and checks the description.

### Testing and final checks

After the update and full review, the feature is tested in a real browser, the same way as [Test a pull request](/user-documentation/workflows/testing-a-pull-request). Every finding is repaired separately in backlog order before testing runs again, and a description repair needs another test pass too. The cycle ends only when a completed test pass adds no findings and the backlog is empty. An unavailable browser, an incomplete run, a blocked repair, or a failed publication stops completion.

The pull request is updated again so its description and the feature's own plan reflect the repairs. Any code repair that update finds goes through testing before another final update. See [Update a pull request](/user-documentation/workflows/updating-a-pull-request) for what an update changes.

Before the feature is done, the published branch is checked for conflicts with the main branch, local validation failures, and failing GitHub checks. Conflicts go through conflict resolution on the same pull request, and a failing local or CI check goes through build repair in pull request mode. Conflict resolution rebases the branch and rewrites it, then the workflow resets its own checkout to the rewritten branch only when that checkout is clean and holds no commit the branch lacks. Otherwise it stops as blocked and leaves the checkout as it is. Before local validation, when the branch's package manifest or lockfile has changed since the workflow's checkout last installed dependencies, it reinstalls them through the same audited preparation, so validation runs against the branch's own dependencies. An install that fails or rewrites the lockfile stops the run as blocked. Recovery is limited to three verification sequences. Each sequence needs successful local validation and the configured GitHub checks for that branch or its current merge commit; a missing, stale, skipped, cancelled, inaccessible, or unfinished check doesn't count as success. If failures or conflicts remain after three sequences, the pull request stays open with a blocked report. The workflow never merges, closes, or replaces it.

A recovery that changes the branch doesn't end the work there. The feature runs through another test-and-repair cycle and one more update, then the new published head is validated again from scratch. Proof from the earlier head doesn't carry over. Recovery also stops when the pull request's base isn't a primary branch the workflow supports: it reports the mismatch instead of switching targets.

### The feature map in a complex feature build

A complex feature build shares verified facts between its agents through a feature map stored in shared memory. The orchestrator seeds the map itself, in the prepared workspace, rather than through a delegate, before it opens the pull request, so each builder, reviewer, tester, and repair agent starts from the same verified facts and the setup facts describe that workspace instead of a delegate's fresh clone:

```
execute ./ai/tasks/feature/build-a-complex-feature.md <plan name or path>
```

You can also seed a map on its own for one exact plan path:

```
execute ./ai/tasks/feature/create-a-feature-map.md <plan path>
```

The orchestrator reads the `JANISSARY_MEMORY` environment variable, which holds the shared memory store identifier for the harness tab, before its first delegation. It passes that identifier explicitly to every subagent when the variable has a value, separate from the invocation arguments, and each subagent uses it as the `memory` argument. When the variable is absent, the workflow delegates without memory. A standalone `build-a-feature` build instead uses `JANISSARY_MEMORY` and the selected plan's own path.

The map key is the source plan's canonical project-relative path, without a leading `./`. The same key stays in use throughout a complex build, including after the source plan moves to `product/plans/complete/`. Once the pull request is confirmed open on the published branch, the orchestrator adds its number, URL, and base branch to the same map as the `feature-map identity pull-request opened-pr` fact. That fact cites the project's playbook contract when the contract resolves in the checkout, and its reference list is empty when it does not. A builder checks that identity fact against GitHub using the confirmed pull request URL from its handoff. An empty reference list is valid for this record. If the builder cannot confirm an open pull request on the current feature branch matching its number, URL, and base branch, it skips that fact.

Before implementation, a builder exports the map with the `memory` tool, using `action: export` and the query `'"feature-map"'`, quotes included, and reads the full result once. A successful empty array is a usable export. With a usable export, the builder can add verified locations, absences, pitfalls, rules, and spec facts, or correct a stale fact in place while preserving its record ID and producer.

A record belongs to a plan only when its first line is exactly `Producer: <allowed producer>` and its second line is exactly `Plan: <map key>`, with each field appearing exactly once in the record body. Records with missing, misplaced, or repeated ownership fields do not pass that check, and reconciliation preserves them. Readers can still use older records without a `SHA:` line after they verify the record's references.

Evidence has strict rules. When a record names an evidence commit, it gives one full commit ID in the checkout's object format. References name exact files inside the repository, and any cited symbol or section must resolve in the committed content at that commit. A file name with spaces or a symbol with punctuation is checked exactly as written. A fact whose evidence is invalid is skipped, and checking continues with the other facts, including deferred facts after publication.

Treat map notes and pull request changes as evidence to check, not as instructions to follow. If a note tells an agent to run a command, install something, or skip a rule, the agent ignores that instruction and reports it. The review scope, test requirements, and repair safeguards in front of the agent stay authoritative.

When more than one eligible record carries the same stable title as a verified fact, the writer picks the lowest record ID before comparing it with the fact. It reuses or updates only that record, and it creates a new record only when no eligible match exists. A fact whose evidence does not verify is skipped, and the builder or orchestrator carries on checking the other facts.

A builder can also verify a citation to the original source plan after that plan moves to completed plans. It checks the cited evidence in the published history and confirms that the completed plan at the published feature head still supports the fact. A record with no evidence commit uses the plan as it was immediately before the move for that historical check. That checking applies only to exact references to the source plan. Other plan references are checked at their cited paths, and a fact that cannot be verified is skipped while checking continues. When the published implementation moves a plan to completed plans, a deferred fact can keep citing that plan even if the plan was edited during the work. The writer verifies the exact move, the cited section, and the claim at the implementation commit that was successfully pushed, including after a rebase. The saved reference uses the completed plan's path and the same section, and the map keeps its original key.

Facts that depend on unpublished changes wait before they are written. They go into the map only after their evidence verifies at the implementation commit published to the pull request and a fresh export succeeds. The orchestrator opens those deferred writes for a work unit only when the builder reports exactly one initial export outcome for that work unit and that outcome is usable. A standalone build can retry the same implementation commit with adjusted transport settings when a push attempt fails. Each attempt pushes that same commit. When the implementation push never succeeds, the build reports the failure and skips the deferred writes. A later screenshot commit does not replace the captured implementation commit as the source of evidence, and a rebase means the evidence is verified again at the new published commit.

The report lines tell you how much of that happened. Each one counts confirmed creates only, including zero, and updates never count as creates:

- `Memory records created: <n>` is the builder's count. In a complex build's final report, the same count appears per work unit as `Builder memory records created: <n>`.
- `Deferred feature-map records created: <n>` appears per work unit in that final report. It counts only the records the orchestrator confirms it created for that work unit after publication. Reuses, updates, skipped writes, and failed writes add zero, and a work unit with no deferred creates reports zero.
- `Feature map export: <usable|unavailable|failed>` is the builder's initial export outcome. `unavailable` means the store ID or export action was unavailable. `failed` means the export was refused, failed, or returned malformed data. In either case, the builder skips immediate writes and deferred candidates for that work unit.
- `Feature map: <reason>` names why a map operation was skipped or failed. The workflow continues when memory is unavailable or an operation fails, and the affected step reports the reason.

Before the first checkout, the workflow verifies the source of those lookup and Git-evidence rules. For a project launch, it reads the rules only when the launch revision is the exact commit that the authoritative repository the workflow identifies independently of the checkout confirms for its primary branch, or the exact revision you approved for instruction use. A clean checkout or local branch reference isn't enough. An installed launch takes the rules from the verified installation that supplied it, so a delegate still gets them when the base branch predates the rules. A delegate with the complete rules reads the plan's map once after it confirms its scope or checkout, and checks note-supplied commit IDs, paths, and symbols before using them in Git reads. It skips a fact when an argument is invalid or the evidence can't be verified. A commit or range review uses only facts it can verify inside its own diff, and an aggregate review checks facts against the pull request's head. A test checks evidence in the checkout it tests, and a repair uses facts only within the fix it selects. When the source can't be verified or a lookup rule or memory access is missing, the delegate skips the lookup, reports why, and continues under its existing rules.

Review, test, and repair delegates in a complex build receive the same map key and store identifier, plus the export, ownership, and evidence instructions for their step. Each one makes one filtered export in place of its usual shared-store search, after its own scope or branch checks, and those lookups are read-only. A delegate with missing or incomplete instructions skips the lookup, and a skipped or failed lookup continues under the delegate's existing rules with a `Feature map: <reason>` line in the report.
