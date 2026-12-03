# Correct the PR 2301 Setup anchors for the quiet status-line formatter

**Complexity: 1/10** — 0 production lines or files changed for a description-only correction, 5 stated text requirements and no test scenarios (p=2.84).

## Goal

The pull request body's "How to verify" Setup paragraph still points readers at `scripts/quiet-npm.mjs` and `scripts/check-diff.mjs` for the quiet status-line wording and at a fixed line range in `scripts/check-process.mjs` for log reservation. The shared-formatter extraction moved the wording into `scripts/check-process.mjs` and left the two named files as thin re-exports, so those anchors now lead to aliases and to a shifted region. Correct only that one Setup sentence so the description names the real definition site and carries no line numbers that go stale on the next push. Nothing in the code, tests, specs, help, or configuration changes.

## Requirements

1. The Setup sentence names `scripts/check-process.mjs` as the single definition site of the quiet status-line wording, replacing "The status-line forms are defined at `scripts/quiet-npm.mjs:20-23` and `scripts/check-diff.mjs:20-25`".
2. The Setup sentence notes that `scripts/quiet-npm.mjs` and `scripts/check-diff.mjs` re-export that wording.
3. The Setup sentence retains the fact that logs are reserved under `temp/quiet-checks/`, without a fixed line-range anchor.
4. No line-range anchor to a status-line definition or log-reservation site remains in the corrected sentence.
5. Every other character of the pull request body, including the Behavior examples and the numbered verification steps, stays byte-for-byte unchanged, and the title is untouched.

## Design decisions

- The correction is description-only: one sentence in one paragraph of the live pull request body. No file under `src/`, `web/src/`, `scripts/`, `product/specs/`, or `help/` is edited.
- The single definition site is `scripts/check-process.mjs`, where `quietStatusLine` renders the pass, failure and skipped lines; `reserveLog` in the same module reserves `temp/quiet-checks/`.
- `scripts/quiet-npm.mjs` and `scripts/check-diff.mjs` keep their exported `statusLine` / `quietStatusLine` names as aliases of the shared formatter, so the sentence says "re-export" rather than "defined".
- Stale `:line-range` anchors are removed rather than replaced with fresh numbers, because fresh numbers would drift on the next push.
- The fix plan is recorded and the backlog entry removed and published before the description is edited, per `work-pull-request-issue.md` Step 8 sub-step 5.

## Preserved behavior

None found

## Assumptions

1. `scripts/check-process.mjs:27` — `export function quietStatusLine(result)` — is the single definition site of the quiet status-line wording.
2. `scripts/quiet-npm.mjs:20` — `export function statusLine(result)` — returns the shared formatter and is a re-export, not a definition.
3. `scripts/check-diff.mjs:20` — `export function quietStatusLine(result)` — returns the imported shared formatter and is a re-export, not a definition.
4. `scripts/check-process.mjs:61` — `async function reserveLog(check)` — reserves logs under `temp/quiet-checks/` in the same module.
5. The invocation names the remaining second backlog entry, whose remedy is a description correction only.

## Existing functionality

1. `scripts/check-process.mjs:27` — `quietStatusLine(result)` — already provides the shared wording the corrected sentence should point at.
2. `scripts/check-process.mjs:61` — `reserveLog(check)` — already provides the log reservation the sentence should describe without line numbers.
3. `scripts/quiet-npm.mjs:20` — `statusLine(result)` — is the existing alias the sentence should call a re-export.
4. `scripts/check-diff.mjs:20` — `quietStatusLine(result)` — is the second existing alias the sentence should call a re-export.

## Implementation steps

1. Write this plan to `./product/plans/draft/`, rate it with `rate-plan-complexity.md` (skipping its Step 0 and Step 1), and move it to `./product/plans/ready/`. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Move the plan to `./product/plans/complete/` and remove the matched entry from `./product/backlog/pull-request.md` whole, restoring the master comment-and-heading skeleton. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Commit and push the plan and backlog change to the existing PR head branch before touching the description. Build command: `$janissary/scripts/run.mjs check-diff`.
4. Read the live body with `gh pr view 2301 --json body`, write the full body with only the one Setup sentence replaced to `./temp/pr-body.md`, and apply it with `gh pr edit 2301 --body-file ./temp/pr-body.md`. Leave the title and every other character untouched. Build command: `$janissary/scripts/run.mjs check-diff`.
5. Read the body back with `gh pr view 2301 --json body` and confirm the corrected sentence and that no other paragraph changed. Build command: `$janissary/scripts/run.mjs check-diff`.

## User interface

None — the pull request description is prose on GitHub, not an application surface.

## Tests

This plan changes no application behavior and introduces no code, so no tests are added or edited. `scripts/check-process.test.mjs`, `scripts/quiet-npm.test.mjs` and `scripts/check-diff.test.mjs` stay byte-for-byte unchanged.

## Out of scope

- Any source, test, spec, help, or configuration change.
- Fresh line numbers in place of the removed anchors.
- The pull request title and every paragraph other than the named Setup sentence.
- Merging, closing, or replacing the pull request.

## Verification

`$janissary/scripts/run.mjs check-diff` must pass with no lint, typecheck or test regressions. Manually, read `gh pr view 2301 --json body` and confirm the "How to verify" Setup paragraph names `scripts/check-process.mjs` as the single definition site of the quiet status-line wording, says `scripts/quiet-npm.mjs` and `scripts/check-diff.mjs` re-export it, still states logs are reserved under `temp/quiet-checks/`, and contains no line-range anchor to a definition or log site. Then confirm every other paragraph, including the Behavior examples and the numbered verification steps, matches the original body character for character.
