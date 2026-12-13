# Confine research backlog and report reads to the current checkout

**Complexity: 2/10** — 9 requirements and 11 manual scenarios with zero production-code changes (p=4.12).

## Goal

Apply the research task's repository path confinement before it reads the research queue or any existing report, so a queue, report directory, or report file that resolves outside the current checkout is refused before its contents enter the run. The existing write-time boundary check stays in place for saves, replacements, and a report directory that does not yet exist.

## Requirements

1. Before the first read of `product/backlog/research.md`, resolve the queue path against the canonical current checkout and refuse the run if it resolves outside the checkout, whether the escape is the queue file, `product/backlog/`, or `product/` linked outside (entry: “Apply repository path confinement before the research task reads the queue and existing reports”).
2. Before the first enumeration of `product/research/`, resolve the report directory against the canonical current checkout and refuse the run if it resolves outside the checkout (entry: “resolve and validate the queue and report directory before the first read or enumeration”).
3. Before opening each existing report directly under `product/research/`, resolve that report file and refuse before opening it if it resolves outside the checkout (entry: “validate each existing report before opening it”).
4. A refusal stops the run before the outside contents are used, reports the project-relative path that was refused, and preserves the existing reports and any selected queue entry for a retry; the outside contents are not quoted into the research, a report, or the conversation (entry: “an out-of-project link is refused before its contents enter research”).
5. A missing queue whose nearest existing ancestor resolves inside the checkout is not a confinement refusal: a direct question still runs without a backlog, and a blank run still reports `No ready research questions in product/backlog/research.md. Pass a question or add one under ready.` (entry: “a missing backlog still follow the documented behavior”).
6. A missing report directory whose intended path and nearest existing ancestor resolve inside the checkout is not a confinement refusal; `product/research/` is still created only when a completed report is ready to save (entry: “including for … a report directory that does not yet exist”).
7. Ordinary queue and report files that resolve inside the checkout keep the documented behavior: first-ready and exact ready/development selection, reading each report's `Question` section for refresh and filename allocation, and saved-report-before-removal order are unchanged (entry: “ordinary project files … still follow the documented behavior”).
8. Revalidate containment immediately before every later backlog or report read and at the write-time boundary, including the backlog re-read before removal and a report replacement or a not-yet-existing report directory; a path that has moved outside by then is refused, the previous report and queue entry are preserved, and publication does not proceed on the refused artifact (entry: “Keep the write-time boundary check, including for replacements and a report directory that does not yet exist”).
9. Document the refusal, the missing-path handling, and the preserved ordinary behavior in the “Researching a product question” subsection of `product/specs/task-picker.md` (entry: “Document the refusal in `product/specs/task-picker.md`”).

## Design decisions

- Resolve the checkout once per validation from the Git top level, canonicalized through symlinks, and compare every resolved queue, report-directory, report-file, and intended-save path against that canonical root. A path is inside only when its resolved form is the root or beneath it.
- Validate the queue and the report directory in Step 1, immediately before the queue is first used and before any report enumeration can happen, even though existing reports are opened later in Step 3. Each existing report is then validated again immediately before it is opened in Step 3.
- Treat a missing path by resolving its nearest existing ancestor and appending the remaining intended components; an ancestor that resolves outside refuses the run, while an inside ancestor leaves the documented missing-backlog and create-the-directory-at-save behavior intact.
- Reuse the Step 4 and Step 3 failure shapes instead of inventing new ones: a refused backlog re-read keeps a just-saved report and stops publication with the backlog issue shown, and a refused report save leaves the backlog entry available for retry.
- Keep the check procedural in the playbook text. This change adds no production code, no script, and no automated assertion over `ai/` playbook wording, which the testing guidelines forbid; the scratch walkthrough exercises the resolution procedure with synthetic fixtures.

## Preserved behavior

1. A run outside `master` still stops before reading the backlog. The scratch walkthrough's ordinary inside-checkout queue case and the playbook step order pin this, because the confinement validation sits after the branch check and the queue is never read on that branch.
2. A direct question still runs with no backlog file, and a blank run with no ready question still shows the exact empty-queue message. The missing-backlog scratch case pins this.
3. Selecting the first ready question, matching a direct question first in `ready` then `development`, refreshing a report whose `Question` matches exactly, allocating the first free `-2` suffix, and removing the selected entry only after the report is saved all continue on inside-checkout files. The ordinary-files scratch case pins this.

## Assumptions

1. `ai/tasks/research-a-product-question.md:7` stops a non-`master` run “before reading or editing the backlog”.
2. `ai/tasks/research-a-product-question.md:11` defines the queue as `product/backlog/research.md`.
3. `ai/tasks/research-a-product-question.md:13` allows a direct question “without a match or a backlog file”, and `:14` gives the exact blank-run message for a missing or empty ready queue.
4. `ai/tasks/research-a-product-question.md:34` reads the `Question` section of reports “directly under `product/research/` before allocating a filename” and preserves occupied files that cannot be identified.
5. `ai/tasks/research-a-product-question.md:38` already says to “Refuse paths that resolve outside the checkout” at save time and to create `product/research/` only when a completed report is ready to save.
6. `ai/tasks/research-a-product-question.md:42` re-reads the backlog before editing it and keeps the saved report, showing `Research report: <path>`, when removal cannot proceed safely.
7. `product/specs/task-picker.md:60` documents the branch stop and the exact empty-queue message, and `:64` documents that an evidence or save failure preserves any existing report and backlog entry.

## Existing functionality

1. `ai/tasks/research-a-product-question.md:38` (`Refuse paths that resolve outside the checkout`) is the write-time boundary check to keep and to mirror earlier for reads.
2. `ai/tasks/research-a-product-question.md:7` (`report the current branch or detached state and stop before reading or editing the backlog`) is the existing stop-before-reads precedent for the branch gate.
3. `ai/tasks/research-a-product-question.md:9` (`Capture the full git rev-parse HEAD`) establishes the checkout-relative baseline the resolved paths are compared against; resolving the Git top level canonicalizes the same root.
4. `ai/tasks/research-a-product-question.md:42` (`Re-read the backlog before editing`) is the later read that must revalidate containment before it opens the queue again.

## Implementation steps

1. In Step 1 of `ai/tasks/research-a-product-question.md`, after the branch check and baseline capture and before the queue is used, add the confinement validation: resolve the canonical checkout root, the queue path, and the report directory path (existing, or intended path under its nearest existing ancestor when missing); refuse and stop if any resolves outside, before the first backlog read or report enumeration. State the missing-backlog and missing-directory outcomes from Requirements 5 and 6. Run `$janissary/scripts/run.mjs check-diff`.
2. In Step 3, before opening each existing report directly under `product/research/`, resolve that file and refuse before opening it if it resolves outside the checkout; on refusal stop before writing, preserving existing reports and the queue entry. Keep the refresh, ambiguity, and first-free-suffix rules for files that resolve inside. Run `$janissary/scripts/run.mjs check-diff`.
3. In Step 3's save paragraph and Step 4's consumption paragraph, require revalidation immediately before the report save or replacement, the backlog re-read, and the backlog write, keeping the existing write-time refusal and its preserve-and-stop outcomes, including when the report directory does not yet exist. Run `$janissary/scripts/run.mjs check-diff`.
4. In the “Researching a product question” subsection of `product/specs/task-picker.md`, document Requirements 1 to 8 in prose: validation before the first queue read, report enumeration, and each report open; refusal before outside contents are used; missing queue and missing report directory handling; ordinary inside-checkout behavior; and the retained write-time check. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

This is a playbook and spec change with no production code, and the testing guidelines forbid automated coverage of `ai/` file wording. Verify by manual scratch walkthroughs that execute the playbook's resolution procedure against disposable fixtures with benign sentinel content outside the scratch checkout, checking that the sentinel text never appears in research notes or output:

- A queue file symlinked outside, a `product/backlog/` directory symlinked outside, and a `product/` directory symlinked outside each refuse before the sentinel queue text is read (Requirements 1 and 4).
- A `product/research/` directory symlinked outside refuses before enumeration, and an existing report symlinked outside refuses before it is opened, while the inside queue and other inside reports stay intact (Requirements 2, 3, and 4).
- A missing backlog with inside ancestors follows Requirement 5 for both a direct question and a blank run, and a missing report directory with inside ancestors passes validation and is created only at save time (Requirements 5 and 6).
- Ordinary inside queue and report files pass validation and follow the documented selection, refresh-matching, and removal behavior (Requirement 7 and Preserved behavior).
- A path swapped to an outside link after the first validation is refused at the Step 4 backlog re-read or the Step 3 save/replacement boundary, preserving the previous report and queue entry (Requirement 8).

## Out of scope

Read-only evidence rules, credential screening, concurrent report identity or backlog saves, Git-ignore eligibility for a new report, push-failure recovery wording, the guarded publication script's own file handling, and the pull request description findings remain separate backlog entries. Projects whose research artifacts are intentionally linked from outside the checkout will receive the documented refusal instead of silent use of the linked content.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Read `ai/tasks/research-a-product-question.md` and the “Researching a product question” subsection of `product/specs/task-picker.md` together and confirm the validation stands before the first queue read, the first report enumeration, and each report open, with the write-time check retained. In a disposable scratch checkout with sentinel files outside it, run the walkthrough cases named under Tests: each outside link stops with the refused project-relative path, no sentinel content reaches the run's notes or output, existing reports and queue entries are unchanged, and the remote is untouched; the ordinary inside files and the missing-backlog cases behave exactly as documented today.
