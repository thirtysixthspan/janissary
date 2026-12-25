# Pin the pull fetch branch against a non-master demos remote

**Complexity: 1/10** — 0 added production lines, 0 production files edited, 2 requirements and 2 scenarios (p=2.76)

## Goal

A demos repository whose default branch is not `master` must still pull: an existing clean shallow clone fetches the branch its upstream names and moves to that remote head, or reports current when already there. `classifyExisting` already derives the fetch branch from the `@{upstream}` abbrev-ref and `pullDemos` already fetches `origin <branch>` before resetting, but every pull case runs against a bare remote initialized with `--initial-branch=master`, so fetching a hardcoded `master` passes every case today. Adding pull cases whose bare remote default branch is `main` discriminates the derivation, so a demos repository on `main` cannot stop working behind a green suite if the fetch branch is ever hardcoded.

## Requirements

1. A clean shallow clone of a demos remote whose default branch is `main`, behind the remote's `main` head, pulls with action `updated`, lists the demos at the new head, stays shallow on branch `main`, and ends with `demos/` HEAD at the `main` remote head, fetched as `main` and never as `master`. (Backlog entry: "No pull case uses a demos remote whose default branch is not master, so deriving the fetch branch from the upstream ref is never discriminated.")
2. A clean shallow clone of a demos remote whose default branch is `main`, already at the remote's `main` head, pulls with action `current`, moves nothing, and ends with `demos/` HEAD at the `main` remote head, fetched as `main` and never as `master`.

## Design decisions

- Make no production change unless a new case fails against the current code: `classifyExisting` in `scripts/demo-video/repository.mjs` already derives the branch from the upstream abbrev-ref and `pullDemos` already fetches `origin <branch>` at depth 1 and resets to `FETCH_HEAD` or reports current when it matches the clone head, so the gap named by the entry is missing coverage, not missing behavior.
- Parameterize the bare-remote fixtures in `scripts/demo-video/repository.test.mjs` by branch with `master` kept as the default: `makeBareRemote` initializes the bare remote with `--initial-branch=<branch>` and pushes the source repository's `master` to `<branch>` on it, returning that branch, and `advanceRemote` pushes the next source commit to the remote's stored branch, so every existing `master` case calls the helpers exactly as today and only the new cases name `main`.
- Put the `main` cases in the `pull with a local bare remote` describe in `scripts/demo-video/repository.test.mjs` beside the existing updated and current cases: build the remote with `main`, clone into the workspace with the existing `cloneInto` file-URL helper so the clone's upstream is `origin/main`, advance the remote for the updated case, and pull through the existing fake runner whose fetch mapping rewrites only the `origin` argument to the local bare remote and passes the branch argument through to real git.
- Assert observable results, not the derivation internals: the action, the demo listing at the new head for the updated case, `demos/` HEAD equal to the advanced `main` remote head, shallowness, the current branch name `main`, and the recorded fetch arguments containing `main` and not `master`, so a hardcoded `master` fetch fails both by erroring against a remote with no `master` branch and by its recorded arguments.
- State the rule in `product/specs/demo-videos.md` under its pulling heading: an existing clone is fetched using the branch its upstream names, so a demos repository whose default branch is `main` updates to the `main` head or reports current there just as a `master` repository does. No command, flag or key binding changes, so no help page changes, and neither documentation tree is edited.

## Preserved behavior

1. A clean shallow clone of a `master` remote behind the remote head still updates and stays shallow; the representative existing test is 'updates a clean shallow clone to a newer remote HEAD and stays shallow' in `scripts/demo-video/repository.test.mjs`, and it guards against parameterizing the fixtures by branch remaking the default remote anything other than `master` or breaking the master update path.
2. A `master` clone already at the remote head still reports current and moves nothing; the representative existing test is 'reports current and moves nothing on a rerun at the remote HEAD' in `scripts/demo-video/repository.test.mjs`, and it guards against the `main` current case being pinned by changing the same-head outcome instead of the fetched branch.
3. A clone behind its upstream tracking ref is still not treated as unpushed and updates; the representative existing test is 'does not treat a clone behind its upstream tracking ref as unpushed' in `scripts/demo-video/repository.test.mjs`, and it guards against the fixture changes altering how `advanceRemote` moves the `master` remote head that case fetches by hand.

## Assumptions

1. `scripts/demo-video/repository.mjs:235` settles that the fetch branch is derived from the upstream abbrev-ref, in `"const branch = upstreamRef.includes('/') ? upstreamRef.slice(upstreamRef.indexOf('/') + 1) : upstreamRef;"`.
2. `scripts/demo-video/repository.mjs:264` settles that the derived branch is the fetch argument, in `"const fetched = gitIn(demosDirectory, ['fetch', '--depth', '1', 'origin', classification.branch], env, run, true);"`.
3. `scripts/demo-video/repository.mjs:269` settles the current outcome when the fetched head matches the clone head, in `"if (fetchedSha === classification.headSha) {"`, with the reset to the fetched head at `:272` settling the updated outcome.
4. `scripts/demo-video/repository.test.mjs:118` settles that the remote fixture takes only the file list today, in `"function makeBareRemote(files = ['README.md', 'alpha/script.md']) {"`, with the hardcoded `--initial-branch=master` at `:122` and the hardcoded `master` pushes in `advanceRemote` at `:129` being the fixture facts the new cases must vary.

## Existing functionality

1. `scripts/demo-video/repository.mjs:218` `classifyExisting` refuses foreign, non-shallow, dirty and unpushed clones and returns the derived `branch` alongside the captured head and upstream; pin that derivation in place through `pullDemos` instead of changing it.
2. `scripts/demo-video/repository.mjs:249` `pullDemos` is the observable seam: it fetches `origin <branch>` at depth 1 for an existing clone, reports `current` when `FETCH_HEAD` equals the captured head, and otherwise resets hard to `FETCH_HEAD` and reports `updated`.
3. `scripts/demo-video/repository.test.mjs:118` `makeBareRemote`, `:127` `advanceRemote`, and `:141` `cloneInto` build the local bare remote, move its head, and shallow-clone it over a `file://` URL so the clone tracks the bare remote's HEAD branch; the `main` cases extend these helpers rather than adding a new harness.
4. `scripts/demo-video/repository.test.mjs:92` the fake runner maps a fetch argument of exactly `origin` to `file://<bare>` and passes every other argument, including the branch name, to real git, so a fetch of a branch the bare remote does not have really fails.
5. `product/specs/demo-videos.md:29` 'Pulling the demo repository' already states resolution, the SSH-origin update rule, and the exact successful-pull lines; add the upstream-branch fetch rule there.

## Implementation steps

1. In `scripts/demo-video/repository.test.mjs`, parameterize `makeBareRemote` and `advanceRemote` by branch with `master` as the default as described in the design decisions, then add the updated-`main` and current-`main` cases named in the Tests section in the `pull with a local bare remote` describe. If any new case fails against the current derivation, fix `classifyExisting` or the fetch in `pullDemos` in `scripts/demo-video/repository.mjs` minimally so the branch fetched is the branch the clone's upstream names, and nothing else. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `product/specs/demo-videos.md`, add to the pulling passage that an existing clone is fetched using the branch its upstream names, so a demos repository whose default branch is `main` updates to the `main` remote head or reports current there just as a `master` repository does. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `scripts/demo-video/repository.test.mjs`: 'updates a clean shallow clone of a remote whose default branch is main' — the bare remote is initialized on `main`, the clone tracks `main` and is behind the advanced `main` head, and the pull reports `updated`, lists `alpha` and `beta`, stays shallow on branch `main`, ends with `demos/` HEAD at the new `main` remote head, and records a fetch containing `main` and not `master` (requirement 1); fetching a hardcoded `master` errors with no such branch on the remote and fails the fetch-argument assertions.
- `scripts/demo-video/repository.test.mjs`: 'reports current for a shallow clone of a remote whose default branch is main at the remote HEAD' — the bare remote is initialized on `main` and the clone is already at its head, and the pull reports `current`, moves nothing, stays on branch `main` with `demos/` HEAD at the `main` remote head, and records a fetch containing `main` and not `master` (requirement 2); fetching a hardcoded `master` errors instead of reporting current.
- The preserved-behavior tests named above must keep passing unchanged, in particular the `master` updated and current cases and the behind-its-tracking-ref case.

## Out of scope

- Changing how the fetch branch is derived from the upstream ref, the depth-1 fetch, the reset or current outcomes, or any refusal: the current code already states the promised behavior, and the entry names only the missing cases.
- A fresh clone from a `main` remote, a behind-its-tracking-ref clone on `main`, and branches whose names contain a slash: the clone path takes the remote HEAD without deriving a fetch branch, those paths are branch-agnostic once the fetch branch is discriminated, and the entry names only the fetch derivation against a non-`master` default branch.
- Help pages and the user and developer documentation trees: no command, flag or key binding changes, and neither tree is edited by this fix.
- Every other pull-request backlog entry, which stays in `product/backlog/pull-request.md` untouched.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`.
2. Mutation check: temporarily make `pullDemos` fetch a hardcoded `master` instead of `classification.branch`, run `npm --silent run check:diff -- --quiet`, and confirm exactly the two new `main` cases fail with the can't-fetch refusal while the `master` updated, current and behind-tracking cases still pass; restore the derived branch and confirm the check is green again. The change is incomplete if a `main` remote clone stops with a fetch error, updates to anything other than the `main` remote head, or reports current before fetching `main`.
