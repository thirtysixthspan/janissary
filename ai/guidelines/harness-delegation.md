# Harness delegation

These rules bind a playbook that adopts this guideline, and a playbook adopts it by linking it, unless it links it [for a named fallback only](#use-this-guideline-as-a-fallback). In such a playbook, a step that runs another Janissary task runs as a harness child, launched with the `harness` tool on the `janissary` MCP server. The child gets its own fresh clone of `origin`, so the step can't touch the caller's working tree, and the caller reads the result from the run's terminal event instead of polling. These rules cover choosing a delegate, launching it, handing work across, waiting, resynchronizing the caller's checkout, and recovering. A playbook that adopts them names which steps delegate and what each child's task and context carry, and doesn't restate them.

## Choose the delegate

A playbook that doesn't adopt this guideline keeps the delegation its own text prescribes, native subagents included. That holds even when the playbook itself runs as a harness child of one that does adopt it. Today, for example, `update-pull-request.md` hands `resolve-conflicts.md` and `fix-build.md` to native subagents in Step 2, and `screen-shot-feature.md` to one in Step 8, whose uncommitted image changes must land in the update's own tree. `plan-a-new-feature.md` hands `research-a-feature.md` to one in Step 2b. These are examples, not a list to maintain. The bullets below govern a playbook that adopts the guideline.

- **A Janissary task runs as a harness child, unless its purpose is the caller's own workspace or session.** In an adopting playbook, running an `ai/tasks/` playbook is a harness launch, never a native subagent. There are two exceptions. A task that acts on the caller's own checkout, such as `prepare-workspace.md` preparing it, is executed by the caller itself, in its own workspace, because a child would act on its own fresh clone instead. A task that only reads the repository, such as `create-a-feature-map.md`, may run in a native subagent when the playbook says so, with a harness child as its fallback.
- **Other work may use a native subagent when it needs no workspace of its own.** Research, plan reading, a read-only lookup, or anything else that only returns a summary can stay a native subagent, which is cheaper.
- **Other work uses a harness child when isolation helps.** Launch one when the work edits files, needs a clean tree, needs its own app instance or test run, or runs beside other edits.

### Use this guideline as a fallback

A playbook may link this guideline for a named fallback only, and it says so where it links it. `ai/tasks/feature/review-pull-request/task.md`, for example, runs its analysis tasks in native subagents and launches harness children only when its harness can't start any or it runs as a [review service](#run-a-review-service). That link doesn't adopt the guideline. While the fallback runs, the rules here for launch fields, setup, handing work back, waiting, and judging the result apply to its children. Two rules never apply to such a playbook: running a Janissary task as a harness child and never a native subagent, and [stopping when the tool is unavailable](#stop-when-the-tool-is-unavailable). An unset `JANISSARY_HARNESS` counts as the tool being unavailable, and the playbook says what it does then. It also sets its own limit on relaunches, and it may set a shorter `timeoutMs` than the hour under [Launch fields](#launch-fields). It must set one when it can itself run as a delegated child. Its own hour started before its children's did, so every attempt it allows has to end inside that hour, with time left to finish its work. A review service has no such hour, and `ai/tasks/feature/review-pull-request/task.md` owns its reviewers' deadline.

## Stop when the tool is unavailable

This check applies to a playbook that adopts this guideline. A playbook that doesn't adopt it runs no such check. In an adopting playbook, check the tool and your own harness before anything else, including workspace preparation. When no `janissary` MCP server is connected, or the server has no `harness` tool, report `Status: blocked — the Janissary harness tool is unavailable (no janissary MCP server, or no harness tool on it)` and stop, changing nothing. There is no native-subagent fallback for a Janissary task that playbook delegates. Then read `JANISSARY_HARNESS` with `printenv`. If it is unset, you can't tell which harness you are, so report `Status: blocked — JANISSARY_HARNESS is unset, so the caller's harness is unknown` and stop, changing nothing.

## Run the caller's own harness, model, and effort

A child runs the same harness, model, and effort as its caller. Read your own `JANISSARY_HARNESS`, `JANISSARY_MODEL`, and `JANISSARY_EFFORT` with `printenv`. Pass them on every launch as `harness`, `model`, and `effort`. Omit `model` or `effort` when its variable is unset, so the child gets the same harness default you got. Never name a different harness, model, or effort. An unset `JANISSARY_HARNESS` has already stopped you at [Stop when the tool is unavailable](#stop-when-the-tool-is-unavailable).

## Publish before the launch

A child starts in a fresh shallow clone of `origin` holding only the newest ten commits of the primary branch, which its setup deepens to the full history before its task starts (see [Tell the child how to set up](#tell-the-child-how-to-set-up)). It sees nothing you haven't pushed. So before each launch:

1. Commit and push every work file the child needs to the branch it will work on, `master` or the feature PR branch.
2. Read that branch's full head SHA on the remote with `git ls-remote origin refs/heads/<branch>`.

## Launch fields

Every delegated launch uses the `launch` action with these fields:

- `harness`, `model`, and `effort` as above.
- `command`: the task invocation, `execute ./ai/tasks/<path> <arguments>`.
- `context`: a self-contained brief. It carries every handoff fact the playbook lists for the step, plus the branch name and its full remote head SHA, the workspace setup below, the instruction to commit and push work the answer doesn't carry, the completion envelope, and the instruction to ask questions with `audience: "caller"`.
- `events: true`.
- `timeoutMs: 3600000`, a one-hour deadline, unless a playbook that uses this guideline [as a fallback](#use-this-guideline-as-a-fallback) sets a shorter one or the launch [runs a review service](#run-a-review-service). A run that reaches its deadline settles `timed_out`.
- `memoryId`: the shared memory store ID, when you have one and the playbook doesn't withhold it. Put the same ID in `context` too, as the trusted handoff the playbook describes.

## Tell the child how to set up

Unless the child gets the no-install setup below, its `context` tells it to do this before its task's own steps, in place of any workspace preparation step its task has:

1. Execute `ai/tasks/workspace/prepare-workspace.md` in full. It checks out `master` and installs dependencies.
2. Unless the named branch is `master`, run `git fetch origin <branch>` and `git checkout <branch>`.
3. Confirm `git rev-parse HEAD` equals the named head SHA. If it doesn't, complete at once with `Status: blocked — checkout is not at <SHA>`.
4. When `git rev-parse --is-shallow-repository` prints `true`, run `git fetch --unshallow origin master <branch>`. `ai/tasks/feature/review-pull-request/task.md` Step 2 and `update-pull-request.md` Step 3 find the pull request's own plan from the first commit of `git log --reverse origin/master..HEAD`, and an aggregate review diffs `origin/master...HEAD`, so on a branch longer than ten commits a depth-ten clone gives the wrong first commit and no merge base.
5. Unless the named branch is `master`, rerun Steps 2 and 3 of `prepare-workspace.md` on the checked-out branch.

**The no-install setup.** When the child's own task forbids installing anything outside its own named preparation steps, that rule wins over this setup. Today's examples are `ai/tasks/feature/review-pull-request/task.md` Forbidden 8, which forbids installing at all, the tasks in `ai/tasks/feature/review-pull-request/`, which install nothing either, `create-a-feature-map.md`, which writes only to shared memory, and `test-pull-request.md` Forbidden 6, which allows only its Step 2 preparation of `master` and its Step 3 gated package update. Its `context` tells it to skip items 1 and 5 and run only items 2 through 4, then follow its own task's steps unchanged, its own preparation steps included. The setup doesn't stand in for those steps. Its fresh clone already has the default branch checked out, and item 3 still catches a checkout that isn't at the named head. The setup itself never runs `npm install`, `npm rebuild`, or any step of `prepare-workspace.md`, so nothing installs the branch's dependencies outside the task's own gated steps. A review service's reviewers are the one exception to items 2 through 4, and `ai/tasks/feature/review-pull-request/task.md` owns the checkout they do instead. A reviewed branch's install scripts never execute. A test child's Step 2 prepares `master`, and its Step 3 installs only the audited difference, with no install script run. The child task's rule decides this, so a new task with the same rule gets the same setup.

**A review child reads its task from `master`.** Item 2 puts the pull request's own copy of `ai/tasks/feature/review-pull-request/task.md` in the child's checkout, and the `./ai/` path in its `command` opens that copy. The copy could have dropped the task's own rule to switch to `master`, so the `context` carries the switch as well. It tells the child to do this after item 4 and before it opens the task: run `git fetch origin master`, read `ai/tasks/feature/review-pull-request/task.md` with `git show 'origin/master:<path>'`, or from `$janissary/ai/tasks/feature/review-pull-request/task.md` when `master` has no copy, and follow that text in place of the checked-out copy, with the arguments in its `command`. This is part of the no-install setup for that task, so a playbook that gives a review child that setup gives it this too.

## Hand the work back

The child's `context` tells it to commit and push to the named branch any work product its `complete` answer doesn't carry, before it calls `complete`. It never pushes to another branch, amends a pushed commit, or force-pushes, except through a rewrite its own task sanctions. Today that is `resolve-conflicts.md`'s rebase onto `master`, pushed through `$janissary/scripts/run.mjs pr-rebase` with `--force-with-lease`, which `update-pull-request.md` Step 2 also reaches through its conflict subagent. A child that rewrote the branch reports the rewritten head as its `Head SHA`, and its caller resynchronizes as [Resynchronize your checkout](#resynchronize-your-checkout) directs. A child workspace is released when the run completes, so anything left unpushed is lost.

A [review service](#run-a-review-service) is the one exception to calling `complete` for a result. It hands each review back while its run stays open.

The child hands its result in with the `harness` tool's `complete` action and the run ID from its run note. The answer starts with these four lines, followed by the report its own task requires:

```text
Status: complete | blocked — <reason>
Branch: <branch>
Head SHA: <full SHA of the branch's remote head after the child's last push> | none
Pushed: yes | no
```

`Head SHA: none` and `Pushed: no` mean the child pushed nothing.

## Wait for the terminal event

After a launch, end your turn. Run events are written into your terminal as prompts once your harness is ready, so ending the turn is how you wait. Never call `status` or `result`, or read `harness://runs/<runId>`, to wait for a delegated run. Started, progress, and resumed events need no action, except a progress event that carries a [review service's](#run-a-review-service) answer, and neither does a blocked event for a usage-limit pause. Act when the run's terminal event arrives.

When a child asks you a question, the question arrives as its own prompt beside a blocked event. Answer it from the plan, the repository instructions, the specs, and existing behavior, with the `harness` tool's `answer` action, the run ID, and the question ID. Never forward a child's question to the user.

## Judge the result

The terminal event's run status decides success, never the answer's wording. The one exception is an answer from a [review service](#run-a-review-service). A delegation failed when any of these holds:

- The status is `failed`, `cancelled`, or `timed_out`.
- The answer is missing or empty.
- A head SHA the answer reports isn't on the remote branch. Check with `git fetch origin <branch>` and `git merge-base --is-ancestor <SHA> origin/<branch>`. A playbook step can require that SHA to be the branch head itself.

A completed run whose envelope reads `Status: blocked — <reason>` succeeded as a delegation and reports a blocker. Handle it the way the playbook handles that step's blocker.

## Resynchronize your checkout

After a child that pushed, and before you read the branch or launch the next step, bring your checkout to the branch's remote head:

1. Run `git pull --ff-only origin <branch>`. When it succeeds, you're done.
2. When it fails, run `git fetch origin <branch>` and `git merge-base --is-ancestor HEAD origin/<branch>`. A nonzero exit means the child rewrote the branch. Any other failure isn't a rewrite, and a reset doesn't fix it.
3. Accept a rewrite only from a child whose task sanctions one, as [Hand the work back](#hand-the-work-back) lists. Then confirm `git status --porcelain` prints nothing and `git rev-parse HEAD` equals the head SHA you launched that child from. You pushed everything before the launch, so an equal `HEAD` holds no commit the remote lacks. Comparing with `origin/<branch>` proves nothing here, because the fetch already moved it to the rewritten head.
4. Run `git reset --hard origin/<branch>`, then confirm `git rev-parse HEAD` equals the child's reported `Head SHA`.

When the pull fails for a reason other than a rewrite, the rewrite came from a child whose task doesn't sanction one, or either check in item 3 fails, don't reset. Report `Status: blocked — checkout cannot be resynchronized with <branch>: <reason>` and stop, leaving the checkout as it is. Report the same blocker when the confirmation in item 4 fails.

## Recover from a failed delegation

A failed child may have pushed partial work. So read the branch's remote head first with `git ls-remote origin refs/heads/<branch>`. When it differs from the head you launched the failed run from, the run published something. Resynchronize your checkout under [Resynchronize your checkout](#resynchronize-your-checkout) before anything else. Treat the failed run's launch head as the head you launched that child from, and the remote head you just read as its reported `Head SHA`, since a failed run hands in none. A rewrite from a child whose task sanctions none still blocks the step there rather than being reset over. Then, unless the playbook's step accepts that published work in place of a relaunch, relaunch the same step as a fresh run from the resynchronized head, with that SHA in its `context`. When the remote head didn't move, relaunch from it unchanged. Relaunch at most three times per step. If the third relaunch fails too, the step is blocked: preserve the PR and backlog, and report each run ID with its status and reason.

The head the step's first run was launched from is the step's first launch head. It stays the base for every check the playbook makes on the step's result, across all relaunches, so work a failed run published is checked and reviewed with the relaunch's work rather than skipped. Each run's own launch head serves only the resynchronization after that run.

A `launch` the tool refuses outright, such as `invalid_request` with no run ID, isn't relaunched, because the same arguments would be refused again. The step is blocked at once, and the report carries the refusal text.

## Run a review service

A playbook that reviews one pull request several times can keep one review running for all of them, because `ai/tasks/feature/review-pull-request/task.md` accepts `service: start`. This section owns every exception to the rules above that a playbook needs to call such a service. That task owns the ones the service needs for its own reviewers. This section is also the one definition of the messages between the playbook and the service: the request line, the stop line, how an answer opens, and the reason that marks an unexplained push. The service's own rules point here for all four, so change them here only. The exceptions here apply to a review service and to no other delegated step, so every other step still launches a fresh child with the one-hour deadline.

**Start it with the first review.** Launch it as any review child, with these differences:

- The `command` ends with `service: start`, after the scope if there is one.
- `timeoutMs: 86400000`, the 24-hour maximum. No timer limits a single request.
- The `context` also carries the first request's ID and head, as `request: review-1 head: <full SHA>`. It says that the no-install setup runs once, that each answer goes back through `progress` as the review task describes, and that only `service: stop` ends the run.

Keep the run ID. Number the requests `review-1`, `review-2`, and so on for the whole build. Every request takes the next number, including a repeated one and one that starts a new service.

**Send each later review as one line** with the `harness` tool's `send` action. Never repeat the `execute` invocation:

```text
review <PR number> [scope: commit <sha> | scope: range <base>..<head> | scope: aggregate] request: <ID> head: <full SHA> [memory: <store ID>] run: <the service's run ID> rules: you are a delegated `service: start` run; if your conversation was compacted, first reread `git show origin/master:ai/tasks/feature/review-pull-request/task.md`, or the $janissary copy if master has none, never the checkout's; otherwise reread no task file or guideline
```

The scope means what it means at launch. Leave it out for a full review. `head:` is the full SHA of the branch's remote head. `memory:` is the shared memory store the service reads again for this request. Send it with every later request that should use memory, because the service keeps no facts from an earlier one. Leave it out when you have no store or your playbook withholds memory, and the service uses none for that request. `run:` is the run ID you kept from the launch. The service can't answer without it, and can lose its own copy when its conversation is compacted. `rules:` is fixed text. Send it word for word with every later request, because you can't tell whether the service was compacted, and one that was may remember no rule but this. A service that wasn't compacted, and its reviewers, keep the rules they first read for the whole run, even when `master` changes them. Publish everything first and read the head as [Publish before the launch](#publish-before-the-launch) says. Send one request at a time, and never send another before the last one is answered.

**Account for the head first.** Check that you can account for the branch's remote head before every request, the first one and a repeat included, and again after every answer, one from a dead service included, before you resynchronize. The head must be the latest of these: the commit you last pushed, the last `Head SHA` a child reported, and a head you took over from a failed child under [Recover from a failed delegation](#recover-from-a-failed-delegation). So after an answer it must be the answer's `Head SHA`, or the request's head when the answer says `Pushed: no`. Any other head is an **unexplained push**, a blocker that ends the build at once. So is a push of your own, such as a backlog decline, that is rejected because the remote branch advanced, at any time from your first review request until you stop the service. Don't pull, rebase, or retry that push. After either kind, don't resynchronize to the new head or launch anything from it. In your report, name the last head you can account for and each commit after it.

**Wait for the answer.** End your turn, as after a launch. The answer arrives as a progress event whose text starts with `Request: <ID>`, followed by the four envelope lines under [Hand the work back](#hand-the-work-back) and the review's report. It counts only when that ID is the one you're waiting for, with one exception. A progress event from the service that starts with `Status: complete` or `Status: blocked` and has no `Request:` line also answers the request you're waiting for, because only one is ever open. Ignore any other progress event, such as a status note. Judge the answer by its ID and its envelope instead of a terminal event. A head SHA it reports must still be on the remote branch, as [Judge the result](#judge-the-result) checks. Then account for the head again, as above, and [resynchronize your checkout](#resynchronize-your-checkout) if the answer says it pushed.

**A blocked answer** leaves the service running. A service that met a push it didn't make answers `Status: blocked — unexplained push: <detail>`. When the status line starts with the words before `<detail>`, that is an unexplained push too, even if the head now looks right. Go by those words alone, and never infer a push from any other reason. Put what the answer says about the push in your report. After any other blocked answer, send the same review once more, with a new ID and the branch's current remote head. If that is blocked too, it's a blocker that ends the build. A blocked answer can hold findings the service couldn't push. Put each one that never reaches the pull request backlog in your final report, in full.

**A dead service** is one whose terminal event arrives before you stopped it, whatever the run's status.

- **It completed with a full review report.** It has answered the request you're waiting for, even without a `Request:` line. This happens when `master` or the installation still holds a review task that doesn't know `service:`. Use that report, judged as any one-time review, and launch again with `service: start` at the next review.
- **It completed with `Status: blocked — <reason>` while a request was waiting.** That is a blocked answer to the request, even without a `Request:` line, and not a failed delegation. Handle it as **A blocked answer** above says. The repeat starts a new service as its first request, because this one is gone.
- **A request is still unanswered,** because the run ended without either answer above. The service may have pushed its findings without reporting them. When the remote head is new, run `git fetch origin <branch>`, and accept that head only if it descends from the last one you can account for and every commit after that one changes `product/backlog/pull-request.md` and nothing else. Any other new head is an unexplained push. Then follow [Recover from a failed delegation](#recover-from-a-failed-delegation), and start a new service with that review as its first request, under the next ID. The limit of three relaunches counts for that review, not for the whole service.
- **Nothing is unanswered.** Start a new service at the next review.

**Stop it when no review is left.** Send `service: stop run: <the service's run ID>` on a line of its own and wait for the run's terminal event. If that event shows the run failed or timed out instead, it needs no recovery, because every answer already arrived. Any blocker that ends the build, such as a blocked repair, stops a running service too. Stop the service first, preserve the pull request and its backlog, then report the blocker.

**If your conversation was compacted,** reread this section, then look up only what you lost. The `harness` tool's `list` and `result` actions are allowed here, because you aren't using them to wait. The service is the run in `list` that hasn't settled and whose `progress` starts the way **Wait for the answer** says an answer can, with or without a `Request:` line. If there is none, cancel every run that hasn't settled and go on as for **A dead service**. When you lost the request number, use `review-<UTC time as YYYYMMDDHHMMSS>` as the ID of the next request and each later one. When you lost the last head you can account for, collect every `Head SHA` in the `progress` texts from `list` and in the answers `result` gives for settled runs. Take the one that descends from all the others. If your checkout's `HEAD` descends from it, and `git reflog` shows each commit after it as a `commit` you made, take `HEAD` instead. When no run reported a SHA, take `HEAD` if that holds for each commit after `origin/master`. If this gives no head, don't guess and don't take the remote head as accounted for. It's a blocker that ends the build.
