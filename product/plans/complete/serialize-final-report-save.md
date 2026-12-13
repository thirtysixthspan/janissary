# Serialize the final research report lookup and save for the same question

**Complexity: 2/10** — 8 workflow requirements, 4 manual scenarios, and zero production-code changes (p=3.72).

## Goal

Deliver the plan's one-report-per-question rule when research runs overlap. Today the exact-question lookup and title-based filename allocation happen separately from saving (`ai/tasks/research-a-product-question.md:40`), so two overlapping runs can both find no match and create reports for the same question under different filenames. Making the final scan and the save one protected operation across runs sharing the checkout ensures the second run decides from the first run's saved report, so a question keeps one report identity and a later refresh stops on ambiguity rather than reconciling duplicates.

## Requirements

1. The decisive exact-question scan, filename allocation, and save are one protected operation across runs sharing the checkout: a run acquires the protection before its final scan and holds it until the save completes or the run stops.
2. While another run holds the protection, a run keeps retrying to acquire it without scanning decisively or saving, without removing or breaking the other run's protection, and with its completed draft retained for the final save decision.
3. Under the protection, the run re-evaluates every report directly under `product/research/`: exactly one exact-question match is refreshed, multiple matches stop as ambiguity before writing, and no match creates a new report.
4. A new report is created only at a path still free at the write, using the title-derived filename or the first free suffix starting at `-2` for a different question's collision, decided under the protection.
5. Independently edited files are preserved: a refresh replaces its target only when the target still has the bytes the final scan read, a newly appearing occupant is re-evaluated rather than overwritten, and only the chosen target file is written.
6. The protection is released on every outcome after acquisition — successful save, save failure, ambiguity, an outside-checkout refusal, or a changed refresh target — before the backlog step or any stop report, and a run releases only its own protection.
7. When the protection cannot be established for a reason other than contention, the run stops before the final scan and save, preserves any previous report and queue entry, and reports that the save could not be protected.
8. `product/specs/task-picker.md` describes the overlap behavior: one report per question across overlapping runs, brief contention at the final save, and preservation of the previous report and queue entry on a protected-save failure.

## Design decisions

- Use a single `mkdir` of a lock directory in the repository's common Git directory as the protection, because creation either succeeds or reports that it exists, so no check-then-create window lets two runs both win, and the common directory makes two worktrees of one repository contend for the same lock rather than each ruling its own (see Assumption 1). The lock lives outside the working tree, so it never appears in status or publication.
- Record an owner token inside the lock directory immediately after acquiring it, naming when the run took it and the recorded base, so a release can confirm the lock is still its own and a person can identify a lock left behind by a run that ended mid-save; no run breaks another run's lock or reclaims one automatically.
- Keep the earlier scan and allocation in Step 3 as provisional: they propose the filename the draft is screened against, while the final scan under the protection is decisive and may change the target to an existing same-question report or the next free suffix, without changing the approved draft bytes.
- Repeat the existing symlink and inside-checkout resolutions inside the protected operation, because directory or report paths can be replaced between the provisional scan and the save.
- Scope the protection to the final scan and save only. Backlog removal in Step 4 keeps its current behavior; serializing it is a separate recorded entry and stays out of scope.
- Wait for the protection rather than stopping on contention, because the holder's scan and save are brief and the waiter's completed draft remains available for its final decision once it acquires the lock, unlike a whole-run exclusion lock.

## Preserved behavior

None found. The changed files are an agent playbook under `ai/tasks/` and a spec, which the testing practices exclude from automated coverage; no existing test pins the playbook's save sequence. The single-run refresh, first-free-suffix, and preserve-on-failure behaviors are re-verified by the manual scenarios in Tests and Verification.

## Assumptions

1. `product/plans/complete/find-bugs-run-lock.md:13` records that "A directory created with a single `mkdir` either succeeds or reports that it exists, so no read-then-write window exists for two runs to both win", and `product/plans/complete/find-bugs-run-lock.md:9` puts such a lock in "the repository's common git directory, so two tabs on one project and two worktrees of one repository contend for the same lock".
2. `ai/tasks/research-a-product-question.md:40` already scans each report's `Question` section, derives the kebab-case filename with the first free suffix from `-2`, and stops on multiple claims, so the final scan reuses that decision unchanged under the protection.
3. `ai/tasks/research-a-product-question.md:46` already requires the chosen file to be checked at the write — still matching on refresh, still free for a new report — and reports a changed file or failed save while leaving the backlog available, so the protected operation strengthens that check instead of replacing it.
4. `product/specs/task-picker.md:72` promises one Markdown report per question, refresh of the same question, and the first free numeric suffix from `-2`, which are the behaviors the protected final scan must keep under overlap.

## Existing functionality

1. `ai/tasks/research-a-product-question.md:40` (`read the `Question` section of each remaining report before allocating a filename`) is the lookup and allocation the final scan repeats under the protection.
2. `ai/tasks/research-a-product-question.md:46` (`check that the report still matches what you read before replacing it`) is the at-write check the protected refresh extends to the decisive scan's bytes.
3. `product/plans/complete/find-bugs-run-lock.md:11` establishes the house shape for a playbook lock: a `mkdir` lock in the common Git directory with a record naming its holder, released on every exit path, and cleared by a person when it outlives its run rather than reclaimed automatically.
4. `ai/tasks/workspace/quick-commit.md:36` (`guarded research run`) already guards publication of the approved report and backlog bytes, so the new protection covers only the pre-publication scan and save and needs no change there.

## Implementation steps

1. In `ai/tasks/research-a-product-question.md` Step 3, keep the provisional scan, credential screen, and blob approval, and replace the save paragraph with a protected final operation: acquire the `mkdir` lock in the common Git directory before the final scan (retrying while another run holds it, and stopping before any decisive scan or save when the lock cannot be established for another reason), write the owner record, then repeat the path resolutions and the full exact-question scan under the lock. Run `$janissary/scripts/run.mjs check-diff` as the build command for this step.
2. In the same protected operation, decide the target from that scan — refresh the single exact match only if its bytes are unchanged since the scan read them, stop on multiple matches, otherwise create at the still-free title-derived path or first free `-2` suffix without overwriting any occupant — save in one write, and release only this run's lock on success and on every failure or refusal before moving to Step 4 or reporting a stop. Run `$janissary/scripts/run.mjs check-diff` as the build command for this step.
3. Update the "Researching a product question" subsection in `product/specs/task-picker.md` with the overlap behavior from Requirement 8, alongside the existing one-report, refresh, and suffix promises. Run `$janissary/scripts/run.mjs check-diff` as the build command for this step.

## UI design

1. The only surface is the agent conversation. On success it still shows `Research report: <path>`; when the protected operation changes the target because an overlapping run saved first, that path is the existing same-question report the run refreshed. On a protection or save failure it reports the stop, keeps the previous report and queue entry, and names no publishable path as saved.

## Tests

The implementation changes Markdown only, and the testing practices exclude `ai/` playbooks from automated coverage, so no automated tests are added. Manual scenarios tied to the requirements: (a) two scratch runs for the same question with different report titles, both paused before saving, then released in turn — one report identity remains and the second run refreshes the first run's file (Requirements 1–3); (b) two different questions deriving the same filename — separate files with the `-2` suffix and both contents preserved (Requirement 4); (c) an independent edit to the refresh target between the final scan and the write — the edit survives, nothing is saved over it, and the lock is released (Requirements 5–6); (d) a failed save under the lock — the previous report and queue entry remain and a later run can acquire the lock (Requirements 6–7).

## Out of scope

- Serializing or making conditional the Step 4 backlog removal; that is the next recorded entry in `product/backlog/pull-request.md`.
- Preventing duplicate reports from runs in different clones that share no checkout; their push path already settles branch contention.
- Automatically reclaiming a lock left by a run that ended mid-save; a person clears the named lock after confirming no run is saving, as with the instance lock.
- Any change to evidence gathering, credential screening, blob approval, or guarded publication.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`, then read `ai/tasks/research-a-product-question.md` Step 3 and the spec subsection together and confirm the lock is acquired before the final scan, held through the save, released on every outcome, and that no decisive allocation or write happens outside it.
2. In a scratch checkout on `master`, pause two runs for the same question with different report titles before saving, release them in turn, and verify exactly one report file for the question, holding the second run's refreshed content at the first run's path. Exercise two different questions with the same derived filename and verify the first-free-suffix files and contents. Edit the refresh target independently between scan and write and verify the edit is preserved, the backlog entry remains, and the lock directory is gone afterwards.
