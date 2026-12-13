# Independent subplans should build in parallel waves

## Question

> Let subplans with no dependency on each other run as concurrent harness children, each on its own branch, merged in subplan order.

## High-level answer

Yes, with the independence test doing the real work. Today's complex-feature workflow builds subplans strictly one at a time on one pull request branch, and only starts the next subplan after the previous one's focused review and repairs finish [4]. Decomposition already records which earlier subplans each subplan depends on, so the orchestrator can group subplans into waves of mutually independent work, give each a branch from the same base, and run the build children at the same time. Integration then happens the way VS Code's parallel-tasks guide prescribes for two agent tasks: merge each reviewed branch into the integration branch one at a time in a fixed order, and validate after each merge [1].

The harness delegation machinery supports the concurrent half. Each launch is an independent run with its own workspace clone, branch, and deadline, and a caller can own several runs at once [9][10]. What does not exist yet is the workflow rules around it: the delegation guideline assumes one step at a time, with the caller resynchronizing its checkout before launching the next step [11]. The cheapest safe form is Proposal 1: parallel builds on per-subplan branches, ordered merges into the pull request branch, and the existing focused review and repair cycle kept sequential after each merge.

## Research

### The sequential pipeline today

`build-a-complex-feature` is sequential by explicit rule, not by accident. Step 3 says to process the recorded ready paths strictly in sequence, Step 7 repeats Steps 3 through 6 for every remaining subplan and requires all earlier subplans to be complete, published, focused-reviewed, and repaired before the next starts, and the whole feature uses one branch and one pull request [4]. Step 4 launches each `build-a-feature` child on the pull request branch at its current remote head, Step 5 confirms the reported head is that branch's remote head and that the diff stays within the subplan's plan, and Step 6 runs the focused review, declines findings a later subplan owns, and repairs the rest before anything advances [4]. That ordering buys a strong property: every commit on the pull request branch is green, reviewed, and repaired before the next subplan builds on it, and each child starts from exactly that head [4]. The review spec states the same shape: decomposed subplans publish to one pull request before implementation and receive per-commit focused reviews during the cycles [8].

Decomposition already parallelizes where it is safe. Each subplan's improvement pass edits only its own draft, so the passes run in parallel as fresh subagents launched all at once, followed by a sequential reconciliation pass that checks later subplans against what earlier improvers actually wrote [5]. Builds never got the same treatment, because builds edit shared source files instead of separate drafts.

### What "no dependency" has to mean

The dependency the question names is recorded, but it is not the whole test. Decomposition numbers subplans in build order and lets a subplan depend on earlier ones only by using an API an earlier subplan delivered, never by leaving a compile error for a later one to fix [5]. Additive three-step transitions are explicit dependency chains: add the new symbol, migrate consumers in the next subplan, remove the old one in a third [5]. So the first filter is the recorded graph: a subplan can join a wave only if none of its named earlier dependencies is in the same wave or still unfinished.

File overlap is the second filter, and it is stricter. Each subplan must build green at its own commit from its own file list [4][5], which makes the planned file sets checkable before launch. VS Code's guide states the same test for two parallel agent tasks: distinct file sets, each task validatable on its own, and shared files such as dependency manifests, API contracts, and generated files assigned to neither task or completed first [1]. Claude Code's agent teams guidance says the same thing from the other side: break work so each teammate owns a different set of files, because two teammates editing the same file leads to overwrites [2]. In this repository the shared-file list is concrete: `package.json` and `package-lock.json`, the wire contract in `src/protocol.ts`, the single pull request backlog at `product/backlog/pull-request.md`, and any spec or help page two subplans both rewrite.

One current rule fights concurrency directly. A build child may expand its subplan's scope when its planned files do not cover a change it needs, updating its plan first and naming each added file [4]. Sequentially that expansion is safe to accept after the fact. In a wave it can silently collide with a sibling already editing that file. VS Code's guide gives the concurrent answer: if a task needs edits outside its agreed scope, it stops and explains the dependency instead of expanding [1]. A wave implementation needs the same stop rule, with the orchestrator free to resequence the expanded subplan into a later wave.

### Running several harness children from one caller

The delegation substrate already runs children independently. A launch answers with a receipt before any workspace request or child start runs, each child gets a fresh workspace and its own tab in the background, and the caller keeps working [9]. A caller can own many runs at once, list them, and cancel them individually, and nested launches record their direct caller run so cancellation cascades by link rather than by label [6][9][10]. There is no per-caller concurrency cap in the spec.

Coordination still funnels through the caller's terminal. Every run of one caller writes through one shared queue, and a caller-routed question joins the same queue, so events and questions from concurrent children arrive one at a time in order rather than merging [10]. That serialization is acceptable for builds: progress events coalesce to the latest undelivered one, and started, blocked, resumed, and terminal events keep their order [10]. The stall case is a caller-routed question: a second child's question waits behind the first, so one blocked child can hold another child's clarification until the caller agent answers [9][10]. Human panel questions on the children's own tabs do not have this problem, since they surface on the child tab itself [9].

The workflow rules around launches assume one step in flight. The delegation guideline tells the caller to publish work before each launch, name the branch head it launched from, wait for the terminal event without polling, resynchronize its checkout after a child that pushed, and only then launch the next step [11]. Recovery builds on the same assumption: each step has a first launch head, a failed run is relaunched at most three times against that base, and work a failed run published is checked in place of a relaunch [11]. `build-a-complex-feature` Step 5 uses exactly that accounting per subplan [4]. Concurrent builds break the single-head version of these rules, but per-subplan branches restore them per child: each build step keeps its own branch, first launch head, and relaunch count, and pushes from siblings never move its head.

Concurrency is not free on resources. Each child provisions its own workspace clone, installs that branch's dependencies in its own clone, and starts with the E2E browser, MCP, memory, auto-approve, and auto-resume enabled [9][11]. Claude Code's agent teams docs make the general point plainly: token cost scales with the number of active teammates, coordination overhead grows with team size, and three to five focused teammates usually beat more scattered ones [2]. Janissary children also share the subscription quota of whichever harness runs them, and usage-limit pauses are handled per child by the run host [9]. A wave cap belongs in the workflow, both for cost and for the caller's ability to answer questions promptly.

### Branches and ordered integration

The question's branch shape matches the documented parallel-agent pattern. VS Code's guide starts both tasks from the same known-good commit on a named integration branch, commits each result separately on its own session branch, merges each reviewed branch into the integration branch one at a time with `git merge --no-ff`, and reruns validation after every merge before adding the next [1]. It also warns that passing tests in each worktree does not prove the combined change works, and puts follow-up fixes on the destination branch where both changes are present [1]. Claude Code's teams reach the same shape through a shared task list where a task stays blocked until its dependencies complete, and completing a task unblocks its dependents automatically [2].

Mapped onto `build-a-complex-feature`, the pull request branch is the integration branch and the plan commit is the shared base. Each wave child builds on `feature/<feature>/<subplan>` from that base and pushes only there. The orchestrator then merges the wave's branches into the pull request branch in subplan order, one at a time, running `$janissary/scripts/run.mjs check-diff` after each merge. Merge commits preserve the implementation commits themselves, so the focused review can still scope the subplan's own commit after integration, exactly as Step 6 scopes it today [4]. A merge conflict is an integration defect, not a build defect: it gets resolved preserving both sides' intent on the pull request branch, in the spirit of the existing conflict task, which rebases a pull request onto `master` and forbids discarding either side [7]. What does not exist today is a task that integrates one feature branch into another, so the orchestrator would need that rule written into `build-a-complex-feature` itself or a small generalized task.

Two current safeguards need adapting rather than reuse as-is. Step 5 requires the reported head to be the pull request branch's remote head and newer than the step's first launch head [4]; per-branch builds restate that as "the subplan branch's remote head". Step 4's rebase-and-retry policy for a child whose remote advanced [4] mostly goes away, because a dedicated branch has exactly one writer.

### Review and repair coupling

Reviews and repairs are the sequential tail that concurrency does not remove. The focused review reads no subplan, so the orchestrator first declines backlog entries whose remedy belongs to a later subplan or to the feature's out-of-scope list, then works the rest in file order, then runs a resolution review when repairs changed production code [4]. The risk bar counts review runs within one subplan's cycle and removes below-bar entries before repairs start [4]. All of that state lives in one file, `product/backlog/pull-request.md`, on the pull request branch [4].

That single file is why per-branch review pipelines are a worse fit than parallel builds with sequential reviews. Two branch-local copies of the backlog would diverge, duplicate findings across branches, and merge badly. Keeping Step 6 after integration costs some wall-clock time, since reviews of a wave wait for the wave's builds, but it preserves the decline logic, the risk-bar counting, and the one-backlog invariant unchanged. The full pull request review and behavioral test stages already run once over the aggregate at the end and are unaffected [4].

### What other hosts do

VS Code's parallel tasks guide is the closest public match to the question. Independence means distinct files and validation on its own, isolation means a separate worktree and branch per task from one shared base commit, and integration means merging reviewed branches one at a time into a named integration branch with retesting between merges [1]. Its monitoring advice also fits a harness orchestrator: check each task after its first meaningful change for scope drift, and pause the affected work when a shared dependency appears [1].

Claude Code's agent teams show the coordination version of the same idea. A lead assigns tasks from a shared list, tasks carry dependencies and stay blocked until those complete, and teammates claim unblocked work themselves under file locking [2]. The stated limits read like a checklist for this question: teams add overhead and token cost, work best when teammates can operate independently, and lose to a single session for sequential tasks, same-file edits, or work with many dependencies [2]. Janissary's decomposition graph is the shared task list's dependency field, and the orchestrator-as-caller is the lead.

Claude Code's agent view shows the monitoring side of the same arrangement, grouping separately dispatched background sessions by state while keeping subagents out of the list [3]. The viewpoints agree on the shape and differ only on who integrates. VS Code puts a human at the merge step, Claude Code's lead synthesizes results conversationally, and Janissary's orchestrator would merge branches itself. None of them parallelizes the shared backlog or the final review, which matches Proposal 1's split: concurrent builds, sequential integration and review.

## Proposals

### Proposal 1: Parallel builds per subplan branch, ordered merges, sequential reviews (recommended)

Compute waves at Step 3 from each subplan's recorded dependencies plus planned-file disjointness, treating shared manifests, the wire contract, the shared backlog, and any file two subplans list as wave separators. For each wave, create and push one branch per subplan from the current pull request head, launch the build children concurrently against those branches and heads, and judge each completion per branch under the guideline's recovery rules. Merge the finished branches into the pull request branch in subplan order with `--no-ff`, running `check-diff` after each merge and resolving conflicts on the destination branch. Then run Step 6's focused review and repair cycle per subplan on the pull request branch as today, starting the next wave only after the previous wave is integrated. Replace the scope-expansion override inside a wave with a stop-and-explain rule: a child that needs a sibling's files, or a shared file, blocks and the orchestrator resequences it. Cap the wave at a small number (three is a sane start) for cost and question-answer latency.

**Value:** Independent subplans stop paying each other's wall-clock and review time, while every safeguard that depends on the pull request branch (green commits, focused review, decline logic, one backlog) keeps its current meaning. Failure isolation improves too: a blocked child holds only its own branch, and its siblings still integrate.

**Implementation complexity:** Medium-high, about 7/10. The substrate needs no product code changes. The work is rewriting Steps 3 through 7 of `build-a-complex-feature`, adding a concurrency section to the harness delegation guideline (per-step branch and first-launch-head accounting with several steps in flight), and updating the pull request review spec [4][8][11].

**Pros:** Matches the documented separate-branch, ordered-merge pattern [1]. Per-branch heads restore the guideline's resync and recovery checks per child [11]. Reviews stay sequential against one backlog, so the decline and risk-bar rules survive unchanged [4]. Implementation commits keep their identity through merges, preserving `scope: commit` reviews [4].

**Cons:** Integration conflicts remain possible whenever the independence test misses a shared contract, and they surface late, at merge time. Merge commits add history noise compared with today's straight line of implementation commits [4]. The orchestrator must track several runs' questions, blocked states, and relaunches at once, which the current one-step-at-a-time text never asks of it [11].

**Risks:** The scope-expansion override is the main hazard: without the stop rule, a child can expand into a sibling's file mid-wave and manufacture exactly the conflict the wave test exists to prevent [1][4]. Cost risks are real but bounded: each child carries its own clone, install, browser, and quota draw [2][9]. A wave that touches the same spec file from two subplans should be split by the disjointness test rather than trusted to merge cleanly.

### Proposal 2: Concurrent builds straight onto the shared pull request branch

Launch a wave of build children all targeting the pull request branch at the same first launch head. Each child builds against that frozen head in its own clone, and pushes when green; a push that loses the race rebases onto the sibling's new head under the existing bounded rebase-and-retry policy and reruns its checks [4]. The orchestrator accepts each published commit as it lands, in landing order, and runs Step 6 per subplan afterward.

**Value:** The branch history stays a straight line of implementation commits exactly as today, with no merge commits and no integration step. Step 6 needs no changes at all [4].

**Implementation complexity:** Medium, about 5/10, on paper. In practice it rewrites the guideline's core invariant: publish before each launch, resynchronize before reading the branch or launching the next step, and judge a step against its first launch head all assume one writer per branch [11]. Step 5's "reported head is the branch remote head" check fails for every child except the last to finish [4].

**Pros:** No new branch bookkeeping and no merge machinery. Plan promotions (ready to complete) touch different files per subplan, so they do not collide [4].

**Cons:** Push races become routine, and each losing child rebases onto a sibling's commit it never built against, then must re-prove its checks. A rebase conflict inside a build child is resolved without the orchestrator's wave-level view, and a bad resolution lands directly on the pull request branch. Recovery accounting blurs: a failed run's published work can no longer be checked against a quiet branch head [11].

**Risks:** The dangerous case is a child that rebases cleanly but semantically over a sibling's change, for example two subplans that both pass alone and fail together. Sequential integration in Proposal 1 catches that at merge time with both diffs present; here it surfaces inside a child's rebase retry, or worse, after it. The scope-expansion hazard also applies with no branch to contain it [1][4].

### Proposal 3: Full parallel pipelines per subplan branch

Run each subplan's whole cycle on its own branch: build child, focused review child, repair children, and resolution reviews, all concurrent across the wave. Merge branches that finish green and reviewed, in subplan order, then run the existing full pull request review and test stages once over the result [4].

**Value:** Maximum wall-clock savings. Reviews of independent subplans overlap builds of slower siblings instead of waiting behind the whole wave.

**Implementation complexity:** High, about 9/10. The focused review task is defined around an open pull request and its single backlog file [4][7]. Per-branch pipelines need their own finding stores, their own decline and risk-bar accounting per branch, and a merge rule for findings that duplicate across branches. Nothing in the current tasks provides that.

**Pros:** Each subplan's feedback loop closes at branch speed, and a blocked review holds only its own branch. This is the shape agent teams suggest when teammates truly operate independently [2].

**Cons:** The decline-later-subplan logic exists because one reviewer cannot tell a gap from deferred work without reading the subplans [4]. Running reviewers per branch multiplies that ambiguity across branches that cannot see each other's findings. Repairs reviewed against a branch base may be invalidated by integration, which today cannot happen because review follows publication on the pull request branch [4].

**Risks:** Backlog divergence is the structural risk: two branches independently declining, risk-filtering, and repairing overlapping findings produce duplicate or contradictory fixes that merge time must untangle. The complexity buys speed in reviews, which are usually shorter than builds, at the price of the workflow's strongest invariant, one reviewed history.

## References

1. [VS Code: Delegate two tasks without mixing their changes](https://code.visualstudio.com/docs/agents/guides/delegate-two-tasks) prescribes distinct file sets per task, separate worktrees and branches from one base commit, and one-at-a-time merges into an integration branch with retesting after each merge.
2. [Claude Code agent teams](https://code.claude.com/docs/en/agent-teams) describes lead-coordinated parallel teammates with a dependency-aware shared task list, separate file ownership, and token and coordination costs that scale with team size.
3. [Claude Code agent view](https://code.claude.com/docs/en/agent-view) shows how separately dispatched background sessions are monitored by state without listing subagents as rows.
4. [ai/tasks/feature/build-a-complex-feature.md](../../ai/tasks/feature/build-a-complex-feature.md) (Step 3 line 81, Step 4 line 87, Step 5 line 108, Step 6 line 128, Step 7 line 141) defines the current strictly sequential subplan pipeline on one branch and pull request.
5. [ai/tasks/planning/decompose-plan.md](../../ai/tasks/planning/decompose-plan.md) (Step 3 line 53, Step 5 line 67, Step 6 line 90) records subplan dependencies, runs improvement passes in parallel over disjoint drafts, and reconciles them sequentially.
6. [src/harness/delegation/run-registry.ts](../../src/harness/delegation/run-registry.ts) (`ownedRecords` line 29, `directChildren` line 35) stores every run a caller incarnation owns, including nested caller links.
7. [ai/tasks/workspace/resolve-conflicts.md](../../ai/tasks/workspace/resolve-conflicts.md) (Forbidden line 19, Step 1 line 42) forbids discarding either side of a conflict while restoring a pull request branch to a mergeable state.
8. [product/specs/pull-request-review.md](../../product/specs/pull-request-review.md) (line 31) states that decomposed subplans publish to one pull request before implementation and receive per-commit focused reviews during the cycles.
9. [product/specs/harness.md](../../product/specs/harness.md) (Delegated child launch line 512, Delegated run events line 554) specifies background child tabs with fresh workspaces, receipt-first launches, and per-caller serialized event delivery.
10. [src/harness/delegation/events.ts](../../src/harness/delegation/events.ts) (`recordRunEvent` line 16, `EventDelivery` line 44) queues each run's events into the caller's shared terminal write queue in order.
11. [ai/guidelines/harness-delegation.md](../../ai/guidelines/harness-delegation.md) (Publish before the launch line 33, Resynchronize your checkout line 73, Recover from a failed delegation line 85) defines the one-step-at-a-time launch, resync, and recovery rules a wave implementation must extend.
