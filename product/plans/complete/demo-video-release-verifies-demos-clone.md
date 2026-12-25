# Verify demos/ is a demo-repository clone before demo-video release

**Complexity: 3/10** — ~6 added production lines in 2 files, 5 requirements and 5 scenarios (p=4.40)

## Goal

`demo-video release` must prove that `demos/` is the demo repository's own shallow clone before it reads the provenance commit or contacts GitHub, so a plain directory or a clone of another repository can never supply the commit written into the release notes.

## Requirements

1. With a plain `demos/` directory inside the containing project — no clone of its own at that path — `release` refuses before any `gh` call, naming the resolved demo repository, leaving the plain directory, the assembled inputs and the containing repository untouched, publishing nothing and setting no notes. (Backlog entry: "Release reads the provenance commit from demos/ without verifying demos/ is a clone of the demo repository, so a plain directory or wrong-origin clone supplies the wrong commit for the release notes.")
2. With a shallow clone at `demos/` whose `origin` is a different repository from the resolved demo repository, `release` refuses before any `gh` call with the same naming, leaving the clone, the assembled inputs and the release untouched.
3. With a full, non-shallow clone of the demo repository at `demos/`, `release` refuses before any `gh` call with the same naming, because the clone `pull` manages is shallow; leaving it untouched and publishing nothing.
4. With a shallow clone of the resolved demo repository at `demos/`, `release` behaves exactly as before: both assembled inputs are confirmed, the clone's `HEAD` is read before any `gh` call, files are replaced in the existing per-file order, the notes are set to that `HEAD` only after both swaps, and the release URL is returned.
5. A missing assembled input keeps its existing refusal naming its `temp/demos/<name>/` path before any `gh` call, and a missing `demos/` refuses before any `gh` call through the same clone-identity refusal as requirements 1–3, naming the resolved demo repository.

## Design decisions

- In `scripts/demo-video/release.mjs`, replace the hand-rolled `git -C demosDirectory rev-parse HEAD` read and its 40-hex check with the shared clone-identity verification `pull` and `push` already use, exported from `scripts/demo-video/repository.mjs`, called with the already-resolved demo repository after the assembled-inputs check and before any `gh` call. Keep the 40-hex validation and lower-casing of the returned `HEAD`, so the notes value keeps its existing shape and safeguard.
- The shared verification owns every identity rule and its one refusal message, `demos/ is not a shallow clone of <repository>. Leaving it untouched.`: `demos/` must be inside a work tree, must be that work tree's own root, must be shallow, its parsed `origin` must equal the resolved repository case-insensitively, and `HEAD` must resolve. Reusing it means an alias-stored origin for the resolved repository is accepted exactly as `pull` and `push` accept it, and an alias expanding elsewhere is refused.
- Exporting `verifyCloneIdentity` is the only change to `scripts/demo-video/repository.mjs`; `pullDemos` and `pushDemos` keep calling it exactly as before, so their refusals, messages and order are unchanged.
- Update the release fixtures in `scripts/demo-video/release.test.mjs` and `scripts/demo-video.test.mjs` to build `demos/` the way a real `pull` leaves it — a shallow clone whose `origin` is spelled as the resolved repository's GitHub URL — following the existing `clonePullDemos` pattern in `scripts/demo-video.test.mjs`. The existing success, replacement, leftover, upload-failure, digest, rename and missing-input cases keep their assertions unchanged through the adapted fixtures.
- Extend `product/specs/demo-videos.md` in its Releasing a video section with the refusal rule. No command, flag or key binding changes, so no help page changes, and neither documentation tree is edited.

## Preserved behavior

1. A correct shallow clone still releases both files in the exact upload, digest, aside, into-place and delete order with notes set only after both; the representative existing test is 'replaces both files in exact upload, digest, aside, into-place and delete order, setting notes only after both' in `scripts/demo-video/release.test.mjs`, and it guards against the identity check refusing the clone `pull` creates or disturbing the swap order.
2. A missing assembled input still refuses before any `gh` call naming its `temp/demos/<name>/` path; the representative existing test is 'fails before any gh call when the mp4 input is missing' in `scripts/demo-video/release.test.mjs`, and it guards against the identity check running before, or replacing, the inputs check.
3. `pull` still refuses a wrong-origin clone untouched with the foreign message; the representative existing test is 'stops untouched for a wrong-origin clone' in `scripts/demo-video/repository.test.mjs`, and it guards against exporting the shared verification changing pull's classification, messages or order.

## Assumptions

1. `scripts/demo-video/release.mjs:57` settles the fault: `"const headResult = run('git', ['-C', demosDirectory, 'rev-parse', 'HEAD'], { cwd: workspaceRoot, env });"` reads whatever repository `demos/` resolves through, and only the 40-hex check at `scripts/demo-video/release.mjs:59` guards the result.
2. `scripts/demo-video/repository.mjs:227` settles the shared check to reuse, in `"function verifyCloneIdentity(demosDirectory, repository, env, run)"`, already called by `pullDemos` through `classifyExisting` and by `pushDemos` for its starting `HEAD`.
3. `scripts/demo-video/repository.mjs:299` settles that a managed `demos/` clone is shallow, in `"'clone', '--depth', '1', repository.url, demosDirectory"` in `pullDemos`.
4. `scripts/demo-video/repository.mjs:241` settles how an origin proves the repository, in `"parsedOrigin.owner.toLowerCase() !== repository.owner.toLowerCase()"` with the name compared the same way, so release reuses parsed, case-insensitive equality rather than string equality of URLs.
5. `scripts/demo-video.test.mjs:100` settles the real-runner fixture pattern for a matching clone, in `"git(root, ['clone', '--depth', '1', '--quiet', \`file://${remote.bare}\`, demos])"` with the origin respelled at `scripts/demo-video.test.mjs:103` in `"'remote', 'set-url', 'origin', PULL_SCP_ORIGIN"`.

## Existing functionality

1. `scripts/demo-video/repository.mjs:227` `verifyCloneIdentity` already checks being inside a work tree, owning the work-tree root by real path, shallowness at `scripts/demo-video/repository.mjs:234`, parsed origin equality at `scripts/demo-video/repository.mjs:241`, and a resolvable `HEAD`, returning that `HEAD`; export it rather than inventing a release-specific copy.
2. `scripts/demo-video/release.mjs:48` already resolves the demo repository with `resolveRepository`, as `pull` and `push` do, so the identity check compares against the same repository the release is published to.
3. `scripts/demo-video/repository.test.mjs:152` `cloneInto` already builds shallow clones of a local bare remote for pull and push cases; the release fixtures follow the same shallow-clone shape with the origin spelled as the resolved GitHub repository, which suffices because release reads `HEAD` locally and never fetches from `demos/`'s origin.

## Implementation steps

1. In `scripts/demo-video/release.test.mjs` and `scripts/demo-video.test.mjs`, adapt the release fixtures so `demos/` is a shallow clone of a local source repository with its `origin` set to the resolved repository's GitHub URL, keeping every existing assertion unchanged; the old `HEAD` read still passes against the adapted fixture. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `scripts/demo-video/repository.mjs`, export `verifyCloneIdentity` with no behaviour change. In `scripts/demo-video/release.mjs`, import it beside `resolveRepository` and replace the hand-rolled `HEAD` read with the shared verification, keeping the 40-hex validation, lower-casing, the assembled-inputs check before it, and every `gh` call after it unchanged. Build command: `$janissary/scripts/run.mjs check-diff`.
3. In `scripts/demo-video/release.test.mjs`, adapt the missing-`demos/` case to the clone-identity refusal and add the plain-directory, wrong-origin and full-clone refusal cases named in the Tests section. Build command: `$janissary/scripts/run.mjs check-diff`.
4. In `product/specs/demo-videos.md`, state the new refusal in the Releasing a video section, replacing the unreadable-`HEAD` wording with the clone-identity rule and its before-any-`gh` guarantee. Build command: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. **Command output.** A refused identity prints the single foreign line naming the resolved demo repository and exits non-zero through the existing release error path, publishes nothing, sets no notes and prints no token. Every other release output — exactly the release URL on success and one problem line on any other failure — is unchanged.

## Tests

- `scripts/demo-video/release.test.mjs`: 'fails before any gh call for a plain demos/ directory inside the containing repository' — the workspace root is a committed repository with a distinct `HEAD`, `demos/` is a plain directory holding a kept file inside it, and release stops with the foreign message naming `owner/demos-test`, no recorded `gh` call, notes unchanged, old release assets serving, the kept file intact and the containing `HEAD` unchanged (requirement 1); against the old read this fixture supplied the containing repository's `HEAD` and proceeded to publish, so the case fails without the fix for its own reason.
- `scripts/demo-video/release.test.mjs`: 'fails before any gh call for a shallow clone of another repository' — the shallow fixture clone's origin is respelled to another GitHub repository, release stops with the foreign message, no recorded `gh` call, notes unchanged and the clone's `HEAD` unchanged (requirement 2); dropping the parsed-origin equality from the shared verification lets this case publish.
- `scripts/demo-video/release.test.mjs`: 'fails before any gh call for a full non-shallow clone of the demo repository' — a full clone of the same source with the resolved origin stops with the foreign message, no recorded `gh` call, notes unchanged (requirement 3); dropping the shallowness check lets this case publish.
- `scripts/demo-video/release.test.mjs`: the adapted missing-`demos/` case stops before any `gh` call with the foreign message, notes unchanged and old assets serving (requirement 5), and the existing missing-input cases keep passing unchanged.
- `scripts/demo-video/release.test.mjs` and `scripts/demo-video.test.mjs`: the existing success, replacement-order, leftover-clearing, upload-failure, digest-mismatch and rename cases keep their assertions through the adapted shallow-clone fixtures, proving the identity check accepts the clone shape a real `pull` leaves behind (requirement 4).
- The preserved-behavior tests named above must keep passing unchanged, in particular the pull wrong-origin case, which pins the shared verification's existing behaviour after it is exported.

## Out of scope

- Requiring an upstream, a clean clone, fetching, or re-running `pull`'s prerequisite, read-access, write-access or credential steps from `release`: identity is the only new preflight, exactly as for `push`.
- Changing which origin spellings `parseGitHubRepository` accepts, the release swap order, digest handling, notes timing, or any `gh` failure branch.
- Every other pull-request backlog entry, which stays in `product/backlog/pull-request.md` untouched.
- Help pages and the user and developer documentation trees: no command, flag or key binding changes, and neither tree is edited by this fix.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`.
2. Mutation check: temporarily restore the hand-rolled `HEAD` read in `releaseDemo`, run `npm --silent run check:diff -- --quiet`, and confirm the new plain-directory and wrong-origin cases fail while the full-clone case still refuses only if the shallow check remains — then restore the shared verification, temporarily drop its parsed-origin equality, rerun, and confirm the wrong-origin case fails; restore everything and confirm the check is green again. The change is incomplete if a plain directory or a wrong-origin clone can supply the release notes, or if a correct shallow clone no longer releases with its `HEAD` as the notes.
