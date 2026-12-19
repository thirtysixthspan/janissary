# Point the Yusuf pull request screenshots at the refreshed captures

**Complexity: 1/10** — 0 production lines, 0 files, 6 requirements, 0 scenarios, 0 new units (p=2.95)

## Goal

Correct pull request #2655's Screenshots section so its five embedded image links resolve to the refreshed 1280 by 800 captures under `product/screenshots/2655/` from the vignette fix instead of the pre-vignette-fix images pinned at commit `525dded4b`. The demo code, committed captures, tests, specs, help pages, and pull request title stay untouched.

## Requirements

1. Replace the five Screenshots image URLs that point at `product/screenshots/2655/default-view.png`, `product/screenshots/2655/front-view.png`, `product/screenshots/2655/profile-view.png`, `product/screenshots/2655/rear-view.png`, and `product/screenshots/2655/visitor-drag.png` at commit `525dded4b002a412549bad7c7e38c6736db06a13` with URLs pinned to the pushed branch head's blobs for the same five paths, so each opens the refreshed 1280 by 800 capture. Quoted from the entry: "Update the five image links in the pull request body's Screenshots section ... from the stale commit-pinned blob URLs at 525dded4b to the current branch head's blobs or a branch-relative URL that resolves to the pull request head".
2. Preserve every Screenshots caption and alt text, every code anchor, the pull request title, and every unrelated description paragraph byte-for-byte. Quoted from the entry: "keeping every caption, anchor, and unrelated paragraph unchanged".
3. Confirm each of the five updated targets exists at the pushed head and opens the refreshed 1280 by 800 capture. Quoted from the entry: "Confirm each target exists at the pushed head and opens the refreshed 1280 by 800 capture".
4. Leave the screenshot files under `product/screenshots/2655/`, the demo code, tests, specs, and help pages untouched. Quoted from the entry: "leave the screenshot files and code untouched".
5. Remove only the resolved first entry from `product/backlog/pull-request.md` from its lead `*` bullet through its `Proposal` paragraph and separating blank lines, leaving every other entry byte-for-byte unchanged, and promote this plan to `product/plans/complete/`. (Task Step 7)
6. Apply the description correction only after the plan and backlog commit is pushed, writing the full revised body to `./temp/pr-body.md` and updating the pull request with `gh pr edit --body-file`, then confirm the pull request remains open at the pushed head. (Task Step 8 item 5)

## Design decisions

- Use the pushed branch head SHA (`git rev-parse HEAD`) in the five blob URLs. This matches the repository's screenshot embedding convention in `ai/tasks/feature/update-pull-request.md:186` so each image still resolves if the branch is later deleted, and it satisfies the entry's allowed "current branch head's blobs".
- Change only the five image URLs inside the Screenshots section; keep each `![caption](url)` link structure, caption, anchor, heading, and every other paragraph exactly as fetched from GitHub.
- Build the revised body from the live `gh pr view` output after the push succeeds, write it to `./temp/pr-body.md`, and apply it with `gh pr edit --body-file` per Step 8 item 5, never before the push.
- This is a description-and-bookkeeping repair only: no production code, tests, specs, help pages, or screenshots change, so no new runtime tests or spec updates are needed.

## Preserved behavior

1. The shipped Yusuf demo page, model, screenshots, and tests stay byte-for-byte unchanged: the existing test `loads only same-origin resources inside demo/yusuf and follows vendor helpers` in `scripts/demo-yusuf.test.mjs` must keep passing, and editing any demo or screenshot file would violate this repair.
2. The pull request title and every description sentence, caption, anchor, and paragraph outside the five replaced image URLs stay byte-for-byte unchanged; comparing the original body with the edited body must show only the five image-link replacements.
3. Backlog entries after the resolved first entry stay byte-for-byte unchanged, and pull request #2655 stays open on `demo/yusuf-bayraktar-threejs`; the regression guard is verifying the backlog diff and the PR state and head after pushing.

## Assumptions

1. The checkout is on `demo/yusuf-bayraktar-threejs` at `6c61bb5e35083779eb1758a1791713dc3c94757e`, and `gh pr view 2655 --json number,state,headRefName,url,headRefOid` reports `OPEN`, head branch `demo/yusuf-bayraktar-threejs`, head `6c61bb5e35083779eb1758a1791713dc3c94757e`, and URL `https://github.com/thirtysixthspan/janissary/pull/2655`. (Task Step 0)
2. `product/screenshots/2655/` contains the five refreshed captures `default-view.png`, `front-view.png`, `profile-view.png`, `rear-view.png`, and `visitor-drag.png`, each 1280 by 800 PNG, last changed by commit `431a3692f5fb508818e5d8124aa03b56763feb45` ("fix(demo): keep Yusuf vignette clear of the figure"); the current `default-view.png` blob is `559a138a905ef253ddeb435b698312fca6d8304b` whereas the stale pinned commit `525dded4b002a412549bad7c7e38c6736db06a13` carries `af0bb903a9a95ccaed96259e0f8176fa22001a39`. (Backlog Existing Issue and Proposal)
3. `product/backlog/pull-request.md:5-13` is the resolved first entry, and line 16 begins the next entry `* Cover the untested capture URL parser and capture-state application with behavioral tests.`; every entry from there onward must remain unchanged. (Task Step 7)
4. The live pull request body pins all five Screenshots image links to `https://github.com/thirtysixthspan/janissary/blob/525dded4b002a412549bad7c7e38c6736db06a13/product/screenshots/2655/<name>.png?raw=true`. (Backlog Existing Issue)
5. `ai/tasks/feature/work-pull-request-issue.md:148-154` directs writing the full revised body to `./temp/pr-body.md` and running `gh pr edit <reference> --body-file ./temp/pr-body.md` after the push, and `ai/tasks/feature/update-pull-request.md:186` directs embedding screenshot images with the pushed commit's SHA from `git rev-parse HEAD` and `?raw=true`. (Task Step 8 item 5)
6. `ai/tasks/feature/update-pull-request.md:186` requires screenshot links of the form `![<caption>](https://github.com/OWNER_REPO/blob/<sha>/product/screenshots/<number>/<name>.png?raw=true)`, and `.gitignore:3` lists `temp/`, so `./temp/pr-body.md` is ignored and cannot be staged by the commit script.

## Existing functionality

1. `ai/tasks/feature/work-pull-request-issue.md` Step 8 item 5 already owns the post-push description edit through `gh pr edit <reference> --body-file ./temp/pr-body.md`.
2. `ai/tasks/feature/update-pull-request.md:186` already defines the SHA-pinned `https://github.com/<owner>/<repo>/blob/<sha>/product/screenshots/<number>/<name>.png?raw=true` embed format.
3. `scripts/pr-check-changes.sh`, `scripts/pr-commit.sh`, and `scripts/run.mjs` already provide the Step 8 publication guard, commit creation, and script runner on the branch's configured upstream.

## Implementation steps

1. Confirm the five current captures under `product/screenshots/2655/` remain untouched at 1280 by 800 and that the working tree has no unrelated changes. Remove only lines 5 through 15 of `product/backlog/pull-request.md` (the resolved first entry from its lead `*` bullet through its `Proposal` paragraph and separating blank lines) so the file keeps its leading comment and heading and every remaining entry byte-for-byte. Write this plan in `product/plans/draft/`, rate it, move it with plain `mv` through `product/plans/ready/` to `product/plans/complete/`, run `$janissary/scripts/run.mjs check-diff` (quiet form `npm --silent run check:diff -- --quiet`), and confirm it passes with no demo or screenshot changes.
2. Verify the pull request is still `OPEN` on `demo/yusuf-bayraktar-threejs`, run `$janissary/scripts/run.mjs pr-check-changes` and confirm the plan promotion and backlog trim are the changes to ship, commit with `$janissary/scripts/run.mjs pr-commit "<subject>" "<body>"` using a Conventional Commit subject describing the description-link repair, and push to the branch's configured upstream. If the push is rejected because the remote advanced, run `git pull --rebase`, resolve conflicts preserving both sides, rerun `npm --silent run check:diff -- --quiet`, and retry `git push`, at most three attempts, never amending or force-pushing. Run `$janissary/scripts/run.mjs check-diff` after any rebase.
3. After the push succeeds, read the pushed head SHA with `git rev-parse HEAD` and fetch the live body with `gh pr view https://github.com/thirtysixthspan/janissary/pull/2655 --json body`. Replace only the five stale screenshot URLs with `https://github.com/thirtysixthspan/janissary/blob/<pushed-head-sha>/product/screenshots/2655/<name>.png?raw=true` for the five existing names, preserving every caption, anchor, and unrelated byte. Write the full revised body to `./temp/pr-body.md`, apply it with `gh pr edit https://github.com/thirtysixthspan/janissary/pull/2655 --body-file ./temp/pr-body.md`, confirm each target exists at the pushed head and is a 1280 by 800 PNG, confirm with `gh pr view` that the PR is still `OPEN`, on `demo/yusuf-bayraktar-threejs`, with `headRefOid` equal to `git rev-parse HEAD`, and run `$janissary/scripts/run.mjs check-diff` to confirm the tree is green and clean.

## Tests

Documentation-and-description-only plan with no code changes. No new tests are added. Verification reads the revised pull request body and confirms only the five image URLs changed, each updated URL's path exists at the pushed head and resolves to the refreshed 1280 by 800 PNG, and the existing `scripts/demo-yusuf.test.mjs` suite and committed screenshots remain untouched.

## Out of scope

- Editing demo code, tests, specs, help pages, user or developer documentation, or the five screenshot files under `product/screenshots/2655/`.
- Changing the pull request title, captions, anchors, or any description paragraph other than the five image URLs.
- Resolving or altering any other entries in `product/backlog/pull-request.md`.
- Merging, closing, or replacing pull request #2655, force-pushing, or rewriting published history.

## Verification

Automated: `$janissary/scripts/run.mjs check-diff` (quiet form `npm --silent run check:diff -- --quiet`) after the plan and backlog edits and after publication; confirm it passes.

Manual: run `gh pr view https://github.com/thirtysixthspan/janissary/pull/2655 --json body,state,headRefName,headRefOid,url` after `gh pr edit`; confirm the PR is `OPEN`, its head is `demo/yusuf-bayraktar-threejs` at `git rev-parse HEAD`, all five Screenshots image links point at the pushed head's blobs for the five refreshed paths, each target exists at the pushed head and opens a 1280 by 800 PNG, and a diff between the original and revised bodies shows only the five URL replacements with all unrelated text unchanged.
