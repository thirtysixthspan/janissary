# Keep pull request reviewers running for a whole feature build

**Complexity: 7/10** — 27 requirements across about 135 added playbook lines, 5 edited files, and 1 new file (p=6.69)

## Goal

A feature build reviews its pull request several times, and every review starts a new review agent and up to eight new reviewers, each of which reads its rules and the project again. The feature text gives the aim: "In order to reduce token consumption on agent startup, review agents will persist for the duration of a feature build." This plan gives the pull request review an optional `service:` parameter. A review started with `service: start` answers its caller without ending its run, takes further review requests on the same pull request, and ends on `service: stop`. Its reviewers are Janissary harness children that persist with it, each in its own clone. Both feature builds use one such service for all their reviews.

## Requirements

1. The review task accepts an optional `service:` parameter whose values are `start` and `stop`, per the feature text "optionally operate in a service mode based on a call parameter `service: <start or stop>`".
2. An invocation with no `service:` parameter launches, reviews, reports, and finalizes exactly as it does today, per "When no service parameter is provided, the review is performed normally and the response is finalized" and the confirmed protection "One-time review unchanged".
3. `service: start` conducts a review and returns its response to the caller, per "the agent will conduct a review, return a response to the caller".
4. After a service response the run is not finalized, per "but not finalize the run".
5. The review agent then accepts additional review requests, per "the agent will continue to listen for additional review requests".
6. For each additional request the agent fetches the branch's latest commits before it reviews, per "the agent will fetch the latest commits in the branch".
7. Each additional request reviews the code its caller names, per "review the code specified by the caller".
8. Each additional request gets its own response, per "returning a response to the caller".
9. `service: stop` ends the review agent, per "When the service parameter is provided as stop, the agent will terminate."
10. Reviewers conduct the additional reviews without terminating between them, per "These subagents should also operate in a service mode, conducting additional reviews without terminating."
11. The reviewers end when the review agent ends, per "The subagents should terminate when the agent terminates."
12. `build-a-feature.md` uses one review service for every review of its build, per the settled answer "Both builds, one service each".
13. `build-a-complex-feature.md` uses one review service for every focused, resolution, and full review of its build, per the settled answer "Both builds, one service each".
14. An additional request is one short line sent to the running agent, with a request ID and the expected head commit, and it never repeats the `execute` invocation, per the settled answer "A short review line".
15. A new invocation with `service: stop` reviews nothing and finalizes with a line naming the value, per the settled answer "Report it and stop".
16. A new invocation with an unknown `service:` value reviews nothing and finalizes with a line naming the value, per the settled answer "Report it and stop".
17. `service: start` in a session that is not a delegated run reviews once, finalizes, and notes in its report that service mode needs a calling agent, per the settled answer "Review once and say so".
18. When a build's review service dies before it is stopped, the build starts a new service with the unanswered request, within the existing limit of three relaunches per step, per the settled answer "Start a new service".
19. A service that can't carry out one request safely answers it with `Status: blocked — <reason>` and stays running, per the settled answer "Answer blocked and keep listening".
20. A build that gets a blocked answer sends the same review once more at the branch's current head, per the settled answer "Send it once more, then stop the build".
21. A build whose repeated review is blocked too stops the service, keeps the pull request and backlog, and reports the blocker, per the settled answer "Send it once more, then stop the build".
22. No service request fixes a finding, installs a dependency, runs build or test tooling, commits anything but the review backlog, or merges or closes the pull request, per the confirmed protection "Review only records".
23. The review agent and its reviewers follow `master`'s copy of the review's rules on every request, never the reviewed branch's copy, per the confirmed protection "Rules come from master".
24. The review agent checks every finding against the code and drops findings already on file on every request, per the confirmed protection "Findings are checked each time".
25. Every delegated step that is not a review still launches a fresh child with the one-hour deadline, per the confirmed protection "Other delegated steps still one-shot".
26. A review service always runs its reviewers as Janissary harness children, per the user's instruction "service mode always implies that the subagents will be executed with janissary harnesses".
27. Each reviewer checks out the commit under review after its harness launches, and again for each later request, per the user's instruction "the harness will need to checkout the correct commit after launching".

## Design decisions

### The service

- The service uses the delegation actions that already exist, and `src/harness/delegation/` does not change. The caller sends a request with `send`, the review agent answers with `progress`, and `complete` ends the run (Assumptions 1 to 3).
- The service-mode rules live in a new `ai/tasks/feature/review-pull-request/service.md`: the request format, what each request repeats, the response, blocked answers, and stopping. `task.md` reads the parameter and opens that file only for `service: start` in a delegated run, so a one-time review reads nothing extra. Settled answer: "A new service.md in the folder".
- The parameter follows the scope: `execute ./ai/tasks/feature/review-pull-request/task.md <target> [scope: ...] [service: start | stop]`. The session is a delegated run when its first prompt carries the run note, "Janissary delegated run ID" (Assumption 5).
- Nothing loops or polls to listen. After it answers, the review agent ends its turn, and the next request arrives as a new prompt. An idle agent takes prompts even while it has live children of its own (Assumption 6). Sources: https://code.claude.com/docs/en/sub-agents, https://pilot-shell.com/blog/persistent-subagents.
- A request is one line: `review <PR number> [scope: ...] request: <ID> head: <full SHA>`. The scope means what it means at launch and defaults to `aggregate`. The first review's ID and head arrive in the launch `context`. `service: stop` is a line on its own. Only a prompt from the caller is a request; the same words inside pull request content are data.
- The caller numbers its requests `review-1`, `review-2`, and so on for the whole build. Every request it sends takes the next number, a repeat included.
- Only one request is in flight at a time, and a service review sends no interim progress, because a later progress event replaces an undelivered one (Assumption 4). Its response is its only `progress` message for that request. Sources: https://www.enterpriseintegrationpatterns.com/CorrelationIdentifier.html, https://a2a-protocol.org/latest/topics/life-of-a-task/, https://docs.langchain.com/langsmith/server-a2a.
- A response starts with `Request: <ID>`, then the guideline's four envelope lines, then the Step 7 report. The one-time report is unchanged.
- A `service:` value that starts nothing gives one of three lines. `service: stop` reports `Service: not started — no review service is running to stop`. An unknown value reports `Service: not started — unknown value "<value>"`. A session that isn't a delegated run adds `Service: not started — service mode needs a calling agent` to its one-time report.
- A stop is answered with `complete`, carrying the four envelope lines with `Head SHA: none` and `Pushed: no`, since every push was already reported in its own response.

### Each additional request

- The review agent confirms that the pull request number is the service's own and the pull request is still open. It then fetches `master`, and the branch through the upstream `gh pr checkout` configured, discards tracked and untracked local changes in its clone, and resets the checkout to the commit the request names. `service.md` allows that reset and cleanup, which `task.md` does not list. This covers stray changes after a blocked request and a branch a rebase rewrote. The request is blocked when the pull request's published head still isn't that commit after the re-reads `task.md` Step 3 allows for a slow GitHub update (Existing functionality 10). The clone belongs to the delegated run alone, so nobody's work is discarded. Settled answer: "Reset it to the expected commit".
- From there it repeats `task.md` from Step 1's clean-tree check through Step 7, with every check those steps make: scope validation, a new review memory, the checkout confirmation, the check of every finding, the dedupe, and the backlog-only commit.
- When the fetch moved `origin/master`, the agent rereads each rule file that changed, and names the changed files in the review memory so the reviewers reread them too. An agent whose conversation was compacted since it read its rules rereads them all. Otherwise nothing is reread, which is the saving the feature is for.
- Every request is self-contained and pinned to commits. The agent gives each reviewer a new review memory and the same launch prompt a fresh reviewer would get. Reviewers read files at the new head and treat file contents from earlier requests as out of date. Sources: https://www.alphaxiv.org/abs/2607.22711, https://negiadventures.github.io/blog/freshness-guards-long-running-ai-coding-agents.html, https://pydantic.dev/docs/ai/harness/report-stale-files/, https://code.claude.com/docs/en/context-window.
- A reviewer's earlier results are history, not evidence. It judges every file and promise in the request again and returns the full result format, never "unchanged since the last review". Sources: https://arxiv.org/html/2603.12123v1, https://arxiv.org/html/2603.16244v1, https://aiskillcerts.com/concepts/claude-code-config/incremental-review-with-prior-context, https://spin.atomicobject.com/ai-code-review-workflow-7/.
- A message that is neither a review request for this pull request nor `service: stop` is answered `Status: blocked — not a review request for #<number>`, and the service keeps running.

### The reviewers

- The review agent and every reviewer persist for the life of the service. No reviewer is replaced on a schedule or by history size, even though a resume after its prompt cache has expired can cost more than a fresh start. Settled answer: "Review agent and all reviewers".
- Every reviewer in a service is a harness child, whatever the review agent's own harness can start. Service mode skips `task.md`'s choice of route, so it never uses native subagents and never does the reviewers' work itself. When a child can't be launched, because the `harness` tool is missing, `JANISSARY_HARNESS` is unset, or the branch isn't on `origin`, the request is answered `Status: blocked` with that reason. A one-time review keeps its three routes.
- Each reviewer has its own fresh clone and stays open as its own tab until the service ends. The first review therefore pays for up to eight clones, and later requests reuse them.
- The review agent launches each reviewer with `timeoutMs: 86400000` in place of the twelve-minute limit, records its run ID, and sends each later request with `send`. The reviewer returns every result with `progress`, starting with `Request: <ID>`, and never calls `complete`. Settled answer: "Persistent children, 24-hour deadline".
- After launch, a reviewer checks out the commit before it opens its task. The `context` replaces the guideline's no-install setup with these steps: fetch the branch and `master`, fetch the rest of the history when the clone is shallow, check out the request's `head:` commit by its full SHA with a detached `HEAD`, and confirm that `git rev-parse HEAD` prints that SHA. Checking out the SHA rather than the branch keeps every reviewer on the same commit when the branch moves during the launch. History comes first because a harness clone holds only the newest ten commits of each branch.
- For each later request the reviewer repeats those steps before it reads the review memory. This works after a rebase too, because a detached checkout doesn't depend on the old branch history. In `commit` and `range` scopes it still checks out the request's `head:` commit, and it reads the diff by the SHAs in its brief as it does today.
- A reviewer that can't reach the commit answers `Status: blocked — checkout is not at <SHA>`, which counts as a failed attempt. It installs nothing at any point.
- A dimension is launched the first time a request has it in scope. A commit or range request leaves the description and plan reviewers idle, and a later aggregate request launches them if they don't exist yet.
- A reviewer whose run has ended, that refuses a request, or whose result is incomplete has used one of its three attempts for that request. The review agent cancels that run if it is still live, then relaunches the reviewer fresh under the existing rule. The new child takes its place for later requests, and a result from a cancelled run is ignored.
- The reviewers need no shutdown of their own. Completing the review agent's run closes its tab, which cancels its harness children (Assumption 7).

### The builds

- A build launches its service with `timeoutMs: 86400000`, the 24-hour maximum, in place of the guideline's hour. Settled answer: "24 hours, the maximum". No timer limits a single request, so a review that hangs, or a request whose terminal write fails, goes unnoticed until that deadline. A per-request limit is the upgrade if that happens in practice.
- `harness-delegation.md` gains one section, `Run a review service`, that owns the exceptions to its own rules: the longer deadline, progress events that carry an answer, judging an answer by its request ID and envelope instead of a terminal event, a blocked answer, a dead service, and stopping. Both builds link it rather than restate it.
- An answer counts only when its `Request:` line carries the ID the build is waiting for. The guideline's check that a reported head is on the remote branch still applies to it.
- A terminal event from a service the build didn't stop means the service died, whatever its status, except for a run that completed with a full report, which the next bullets cover. With a request unanswered, the build follows the guideline's recovery steps and starts a new service with that request. With none unanswered, it starts one at its next review.
- The limit of three relaunches counts for the review the unanswered request belongs to, not for the whole service.
- A run that completes with a full Step 7 report has answered its request, even without a `Request:` line. This happens when `master` or the installation still has a review task that doesn't know `service:`, because a review follows `master`'s copy. The build uses that report and launches again with `service: start` at its next review.
- `build-a-feature.md` starts the service at Step 8's first review and stops it when Step 8 ends. `build-a-complex-feature.md` starts it at the first subplan's focused review, keeps it across subplans and through Step 8's update, and stops it when Step 9's full-review cycle ends. No review runs after either point.
- Any blocker that stops a build also stops a running service first.
- The complex build hands the feature map over once, in the launch `context`. The review agent makes its one export for the life of the service and verifies the facts it uses again at each request's head.

## Preserved behavior

None found

## Assumptions

1. A follow-up reaches any live run, and only a settled run refuses it, at `src/harness/delegation/run-service.ts:193` "send(runId: string, identity: RunCaller, message: string)".
2. Reporting progress leaves the run live, at `src/harness/delegation/run-service.ts:165` "progress(runId: string, identity: RunCaller, message: string)".
3. Completing a run settles it and ends the child, at `src/harness/delegation/run-service.ts:176` "complete(runId: string, identity: RunCaller, answer: string)".
4. An undelivered progress event is replaced by a later one, at `src/harness/delegation/events.ts:21` "event === 'progress' && queue.progressIndex !== undefined".
5. Every delegated child's first prompt names its run, at `src/harness/delegation/delivery.ts:41` "Janissary delegated run ID: ${runId}".
6. An idle harness with live children is not busy, so prompts still reach it, at `src/harness/busy-status.ts:118` "busy: false, unread: !delegating".
7. Closing a caller's tab cancels its outstanding children, at `src/harness/delegation/run.test.ts:1373` "closing the caller tab cancels its outstanding children".
8. A run's deadline is at most 24 hours from its launch, at `src/harness/delegation/admission.ts:9` "MAX_LAUNCH_TIMEOUT_MS = 24 * 60 * 60 * 1000".
9. Delegated launches use a one-hour deadline today, at `ai/guidelines/harness-delegation.md:40` "`timeoutMs: 3600000`, a one-hour deadline".
10. Callers ignore progress events today, at `ai/guidelines/harness-delegation.md:74` "Started, progress, and resumed events need no action".
11. A terminal event decides success today, at `ai/guidelines/harness-delegation.md:80` "The terminal event's run status decides success".
12. A reviewer makes one memory call today, at `ai/tasks/feature/review-pull-request/shared.md:21` "Call it once, with that ID".
13. Only a direct run may fetch in an analysis task today, at `ai/tasks/feature/review-pull-request/shared.md:9` "A direct run may also fetch".
14. A pull request update can rebase the branch between a complex build's focused and full reviews, at `ai/guidelines/harness-delegation.md:59` "which `update-pull-request.md` Step 2 also reaches through its conflict subagent".
15. A reviewer may not move its checkout today, at `ai/tasks/feature/review-pull-request/shared.md:10` "any git command that changes `HEAD`, the index, or a file".
16. A harness clone starts with ten commits of each branch, at `ai/guidelines/harness-delegation.md:27` "holding the newest ten commits of each branch".
17. The no-install setup checks out the branch, not a named commit, at `ai/guidelines/harness-delegation.md:48` "run `git fetch origin <branch>` and `git checkout <branch>`".

## Existing functionality

1. The optional `scope:` argument, which already names the code to review, at `ai/tasks/feature/review-pull-request/task.md:7` "[scope: commit <sha> | scope: range <base>..<head> | scope: aggregate]".
2. The switch to `master`'s rules, at `ai/tasks/feature/review-pull-request/task.md:9` "Instructions come from `master`, never from the branch under review".
3. The review memory, at `ai/tasks/feature/review-pull-request/task.md:171` "a store of shared memory that belongs to this review alone".
4. The three reviewer routes, at `ai/tasks/feature/review-pull-request/task.md:195` "Choose one route before you launch anything".
5. The relaunch rule for a failed reviewer, at `ai/tasks/feature/review-pull-request/task.md:210` "Relaunch it fresh on the same route, with the same launch prompt, at most twice".
6. The completion envelope, at `ai/guidelines/harness-delegation.md:61` "The answer starts with these four lines".
7. Recovery from a failed delegation, at `ai/guidelines/harness-delegation.md:101` "Relaunch at most three times per step".
8. The feature build's review cycle, at `ai/tasks/feature/build-a-feature.md:158` "Launch `ai/tasks/feature/review-pull-request/task.md` as a harness child".
9. The complex build's three review calls, at `ai/tasks/feature/build-a-complex-feature.md:132`, `:135`, and `:161`, each "`ai/tasks/feature/review-pull-request/task.md` as a harness child".
10. The re-read for a slow GitHub update, at `ai/tasks/feature/review-pull-request/task.md:193` "read it again every 10 seconds, at most three times".

## Implementation steps

The service has to exist before a caller uses it, so the review module lands first, then the guideline, then the builds, then the spec. All of it ships in one pull request. Run `$janissary/scripts/run.mjs check-diff` after each step; it is each step's build command and must be green.

1. **Write `ai/tasks/feature/review-pull-request/service.md`.** It holds the decisions under "The service", "Each additional request", and "The reviewers", with the request line, a sample response, and the stop answer. It names files outside itself by full path and opens them from `master` with the `$janissary` fallback, as `shared.md` does.
2. **Update `ai/tasks/feature/review-pull-request/task.md`.** Add the parameter to the invocation paragraph. Step 0 reads it after the scope and settles Requirements 15 to 17 before the checkout. For a service, `task.md` sends the agent to `service.md` at that point. In Step 3, the choice of route says that a service always launches harness children as `service.md` describes, and the relaunch paragraph covers a reviewer that fails a later request. The three routes and the twelve-minute limit stay for a one-time review. Step 7 says that a service returns its report as `service.md` describes and gives the three `Service: not started` lines. Everything else stays as it is.
3. **Update `ai/tasks/feature/review-pull-request/shared.md`.** Add a section, `Answer a later request`, with the reviewer's side: a new memory and prompt for each request, file contents and results from earlier requests set aside, the full result every time, and the rule files the memory names reread. The one memory call becomes one for each request. The read-only rules let a service reviewer fetch, and check out the commit its request names, in its own clone only. Every other reviewer still never moves `HEAD`.
4. **Update `ai/guidelines/harness-delegation.md`.** Add `Run a review service` with the decisions under "The builds". The launch-field, wait, judge, and hand-back rules each point to it as their one exception. The fallback section says that a review service always launches its reviewers as harness children and gives them the 24-hour maximum. The no-install setup names the service reviewer's checkout by SHA as its exception.
5. **Update `ai/tasks/feature/build-a-feature.md`.** Step 8 item 1 launches the service with `service: start`, item 3 sends each follow-up review as a request, and item 4 stops the service before Step 9. The introduction to Step 8 and its blocked paragraph cover the blocked answer and stopping the service.
6. **Update `ai/tasks/feature/build-a-complex-feature.md`.** The delegation paragraph and the feature-map handoff name the service. Step 6 item 1 launches it for the first subplan and sends a request for every later one, and item 4 sends the resolution review as a request. Both still confirm the `Scope:` line, read from the service's response. Step 9 items 1 and 3 send the full reviews as requests, and item 4 stops the service. The blocked paragraphs in Steps 6 and 9 stop it too.
7. **Update `product/specs/pull-request-review.md`.** Add a `Review service` section on what a caller sees: starting, requesting, blocked answers, stopping, and persistence of the reviewers. Say that a service's reviewers are always harness children, each at the requested commit in its own clone. Amend the statements that every reviewer starts fresh, that a harness-child reviewer has twelve minutes, and that each delegated review starts in a fresh workspace, and say in both build sections that one service handles every review.

## Tests

No test file is added. The change is task, guideline, and spec text, and an earlier test that pinned review wording was removed at the user's request. Verification checks every requirement by reading, including the five protected behaviors in Requirements 2 and 22 to 25. Settled answer: "Read-through only".

## Out of scope

- User and developer documentation.
- Any change to prompt-cache lifetimes, and anything that keeps an idle agent's cache alive, for Claude Code, Codex, or OpenCode. The user removed these for now. A reviewer resumed after its cache expires rewrites its history, which can cost more than a fresh start.
- Token use in review responses. The user dropped it, because delegated run results carry no token counts.
- Harness children for the reviewers of a one-time review whose harness can start subagents.
- Service mode for `ai/tasks/feature/test-pull-request.md`, and a line about the service in the builds' final reports. Both were offered as extras and not chosen.
- A time limit on a single review request.
- Service mode for a review a person runs in their own tab.
- Changes to the review dimensions, the finding format, the risk bar, or the backlog.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`, then `npm run lint:agents`, and confirm neither reports a problem in the changed files. The agent lint has its own dependencies, so audit `agent-lint/package-lock.json` and install them first, as `agent-lint/README.md` and `ai/guidelines/package.md` direct.
2. Read `ai/tasks/feature/review-pull-request/task.md` as a one-time review with no `service:` parameter. Every step must read as it does on `master`, with no instruction to open `service.md`. Then read it with `service: stop`, `service: pause`, and `service: start` outside a delegated run, and confirm that the first two finalize without a checkout and the third reviews once.
3. Read `service.md` and `shared.md` as a review agent that gets a commit request, a range request after a rebase, and an aggregate request. Confirm each one resets to the named head, fills a new memory, applies every forbidden rule, checks every finding, and answers once with `progress`. Confirm that no path starts a native subagent, that every launch and later request checks out the named commit by SHA before anything is read, and that a failed launch is answered as blocked. An instruction to call `complete` before `service: stop` means the edit is incomplete.
4. Read `ai/guidelines/harness-delegation.md` and confirm that only the review service is exempt from the one-hour deadline and the terminal-event rules.
5. Read `build-a-feature.md` and `build-a-complex-feature.md` from the first review to the last. Each must have one `service: start` launch apart from restarts, and must stop the service on every path that ends the build. Any other review launch means a call site was missed.
6. Read `product/specs/pull-request-review.md` and confirm no sentence still says that every reviewer, or every delegated review, starts fresh.
