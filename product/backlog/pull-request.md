<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* Release reads the provenance commit from demos/ without verifying demos/ is a clone of the demo repository, so a plain directory or wrong-origin clone supplies the wrong commit for the release notes.
Severity: 3/10, Risk: 2/10
`releaseDemo` in `scripts/demo-video/release.mjs` reads the notes SHA with `git -C demosDirectory rev-parse HEAD` and checks only that the output is 40 hex characters, never calling `verifyCloneIdentity` from `scripts/demo-video/repository.mjs` as pull and push do, so when `demos/` is a plain directory inside the containing project that command resolves the containing repository's HEAD, and when it is a clone of another repository it resolves that repository's HEAD, and either value is then written as the release notes after the swaps. `scripts/demo-video/release.test.mjs` builds `demos/` only as a real repository at that path, and no case releases with a plain or wrong-origin `demos/`.
The published release's notes name a commit from the wrong repository as the commit the video was built from, so anyone tracing the release back to its source commit is sent to an unrelated history while the release itself reports the same success URL as a correct run.


* No release case makes create, delete-asset, edit, release listing or rollback fail, so those gh failure branches are never discriminated.
Severity: 3/10, Risk: 2/10
This misses *Covers error and empty cases*: `releaseDemo` in `scripts/demo-video/release.mjs` throws distinct gh-wrapped errors when release creation fails, a leftover or old asset deletion fails, the notes edit fails, the release listing after an upload is unreadable, unparseable or missing the uploaded asset, or the rename rollback after a failed rename-into-place itself fails. In `scripts/demo-video/release.test.mjs` the fake gh can fail uploads, corrupt a digest and fail renames aside and into place, and the cases pin those failures with their exact messages and untouched notes; but its create succeeds whenever the release is absent, edit always succeeds, delete-asset fails only for a missing asset the code already checked present, view always returns parseable JSON listing every stored asset, and the rollback rename always succeeds, so none of those failure branches is exercised and deleting their succeeded checks passes every case.
A permission or API failure while creating the release, clearing leftovers, setting the notes or rolling back a rename would be ignored or misreported, leaving a half-replaced release serving new files under old notes (or an old file stranded under its .old name) while the command reports success.

