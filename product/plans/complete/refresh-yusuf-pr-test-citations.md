# Replace stale Yusuf pull request test line references with named tests

**Complexity: 1/10** — 0 production lines, 0 files, 5 requirements, 0 scenarios, 0 new units (p=2.84).

## Goal

Correct pull request #2655's description so every `scripts/demo-yusuf.test.mjs` citation names the current test title or describe block that backs the claim instead of a stale numeric line range. The branch's application code, tests, specs, help pages, and the PR title stay untouched.

## Requirements

1. Replace the stale `scripts/demo-yusuf.test.mjs:3232-3255` citation in the What section with the `Yusuf demo vendored Three.js` describe block and `pins three@0.187.0 with recorded registry metadata and exact vendored digests`. Quoted from the entry: "Replace each stale line range ... with the stable test title or describe-block name that delivers the claim".
2. In the How to verify Setup paragraph, replace the stale `scripts/demo-yusuf.test.mjs:2481` citation with `Yusuf demo static delivery`; replace `scripts/demo-yusuf.test.mjs:2053,2069` with `ships one GLB and keeps the model, page-loadable files, and source tree within budget` and `ships a valid glTF 2.0 binary with embedded resources`; replace `2082,2095` with `rejects a scratch copy whose BIN chunk length runs past the declared length` and `rejects a scratch copy with damaged embedded image data`; replace `2108,2137` with `weights the trouser legs to the owning bone across the hip, knee, and ankle` and `centers each sleeve blend band on the elbow joint`; replace `2167-2467` with `Yusuf demo GLB validator`; replace `2481-3229` with `Yusuf demo static delivery`; replace `3232-3255` with `Yusuf demo vendored Three.js` and `pins three@0.187.0 with recorded registry metadata and exact vendored digests`; and replace `3259,3296` with `Yusuf demo page text and accessibility`.
3. Replace the remaining stale `scripts/demo-yusuf.test.mjs` numeric citations in How to verify item 6 (`2053,2069`), Edge cases item 8 (`2095,3259`), Edge cases item 12 (`2053,2064,2082,2095,2167-2467,3012-3229`), and the closing Blender-verification paragraph (`2053,2082,2095,2108,2137,2167`) with the same named tests and describe blocks that deliver each claim, including `Yusuf demo model deliverable`'s named tests, `Yusuf demo GLB validator`, and `Yusuf demo static delivery`.
4. Apply the description correction only after the new commit is pushed, preserving the title and every unrelated sentence, paragraph, anchor, link, and character byte-for-byte. Quoted from the task: "apply it now — after the push, never before" and "leave every other paragraph exactly as the author wrote it".
5. Remove only this resolved entry from `product/backlog/pull-request.md`, leaving its other entries byte-for-byte unchanged, and promote this plan to `product/plans/complete/`.

## Design decisions

- This is a description-only correction: no source, test, spec, help, or user/developer documentation file changes, so no application behavior changes and no new runtime tests are needed.
- Every numeric `scripts/demo-yusuf.test.mjs` citation is replaced with exact current test titles or describe-block names read from the test file at the head commit rather than renumbered, because line ranges go stale whenever tests are inserted.
- The replacement text is minimal and stays inside the existing citation parentheses so the surrounding prose, links, headings, and screenshots remain untouched.
- The revised body is built from the live `gh pr view` output in `./temp/pr-body.md` and applied with `gh pr edit --body-file` only after the branch push succeeds, per Step 8 item 5.
- The commit carries only the promoted plan and the trimmed pull-request backlog entry, following the earlier description-only repair `product/plans/complete/refresh-yusuf-pr-description-anchors.md`.

## Preserved behavior

1. The delivery and test code stays byte-for-byte unchanged: `scripts/demo-yusuf.test.mjs` still pins the shipped model, validator, static delivery, vendored Three.js, and page text behavior. The existing test `ships a valid glTF 2.0 binary with embedded resources` in `scripts/demo-yusuf.test.mjs` is representative and must keep passing; editing production code or tests would violate this fix.
2. The pull request title and every description sentence and paragraph outside the named citation replacements stay byte-for-byte unchanged; comparing the fetched original body with the edited body must show only the replaced numeric citations.
3. Backlog entries after the first remain byte-for-byte unchanged, and the pull request stays open on `demo/yusuf-bayraktar-threejs`; the guard against regression is verifying `git diff` on the backlog and confirming the PR state and head after pushing.

## Assumptions

1. `scripts/demo-yusuf.test.mjs:2065` starts `describe('Yusuf demo model deliverable'`, with the named tests at lines 2066 (`ships one GLB and keeps the model, page-loadable files, and source tree within budget`), 2082 (`ships a valid glTF 2.0 binary with embedded resources`), 2095 (`rejects a scratch copy whose BIN chunk length runs past the declared length`), 2108 (`rejects a scratch copy with damaged embedded image data`), 2121 (`weights the trouser legs to the owning bone across the hip, knee, and ankle`), and 2150 (`centers each sleeve blend band on the elbow joint`).
2. `scripts/demo-yusuf.test.mjs:2179` starts `describe('Yusuf demo GLB validator'`, `scripts/demo-yusuf.test.mjs:2582` starts `describe('Yusuf demo static delivery'`, `scripts/demo-yusuf.test.mjs:3354` starts `describe('Yusuf demo vendored Three.js'` with the test at line 3355 titled `pins three@0.187.0 with recorded registry metadata and exact vendored digests`, and `scripts/demo-yusuf.test.mjs:3381` starts `describe('Yusuf demo page text and accessibility'`.
3. `product/backlog/pull-request.md:5` is the lead bullet `Correct the pull request description's stale test line references...` and line 13 is its Proposal; entries from line 16 onward must stay unchanged.
4. The live pull request body fetched with `gh pr view 2655 --json body` carries the numeric citations listed in Requirements 1 through 3 and is the source for `./temp/pr-body.md`.
5. `ai/tasks/feature/work-pull-request-issue.md:148` directs writing the revised body to `./temp/pr-body.md` and applying it with `gh pr edit <reference> --body-file ./temp/pr-body.md` after the push.

## Existing functionality

1. `scripts/demo-yusuf.test.mjs` already owns the stable test titles and describe blocks that verify every cited claim; the repair reuses their exact names without adding or changing tests.
2. `ai/tasks/feature/work-pull-request-issue.md` Step 8 owns the post-push `gh pr edit --body-file` description correction and the bounded rebase-and-retry push policy.
3. `$janissary/scripts/run.mjs pr-check-changes`, `pr-commit`, and `check-diff` already handle publication and validation of the plan and backlog changes on `demo/yusuf-bayraktar-threejs`.

## Implementation steps

1. In `product/backlog/pull-request.md`, remove the first entry from its lead `*` bullet through its `Proposal` paragraph and separating blank lines, leaving every other entry byte-for-byte unchanged. Move this plan from `product/plans/draft/` through `product/plans/ready/` to `product/plans/complete/` with plain `mv`. Run `npm --silent run check:diff -- --quiet` and confirm it passes.
2. Before publishing, verify the replacement names in `scripts/demo-yusuf.test.mjs` still match the shipping test and describe-block titles listed in the Requirements. Publish the plan and backlog change with `$janissary/scripts/run.mjs pr-check-changes`, commit with `$janissary/scripts/run.mjs pr-commit` using a Conventional Commit subject such as `docs(demo): replace stale Yusuf test line references`, and push to `demo/yusuf-bayraktar-threejs` with the bounded pull-rebase-and-push retry, rerunning `npm --silent run check:diff -- --quiet` after any rebase.
3. After the push succeeds, fetch the live body with `gh pr view 2655 --json body`, apply only the citation replacements from Requirements 1 through 3 into `./temp/pr-body.md`, and run `gh pr edit https://github.com/thirtysixthspan/janissary/pull/2655 --body-file ./temp/pr-body.md`. Confirm with `gh pr view` that the PR is still `OPEN`, its branch is `demo/yusuf-bayraktar-threejs`, and its `headRefOid` matches `git rev-parse HEAD`.

## Tests

Documentation-and-description-only plan with no code changes. No new tests are added. Verification reads the revised body and confirms every `scripts/demo-yusuf.test.mjs` citation names an existing test title or describe block in the current `scripts/demo-yusuf.test.mjs` and that no numeric test line range remains.

## Out of scope

- Editing application code, tests, specs, help pages, `documentation/user-documentation/`, or `documentation/developer-documentation/`.
- Changing non-test anchors, accurate citations to other files, the PR title, screenshots, links, or unrelated description paragraphs.
- Resolving or altering any other entries in `product/backlog/pull-request.md`.
- Merging or closing pull request #2655.

## Verification

Automated: `$janissary/scripts/run.mjs check-diff` (quiet form `npm --silent run check:diff -- --quiet`) after the plan and backlog edits and before publication.

Manual: run `gh pr view https://github.com/thirtysixthspan/janissary/pull/2655 --json body,state,headRefName,headRefOid,url` after `gh pr edit`; confirm the PR is `OPEN`, its head is `demo/yusuf-bayraktar-threejs` at `git rev-parse HEAD`, every `scripts/demo-yusuf.test.mjs` citation names a current test title or describe block, no stale numeric line range remains, and a diff against the original body shows only the citation replacements with all unrelated text unchanged.
