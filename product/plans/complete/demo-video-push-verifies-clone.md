# Verify demos/ is a demo-repository clone before demo-video push

**Complexity: 3/10** — ~20 added production lines in 1 file, 5 requirements and 4 scenarios (p=4.41)

## Goal

`demo-video push` must prove that `demos/` is the demo repository's own shallow clone before it copies, commits or pushes anything, so waiting narration and captions can never land in the containing project repository through a plain `demos/` directory or be published to an unrelated clone sitting at `demos/` merely because that directory happens to be a clean git work tree.

## Requirements

1. With a plain `demos/` directory inside the containing project — no clone of its own at that path, however clean and ignored the containing repository is — `push` refuses before copying anything, naming the resolved demo repository, leaving the plain directory, the waiting files in `temp/` and the containing repository untouched, and making no commit and no push. (Backlog entry: "Push never verifies that demos/ is a clone of the demo repository, so a plain directory or a wrong-origin clone is committed to and pushed to its own origin.")
2. With a shallow clone at `demos/` whose `origin` is a different repository from the resolved demo repository, `push` refuses before copying anything with the same naming, leaving the clone, both remotes and the waiting files untouched, and making no commit and no push.
3. With a full, non-shallow clone of the demo repository at `demos/`, `push` refuses before copying anything with the same naming, because the clone `pull` manages is shallow; leaving it untouched and pushing nothing.
4. With a shallow clone of the resolved demo repository at `demos/`, `push` behaves exactly as before: it copies only the waiting clips the current script uses and a waiting captions file, stages only those destinations, makes at most one commit, pushes `HEAD` to `origin` once, prints the pushed paths, and on a rerun with nothing changed prints `nothing to push` with no commit and no push.
5. A missing `demos/`, a dirty correct clone, a needed clip in neither place, and a failed push keep their existing refusals and restoration: nothing is copied on a refusal, the dirty message still says before pushing, and a failed push still restores the clone to its starting commit with the waiting files left in `temp/`.

## Design decisions

- In `scripts/demo-video/repository.mjs`, resolve the demo repository in `pushDemos` with the existing `resolveRepository` — the `JANISSARY_DEMOS_REPOSITORY` setting over the project origin, exactly as `pullDemos` resolves it — after the existing missing-`demos/` refusal, so the identity check compares against the same repository `pull` would clone or update.
- Extract the clone-identity part of `classifyExisting` into one shared verification used by both `pullDemos` and `pushDemos`: `demos/` must be inside a work tree, must be that work tree's own root (`--show-toplevel`, compared by real path as `ensureDemosIgnored` already compares paths), must be shallow, its parsed `origin` must equal the resolved repository case-insensitively, and `HEAD` must resolve. Read that origin as configured, with `config --get remote.origin.url`, not with `remote get-url`, because `get-url` expands any `url.<base>.insteadOf` transport rewriting into the URL it would actually talk to, which is not the repository identity the clone was configured from. Every identity failure throws the existing foreign message, `demos/ is not a shallow clone of <repository>. Leaving it untouched.`, which names the resolved repository and states that nothing was disturbed.
- Keep the pull-only remainder of `classifyExisting` — the upstream branch, the before-pulling dirty message and the unpushed-commits refusal — exclusive to `pullDemos`, and keep `pushDemos`'s own dirty check with its existing before-pushing message after the identity check. Push publishes `HEAD`, so an upstream is not part of proving which repository `demos/` belongs to, and an unpushed commit in the correct clone is published by the push itself rather than refused by it.
- Leave everything after the preflight unchanged in `pushDemos`: only waiting enumerated clips and a waiting captions file are copied, only their destinations are staged, at most one commit is made, `git push origin HEAD` runs once with no force, and a failure restores the clone to the identity check's starting `HEAD` SHA. A refused identity therefore leaves neither a copy nor a commit anywhere, which is what requirements 1–3 promise.
- Cover the behaviour in `scripts/demo-video/repository.test.mjs` beside the existing push cases, using the runner's existing demos-origin seam for the wrong-origin case and an ignored plain directory inside a committed containing workspace for the plain case, so each new case fails against the old preflight for its own reason: the plain directory used to pass `is-inside-work-tree`, `HEAD` and cleanliness through the containing repository, and the wrong-origin clone used to pass all four old checks.
- Adapt the real-runner push fixture in `scripts/demo-video.test.mjs` the way the pull fixture already works: spell the clone's `origin` as the scp-like canonical URL, set `JANISSARY_DEMOS_REPOSITORY`, and map that origin onto the local bare remote with a `GIT_CONFIG_GLOBAL` `insteadOf` entry in the subprocess, so the real `git remote get-url` parses to the resolved repository while the `origin` push still lands on the local bare remote.
- Extend `product/specs/demo-videos.md` in its pushing section with the refusal rule. No command, flag or key binding changes, so no help page changes, and neither documentation tree is edited.

## Preserved behavior

1. A waiting clip is still committed and pushed to a shallow clone of the bare remote containing only that path, with the narration-only subject; the representative existing test is 'commits and pushes an in-use waiting clip with no captions waiting, containing only that path' in `scripts/demo-video/repository.test.mjs`, and it guards against the identity check refusing the clone `pull` creates.
2. A dirty correct clone still refuses naming the first dirty file with the before-pushing message, with the clone and `temp/` untouched; the representative existing test is 'refuses a dirty clone with the dirty file, the clone, and temp/ all untouched' in `scripts/demo-video/repository.test.mjs`, and it guards against the shared identity check swallowing or rewording push's dirty refusal.
3. A failed push still restores the clone to its starting commit, clean, with the waiting files in `temp/` and the bare remote unchanged; the representative existing test is 'restores the clone and fails when the push fails, leaving the waiting files in temp/' in `scripts/demo-video/repository.test.mjs`, and it guards against the identity extraction disturbing the copy, stage, commit, push or restore path.
4. `pull` still refuses a wrong-origin clone, a plain `demos/` directory and a full clone untouched with the foreign message, and still updates a correct shallow clone; the representative existing test is 'stops untouched for a wrong-origin clone' in `scripts/demo-video/repository.test.mjs`, and it guards against extracting the shared identity from `classifyExisting` changing pull's classification, messages or order.

## Assumptions

1. `scripts/demo-video/repository.mjs:278` settles that a managed `demos/` clone is shallow, in `"'clone', '--depth', '1', repository.url, demosDirectory"` in `pullDemos`, echoed by the fetch at `scripts/demo-video/repository.mjs:264` in `"'fetch', '--depth', '1', 'origin', classification.branch"`.
2. `scripts/demo-video/repository.mjs:225` settles how an origin proves the repository, in `"parsedOrigin.owner.toLowerCase() !== repository.owner.toLowerCase()"` (with the name compared the same way on that line), so push reuses parsed, case-insensitive equality rather than string equality of URLs.
3. `scripts/demo-video/repository.mjs:294` settles the fault: `pushDemos` checks only `"['rev-parse', '--is-inside-work-tree']"` at `scripts/demo-video/repository.mjs:294`, a resolvable `HEAD` at `scripts/demo-video/repository.mjs:297`, and cleanliness at `scripts/demo-video/repository.mjs:302`, none of which names the resolved repository or the work tree root.
4. `scripts/demo-video/repository.mjs:51` settles that `resolveRepository` returns `repository` and `url` for both the setting branch at `scripts/demo-video/repository.mjs:56` and the derived branch at `scripts/demo-video/repository.mjs:63`, so push can resolve before any git call inside `demos/`.
5. `scripts/demo-video/repository.mjs:139` settles the real-path comparison pattern for a work tree root, in the `realpathSync` normalisation of the `--show-toplevel` result at `scripts/demo-video/repository.mjs:140` beside the same normalisation for the workspace root at `scripts/demo-video/repository.mjs:146`.
6. `scripts/demo-video.test.mjs:91` settles the real-runner spelling for a matching clone origin, in `"git(demos, ['remote', 'set-url', 'origin', PULL_SCP_ORIGIN])"`, with the local transport mapping at `scripts/demo-video.test.mjs:100` in `"insteadOf = ${PULL_CANONICAL_URL}"`.

## Existing functionality

1. `scripts/demo-video/repository.mjs:218` `classifyExisting` already checks being inside a work tree, shallowness at `scripts/demo-video/repository.mjs:221`, parsed origin equality at `scripts/demo-video/repository.mjs:225`, and a resolvable `HEAD` at `scripts/demo-video/repository.mjs:226`; extract exactly those checks, plus the work-tree-root check of assumption 5, into the shared identity verification both entry points call.
2. `scripts/demo-video/repository.mjs:112` `gitIn` already runs every git call in a directory as an argument array; use it for the new `--show-toplevel` call and keep `push`'s in-`demos/` calls on it.
3. `scripts/demo-video/repository.test.mjs:97` the `makeRunner` demos origin seam already answers a configured `demosOrigin` for origin reads inside `demos/`; extend that seam to the configured-origin read the shared verification uses, to spell a wrong origin while the fixture clone itself really comes from the other bare remote, as 'stops untouched for a wrong-origin clone' already does for pull.
4. `scripts/demo-video.test.mjs:88` `clonePullDemos` already rewrites a local clone's origin to the scp-like canonical spelling; apply the same rewrite in the push fixture and reuse the `PULL_REPOSITORY`, `PULL_CANONICAL_URL` and `PULL_SCP_ORIGIN` constants instead of adding push-specific ones.

## Implementation steps

1. In `scripts/demo-video/repository.mjs`, extract the identity checks named in Existing functionality 1 from `classifyExisting` into a shared verification returning the clone's `HEAD` SHA, adding the own-work-tree-root check, and keep `classifyExisting`'s upstream, dirty and unpushed remainder and messages for `pullDemos` unchanged apart from calling the shared verification. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In the same file, change `pushDemos` so that after the missing-`demos/` refusal it resolves the repository and runs the shared identity verification, then keeps its existing dirty refusal and uses the verified `HEAD` SHA as the starting SHA for restoration; remove the replaced inside-work-tree, `HEAD` and status-success checks it supersedes, leaving the copy, stage, commit, push and restore path untouched. Build command: `$janissary/scripts/run.mjs check-diff`.
3. In `scripts/demo-video/repository.test.mjs`, add the plain-directory, wrong-origin and full-clone push refusal cases named in the Tests section inside the push describe block. Build command: `$janissary/scripts/run.mjs check-diff`.
4. In `scripts/demo-video.test.mjs`, adapt the push fixture and its runner helper as Design decisions describe, leaving the successful-push and rerun assertions unchanged. Build command: `$janissary/scripts/run.mjs check-diff`.
5. In `product/specs/demo-videos.md`, state the new refusal in the pushing section. Build command: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. **Command output.** A refused identity prints the single foreign line naming the resolved demo repository and exits non-zero through the existing push error path, copies nothing, and prints no pushed paths and no token. Every other push output — one line per pushed file, `nothing to push`, and the existing refusal and failed-push lines — is unchanged.

## Tests

- `scripts/demo-video/repository.test.mjs`: 'refuses before copying for a plain demos/ directory inside the containing repository' — the containing workspace ignores `demos/` and `temp/` and is committed clean, `demos/` holds a kept file, a waiting clip sits in `temp/`, and the push stops with the foreign message naming `testowner/testdemos`, the kept file and waiting clip intact, no clip under `demos/`, the containing `HEAD` unchanged, and no recorded push (requirement 1); against the old preflight this fixture is clean, ignored and resolvable through the containing repository, so the old code copies and commits instead of refusing.
- `scripts/demo-video/repository.test.mjs`: 'refuses before copying for a wrong-origin demos/ clone' — a shallow clone of a different bare remote with the runner answering another repository's origin stops with the foreign message, the clone and both bare remotes unchanged, no clip copied, the waiting clip still in `temp/`, and no recorded push (requirement 2); dropping the parsed-origin equality from the identity verification lets this case copy and push.
- `scripts/demo-video/repository.test.mjs`: 'refuses before copying for a full non-shallow demos/ clone' — a full clone of the intended bare remote stops with the foreign message, nothing copied, the waiting clip still in `temp/`, and no recorded push (requirement 3); dropping the shallowness check lets this case copy and push.
- `scripts/demo-video.test.mjs`: the existing successful real-runner push case keeps its assertions — one pushed path line, the bare remote moved with only that path under the narration subject, the unused clip left in `temp/`, then `nothing to push` on the rerun — now through the adapted fixture, proving the identity check accepts the clone shape a real `pull` leaves behind (requirement 4).
- The preserved-behavior tests named above must keep passing unchanged, in particular the dirty-clone push case, which pins requirement 5's before-pushing wording after the identity check.

## Out of scope

- Requiring an upstream, refusing unpushed commits, fetching, or re-running `pull`'s prerequisite, read-access, write-access or credential steps from `push`: identity is the only new preflight, as the source subplan already decided for push.
- Changing the push transport, commit subjects, staged paths, restore-on-failure behaviour, or which origin spellings `parseGitHubRepository` accepts.
- Every other pull-request backlog entry, which stays in `product/backlog/pull-request.md` untouched.
- Help pages and the user and developer documentation trees: no command, flag or key binding changes, and neither tree is edited by this fix.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`.
2. Mutation check: temporarily remove the parsed-origin equality from the shared identity verification, run `npm --silent run check:diff -- --quiet`, and confirm the new wrong-origin push case fails while the plain and full cases still refuse; then temporarily remove the own-work-tree-root and shallowness checks, rerun, and confirm the plain and full cases fail; restore the verification and confirm the check is green again. The change is incomplete if a plain directory or a wrong-origin clone is copied into, committed to, or pushed to its own origin, or if the adapted real-runner push no longer lands only the in-use clip on the bare remote.
