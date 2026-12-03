# Resolve Technical Debt (first resolvable backlog item, if simple enough)

Your job: walk `./product/backlog/technical-debt.md` from the top, rating each item's complexity in order, and **resolve the first one that does not exceed a complexity threshold of 7**: develop a plan, implement the fix, update functional specs, update applicable files under `help/` and public documentation where the fix changes behavior they already document, record the plan in `./product/plans/complete/`, remove the item from the technical-debt file, and ship the change — merging it to master, or leaving it in an open pull request when the hygiene playbook that resolved it says so (Step 8).

A few items are not resolved by a plan you write at all — they **name** one of the hygiene task playbooks in `ai/tasks/hygiene/` and the target to run it against. For those, and only for those, you **trigger the named hygiene task against the backlog item** instead of planning the fix yourself; see Step 2A. An item that merely sounds like hygiene work but names no playbook is planned and fixed here, like any other. Any item you rate **above** the threshold while walking the list — including the eventual pick's rejected predecessors — gets moved into the file's `## deferred` section with a note of its rated complexity, instead of being resolved; you never implement an over-threshold item, you only defer it and move on to the next one. All deferrals and the eventual fix (if any) ship together in one change. You change source code, tests, spec files, applicable files under `help/`, `documentation/user-documentation/`, the technical-debt file, and the plan file's location — nothing else.

**Project `./product/` directory.** Every `./product/...` path in this task refers to the product directory in the current working directory — the project being worked on — never to the Janissary codebase's own `product/` directory, even when this task file was launched from an absolute path inside the Janissary installation.

**No AI attribution — anywhere.** Never credit an AI agent as an author or contributor in anything this task produces. That means: no `Co-Authored-By:` trailers naming Claude or any other AI, no “Generated with Claude Code” (or similar) lines or badges, and no AI authorship notes in code, comments, docs, spec files, plan files, commit messages, or PR titles and bodies. This overrides any default convention that appends such attribution. The commit's configured git author is the only authorship ever recorded.

This overrides AGENTS.md's "Capturing command output" guidance (write the output to a file under `./temp/`, then `grep` it repeatedly) for this task: the follow-up `grep`/`tail` filter commands stall an unattended run. Instead, run the command plain and read the full tool output directly — filter it yourself while reading, don't shell out to `grep`.

**Run autonomously.** This task runs unattended — do not ask the user questions or wait for feedback at any step. Make the best judgment call yourself, using the rules in this document, and keep going. When an item's complexity exceeds the threshold, defer it and move on to the next item (Step 1) rather than stopping outright. Only stop early for the conditions explicitly listed under "Forbidden" below, or when `./product/backlog/technical-debt.md` has no items at all.

**Stay within the project directory.** The current working directory is the project directory for this session. Do not read or write any file outside it — no absolute paths escaping the project root, no `..` traversal above it, no touching files elsewhere on the machine (home directory config, other repos, system paths).

## What you may and may not do

### Allowed — do it automatically, never ask

Read any file in the repo. Edit source, tests, CSS, and spec files as the fix requires. Update the matching row in `help/commands.md` and command page in `help/<command>.md` when command behavior changes; update `help/keys.md` when a key binding changes. Update files under `documentation/user-documentation/` when the fix changes behavior they already document. Write a plan file to `./product/plans/complete/`. Execute a hygiene playbook under `ai/tasks/hygiene/` when — and only when — the item names it (Step 2A). Remove the resolved item from `./product/backlog/technical-debt.md`, and move any over-threshold item(s) encountered along the way into its `## deferred` section with a complexity note. Run `npm --silent run check:diff -- --quiet` after each change. Ship the work once, at the end, covering every deferral plus the fix (if any) — through `ai/tasks/workspace/merge-change-to-master.md`, or through the triggered playbook's own shipping step (Step 8).

### Forbidden — no exceptions

1. **Editing files the fix does not touch.** Stay in scope. If you discover a fix requires changes beyond what you planned, update the plan first — do not silently expand scope.
2. **Running `npm run check`.** That is the human's end-of-work gate. Use `npm --silent run check:diff -- --quiet` during development.
3. **Skipping tests.** Every fix needs tests that cover the changed behavior. Verify with `npm --silent run check:diff -- --quiet`.
4. **Resolving an item whose complexity exceeds the threshold.** If an item rates above 7/10, do not attempt to implement it — defer it and move to the next item instead (Step 1).
5. **Editing `./product/backlog/technical-debt.md` beyond the entries in play.** Only remove the line for the item you resolved, and move the line(s) for the item(s) you deferred into `## deferred` with a note (its complexity rating, or the playbook that blocked it per Step 2A) — do not reorder, rephrase, or otherwise modify any other entry.
6. **Shipping before all checks pass, or shipping it yourself.** Step 8 names the one workflow that ships the change — `ai/tasks/workspace/merge-change-to-master.md`, or the triggered playbook's own shipping step. Do not bypass it, and do not merge a pull request a playbook deliberately left open for review.
7. **Hand-resolving an item that names a hygiene playbook.** If the item names one, run it against the target the item gives — do not write your own plan for the same work, and do not reimplement what the playbook already automates.
8. **Triggering a hygiene playbook an item does not name.** Inferring one from an item's description is forbidden, however closely the description matches what a playbook does. Plan those items yourself (Step 2A).

---

## Step 0 — Prepare the workspace

Execute `ai/tasks/workspace/prepare-workspace.md` in full before doing anything else.

---

## Step 1 — Walk the list, deferring anything too complex, until you find one to fix

1. Read `./product/backlog/technical-debt.md`. If it has no items anywhere in the file (not even in `## deferred`), report "No items in `./product/backlog/technical-debt.md`" and stop.
2. Work through the items **in the order they're listed**, starting from the top. For each item, in turn:
   1. Review the codebase to understand what areas the item touches, then rate its complexity on a 1–10 scale (1 = trivial, localized change; 10 = a rewrite touching architecture across many files). Use the same judgment `ai/tasks/work-an-issue.md` applies to issues: an item needing significant new architecture rates 7 or above.
   2. **If the rating is 8 or higher** (exceeds the threshold of 7): do not resolve it. Remove the item's line from wherever it currently sits in `./product/backlog/technical-debt.md` and add it under the `## deferred` section, appending a note of the rated complexity and a one-sentence reason, e.g.:
      ```
      * <original item text> — deferred: complexity 8/10, requires a new persistence layer across three subsystems.
      ```
      Then move on to the **next** item in the list and repeat from 2.1.
   3. **If the rating is 7 or lower**: stop walking. This is your pick — state it and its rating, then route it: check whether the item **names** a hygiene playbook, per Step 2A's single test. If it does, say which and go to **Step 2A**. If it does not — which is the common case — go to **Step 2** and plan the fix yourself.
3. If you reach the end of the list without finding an item rated 7 or lower, every item you passed over is now deferred with its complexity note. Skip Step 2 through Step 7 and go straight to **Step 8**, which merges the backlog changes (no playbook ran, so there is no other shipping step to honor), then report per the all-deferred shape in Step 9.

Keep a running list of every item you deferred along the way (text + rating) — you need it for the Step 9 report regardless of which path you end up on.

---

## Step 2A — Trigger the hygiene task the item names

Some backlog items are written to be resolved by an existing hygiene playbook rather than by a plan you write. Those items say so in as many words. Run the playbook only when the item names it.

**Recognize a hygiene-owned item — one test, no inference.** The entry contains this sentence, naming a playbook under `ai/tasks/hygiene/` and the target to run it against:

```
Resolve by running the `ai/tasks/hygiene/<task>.md` task against <target>.
```

Research tasks write that sentence deliberately and in exactly that form — [`find-namespaces.md`](research/find-namespaces.md) for [`improve-namespacing.md`](hygiene/improve-namespacing.md), [`find-complex-code.md`](research/find-complex-code.md) for [`reduce-complexity.md`](hygiene/reduce-complexity.md), [`find-packages-to-update.md`](research/find-packages-to-update.md) for [`update-package-outside-range.md`](hygiene/update-package-outside-range.md), [`find-react-organization-debt.md`](research/find-react-organization-debt.md) for [`improve-modularity.md`](hygiene/improve-modularity.md). Wording may vary slightly if a human wrote the entry by hand; what must be present is an unambiguous reference to a specific playbook file, plus the target. Take it at its word and use the task it names.

**Never infer a playbook from what an item describes.** An item that reads like hygiene work — "split this over-long file", "this function is too complex", "delete these unused exports", "these two blocks are duplicated" — is **not** hygiene-owned unless it names the playbook. Resolve it yourself via Step 2, planning the fix as you would any other item. The reason is that a playbook run skips the planning, spec, and scoping steps this task normally applies, and hands a target straight past the playbook's own selection safeguards; that shortcut is only warranted when someone deliberately asked for it in the entry. A description that merely resembles a playbook's output is not that request.

So: if the entry does not name a playbook, go back to **Step 2** and plan it yourself. Do not pattern-match the item's description against what the playbooks do, and do not treat a resemblance as a name.

[`find-react-organization-debt.md`](research/find-react-organization-debt.md) writes the sentence for only *some* of its entries — the single-file extractions — and deliberately leaves it off the multi-file moves and design changes, which `improve-modularity.md` refuses. Do not read the absence as an oversight and supply the playbook yourself: an entry from that task without the sentence is asking to be planned here, per the rule above.

An entry from `find-complex-code.md` may flag its target as risk-sensitive (`src/controller.ts`, `src/main.ts`, or security, shell, PTY, or network code). That is a note about care, not a blocker — [`reduce-complexity.md`](hygiene/reduce-complexity.md) accepts such a target when an item names it.

**Trigger it.** When the item names a playbook:

1. State which playbook you are triggering and what target the backlog item names (the prefix, file, function, module, or package and version).
2. Execute `ai/tasks/hygiene/<task>.md` in full, **against the target the backlog item names** — the item, not the playbook, chooses the target. Every hygiene playbook documents this handoff under its own "The work item" section and accepts a target the same way a user-named one arrives; it skips its candidate-selection step and applies every other step as written.
3. **Two parts of the playbook do not run here**, because this task already owns them: its workspace-preparation step (done in Step 0) and its own final report (folded into Step 9's report instead). Everything else — its verification gates, its undo rules, its file-by-file recipe — you follow exactly as written.
4. **Its shipping step is the playbook's call, and you run it — later.** Whether that work merges to master or waits in an open pull request is a decision each playbook makes for itself, and it is not this task's to override: a playbook that ends by opening a PR for review has a reason for wanting a human's eyes on that class of change. Do not run that step yet, though — stop at it, carry on through Step 5 to Step 7 so the spec check and the backlog edits are already in the working tree, and then run it at **Step 8**, which is where a hygiene-triggered run finishes. That ordering matters: the shipping step commits the whole working tree, so a backlog edit made after it would be stranded, uncommitted, outside the change.
5. If the playbook's own blocked-work rules rule the target out (a name collision, a change that would need a logic edit, a config file hard-coding a path, and so on), do **not** substitute a different target of your own and do not fall back to hand-resolving the item. Move the item into the `## deferred` section of `./product/backlog/technical-debt.md` with a one-sentence note naming the playbook and why it blocked, then return to Step 1 and continue walking from the next item.
6. Run `npm --silent run check:diff -- --quiet` and confirm it is clean before leaving this step.

A hygiene-triggered run produces **no plan file** — the playbook is the plan. Skip Step 2, Step 3, Step 4, and the plan-promotion half of Step 7; continue at **Step 5**.

---

## Step 2 — Develop a plan

1. Read the project constraints in [`AGENTS.md`](../../AGENTS.md): ESLint rules (200-line `max-lines`, `.js` import extensions in `src/`, type-aware rules), test conventions (`src/**/*.test.ts`, `web/src/**/*.tsx`).
2. Read every file relevant to the item to understand the code involved.
3. Write a plan file to `./product/plans/draft/<item-name>.md`. Follow `ai/guidelines/plan-template.md` for the plan's sections and each section's format and content; that template is the single owner of plan shape, so do not work from a section list copied out of an older plan.
4. Judge the plan's complexity by opening `ai/tasks/planning/rate-plan-complexity.md` and executing every step in order, except `Step 0 — Prepare the workspace` and `Step 1 — Pick the plan`. Your target is the plan you just wrote, and the task records the `**Complexity: N/10** — <rationale>` line directly under its `#` title. Use that rating as the plan's complexity rating and in the final report; do not assign one by judgment.
5. After the plan is rated, move from `./product/plans/draft/` to `./product/plans/ready/`. Use plain `mv` (not `git mv`) — the new plan file is not tracked by git yet, and `git mv` fails on an untracked file:
   ```bash
   mv ./product/plans/draft/<item-name>.md ./product/plans/ready/<item-name>.md
   ```

---

## Step 3 — Implement the fix

Follow the plan's implementation steps **in order**. After each step:

1. Run `npm --silent run check:diff -- --quiet` to catch lint, typecheck, and test failures immediately.
2. Fix any failures before moving to the next step.
3. If a step produces a file over the 200-line limit, extract into a new module per `ai/guidelines/code-guidelines.md` — do not compact code, strip comments, or delete spacing.

Key rules during implementation:

- **Match existing conventions.** Use the same libraries, patterns, and naming the surrounding code uses. Check `package.json` or the file's existing imports before assuming a library is available.
- **Import extensions.** Relative imports in `src/` must carry `.js` (NodeNext). Relative imports in `web/src/` stay extensionless.
- **No comments unless the plan specifies them.** Write clean code; let it speak for itself.

---

## Step 4 — Write the tests

If the plan has a Tests section, implement every test case listed. Mirror the test style of the referenced test files (imports, helper patterns, assertion style).

Run `npm --silent run check:diff -- --quiet` after writing tests. All tests must pass.

---

## Step 5 — Update or create spec files

Every fix must be reflected in the functional specs under `./product/specs/`. After implementation and tests:

1. **Check the plan.** If the plan names specific spec files to update or create, do exactly that.
2. **Otherwise, find the right spec.** Read the existing specs in `./product/specs/` and identify which one(s) the fix relates to. Most fixes extend an existing spec. If no existing spec covers the area, create a new one.
3. **Write or update the spec.** Follow the existing conventions: `# Title` at the top, `### Subsection` for each aspect, prose describing user-visible behavior only — no code, no implementation details, no file paths. The spec is what the fix *does*, not how it is built. Keep additions concise and factual.

**Hygiene-triggered runs (Step 2A).** Most hygiene playbooks are pure refactors — they move, split, or de-duplicate code without changing anything a user can observe — and a spec records user-visible behavior only. When nothing observable changed, write nothing here and record `Spec: none needed (refactor only)` in the report. Update a spec only if the playbook genuinely changed behavior.

---

## Step 6 — Update help and public documentation if affected

The fix only needs a documentation update if it changes behavior that `help/` or `documentation/user-documentation/` already describes — a changed flag, a renamed command, a corrected default, a behavior that no longer matches what's written. Do not add new documentation for behavior that wasn't previously documented; that is out of scope for this task.

1. Check `help/commands.md` and the command's `help/<command>.md` page for any command, flag, or behavior description the fix changes. Update them in place if found. For changed key bindings, update `help/keys.md`.
2. Check `documentation/user-documentation/` for any page describing the changed behavior. Update it in place if found.
3. If neither documents the changed behavior, do nothing here — do not create new documentation.

---

## Step 7 — Promote the plan and remove the item

1. Move the plan file from `./product/plans/ready/` to `./product/plans/complete/`. Use plain `mv` (not `git mv`) — the plan file is still untracked until the merge workflow stages it:
   ```bash
   mv ./product/plans/ready/<item-name>.md ./product/plans/complete/<item-name>.md
   ```
   **Hygiene-triggered runs (Step 2A) have no plan file** — skip this sub-step entirely and do not write one after the fact.
2. Remove the resolved item's line from `./product/backlog/technical-debt.md`. Leave any `## deferred` entries you added in Step 1 as they are — only remove the single line for the item you resolved, and do not otherwise modify the file.

---

## Step 8 — Ship the change

How the change ships depends on who resolved the item.

**You planned and fixed it yourself (Step 2), or every item was deferred (Step 1.3).** Execute `ai/tasks/workspace/merge-change-to-master.md` in full. That document owns the merge workflow — follow its steps without deviation.

**A hygiene playbook resolved it (Step 2A).** Run the shipping step you stopped at in Step 2A — the playbook's own final merge or pull-request step — exactly as that playbook writes it, and let its choice stand. Some merge to master; others open a pull request and leave the merge to a human, which is a deliberate decision about that class of change. Do not second-guess it, do not merge a pull request a playbook chose to leave open, and do **not** also run `ai/tasks/workspace/merge-change-to-master.md` — one shipping step per run, never two.

Several hygiene playbooks end without a shipping step at all, because they expect their caller to ship. When the playbook you ran has none, execute `ai/tasks/workspace/merge-change-to-master.md` in full, exactly as the own-plan path above does. Read the playbook to find out which kind it is rather than assuming — "no shipping step" means you looked and there was none, not that you did not check.

Either way, the deferrals from Step 1, the fix, the spec and documentation updates, and the backlog edits all ride in that single change. Whatever the playbook hands back — a merged commit or an open PR with its URL — is what Step 9 reports.

---

## Step 9 — Report

Give the user a short report in this exact shape:

```
Item:           <the item text you resolved>
Complexity:     N/10 (threshold: 7)
Deferred:       <count> item(s) skipped first — <item text (N/10)>, <item text (N/10)>, ... or "none"
Resolved by:    <ai/tasks/hygiene/<task>.md against <target>> or "own plan"
Plan:           ./product/plans/ready/<file> → ./product/plans/complete/<file>   (or "none — hygiene task")
Implementation: <one-line summary of the fix>
Tests:          <count> new tests across <files>
Spec:           <spec file(s) created or updated, with one-line description of change>
Docs:           <help/commands.md, help/<command>.md, help/keys.md, and/or user-documentation file(s) updated, or "none needed">
PR:             <url> (#<number>)
Status:         merged, or "open — awaiting review" when the playbook that shipped it opens a PR instead of merging
```

When the run ends in an open pull request, say so in the `Status:` line and nowhere else — do not describe the work as done, finished, or landed anywhere in the report. It is waiting on a reviewer, and a hygiene playbook that leaves it open usually has security or behavior findings in the PR body that a human still has to weigh. Surface those findings here too, in a line or two under the report, rather than leaving them to be discovered in the PR.

If Step 1 reached the end of the list without finding a resolvable item, report instead:

```
Deferred:       <count> item(s), all above threshold — <item text (N/10)>, <item text (N/10)>, ...
PR:             <url> (#<number>)
Status:         all deferred, merged
```

Keep it brief. Done.
