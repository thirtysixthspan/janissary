# Judge technical debt by the project's own guidelines

**Complexity: 2/10** — 6 requirements, 3 edited agent files, ~8 added lines, no test scenarios (p=4.02)

## Goal

"The technical-debt analysis judges a project that has no guidelines of its own against Janissary's guidelines." The analysis tasks read any guideline `master` lacks from the Janissary installation, and `janus init` leaves a new project's `ai/guidelines/` empty. Such a project is then judged against Janissary's React layout, plugin rules, import rules, and file-size limit, and the build workflows reshape its code to match. After this change a guideline that describes a project comes from that project alone, as the test-quality review already requires.

## Requirements

1. An analysis task takes only the review's own rules from the installation, and never a guideline that describes a project ("Neither separates the review's own rules from files that describe a project").
2. When `master` has no copy of a guideline that describes the project, the analysis goes on without it ("When `master` has no copy, go on without it").
3. The review's own rules still come from the installation when `master` has no copy, so a review still runs in a project with no `ai/` files.
4. The technical-debt analysis of a project with no guidelines judges the change against the surrounding code alone, with no file-size limit, structure, or test placement taken from Janissary ("breaking conventions those projects never adopted").
5. The review and the brief it writes follow the same limit ("`review-pull-request.md` puts the same fallback in every reviewer's brief").
6. The spec says where the guidelines that describe a project come from, and what happens when it has none.

## Design decisions

- **The limit lives once, in `ai/shared/analysis.md`.** "Where instructions come from" gains it, so all five analysis tasks follow it. `review-pull-request.md` cites that section in its own rule and in the brief, because the completed plan `split-pull-request-review-into-analysis-tasks.md` keeps shared rules in one file.
- **The review's own rules are named, and everything else belongs to the project.** They are the files under `ai/tasks/` and `ai/shared/`, plus `ai/guidelines/backlog.md` and `ai/guidelines/harness-delegation.md`, which say how to write a finding and launch a reviewer. A short list of what may come from the installation stays right when Janissary gains a guideline. A list of what may not would miss it. See [Assumptions](#assumptions) 3.
- **The technical-debt task names no Janissary convention as its own rule.** The size limit applies when the project's guidelines set one, and a missing test is a finding wherever the project keeps its tests. In Janissary, `code-guidelines.md` and `testing-practices.md` on `master` still supply the 200-line limit and colocated tests, so nothing is lost there.
- **No step of `review-pull-request.md` moves.** The two edits change sentences in place, so every step keeps its number and what it owns.

## Preserved behavior

None found

## Assumptions

1. The fallback covers every guideline today: `ai/shared/analysis.md:25` "When `master` has no copy, read the installation's at `$janissary/<path>`".
2. The review and its brief repeat it: `ai/tasks/feature/review-pull-request.md:9` and `ai/tasks/feature/review-pull-request.md:155` "or from `$janissary/<path>` when `master` has no copy".
3. The only guidelines that the review, `ai/shared/analysis.md`, and the five analysis tasks use as their own rules are `backlog.md` (`ai/shared/analysis.md` "Read `ai/guidelines/backlog.md` in full") and `harness-delegation.md` (`ai/tasks/feature/review-pull-request.md:169` "Harness delegation").
4. A new project starts with an empty guidelines directory: `src/project/init.ts:8` "'ai/guidelines'".
5. Files under `ai/` get no automated tests: `ai/guidelines/testing-practices.md:7` "Do not add automated test coverage of files in the repository's `ai/` tree."

## Existing functionality

1. The same limit in the test-quality review: `ai/tasks/analysis/test-quality.md:13` "**Only the review's own rules come from the installation, never a file that describes the project.**".
2. The spec wording for it: `product/specs/pull-request-review.md:25` "comes only from the project's primary branch, because the installation's copies describe Janissary".

## Implementation steps

1. **Shared rule.** In `ai/shared/analysis.md`, under "Where instructions come from", add a paragraph that limits the installation fallback to the review's own rules, names them, and says to go on without a project guideline that `master` lacks. Build command: `$janissary/scripts/run.mjs check-diff`.
2. **Technical-debt task.** In `ai/tasks/analysis/technical-debt.md`, make "What you need" ask for the project's own guidelines from `master` alone and say how to judge a project that has none. Reword the findings on inconsistent shapes, file size, and missing tests so that each depends on the project's guidelines and not on Janissary's. Build command: `$janissary/scripts/run.mjs check-diff`.
3. **Review task.** In `ai/tasks/feature/review-pull-request.md`, cite the new limit in the "Instructions come from `master`" paragraph and in the brief's "how to start" item. Build command: `$janissary/scripts/run.mjs check-diff`.
4. **Spec.** In `product/specs/pull-request-review.md`, under "Separate reviewers", say that guidelines describing the project come only from its primary branch, and that a project with none is judged against its surrounding code. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only plan with no code changes, so no tests are added or changed. `ai/guidelines/testing-practices.md` forbids automated tests of `ai/` files, so the documents are verified by reading.

## Out of scope

- The other entries in `product/backlog/pull-request.md`. Each is repaired separately.
- `ai/tasks/analysis/test-quality.md`, which already has the limit and which the completed plan leaves alone.
- Reading conventions a project records somewhere other than `ai/guidelines/`, which the entry doesn't ask for.
- The items the completed plan `split-pull-request-review-into-analysis-tasks.md` lists as out of scope.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`. Then run `npm ci --prefix agent-lint --ignore-scripts` and `npm run lint:agents`, which must report no errors.
2. Follow a technical-debt review on paper in a project whose `master` has no `ai/` files. The task, the shared files, and `backlog.md` must come from the installation, and no other guideline may. A path that still leads to the installation's `code-guidelines.md` means the edit is incomplete.
3. Follow the same review in Janissary. `code-guidelines.md`, `testing-practices.md`, and the guidelines for the changed files must still be read from `master`, and the 200-line limit must still apply.
4. Read every sentence in `ai/shared/analysis.md`, `ai/tasks/analysis/`, and `ai/tasks/feature/review-pull-request.md` that names `$janissary`, and confirm that none offers the installation's copy of a guideline that describes a project.
