# Update an SSH-origin demos clone past the write-access check

**Complexity: 2/10** — 1 added production line in 1 production file, 3 requirements and 3 scenarios (p=3.52)

## Goal

Updating an existing `demos/` clone whose `origin` is an SSH URL must not fail the write-access check before that origin is rewritten to the canonical HTTPS URL, even when the token has write access. Today the dry-run write check pushes through the clone's existing `origin`, so an SSH origin is used in the sandboxed tab `pull` runs from, where SSH cannot authenticate, and the access refusal is thrown before the rewrite that would make the check pass can run. Evaluating the write check against the canonical HTTPS repository the clone was already classified as matching lets an SSH-origin clone update exactly like an HTTPS-origin one.

## Requirements

1. A clean, shallow existing `demos/` clone whose `origin` is an SSH URL for the resolved repository — in scp-like form (`git@github.com:<owner>/<name>.git`) or in `ssh://` form — updates when the token has write access: the dry-run write check is evaluated against the canonical HTTPS repository, the clone's `origin` is then rewritten to the canonical HTTPS URL the existing update path already produces, and the existing shallow fetch and move to the fetched commit proceed unchanged, reporting `updated` (or `current` at the same head). (Backlog entry: "Updating an existing demos clone whose origin is an SSH URL fails the write-access check before the origin is rewritten to the canonical HTTPS URL, even when the token has write access.")
2. A token without write access still stops an existing-clone update with the pinned access message naming the resolved repository, with nothing fetched and the clone left untouched, including its `origin` still spelling the SSH URL it had before the run.
3. A fresh clone, and an existing clone whose `origin` is already the canonical HTTPS URL, behaves exactly as before: the write check proves access against the canonical repository, a missing repository or a token without write access still stops with the same message, and a successful update still ends with the canonical `origin`.

## Design decisions

- Change the dry-run push in `assertWriteAccess` in `scripts/demo-video/repository.mjs` to target the resolved repository's canonical URL, which the function already receives and already uses for its refusal message, instead of the clone's existing `origin`. The command-scoped credential-helper pair that `gitIn` already supplies for network calls is unchanged, so the push authenticates over HTTPS with the project token exactly as the existing read check (`ls-remote` against the canonical URL) and the later fetch already do. This links requirement 1 to the backlog entry's cause: the write check then never travels over the SSH transport the sandbox cannot use, for either SSH spelling.
- Keep the existing order in `pullDemos` — classify the existing clone, prove read access, prove write access, write the containing ignore, only then rewrite `origin` to the canonical URL, persist credentials, fetch and move — rather than moving the rewrite ahead of the write check. Rewriting first would mutate the clone's `origin` even when the write check or the ignore step then refuses, breaking the untouched-on-refusal behaviour requirement 2 preserves; pushing to the canonical URL proves the same write access with no mutation before the refusal points. This links requirement 2 to the `Only after access passes does an existing clean clone get its origin normalized` decision of `product/plans/complete/demo-videos-from-prose-script-3-repository-pull.md`, and requirement 3 is unchanged because a fresh clone's `origin` is already the canonical URL it was cloned from.
- Cover the fix in `scripts/demo-video/repository.test.mjs` beside the existing update case, configuring the fake runner's demos `origin` answer with each SSH spelling for the resolved repository and asserting the update outcome, the moved head, the canonical final `origin`, and that the recorded dry-run push call targets the canonical URL rather than `origin`. Asserting the push target ties requirement 1 to the observable effect that leaves the code under test and is what distinguishes the fix: with the old `origin` target the push-argument assertion fails even though the fake runner answers push success.
- Extend `product/specs/demo-videos.md` under its pulling heading with the user-visible rule: an existing clone whose `origin` is an SSH URL for the resolved repository updates when the token has write access, and its `origin` ends as the canonical HTTPS URL. No command, flag or key binding changes, so no help page changes, and neither documentation tree is edited.

## Preserved behavior

1. A clean shallow existing clone still updates to a newer remote head, stays shallow, and ends with the canonical `origin`; the representative existing test is 'updates a clean shallow clone to a newer remote HEAD and stays shallow' in `scripts/demo-video/repository.test.mjs`, and it guards against the write-check change disturbing the clone, fetch or rewrite path.
2. A failed dry-run push on an existing clone still stops with the access message, fetches nothing, and leaves the clone's `origin` exactly as it was; the representative existing test is 'stops naming the repository when the dry-run push has no write access' in `scripts/demo-video/repository.test.mjs`, and it guards against proving write access by rewriting `origin` before the check.
3. A clone of a different repository still stops untouched as foreign, whatever spelling its `origin` takes; the representative existing test is 'stops untouched for a wrong-origin clone' in `scripts/demo-video/repository.test.mjs`, and it guards against the canonical push target letting a foreign clone through classification.
4. A fresh clone whose dry-run push fails is still left in place shallow at the remote head with the credential pair persisted; the representative existing test is 'leaves a fresh clone in place when the dry-run push has no write access' in `scripts/demo-video/repository.test.mjs`, and it guards against the canonical push target changing the missing-clone path.

## Assumptions

1. `scripts/demo-video/repository.mjs:38` settles that both SSH spellings are accepted repository forms, in `"url.protocol !== 'https:' && url.protocol !== 'ssh:'"` beside the scp-like branch below it, so an `ssh://` origin and a scp-like origin both classify.
2. `scripts/demo-video/repository.mjs:225` settles that `classifyExisting` accepts an existing clone's `origin` when it parses to the resolved owner and name compared case-insensitively, in `"parsedOrigin.owner.toLowerCase() !== repository.owner.toLowerCase()"`, so an SSH origin for the same repository is a usable clone, not a foreign one.
3. `scripts/demo-video/repository.mjs:131` settles the fault: `assertWriteAccess` dry-run pushes to the clone's `origin`, in `"'push', '--dry-run', 'origin', 'HEAD:refs/heads/demo-video-access-check'"`.
4. `scripts/demo-video/repository.mjs:260` settles that the canonical rewrite already exists later in the same branch, in `"'remote', 'set-url', 'origin', repository.url'"`, after the access checks at `scripts/demo-video/repository.mjs:257` and `scripts/demo-video/repository.mjs:258`.
5. `src/workspace/index.ts:185` settles why the SSH transport cannot be used here, in a comment stating the Seatbelt sandbox `"denies ~/.ssh and scrubs SSH_AUTH_SOCK, so SSH can't authenticate there"`, with the workspace clone's own `origin` rewritten to HTTPS at `src/workspace/index.ts:187` for exactly that reason.

## Existing functionality

1. `scripts/demo-video/repository.mjs:124` `assertReadAccess` already proves read access against the canonical URL with `"repository.url"` at `scripts/demo-video/repository.mjs:125`; reuse that same canonical target for the write check.
2. `scripts/demo-video/repository.mjs:260` already rewrites an existing clone's `origin` to `repository.url` after access passes; keep that rewrite, its position after the access checks, and the fetch that follows it unchanged.
3. `scripts/demo-video/repository.test.mjs:80` the `makeRunner` demos `get-url` answer already returns a configured `demosOrigin` instead of the canonical URL; use that seam to spell the existing clone's origin as an SSH URL while the fixture's real clone and fetch still run against the local bare remote.
4. `scripts/demo-video/repository.mjs:252` `resolveRepository` already returns the canonical `url` for the resolved repository on both the setting and derived paths; `assertWriteAccess` already receives that resolved repository, so no new value needs computing.

## Implementation steps

1. In `scripts/demo-video/repository.mjs`, change `assertWriteAccess` so its dry-run push targets `repository.url` instead of `'origin'`, leaving the `--dry-run` push, the `HEAD:refs/heads/demo-video-access-check` refspec, the credential-helper pair supplied by `gitIn` for network calls, and the access refusal message unchanged. The fresh-clone call site and the existing-clone call site both pass the resolved repository, so this one change covers both. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `scripts/demo-video/repository.test.mjs`, add the SSH-origin update case named in the Tests section beside the existing update case, driving `pullDemos` through `makeRunner` with each SSH spelling as the demos origin. Build command: `$janissary/scripts/run.mjs check-diff`.
3. In `product/specs/demo-videos.md`, add the SSH-origin update rule beside the existing pulling passage. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `scripts/demo-video/repository.test.mjs`: 'updates a clean shallow clone whose origin is an SSH URL' — for each origin spelling, scp-like `git@github.com:testowner/testdemos.git` and `ssh://git@github.com/testowner/testdemos.git`, a clean shallow clone behind a newer remote head updates to that head, stays shallow, ends with `origin` at the canonical HTTPS URL, and the recorded dry-run push call's target is the canonical URL and not `origin` (requirement 1); keeping the old `origin` push target fails the push-target assertion, and a push that still travelled over SSH in the sandbox is the failure this case exists to catch.
- The preserved-behavior tests named above must keep passing unchanged, in particular 'stops naming the repository when the dry-run push has no write access', which pins requirement 2's untouched `origin` on a failed write check.

## Out of scope

- Moving the `origin` rewrite ahead of the access checks, restoring a rewritten `origin` after a refusal, or any other change to when the clone is mutated: the canonical push target removes the SSH transport from the check without changing the mutation order.
- Changing which `origin` spellings `classifyExisting` accepts, the read-access check, the fetch, or the fresh-clone path beyond the shared push target.
- Help pages and the user and developer documentation trees: no command, flag or key binding changes, and neither tree is edited by this fix.
- Every other pull-request backlog entry, which stays in `product/backlog/pull-request.md` untouched.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`.
2. Mutation check: temporarily change the dry-run push target in `assertWriteAccess` back to `'origin'`, run `npm --silent run check:diff -- --quiet`, and confirm the new SSH-origin case fails on its recorded push-target assertion while the preserved cases still pass; restore the canonical target and confirm the check is green again. The change is incomplete if an SSH-origin clone still refuses at the write check with the access message while the token has write access, or if a failed write check leaves the clone's `origin` rewritten.
