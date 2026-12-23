# feat(tasks): let a pull request review run only the types it is asked for

**Complexity: 3/10** — ~30 added playbook lines, 3 task files, 14 requirements (p=4.83)

## Goal

Every pull request review runs all the review types its scope allows, so each follow-up review in a feature build pays again for types that already came up empty. The issue asks to "update review pull request to accept a list of review types it should execute, with a default of all of them. then update build-a-complex-feature and build-a-feature to stop requesting subsequent reviews of a given type in later rounds if prior rounds of that type have come up with no results." This plan gives `review-pull-request.md` an optional `types:` argument, and has both build tasks drop a type from the rest of a review cycle once a review of it records nothing.

## Requirements

1. The review task accepts an optional `types:` argument holding a comma-separated list: "accept a list of review types it should execute".
2. The type names are `description`, `plan`, `functionality`, `completeness`, `interface`, `debt`, `security`, and `tests`, the names the review's report already uses.
3. With no `types:` argument, the review runs every type its scope allows: "with a default of all of them".
4. The review launches a reviewer only for a type that is both requested and in scope.
5. A list the review can't use (empty, holding an unknown name, or naming only types the scope leaves out) falls back to every type the scope allows, and the report names the ignored value.
6. The report names the requested types, and shows `not requested` in place of the count of every type that was left out.
7. The review builds the promise list only for the promises a requested type checks.
8. Text in the pull request that tries to instruct its reader is still recorded as a security finding when `security` wasn't requested.
9. In `build-a-feature.md`, a follow-up full review requests only the types no earlier review in the cycle found empty: "stop requesting subsequent reviews of a given type in later rounds if prior rounds of that type have come up with no results".
10. In `build-a-complex-feature.md`, each resolution review follows the same rule within its subplan's cycle.
11. In `build-a-complex-feature.md`, each follow-up full review follows the same rule within the full pull request cycle.
12. The first review of every cycle requests every type, because it judges code no earlier review in that cycle has seen.
13. A type a review left as `not reviewed` stays requested, because nobody looked.
14. When no type is left to request, no follow-up review runs.

## Design decisions

- The argument is `types: <type>[, <type>...]`, beside the existing `scope:` argument and in either order. It reuses the short dimension names in the task's Step 3 table and on the report's `Findings:` line, so a caller can copy names from one report into the next command.
- An unusable list falls back to a wider review and never stops one, which matches how an unusable `scope:` behaves.
- "No results" is read from the `Findings:` line: a count of `0`, or `none to judge`. A finding the build later declines or removes under the risk bar was still a result, so its type stays requested.
- The `Findings:` counts are taken after dedupe, and the `Duplicates:` line doesn't say which type a duplicate came from. A review that dropped duplicates therefore retires no type.
- A dropped type stays dropped until its cycle ends. The complex build restarts the list with each cycle, the same place its run count restarts.
- A missing description correction in the complex build's Step 9 still triggers a follow-up review, so that review always requests `description`.
- Each build task states the rule in full, because each is read by an agent that may read only its own file.

## Preserved behavior

None found. No automated test covers these playbooks, and [Testing practices](../../../ai/guidelines/testing-practices.md#what-to-cover) forbids adding one.

## Assumptions

1. The report already uses the eight short names, at `ai/tasks/feature/review-pull-request.md:340` "description <n>, plan <n>, functionality <n>, completeness <n>, interface <n>, debt <n>, security <n>, tests <n>".
2. The two build tasks are the only callers that repeat a review. `ai/tasks/feature/build-a-feature.md:160` "Otherwise review the full PR again" and `ai/tasks/feature/build-a-complex-feature.md:33` "The review that follows is a resolution review" are the repeats.
3. Follow-up reviews run only after production code changed, at `ai/tasks/feature/build-a-complex-feature.md:34` "Re-review only when the repairs changed production code".

## Existing functionality

1. The `scope:` argument's parse, fallback, and report pattern at `ai/tasks/feature/review-pull-request.md:53` "Read the scope" is the model for `types:`.
2. The `not reviewed` and `none to judge` notations at `ai/tasks/feature/review-pull-request.md:353` "An unfinished dimension is named, never hidden" are the model for `not requested`.
3. The per-cycle run count at `ai/tasks/feature/build-a-complex-feature.md:35` "The count restarts at 1 for every cycle" gives the type list its lifetime.

## Implementation steps

1. `ai/tasks/feature/review-pull-request.md`: document `types:` in the opening and the invocation, parse and check it in Step 0, limit Step 2's promise list to requested types, launch only requested tasks in Step 3, extend the unfinished-dimension rules for tests and security to unrequested types, and add the `Types:` line and `not requested` notation to Step 7. Build command: `$janissary/scripts/run.mjs check-diff`.
2. `ai/tasks/feature/build-a-feature.md`: add the rule to Step 8 and use it in item 3's follow-up review. Build command: `$janissary/scripts/run.mjs check-diff`.
3. `ai/tasks/feature/build-a-complex-feature.md`: add the rule to the orchestration rules, and use it in Step 6 items 4 and 5 and Step 9 item 3. Build command: `$janissary/scripts/run.mjs check-diff`.
4. `product/specs/pull-request-review.md` and `documentation/user-documentation/workflows/pull-request-review.md`: describe the argument and the narrowing follow-up reviews. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

None. The change edits only agent playbooks, a spec, and a user documentation page, and the testing practices forbid automated coverage of files under `ai/`. The documents are verified by reading them.

## Out of scope

- Moving the review task into a task module, which `product/plans/ready/task-modules.md` owns.
- The behavioral test cycle, which isn't a review and keeps retesting in full.
- The tasks in `ai/tasks/analysis/`, which each judge one type already.
- When a follow-up review runs, and the risk bar.

## Verification

`$janissary/scripts/run.mjs check-diff`

Reading check: trace `execute ./ai/tasks/feature/review-pull-request.md 232 types: security, tests` through the review task and confirm it launches two reviewers, builds no promise list, and reports the other six types as `not requested`. Trace a build whose run 1 reports findings only for functionality and debt, and confirm both build tasks request `types: functionality, debt` in run 2. The edit is incomplete if a step still launches, counts, or requires a type that wasn't requested, or if the spec and the user documentation describe a different rule.
