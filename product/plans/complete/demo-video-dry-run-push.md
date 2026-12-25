# Pin the dry-run write-access push so a successful pull mutates no remote refs

**Complexity: 1/10** — 0 added production lines, 0 production files edited, 2 requirements and 2 scenarios (p=2.76)

## Goal

The write-access check in `pull` must prove write access without changing the demo repository. `assertWriteAccess` already pushes with `--dry-run` to `HEAD:refs/heads/demo-video-access-check` on the canonical repository, but in `scripts/demo-video/repository.test.mjs` the fake runner intercepts every `push` call and returns a configured status without executing git, and no case asserts that the recorded push carries `--dry-run` or that the bare remote's refs are unchanged after a successful pull. Deleting `--dry-run` therefore passes every case today while every real successful pull would create or update a stray `demo-video-access-check` branch on the demo remote. Adding cases that execute the push against a local bare remote and assert both the recorded dry-run arguments and the unchanged remote refs discriminates the probe, so removing `--dry-run` cannot pass behind a green suite while mutating the remote.

## Requirements

1. A successful pull of an existing clean shallow clone records exactly one write-access push carrying `--dry-run`, the canonical repository URL and `HEAD:refs/heads/demo-video-access-check`, executes that push against the bare remote, updates to the newer remote head, and leaves every ref on the bare remote unchanged, with no `demo-video-access-check` branch there. (Backlog entry: "No pull case discriminates the dry-run write-access push, so removing `--dry-run` passes every case while mutating the remote.")
2. A successful fresh clone records exactly one write-access push carrying `--dry-run`, the canonical repository URL and `HEAD:refs/heads/demo-video-access-check`, executes that push against the bare remote, clones at the remote head, and leaves every ref on the bare remote unchanged, with no `demo-video-access-check` branch there.

## Design decisions

- Make no production change unless a new case fails against the current code: `assertWriteAccess` in `scripts/demo-video/repository.mjs` already dry-run pushes `HEAD:refs/heads/demo-video-access-check` to the canonical repository URL for both the existing-clone and fresh-clone paths in `pullDemos`, so the gap named by the entry is missing discrimination, not missing behavior.
- Extend the fake runner in `scripts/demo-video/repository.test.mjs` with an opt-in real-push mode: when a configured `push` result is present it still wins, so the no-write-access cases keep their fake failure, and otherwise a real-push case maps the canonical URL argument to `file://<bare>` exactly as the clone and fetch mappings already do and runs the push through real git. Every existing case keeps the fake push it has today.
- Put the two successful cases in the `pull with a local bare remote` describe beside the existing cloned, updated and no-write-access cases: one behind-remote existing clone that pulls as `updated`, and one missing `demos/` that pulls as `cloned`, because `pullDemos` reaches the shared write check from both branches and the entry names the fresh-clone no-write-access case among those that fail to discriminate.
- Assert observable effects at both seams: the single recorded push call's arguments contain `--dry-run`, the canonical URL and the check refspec, and the bare remote's `show-ref` output after the pull equals the output captured before it, with `show-ref --verify` for the check ref failing. Removing `--dry-run` then fails by its recorded arguments and by creating the check branch on the bare remote.
- State the rule in `product/specs/demo-videos.md` under its pulling heading: the write check is a dry run, so a successful pull creates no new branch and leaves every ref on the demo repository unchanged. No command, flag or key binding changes, so no help page changes, and neither documentation tree is edited.

## Preserved behavior

1. An existing clone whose write check fails still stops with the pinned access message, leaves the clone head and origin untouched, and fetches nothing; the representative existing test is 'stops naming the repository when the dry-run push has no write access' in `scripts/demo-video/repository.test.mjs`, and it guards against the real-push mode overriding a configured fake push failure or changing the refusal.
2. A fresh clone whose write check fails is still left in place, shallow at the remote head with the credential pair configured; the representative existing test is 'leaves a fresh clone in place when the dry-run push has no write access' in `scripts/demo-video/repository.test.mjs`, and it guards against the fresh-clone dry-run case being pinned by changing the failed-check outcome.
3. An existing clone whose origin is an SSH URL still updates past the write check against the canonical repository; the representative existing test is 'updates a clean shallow clone whose origin is an SSH URL' in `scripts/demo-video/repository.test.mjs`, and it guards against the push-target assertions being satisfied by pushing to the clone's origin instead of the canonical URL.
4. A missing `demos/` still shallow-clones at the bare remote head with the credential pair; the representative existing test is 'shallow-clones a missing demos/ at the bare remote HEAD with the credential pair' in `scripts/demo-video/repository.test.mjs`, and it guards against the real-push mode disturbing the clone call or its command-scoped credential pair.

## Assumptions

1. `scripts/demo-video/repository.mjs:131` settles that the write check already carries the dry-run flag and check refspec, in `"const result = gitIn(demosDirectory, ['push', '--dry-run', repository.url, 'HEAD:refs/heads/demo-video-access-check'], env, run, true);"`.
2. `scripts/demo-video/repository.mjs:257` and `:281` settle that both pull branches call that one check, in `"assertWriteAccess(demosDirectory, repository, env, run);"` on the existing-clone path and the same call after cloning on the fresh-clone path.
3. `scripts/demo-video/repository.test.mjs:87` settles that the fake runner never executes a push today, in `"if (args.includes('push')) return config.push ?? { status: 0, stdout: '', stderr: '' };"`, with the canonical-to-`file://` mappings for clone at `:90` and fetch at `:92` being the pattern a real push reuses.

## Existing functionality

1. `scripts/demo-video/repository.mjs:130` `assertWriteAccess` maps any failed push to the pinned access message after the dry-run probe; pin that probe in place through `pullDemos` instead of changing it.
2. `scripts/demo-video/repository.mjs:249` `pullDemos` is the observable seam: it checks read and write access before updating an existing clone or after creating a fresh one, and only then fetches or reports the clone.
3. `scripts/demo-video/repository.test.mjs:77` `makeRunner` records every call while substituting tools, `ls-remote`, `push`, origin lookups and the canonical URL for clone and fetch; the real-push mode extends this one runner rather than adding a new harness.
4. `scripts/demo-video/repository.test.mjs:118` `makeBareRemote`, `:127` `advanceRemote`, and `:141` `cloneInto` build the local bare remote, move its head, and shallow-clone it over a `file://` URL; the new cases reuse them and read the bare remote's refs with the fixture `git` helper.
5. `product/specs/demo-videos.md:29` 'Pulling the demo repository' already states the SSH-origin update rule and the exact successful-pull lines; add the dry-run no-mutation rule there beside the write check.

## Implementation steps

1. In `scripts/demo-video/repository.test.mjs`, extend `makeRunner` with the opt-in real-push mode described in the design decisions, then add the existing-clone and fresh-clone cases named in the Tests section in the `pull with a local bare remote` describe. If any new case fails against the current probe, fix `assertWriteAccess` in `scripts/demo-video/repository.mjs` minimally so the write check is a dry-run push of `HEAD` to the check ref on the canonical repository and nothing else. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `product/specs/demo-videos.md`, add to the pulling passage that the write check is a dry run, so a successful pull creates no new branch and leaves every ref on the demo repository unchanged. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `scripts/demo-video/repository.test.mjs`: 'leaves the remote refs unchanged on a successful pull of an existing clone' — a clean shallow clone behind the bare remote's head pulls as `updated` to the new head through a runner that really executes the push against the bare remote, records exactly one push carrying `--dry-run`, the canonical URL and `HEAD:refs/heads/demo-video-access-check`, and leaves the bare remote's `show-ref` unchanged with no `demo-video-access-check` ref (requirement 1); removing `--dry-run` fails by the recorded arguments and by creating that branch on the bare remote.
- `scripts/demo-video/repository.test.mjs`: 'leaves the remote refs unchanged on a successful fresh clone' — a missing `demos/` clones at the bare remote head through the same real-push runner, records exactly one push carrying `--dry-run`, the canonical URL and `HEAD:refs/heads/demo-video-access-check`, and leaves the bare remote's `show-ref` unchanged with no `demo-video-access-check` ref (requirement 2); removing `--dry-run` fails the same two ways on the fresh-clone path.
- The preserved-behavior tests named above must keep passing unchanged, in particular the two no-write-access cases, the SSH-origin update case, and the fresh-clone credential-pair case.

## Out of scope

- Changing the push target, the check refspec, the credential pair, the access messages, or any refusal: the current probe already states the promised behavior, and the entry names only the missing discrimination.
- Asserting `--dry-run` on the failed-push cases beyond their existing access-message and untouched-clone assertions: a failed fake push exercises the refusal, and the successful real pushes pin the flag on both pull branches.
- Help pages and the user and developer documentation trees: no command, flag or key binding changes, and neither tree is edited by this fix.
- Every other pull-request backlog entry, which stays in `product/backlog/pull-request.md` untouched.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`.
2. Mutation check: temporarily remove `'--dry-run'` from the push in `assertWriteAccess`, run `npm --silent run check:diff -- --quiet`, and confirm exactly the two new cases fail — the recorded push no longer carries `--dry-run` and the bare remote gains the `demo-video-access-check` branch — while the no-write-access refusals still pass; restore the flag and confirm the check is green again. The change is incomplete if a successful pull creates any branch on the demo remote, moves any of its refs, or records a write-access push without `--dry-run`.
