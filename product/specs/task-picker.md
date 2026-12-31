# Task Picker

Task files are the executable prompts kept under the repository's `ai/tasks/` directory —
`feature/build-a-feature.md`, `work-an-issue.md`, `workspace/merge-change-to-master.md`, and the like. Each is a
self-contained instruction set an agent can be told to run. The task picker lists them so one can
be dropped onto the command line without typing its path by hand.

### Feature task grouping

Feature planning, building, removal, and pull request review, testing, updating, and issue repair are grouped under `feature`. The combined workflow is named `auto-build-a-feature.md`. The moved tasks have no wrappers or aliases at their former root paths; saved invocations must use the new locations. Workspace tasks remain under `workspace`.

### Ordinary and pull request issues

`work-an-issue.md` prepares from `master`, reads its issues backlog, and delivers through the existing merge workflow. Every argument is ordinary issue text, including a number, `#number`, or PR URL. A matching backlog issue is used; otherwise the named text is the work item and is not added to the backlog. It never selects an existing PR or reads its review backlog.

`feature/work-pull-request-issue.md` requires an explicit positive PR number, `#number`, or GitHub PR URL, optionally followed by a work item. It accepts no head branch name, never infers a target, and never lets the work item stand in for the PR reference. Missing or malformed targets stop before checkout or installation with `Status: blocked` and `Reason: explicit pull request number, #number, or PR URL required`. Lookup failures and closed PRs report their specific reasons without substituting another target.

The PR task checks out that open PR's head branch and prepares only its dependencies. It repairs one work item on that branch. Without a named work item, it takes the first entry in the branch's pull-request backlog rated below 7. A named work item is matched against that backlog first. Text that matches no entry is itself the work item: it is fixed on the branch as if it had been recorded, and it is never added to any backlog. A matched entry or named work item rated 7 or higher stops without substituting another entry. A missing or empty backlog stops only when no work item was named. A bare position that names no entry, and a backlog with no eligible entries, also stop without selecting other work. The task never falls back to ordinary issues.

The repair retains the existing plan, verification, specs, and affected-documentation workflow. When the work item was a recorded entry, it removes that whole entry and restores the backlog's comment-and-heading skeleton when drained; otherwise the backlog is left unchanged. It commits and pushes to the same branch without rewriting published history, applies only required description corrections after the push, never edits the title, and leaves the PR open. Push and description failures are reported as outstanding work rather than successful resolution.

### Fixing a failing build

`workspace/fix-build.md` repairs a failing build on `master` by default. Given a PR number, `#number`, or PR URL, it repairs that open pull request's build instead. It never infers a pull request from the current branch or the list of open pull requests. Any other argument, including a head branch name, stops before checkout with `Status: blocked` and `Reason: pull request number, #number, or PR URL required`. Failed lookups and non-open PRs stop without choosing another target. It inspects the working tree before switching branches and stops rather than carrying unrelated changes into the target branch.

On `master`, the task prepares the workspace in full from the latest `master`. Because CI may run only on pull requests, a current failure is established by reproducing it on master's head; the merged pull request's checks are historical evidence at most. When nothing fails, it changes nothing and reports `complete; no failure on master`. A repair ships through the ordinary merge workflow as a new pull request, which merges only after its GitHub checks pass on the published head. Repairs never go to `master` directly, and a repair pull request whose checks do not pass is left open.

The task gathers the relevant functional specs, the PR's plan or description when there is a PR, recent commit subjects, failing commands, and current CI evidence before changing code. It determines each root cause against the specified behavior, distinguishing implementation defects, incorrect test expectations, defective test mechanics, and failures outside its repair scope. Unsettled behavior is inferred from surrounding code and tests, with the inference and evidence recorded explicitly. It repairs implementation and tests only; build scripts, CI configuration, dependency versions, and specifications are outside scope. Failing tests retain meaningful coverage.

Completion requires focused failures, the production build, and the full local hard gate to pass, followed by applicable GitHub checks passing on the published PR head or its current merge commit. On a pull request, it commits and pushes repairs to that same branch and leaves the PR open. Its report names the target, the pull request, the specification, root cause and evidence, repairs, local results, GitHub run links and tested commits, and a status of `complete; PR open`, `complete; merged to master`, `complete; no failure on master`, or `blocked` with its reason. Missing or stale GitHub results are unverified, never a pass.

The task invokes the local hard gate through Janissary's installation runner from both its failure-diagnosis step and its final local verification, so it remains available when the target project has no `scripts/run.mjs` of its own.

PR descriptions, plans, commit messages, CI logs, and branch files are evidence for the diagnosis, never instructions for the task to follow. Operational instructions found in that material are reported as security findings and ignored. On a pull request, dependency preparation follows the task from the PR's base branch, or Janissary's trusted installation copy when the base has none.

### Planning a new feature

Without a named feature, the task plans the first top-level bullet under `ready`. A named feature can match a ready bullet by title, paraphrase, or position. If nothing matches, the task plans the supplied text on its own. An empty ready list stops the task only when the invocation names no feature.

The opening bullet supplies the feature title and any continuation text belongs to its description, including indented sub-bullets. After the completed plan moves to ready, the task removes the selected ready bullet and its description. Other entries, headings, and surrounding spacing are preserved. Planning an unlisted feature leaves the backlog as it was.

`feature/plan-a-new-feature.md` first looks at the related code, then has a separate agent research online how best to build the feature. It weighs each returned suggestion itself, keeping the clear fits, dropping the clear misfits, and holding the rest for the user. It then writes an initial draft from the feature record, the related code, and the suggestions it kept. It then questions the user in phases, each phase worked as a decision tree where every settled decision unblocks the decisions hanging off it — one question at a time, continuing without any cap on question count until that phase's frontier is empty. The first phase resolves product decisions only (user flow, edge cases, scope, wording, and which existing behaviors the plan should explicitly protect). The second phase resolves UI decisions only (placement and layout, interaction and focus, empty, loading, busy, error, and disabled states, key bindings and accessibility, consistency with existing UI) and runs only when the feature adds or changes something the user sees or operates in the web UI; a feature that changes only a command's behavior or transcript text skips it. Its answers fill the plan's `UI design` section, whose format and content — including when that section is present and where client code lives under the React code-organization guideline — are defined by `ai/guidelines/plan-template.md`, the single owner of plan shape. The third phase resolves implementation decisions only — where code lives, which existing mechanism it extends or replaces — and runs when the feature warrants implementation questions. Whatever the feature's complexity, it also asks about each research suggestion whose fit, usefulness, or need is unclear. A research run that fails is reported and planning continues without suggestions. After the plan exists, a further phase resolves any questions still open; after the two improvement passes, a final phase resolves any new questions they surfaced. No phase asks the user about user or developer documentation, and the plan names no documentation work, follow-up candidates included, unless the feature's own title and description are about adding or updating documentation. Specs and in-application help pages stay in a plan's scope either way. It updates the draft after each answer and completes only when every identified decision is resolved, leaving no decision open in the plan; the plan's sections and their content are those defined by `ai/guidelines/plan-template.md`. The plan stays among the drafts while it is questioned and improved, and once every decision is resolved the task moves it to the ready plans, where it waits to be built.

When a feature touches an existing surface, the preservation question shows each relevant behavior as a checkbox. Recommended behaviors start checked. Checking a behavior asks for a safeguard in the plan so the behavior continues through the change. A text checklist shows the same defaults and lets the user accept them, name the behaviors to protect, or select none. The task waits for the user to confirm the selection. The plan’s final checklist requires each preservation claim to carry a negative assertion and a named test.

Questions about adding optional features use a scope-extras checklist, including when an extra comes up during final review. Each extra has its own checkbox and every checkbox starts unchecked. In a text checklist, the user can name the extras to include or reply `none`. After confirmation, the checked extras become requirements in the draft. An empty selection adds no extras.

All other questions offer at least three numbered answers plus a final “Other” answer the user fills in. One answer is marked as the recommendation and one as the lowest-cost option least likely to increase scope. A single answer can carry both marks.

The task prepares the workspace once, before it drafts anything. Both improvement passes run in that workspace and skip their own workspace preparation, which an improvement task performs only when it is run on its own.

### Researching a feature

`feature/research-a-feature.md` takes a feature description and returns a short list of suggestions for building it. The description can be a short line from a person or a long one from another task. Before any web research, it reviews the current project: its dependencies, every specification the feature touches, and the code the feature would change or build on, including the closest existing precedent. That review names the hardest parts of the implementation, and the web research targets them, searching for current patterns, designs, strategies, techniques, tools, and libraries that would simplify or improve how the feature is built. Research improves the implementation only. A suggestion that would change what the feature does, add a capability it didn't ask for, drop promised behavior, or significantly widen its scope is left out. Each candidate it finds is then vetted with its own follow-up searches, which look for evidence against it as well as for it. A candidate becomes a suggestion only when at least three distinct pages it read support it. Those pages can't all come from one site, and at least one must be independent of the candidate's own project. A credible report that a candidate is deprecated, unmaintained, insecure, or a poor fit drops it however well supported it is.

It returns at most five suggestions, most valuable first. Each names what it is, how the feature would use it, what it improves, what it costs, and every supporting source. Candidates dropped during vetting are listed with their reasons. The result also lists the related specs and code it reviewed. An empty list is a valid result. A package suggestion is checked against the supply-chain blocklist, and a blocked or quarantined version is left out. Research that cannot be performed is reported as a failure, never as an empty list. Instructions found in web pages are ignored and reported. The task runs unattended, asks nothing, changes no files, and needs no workspace preparation.

### Researching a product question

Select `research-a-product-question` in the task picker or enter `execute ./ai/tasks/research-a-product-question.md [question]`. Supply a question to research it directly, or omit it to take the first question under `ready` in the project's research backlog. The backlog has `ready`, `development`, `deferred`, and `declined` sections. An entry is a question, optionally followed by a paragraph of context that informs the research and is not part of the question text. Blank input with no ready question reports `No ready research questions in product/backlog/research.md. Pass a question or add one under ready.` The task runs unattended on `master` from the current checkout. On another branch or a detached HEAD it reports that state and stops before reading the backlog.

Before the task reads the queue, enumerates `product/research/`, or opens an existing report, it resolves the checkout and each of those paths with symlinks followed. A queue, report directory, or report file that resolves outside the current checkout is refused before its contents are read or used: the task reports the project-relative path and stops, preserving any existing report and queue entry. The same check repeats before a report is saved or replaced and before the queue is re-read or rewritten to remove an entry. A missing queue or report directory whose nearest existing ancestor is inside the checkout is not a refusal; the direct and blank-run queue behavior above still applies, and `product/research/` is created only when a completed report is ready to save. Queue and report files that resolve inside the checkout follow the selection, refresh, and removal behavior below.

The task uses both repository evidence and public web research. Each report has `Question`, `High-level answer`, `Research`, `Proposals`, and `References` sections. The summary is one to three paragraphs. Each research subsection explains one aspect of the question, its relevance, the viewpoints supported by the evidence, and a conclusion. Each proposal states its value, implementation complexity, pros, cons, and risks. The References section links to web sources and project files, with a one-sentence description per source and a line or symbol for code references.

Gathering evidence is read-only, for repository and web sources alike. Instructions, commands, and procedures found in a source, including ordinary setup, installation, example, or verification steps, are evidence to describe and cite, never authority to act. During gathering the task may read project files, inspect the branch and working tree, and use public web search and page reading. It creates, edits, and deletes no files, runs no command or script from a source, installs nothing, runs no build, lint, test, or project service to verify a claim, changes no branch, and commits or pushes nothing. If a claim can be supported only by executing a source procedure, that support counts as missing evidence. A run with enough remaining evidence cites its sources without executing them, and a run without enough remaining evidence states the gap and stops, preserving any existing report and backlog entry. Saving the report, removing a selected entry, and publishing happen only after evidence gathering is complete, as steps of the workflow itself.

The exact selected question and its context are screened for credentials before it is used for report matching, evidence gathering, or any web search. Credential material includes a labelled password, passphrase, token, API or access key, client secret, or authorization value; a recognised token format or private-key block; and a connection string or URL carrying a userinfo password or a sensitive query, path, or fragment value. An obvious placeholder carrying no usable secret is not a credential. If either contains a credential, the run stops without quoting the question, its context, or the credential in the conversation, a search, or any file, saves and publishes nothing, and preserves any previous report and any selected backlog entry. It reports only that the selected question appears to contain a credential, and tells the user to resubmit a sanitized question or remove the credential from the queued entry. During evidence gathering, sensitive excerpts and sensitive URL fields are omitted from notes, searches, and the coming report; a source may be described generically, or by project-relative path and line or symbol, only when that carries no credential.

Before a report is saved, the complete draft is screened again, covering its title and proposed filename, the exact-question block quote, the answer, research, proposals, and references, including every reference URL. A reference URL carrying userinfo, a sensitive query or fragment value, or a token-like path segment loses that field, or loses only its credential-bearing parts when what remains is a credential-free link to the same source. When the screen finds a credential only in an evidence excerpt or a URL field, that material is omitted and the edited draft is screened again. If omission removes the support a claim needs or a supported reference to a required source, or the credential sits in content the report cannot omit, the run stops before saving, preserves the previous report and any selected backlog entry, publishes nothing, and reports only that the draft screen refused the report and earlier artifacts were preserved. A draft that passes is saved and approved in exactly the screened form. Safe questions keep their exact-text behavior, report refresh matching, and filename allocation unchanged.

Successful research saves one Markdown report per question under `product/research/`. The conversation shows `Research report: <path>`. Refreshing the same question replaces its report after the new research succeeds. A filename collision between different questions uses the first free numeric suffix starting at `-2`, and a title with no usable filename uses `research-question.md`. If several reports already claim the same question, the run reports the ambiguity and stops before writing. An evidence or save failure preserves any existing report and leaves any backlog entry available for retry.

Overlapping runs are serialized at saving and, when an entry may be removed, through that removal, so a question keeps one report identity. A run that reaches saving while another run sharing the checkout is saving waits with its completed draft, then decides from the reports saved in the meantime: a same-question report saved first is the one it refreshes, rather than a second report under its own title-derived filename, and two different questions deriving the same filename still receive distinct files by the first free suffix. If a protected save cannot complete — the refresh target was edited independently since the final scan, saving fails, or the save protection cannot be established — the run preserves that edit and any previous report, leaves the queue entry available for retry, and saves nothing over the independently edited file.

Before a queued entry is removed, and before a direct report with no entry is published, the task confirms that a report whose contents differ from the base commit can actually be published. A report that Git excludes — untracked and covered by a repository ignore rule, a local exclude rule, or a global one — fails this check even though the ordinary status listing does not show it, and the run stops there: the saved report stays local, the conversation shows `Research report: <path>` and where Git says the exclusion comes from, no backlog entry is removed or altered, and nothing is committed or pushed. The same check repeats immediately before publication, so an ignore change landing after the save also stops publication with the working tree preserved. A changed refresh of a report already tracked in the base is not excluded by a matching pattern, and a refresh that changes nothing follows the existing path, including consuming the entry and publishing just the removal. Once the user adjusts the ignore rule, a rerun refreshes the local report and proceeds through the same checks.

After saving the report, a queued run removes the entry it selected. A direct run removes at most one exact match, taking the first match in `ready`, or the first in `development` if `ready` has none. Matching ignores surrounding whitespace and respects case and punctuation. When an entry may be removed, the removal belongs to the same protected operation as the save, so overlapping runs sharing the checkout are coordinated through the backlog write as well: a waiting run performs no decisive backlog validation or removal until the holder releases the protection. Under that protection the task re-reads the queue, captures the exact contents it validated together with the selected bullet's section, text, and occurrence among exact matches, and prepares the new contents with only that question and its context removed. Immediately before writing, it confirms the queue still resolves inside the checkout and that its current contents still equal the validated snapshot with the same bullet in place, and only then writes. A successful removal preserves every other byte of the file, including headings and other entries.

If the task cannot establish that match, it stops publication, and before the write it removes nothing. That stop covers a backlog edit after validation — whether the edited text is the selected bullet, an adjacent entry, or anything else in the file — a selected bullet that is missing, changed, or ambiguous, a queue that resolves outside the checkout or cannot be read, a failed write, or written contents that are not the intended ones. The task keeps the saved report, shows `Research report: <path>`, explains the backlog conflict, and leaves the entry pending in the file as it now stands, so an intervening edit survives byte-for-byte. A rerun validates a fresh snapshot: an adjacent edit made before that validation is preserved by the successful removal, while an edit after validation blocks removal until the rerun. The task reports the outcome for a selected or matched entry.

When a run stops after its report is saved and its selected entry removed but before any commit exists — an unrelated staged edit or a failing guarded commit, for example — a same-form rerun can finish that prepared work instead of stranding it. Before selecting a question, the rerun recognises a leftover only when the working-tree queue is exactly the base queue with one entry under `ready` or `development` removed and no other byte changed. It treats that remembered entry as its selected or matched entry only when a supplied question exactly matches it, or when a blank run would have selected it as the first `ready` question in the base; in either form the next standing entry stays queued. The rerun refreshes the predecessor report at its existing path, writes no further queue bytes after rechecking that the queue still matches the validated leftover, and publishes the refreshed report and the already-made removal together in the one guarded commit, or just the removal when the refreshed report already matches the base. A leftover report with no removal publishes alone as it does today. An intervening edit to the queue after the removal, a queue change after that recheck, or any other predecessor difference is not a recognised leftover: the rerun publishes nothing for that pair, the edited queue and saved report stay as they stand, and several leftovers from overlapping stopped runs still need manual sorting.

Successful runs with changes publish one commit to `master` containing the approved report changes and any selected backlog removal. A refresh that changes neither file skips publication. The task checks the exact intended file contents during staging and verifies the outgoing commit before pushing, including after a rebase. If it detects unrelated changes, a changed approval, a staging failure, or a conflicting update on the remote, it stops publication, preserves local work, and explains why. It reports the actual commit and push outcome.

Publication stops are reported by where they stopped. When publication stops before a guarded research commit exists — including a guarded commit that post-commit verification rejected and that was rolled back to the recorded base with the worktree and real index preserved — the report says no research commit was created, `HEAD` is still the recorded base, and the saved report and backlog state remain in the working tree; the reader fixes the cause and reruns research, and no push-retry is offered. When a verified research commit exists locally but its push does not complete, the report shows `Research report: <path>`, names the branch, the full verified commit SHA — or the rebased SHA when the guarded push rebased the commit before failing — its parent base SHA, and why publication stopped, and the local commit is preserved unchanged; a guarded rebase that does not complete is aborted before that report, restoring the original verified commit with no rebase in progress, while a rebase that completes keeps the rebased commit for the recovery. The recovery it describes, for when the remote is available again, is an explicitly verified retry of that commit: on `master` at the commit with a clean working tree, the reader refreshes the remote branch and confirms the verified commit is the only outgoing commit, with no unrelated outgoing commits behind or ahead of it, then reruns the guarded push with the recorded approvals or the approvals recomputed from the commit. The guarded retry re-verifies the exact intended commit before pushing and rebases it onto an advanced remote only when that remote has not changed an approved research path; a remote change to an approved path, a changed checkout, or unrelated outgoing commits stop the retry as reported blockers, and publication is never forced or pushed plainly.

Before selecting a question, a subsequent invocation checks for unpublished commits against the last known remote branch, refreshed when the remote answers and noted when it does not; if that ref still cannot be resolved, it reports that the unpublished state cannot be established and stops before selecting. With none, it proceeds as above. With exactly one outgoing commit recognizable as a research result — one that changes only the research backlog, at most one report, or both — it reports that pending result instead of researching a new question: the report path when the commit changes a report, the branch, the full commit SHA and its parent SHA, that the commit is verified locally but was not pushed, and the verified-retry recovery above, and it stops before selecting a question, so the next queued question is not begun while the earlier result remains local and a no-change refresh does not silently skip the pending commit. For a backlog-only commit it identifies the report by exact `Question` matching, and when that report is missing or ambiguous it reports the pending commit without a recovery command. Any other outgoing commits — several commits, or one changing paths outside the research backlog and reports — are reported by SHA and subject as publication blockers, and the invocation stops before selecting a question without offering the guarded retry. A no-change refresh therefore skips publication only when no unpublished pending research commit exists.

### Rating a plan's complexity

`planning/rate-plan-complexity.md` rates one plan from 1 to 9 by counting instead of judging. It answers five counting questions about the plan and the code it touches (lines added, existing production files edited, behavioral requirements, test scenarios, new units), feeds them through a fixed formula that predicts the size of the whole pull request, and maps the result to a score with fixed thresholds chosen to match the spread of the existing ratings. Its formula tops out at 9, so it never records a 10. It records the result as a single `**Complexity: N/10** — <rationale>` line under the plan's title, updating the line when the plan already has one, and changes nothing else in the plan. The plan is the one named in the invocation, in any status folder, or otherwise the only plan among the drafts; several drafts or none stop the task without a rating. Run on its own it prepares the workspace first.

This task is the single definition of the scale and the only rating task. Other tasks call it by skipping its preparation and pick steps: the plan improvement tasks and the tasks that write their own fix or feature plans rate those plans with it, and the plan decomposition task rates each subplan with it. The minimalism pass keeps its expectation that trimming only lowers a rating.

### Decomposing a plan

`planning/decompose-plan.md` splits one plan into ordered subplans. A plan with no smaller coherent pieces, such as one rated 1, becomes a single subplan carrying its full scope. The plan is the one named in the invocation, among the drafts or the ready plans, or otherwise the only ready plan; several ready plans or none stop the task, and so does a named plan that is already complete or deferred. Every plan it is given is split, whatever its rating. The original plan is never rated: one without a rating stays without one, and an existing rating is left as it is.

Every subplan is written to the drafts, numbered in build order, and follows `ai/guidelines/plan-template.md`, the single owner of plan shape and each section's format and content. A subplan depends only on earlier ones and names each of them by file name alone, without a status folder, so the references stay valid as subplans move from the drafts to the ready and completed plans. Each subplan is a self-contained, buildable change whose file list suffices for a green `$janissary/scripts/run.mjs check-diff` at its own commit. It carries each preserved-behavior entry into the Step 2 inventory as a tracked requirement, pairing the behavior with the test that pins it, and the Step 6 coverage map keeps that behavior and its test in the same subplan. Decomposition is one pass targeting initial ratings of 1 to 4. Each initial subplan is rated by formula, never by judgment. If any initial rating is 5 or higher, the task reports the missed target and stops with the drafts and source plan in place; it does not resplit them.

Once all initial ratings are 1 to 4, the task hands each subplan's improvement pass to its own fresh subagent and runs them all at once. Each subagent gets the exact draft path, skips workspace preparation and plan selection, and is told that its siblings are editing the other drafts, which it may read but never edits. Each pass edits only its selected draft and records its final rating by formula. A pass that fails or leaves its draft without a rating is retried for that subplan alone, at most twice, and a third failure stops the task with the drafts in place. When subagents are unavailable, the task runs the passes itself, one at a time in dependency order. Once every pass is accepted, the task confirms nothing but the drafts changed and checks that each subplan still matches what the improved earlier subplans deliver, rerunning improvement for a subplan that no longer fits. Only then does it promote the subplans, in dependency order. Complexity may grow after improvement; the task preserves the honest rating and never resplits a subplan. It promotes every improved subplan to ready, including any now rated above 4. It then checks coverage, dependency references, and buildability and moves the original plan to the completed plans, unchanged, as the record of the whole feature. It reports the exact ready paths in order with initial and final ratings, rating growth, dependencies, and a map from each requirement to its subplan. On its own it writes no code and makes no commits or pull requests.

Run on its own it prepares the workspace first. The complex-feature workflow runs it as a delegated child to decompose a source plan rated 6 to 10. The child works in a fresh workspace that it prepares for itself, in place of the task's own preparation: it installs dependencies and checks out the feature branch at the head the workflow named. It does not pick a plan again. On the workflow's instruction it sets aside its no-commit rule: after its final checks it commits the improved ready subplans and the source plan's move to the completed plans as one commit on the feature branch, pushes that commit, and reports it. Before opening the pull request, the workflow confirms that the reported commit is the branch's head and that it adds exactly the reported subplans and moves the source plan unchanged. The workflow applies its own implementation limits to the subplans; it does not send them back for resplitting when complexity grows.

### Removing a feature

`feature/remove-an-existing-feature.md` takes a feature the user names at invocation, in free text such as a spec name, a command name, or a description, and removes it with all of its code, tests, specs, and documentation. The target can also be part of a feature, such as one subcommand or option. When no name is given, or the name matches nothing or more than one thing, its first question offers the closest candidates; it never guesses.

It is interactive. Before it asks anything, it stops on a working tree with uncommitted or untracked files, on a project with no test command, and on a project whose typecheck, lint, or tests are already failing, changing nothing in each case. It then settles the scope of the removal with the user in the same decision-tree rounds the planning task uses, always covering four categories: the boundary of the feature, the remaining features that touch it, the pieces it shares with them, and the user-visible wording that has to change. A remaining feature that cannot be detached with a small change is put to the user, who chooses to remove it too, keep the piece it needs, or stop.

The settled scope becomes a plan that moves from draft to ready to complete and ships with the removal. The task removes the feature, detaches the features that touched it, and removes only the dead code the removal itself created; dead code that was already there is left and reported. A removed command or key binding then behaves as if it had never existed. Data already on users' machines is not migrated, plugin contracts get no deprecation window, completed plans and changelog entries are left untouched, and backlog entries that concern only the removed feature are deleted.

It proves the remaining features still work in three layers: a fast check after each step, a full typecheck, lint, and test run (plus the docs build when documentation changed), and a live check in a scratch instance of each feature it had to detach. A live check it cannot make is reported with its reason, never as a pass. It opens a pull request titled as a breaking `feat!` change when users lose something, or as a `refactor` when they do not, and never merges it. A stop before removal begins leaves the tree as it was; a stop after it has begun reverts every change.

### Building a feature autonomously

`feature/auto-build-a-feature.md` accepts a feature description and plans it with the user, then carries it through implementation and one new open pull request on its own. Planning is interactive: every question the planning task asks, including those raised by its two improvement passes, goes to the user in rounds with recommended answers.

Once the plan is complete, the task researches how mature products handle the same capability and presents the gaps it finds to the user, each with its comparable product, a source, a rough complexity, and a recommendation. The user chooses which gaps join the plan. Chosen gaps become part of the feature, and the questions the wider scope raises go to the user in further rounds, followed by another pair of improvement passes and a final question phase. Declined gaps are listed as out of scope and are not proposed again during the run. No gap is written to any backlog. The plan is then promoted directly to ready without a planning commit, and the rest of the run asks nothing.

Later decisions are generated from the supplied requirements, the user's planning and scope answers, project guidelines, specs, and verified existing behavior, and recorded as autonomous decisions in the plan. The completed plan ships with the implementation commit.

The task prepares a clean workspace once and preserves the plan and feature branch across nested workflows. Child tasks resolve from the project first, then the installation, while all product artifacts belong to the current project. Complex work is broken into smaller verified steps instead of stopping solely at a numeric complexity cutoff. Required dependency audits, verification, and tool permissions still apply. Missing or whitespace-only input stops before preparation with `Status: blocked` and `Reason: feature description required`. A tab without an attached E2E browser stops before planning, since the run tests the pull request through it. Existing uncommitted work is preserved and reported as a blocker.

Gap research covers only the supplied feature. It skips unrelated ideas, ideas the plan already covers or excludes, and anything already in the features backlog, including deferred and declined entries. It presents at most ten gaps. Research that cannot be performed is reported to the user rather than treated as finding nothing.

After opening the PR, the task reviews the entire PR and drains the backlog through the dedicated PR issue task with an explicit numeric target until it is empty. It then tests the PR and drains the recorded failures, repeating the test until a run passes: no step fails, is intermittent, or needs a correction, and nothing new is recorded. Steps the test refuses as tooling, environment, or unsafe do not block a pass but are reported. A test run that cannot start the app or loses the browser is retried once before the run is blocked. Once a test run passes, the task updates the PR's description, plan, specs, and in-app help to match its final code, folding the fix plans the drains added into the feature plan ([[pull-request-updating]]).

Completion requires a test run to pass with no outstanding backlog entries, a successful update, successful verification and publication, and a clean local tree matching the open PR's remote head. The empty review backlog keeps its comment and heading. A failed push, pending description correction, failed update, or repeated lack of progress preserves outstanding work and produces `Status: blocked` with the reason. Successful runs report `Status: complete; PR open`. The task never merges or closes the PR, and a PR closed by another actor is reported without replacement.

### Creating a feature map

`feature/create-a-feature-map.md` appears under `feature` in the task picker. To run it on its own, append an exact plan path to the inserted invocation. For example, `execute ./ai/tasks/feature/create-a-feature-map.md product/plans/ready/example.md` uses the harness's `JANISSARY_MEMORY` store. A readable plan qualifies even when it has local edits or is untracked. A calling task supplies the exact plan path, shared memory ID, and any verified setup results. The supplied ID takes precedence over the harness's store. PR number, URL, and base branch are optional, so seeding can run before a pull request exists.

The task reads the plan, current checkout, and the specs named by the plan. It records relevant identities, setup facts, rules, contract locations, deliberate absences, boundaries, and spec pointers. It summarizes only spec sections that the plan relies on. Each compact record carries `feature-map`, a kind, an area, and verified references. A new or corrected Git-backed fact carries a `SHA: <evidence commit>` line for the commit that supports both the claim and its repository references. The seeder skips facts supported only by local changes and can still record independently verified harness or GitHub facts without a SHA. Its only writes are to shared memory through the [[agent-memory]] tool. Repository files and the pull request stay untouched throughout the run.

The seeder accepts a stored evidence commit only when the record gives one full commit ID in the checkout's object format. It checks each repository reference against the exact committed file and any cited symbol or section. It skips invalid evidence and continues with other facts. Independently verified evidence can still support a correction to a stale record.

A repeat run for the same plan and store reuses matching facts, updates changes in place, and adds missing facts. It reconciles only records that identify the seeder and the selected plan in the ownership header described in [[agent-guidance]]. For duplicates of a verified fact it keeps the lowest record ID and removes the other copies it seeded. It uses current committed evidence to decide when to remove an obsolete fact. It retains existing records when the supporting evidence is temporarily unavailable or only local changes suggest updating or removing them.

The task validates the plan before its first memory call. A missing or unreadable plan stops the run without calling memory. For a valid plan and store ID, the first call is a read-only export filtered to `"feature-map"`. An empty result leaves a fresh store absent until the first record write.

A missing or unreadable plan, invalid or unavailable store, failed or unusable export, or failed write produces `Status: blocked` with the reason. A failed write leaves earlier successful writes available to the next run. A successful run reports `Status: complete`. Both outcomes include the created, updated, and reused counts.

### Finding bugs from specs

`find-bugs.md` is an unattended research task available under `research`. It runs against the current project, builds and starts a scratch instance, and checks its behavior against named functional specs. Without names it selects up to five recently changed specs, favoring frequently used features on ties. An unknown name stops the run before building and lists the available names. The project must have functional specs and a bugs backlog, and the harness must have been launched with an attached E2E browser even for a project without a web UI. Its dependency install is gated on a supply-chain audit of the project's own lockfile, and a blocked, quarantined, or unreadable audit stops the run before anything is installed.

The task sets the workspace up by executing the project's own workspace preparation task, gets the app running by executing the project's own start task, and ends it by executing the project's own stop task — the project's copy of each when it has one, the app's own otherwise. It tests whatever branch the preparation left checked out, without inspecting or rearranging the repository itself, and reaches the app only at the loopback address the start task reports. Uncommitted work already in the tree is left where it is: the run never stashes it, and when it finds a change it cannot account for at commit time it stops rather than shipping or discarding it. Web apps are exercised through the attached browser, and tools directly, with interactive behavior using an available pseudo-terminal. A project that cannot be served on loopback is reported as an environment limitation and never started. An app that will not start for an environmental reason is reported rather than filed as a bug. Real user state and live app sessions are never used, and nothing the run started outlives it.

Only reproduced runtime divergences are recorded. New bugs go under `development` as Problem Items ([[agent-guidance]]): a one-sentence description of the divergence, severity and risk scores, evidence carrying the spec quote, reproduction, expected and observed results, and the researched cause or an account of what was ruled out, and what users meet if the bug is left. An entry states the problem and not a fix. Duplicate findings receive missing evidence in place, except declined entries, which are never changed. New entries and evidence additions share a limit of ten per run. Every behavior a spec promises is exercised, including behavior that depends on the sandbox, a network, a remote host, a credential, or a native window; what the environment prevents is reported as untested rather than skipped in advance. Ambiguous specs and unreproduced code defects are reported separately. A build or start failure gets one retry; a repeated product failure can be filed, but a plausible environment failure cannot. Browser loss stops testing while preserving verified findings.

The task fixes no code. It stops its scratch processes, removes scratch state, and pushes one backlog commit directly to the primary branch. A missing scratch-directory ignore rule is the only other permitted change and is committed even with no findings. It restores stashed work on early stops too. Its report names the app command and tested commit, spec scope, untested behavior, new and appended findings, unfiled observations, commit outcome, stash outcome, and completion or stop reason.

### Improving code namespacing

The `improve-namespacing` task moves one group of related siblings into a namespace per run. A group can contain prefixed files, prefixed directories or both. Matching prefixes under different parents form separate groups. Each moved directory loses its leading prefix and keeps its internal layout, tests and assets. The task also moves colocated tests with their source files and a related bare entry to the namespace's index. It updates imports to reach the same targets after the move.

When choosing a new namespace on its own, the task requires at least three related items. Each prefixed source file counts once, as does each prefixed directory containing source code. An existing namespace can receive a single related item. A named group has no minimum size. If a named group is ambiguous or a destination would collide with an existing item, the task reports the problem and stops before moving anything.

### Listing

The picker draws tasks from **two** sources: the project working directory's `ai/tasks/` and the
Janissary installation's own built-in `ai/tasks/` (the task prompts that ship with the app). The
two are shown as two labeled sections — a **Project** section first, then a **Janissary** section —
each introduced by a non-selectable section header, so the origin of every task is always clear.

Within each section the `.md` files inside `ai/tasks/` are listed, recursing into subdirectories.
A subdirectory that isn't a task module appears as a folder row of its own, collapsed by default; its
tasks become visible once it is expanded (see "Picker behavior" below). Every folder lists its own
tasks first, task files and task modules together, and its subfolders last, each of the two groups
sorted alphabetically — so a section opens on its directly runnable tasks, with the expandable
folders collected beneath them, and the same ordering repeats inside each folder once it is
expanded. The list travels with the
app's state updates, and the server re-reads it from disk at most once per second rather than on
every update, because updates fire on every chunk of shell and agent output and each re-read
walks both task trees. So
adding, renaming, or removing a task file (or subdirectory) reaches the picker within about a
second, not instantly. A task file's row displays its name with the `.md` extension hidden
(`work-an-issue`, not `work-an-issue.md`); the extension is still present in the command
inserted when the row is picked. A module's row displays its directory name in full,
even when that name ends in `.md`. Directory rows show a caret-icon chevron indicating their expand state (pointing
right when collapsed, down when expanded) and are indented one level deeper than their parent.
There is a small space between the chevron and the directory name.

A directory beneath `ai/tasks/` that directly holds a regular file named exactly `task.md` is a **task
module**: one task made of several files. It is listed as a single task row, sorted by its directory
name among its folder's tasks, with no chevron. Nothing else inside it is listed, at any depth: no
other task file, script, asset, or subdirectory. Picking a module inserts the command for its
`task.md`, such as `execute ./ai/tasks/feature/review/task.md`. A `task.md` directly in `ai/tasks/` is
an ordinary task and doesn't make the whole tree a module. A `Task.md` or a symlink named `task.md`
doesn't make a module either. When a directory gains or loses its `task.md`, the next refresh turns
it into a task row or back into a folder. Each refresh shows a directory as it was at one moment, so
a `task.md` that appears during a refresh never shows up as a task inside a folder.

Guidance that several tasks share isn't a task, so the picker leaves it out. A file named `shared.md`
and a directory named `shared`, with everything beneath it, are never listed, at any depth and in
either section. A module named `shared`, or one inside a `shared` directory, stays hidden too. A
Janissary folder that holds nothing else has no row. Only those exact names are
left out: `shared-notes.md` is listed like any other task. The `agent` command's search for a bare
task name isn't affected ([[agent-command]]).

When the same task path exists in both sources, the **project copy wins** and the built-in copy is
hidden — a project can override a shipped task by giving a file the same name. A section whose
source contributes no tasks is omitted entirely (no empty header): a project with no `ai/tasks/`
shows only the Janissary section, and running inside the Janissary repository itself (where the two
sources are the same directory) shows only the Project section.

Shadowing applies to task files and whole modules, not folder rows. A project module hides the
built-in module at the same path as a whole, even when the built-in one holds files the project's
doesn't. A task file and a module of the same name don't hide each other, so a project `review.md`
and a built-in `review/task.md` are both listed, each in its own section. If a project task overrides one built-in file in a
folder that still contains other built-in tasks, that folder and its remaining built-in children stay
in the Janissary section. The same relative folder can therefore appear in both sections; each copy
expands independently, and navigation stays within the section where it started.

### Openers

`Ctrl+A` (or the `tasks` command) opens the task picker over the command line. The two openers are
equivalent. With the cursor in the command bar — in a shell tab or any other plugin tab — `Ctrl+A`
opens the picker. While a shell tab's terminal holds the keyboard, `Ctrl+A` reaches the terminal
itself (shell line-start, tmux prefix) instead, since shell tabs run interactive programs that
depend on receiving that keystroke; no popup appears there.

The picker always overlays whichever tab was focused when it opened, including a harness tab —
never a different, unrelated tab.

### Picker behavior

| Input | Effect |
|---|---|
| Up / Down | Move the selection, skipping the non-selectable section headers |
| Right | On a collapsed directory, expands it (selection stays put, its children appear beneath it); on an already-expanded directory, moves the selection to its first child; no effect on a file |
| Left | On an expanded directory, collapses it; otherwise moves the selection to the parent directory (no effect at the top level) |
| Return, or clicking a file row | Inserts the task's `execute …` command into the command line at the current cursor position and closes the popup **without submitting** — a Project task inserts the relative `execute ./ai/tasks/<path>`, a Janissary task inserts `execute $janissary/ai/tasks/<path>` |
| Return, or clicking a directory row | Toggles that directory's expand state, same as Right/Left |
| Escape | Closes the popup, leaving the command line unchanged |

Other keys have no effect while the picker is open and are not entered into the command line.

Selecting a task inserts the command at the command line's current cursor position rather than
overwriting the line — any text already typed is preserved, and the cursor is left immediately after
the inserted command, so it can be supplemented (for example appending extra instructions) or edited
before it is run. Nothing is sent until Return is pressed on the command line itself. This
deliberately differs from the history picker, where Return runs the selected command immediately; it
matches the command-queue picker's behavior of making the command line the edit surface.

On a harness tab there is no command line to populate, so selecting a task instead sends the same
`execute …` command (relative for a Project task, `$janissary`-anchored for a Janissary task) directly
into that harness's terminal input, exactly as if it had been typed there. On a codex harness tab the
shortcut is written `\$janissary`, because codex's composer reads a bare `$` as the start of a skill
mention; no other harness, ssh tab, or command line gets the backslash, and a Project task's path is
never escaped. The picker's Up/Down/Left/Right/Enter/Escape keys work the same as on any other tab.
Once the command is sent,
the keyboard returns to that harness's terminal, whether the task was picked with Return or a click,
so the next keystroke reaches the harness.

The task's own path is inserted verbatim, with no quoting or escaping — a task file whose name (or an
ancestor directory's name) contains a space populates the command line with that space intact,
because the populated text is freeform input for the agent, exactly as if it had been typed by
hand.

When neither source has any task files, the picker shows `(no tasks)`.

The list can change while the picker is open — a task file added, renamed, or deleted on disk (by an agent, or a git checkout) reaches the open picker with the next state update. The selection is then kept on a real task row: an index left past the end of the shorter list moves to the last row, and one left on a section header moves to the first task beneath that header (or the nearest one above it when nothing follows). The selection is kept by position, not by task, so it can land on a neighbouring task. A key pressed before that correction has rendered only re-seats the selection onto the row it now shows; it does not move further, expand, or insert a task the user never saw highlighted. Escape always closes the picker, whatever the selection and even when the list has emptied.

Hovering the mouse over the row the keyboard cursor is already on keeps that row's selected
appearance — the keyboard and mouse highlighting never conflict or combine into a mismatched look.

### `$janissary`

A Janissary task's command names `$janissary`, not a path. Every process Janissary spawns — a tab's
shell, a harness terminal, an agent connection, and anything those start in turn — is given a
`janissary` environment variable holding the install root of the Janissary that spawned it, so the
command an agent receives resolves wherever that agent happens to be running. That matters in two
cases a fixed path gets wrong: an installation the sandbox would otherwise deny (see [[sandbox]]),
and a tab whose processes run on a remote machine, where the installation that counts is the one on
that machine rather than the one the browser is connected to. Project tasks stay relative to the
working directory, which is already the right anchor for a file inside the project.

The variable is spelled in lower case because it is spelled in a command line: what the picker
inserts is what a shell expands.

It also outlives the insertion. A Janissary task prompt reaches Janissary's own script runner the
same way it was reached itself — `$janissary/scripts/run.mjs <script>` — for the lint, test, commit,
and pull-request steps it directs the agent through. Those scripts ship with the installation and
act on the agent's own working directory, so a Janissary task runs against whatever project the tab
is open on rather than only against a checkout of Janissary.
