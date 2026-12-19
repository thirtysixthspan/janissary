# Describe the Yusuf demo's Three.js pin verification accurately

**Complexity: 1/10** — no production code changes across 0 production files, 6 requirements, 2 test scenarios (p=3.36)

## Goal

Correct the pull request description and the offline Yusuf demo test wording so neither claims that the offline test verifies Three.js archive integrity. The offline test checks the exact vendored file set, upstream license, `REVISION` `'187'`, and per-file SHA-256 digests, while the registry integrity and shasum values are recorded pin metadata for refresh-time verification. No vendored files, digests, or rendering behavior change.

## Requirements

1. `scripts/demo-yusuf.test.mjs` renames the vendored Three.js pin test so its title drops the claim that archive integrity is verified offline and instead describes the recorded registry metadata and exact vendored digests it pins; its assertions stay unchanged. (Backlog Issue and Proposal)
2. `product/specs/yusuf-demo-static-delivery.md` records that the offline deliverable check verifies the exact vendored file set, upstream MIT license, `REVISION` `'187'`, and per-file SHA-256 digests, and that the registry integrity and shasum values are recorded pin metadata for refresh-time verification rather than something verified offline as an archive. (Task Step 5 and Backlog Issue)
3. The pull request description's What section states that the offline test checks the exact vendored file set, upstream license, `REVISION` `'187'`, and per-file SHA-256 digests while the registry integrity and shasum values are recorded pin metadata for refresh-time verification; it drops the archive-integrity claim, and every unrelated paragraph and character of the description stays exactly as written. (Backlog Proposal and Task Step 8 item 5)
4. Every vendored Three.js file, recorded digest, registry integrity value, shasum value, and package file stays unchanged. (Backlog Proposal)
5. The resolved entry is removed from `product/backlog/pull-request.md`, restoring the exact master comment-and-heading skeleton when empty, and the fix plan is promoted to `product/plans/complete/`. (Task Steps 7 and 8)
6. The branch is published to the still-open pull request only after the tests and diff check pass, and the PR head matches the pushed commit. (Task Step 8)

## Design decisions

- Keep the change prose-only: rename the existing test in place without touching its assertions, add an accurate spec subsection, and edit only the named description sentence; leave all runtime and vendored files untouched. (Requirements 1, 2, and 4)
- Rename the test to `pins three@0.187.0 with recorded registry metadata and exact vendored digests`, matching the distinction between recorded pin metadata and checked vendored digests. No existing comment claims archive-integrity verification, so only the test title changes. (Requirement 1)
- Add a `Vendored Three.js pin` subsection to the existing static-delivery spec instead of creating a new spec; that spec already owns the delivered static resource and vendor checks. (Requirement 2)
- Apply the pull request description correction with `gh pr edit --body-file ./temp/pr-body.md` only after the push succeeds, replacing only the What-section sentence and preserving the rest of the body exactly. (Requirement 3)
- Remove the only backlog entry and rewrite `product/backlog/pull-request.md` to the same bytes as the master comment-and-heading skeleton. (Requirement 5)

## Preserved behavior

1. The vendored Three.js pin checks continue to reject an altered vendor file and missing or extra vendor files, and continue to require version `0.187.0`, the recorded integrity and shasum strings, the upstream MIT license, and `REVISION` `'187'`. The existing tests `rejects a scratch copy with an altered vendor file` and `rejects scratch copies with missing or extra vendor files`, together with the renamed pin test in `scripts/demo-yusuf.test.mjs`, pin this; the regression to guard against is changing or dropping an assertion while renaming the test.
2. Static delivery and page runtime behavior stay unchanged: the vendored module graph, import map, and page still pass the delivery checks. The existing `Yusuf demo static delivery` tests in `scripts/demo-yusuf.test.mjs` pin this; the regression to guard against is editing the vendored tree or page files while correcting prose.
3. The pull request remains open on `demo/yusuf-bayraktar-threejs` with all unrelated description paragraphs and its title unchanged. The task's post-push `gh pr view` confirmation pins this; the regression to guard against is a whole-body rewrite that loses or reflows unrelated text.

## Assumptions

1. `scripts/demo-yusuf.test.mjs:18-32` defines `THREE_PIN` with `version: '0.187.0'`, the recorded `integrity` and `shasum` strings, and seven file SHA-256 digests; `scripts/demo-yusuf.test.mjs:552-566` `validateVendor` checks the exact file set, each file digest, and that `LICENSE` starts with `The MIT License`; `scripts/demo-yusuf.test.mjs:3231-3256` asserts the version, integrity, shasum, exact vendor files, and `REVISION` `'187'`, and has the title `pins three@0.187.0 with verified archive integrity and exact vendored digests`. (Backlog Issue and Proposal)
2. No archive exists to verify offline and no test reads one: `scripts/demo-yusuf.test.mjs` only contains the `integrity` and `shasum` literals at lines 21-22 and assertions at 3234-3235, and `demo/yusuf/` has no mention of archive, integrity, or shasum. (Backlog Issue)
3. `product/specs/yusuf-demo-static-delivery.md:15-17` mentions the vendor pin only as preserved, so a new `Vendored Three.js pin` subsection states the checked file set, license, revision, per-file digests, and recorded metadata role. (Task Step 5)
4. The pull request body fetched from `gh pr view https://github.com/thirtysixthspan/janissary/pull/2655 --json body` carries the sentence in its What section about checking the exact file set, archive integrity, and SHA-256 digests offline; only that sentence changes. (Backlog Proposal and Task Step 8 item 5)
5. `product/backlog/pull-request.md:1-13` holds this single entry above the comment-and-heading skeleton; the exact master skeleton is the comment on line 1, a blank line, `# pull-request`, and its trailing newline. (Task Step 7)
6. `scripts/diff-checks.mjs:43-58` selects lint for lintable changed files and `test:server` when `scripts/` or `src/` changes, and `vitest.config.ts:14` includes `scripts/**/*.test.mjs`, so verification runs `npm --silent run check:diff -- --quiet` and `npm run test:server -- scripts/demo-yusuf.test.mjs` directly. (Task Steps 3, 4, and 8; verified feature-map record at commit `73e38910a71b30fc90bfeecb567399b65f355f44`)
7. The pull request is open at `431a3692f5fb508818e5d8124aa03b56763feb45` on branch `demo/yusuf-bayraktar-threejs`, and a non-force push plus `gh pr edit --body-file` are available. (Task Step 8)

## Existing functionality

1. `scripts/demo-yusuf.test.mjs:3231-3256` already isolates the vendored Three.js test area; rename the existing test title and reuse every assertion and helper (`validateVendor`, `copyStaticDemoToScratch`) without adding new test machinery.
2. `product/specs/yusuf-demo-static-delivery.md` already describes the delivered static checks and vendor pin; add the new subsection in its existing prose style rather than creating a new spec.
3. `product/backlog/pull-request.md` uses byte-preserving entry removal, and the master skeleton is available from `master` to restore exactly.
4. The repository's `$janissary/scripts/run.mjs pr-check-changes`, `pr-commit`, and bounded pull-rebase-and-push workflow already handle publication to `demo/yusuf-bayraktar-threejs`.

## Implementation steps

1. Rename the test at `scripts/demo-yusuf.test.mjs:3232` to `pins three@0.187.0 with recorded registry metadata and exact vendored digests` without changing its assertions or any other file in the test. Run `$janissary/scripts/run.mjs check-diff` (quiet form `npm --silent run check:diff -- --quiet`) and confirm it passes.
2. Add a `### Vendored Three.js pin` subsection to `product/specs/yusuf-demo-static-delivery.md` stating that the offline check verifies the exact vendored file set, upstream MIT license, `REVISION` 187, and per-file SHA-256 digests while the recorded registry integrity and shasum values are pin metadata for refresh-time verification, not offline archive verification. Run `$janissary/scripts/run.mjs check-diff` and confirm it passes.
3. Move `product/plans/ready/yusuf-demo-threejs-pin-wording.md` to `product/plans/complete/` with plain `mv`, rewrite `product/backlog/pull-request.md` to the exact master comment-and-heading skeleton, inspect `git diff` to confirm only the intended files changed, and run `$janissary/scripts/run.mjs check-diff` plus `npm run test:server -- scripts/demo-yusuf.test.mjs`; all tests must pass.
4. Publish with `$janissary/scripts/run.mjs pr-check-changes`, commit with `$janissary/scripts/run.mjs pr-commit`, then push to `demo/yusuf-bayraktar-threejs` using the bounded pull-rebase-and-push retry (at most three attempts; rerun `npm --silent run check:diff -- --quiet` after any pull rebase).
5. After the push succeeds, read the current body with `gh pr view https://github.com/thirtysixthspan/janissary/pull/2655 --json body`, replace only the What-section sentence with the accurate offline-check wording, write the complete body to `./temp/pr-body.md`, and apply it with `gh pr edit https://github.com/thirtysixthspan/janissary/pull/2655 --body-file ./temp/pr-body.md`. Confirm with `gh pr view` that the PR is still open, remains on `demo/yusuf-bayraktar-threejs`, and its `headRefOid` equals `git rev-parse HEAD`.

## Tests

- Documentation-and-test-title-only change: no production behavior changes and no new runtime scenarios are added.
- `scripts/demo-yusuf.test.mjs`, vendored Three.js suites: run `npm run test:server -- scripts/demo-yusuf.test.mjs` and confirm the renamed pin test passes with its unchanged assertions for version `0.187.0`, recorded integrity and shasum metadata, exact vendor file set and SHA-256 digests, upstream license, and `REVISION` `'187'`, and confirm the altered/missing/extra file rejection tests pass (requirements 1 and 4).
- Inspect `git diff` for `scripts/demo-yusuf.test.mjs`: confirm only the test title changes and no vendored file, digest, metadata value, or package file changes (requirement 4).
- Read the updated `product/specs/yusuf-demo-static-delivery.md` and the edited pull request body via `gh pr view 2655 --json body`; confirm each states the offline check scope and recorded metadata role accurately, no longer claims archive integrity is verified offline, and that every unrelated description paragraph is byte-for-byte unchanged (requirements 2 and 3).
- Confirm `product/backlog/pull-request.md` matches `master` exactly, the fix plan is in `product/plans/complete/`, the PR is still open, and its `headRefOid` matches `git rev-parse HEAD` (requirements 5 and 6).

## Out of scope

- Changing any vendored Three.js file, recorded digest, registry integrity value, shasum value, package file, lockfile, demo runtime module, stylesheet, or HTML page.
- Adding actual archive download or integrity verification to the offline test; that belongs to the pin-refresh authoring step where an archive exists.
- Editing `documentation/user-documentation/`, `documentation/developer-documentation/`, or `help/`; no command, flag, or key binding changes.
- Changing any other pull request description paragraph, the PR title, or any other backlog entry.
- Rewriting the historical `product/plans/complete/three-js-janissary-soldier-demo.md` beyond the new fix plan's own promotion.

## Verification

- Run `$janissary/scripts/run.mjs check-diff` (quiet form `npm --silent run check:diff -- --quiet`) after each change and confirm it passes.
- Run `npm run test:server -- scripts/demo-yusuf.test.mjs` and confirm all existing tests pass, including the renamed vendored Three.js pin test and its altered/missing/extra file rejection cases.
- Inspect `git status` and `git diff` to confirm only `scripts/demo-yusuf.test.mjs`, `product/specs/yusuf-demo-static-delivery.md`, the promoted fix plan, and the drained `product/backlog/pull-request.md` changed, with no changes under `demo/yusuf/vendor/` or to package files.
- Read `product/specs/yusuf-demo-static-delivery.md` and the edited pull request body; confirm the offline check is described as verifying the exact vendored file set, upstream license, `REVISION` 187, and per-file SHA-256 digests, that registry integrity and shasum are described as recorded pin metadata for refresh-time verification, and that no sentence claims archive integrity is verified offline.
- Confirm `git diff master -- product/backlog/pull-request.md` is empty, `gh pr view 2655 --json state,headRefName,headRefOid,url` reports `OPEN` on `demo/yusuf-bayraktar-threejs` with head equal to `git rev-parse HEAD`, and the PR body's unrelated text is preserved exactly.
