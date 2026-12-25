# Accept a demos/ clone whose origin is stored through a url.insteadOf alias

**Complexity: 1/10** — ~10 added production lines in 1 file, 4 requirements and 5 scenarios (p=4.19)

## Goal

A demos clone created through a common `url.insteadOf` shortcut (origin stored as, for example, `gh:testowner/testdemos.git` with `url.https://github.com/.insteadOf` set to `gh:`) must be recognised as a clone of the resolved demo repository by both `demo-video pull` and `demo-video push`, instead of being refused as foreign, while a clone whose expanded origin names a different GitHub repository stays refused untouched.

## Requirements

1. Pulling with an existing shallow `demos/` clone whose configured `origin` is an alias that expands to the resolved demo repository succeeds exactly as a canonical-origin clone does: no foreign refusal, no fetch when already current, and the clone's origin is rewritten to the canonical HTTPS URL as it is for any updated or current clone. (Backlog entry: "A demos clone whose origin is stored through a url.insteadOf alias is refused as foreign, because clone identity reads the raw configured URL while repository resolution reads the expanded one.")
2. Pushing with such an alias-stored clone passes the identity check before copying, copies only the waiting clips and captions it would with a canonical clone, commits and pushes once as before, and prints the pushed paths.
3. When the expanded origin parses as a GitHub repository other than the resolved demo repository, both pull and push keep the existing foreign refusal regardless of the configured spelling: nothing is copied, fetched, committed or pushed, and the clone and waiting files are left untouched.
4. When the expanded origin does not parse as a GitHub repository (for example transport rewriting to a local path), the configured origin still identifies the clone, so the existing real-runner push through a local bare remote keeps landing only the waiting clip on that remote.
5. Every other identity rule (inside a work tree, the work tree's own root, shallow, resolvable `HEAD`) and every other pull and push refusal, message, restore behaviour and output line is unchanged.

## Design decisions

- In `verifyCloneIdentity` in `scripts/demo-video/repository.mjs`, read the clone origin with `remote get-url origin` first — the same read `resolveRepository` already uses for the containing origin — and parse that expanded value. If it parses as a GitHub repository, it is the clone identity and must equal the resolved repository case-insensitively, as today.
- Only when the expanded value does not parse as a GitHub repository, fall back to the configured `remote.origin.url` read that the shared verification uses today, and judge identity by that parsed value. This keeps clones whose `insteadOf` rewriting targets a non-GitHub transport (the local bare remote the real-runner entry push fixture maps the scp-like origin onto) working, while an `insteadOf` that expands to a different GitHub repository can no longer hide behind a matching configured spelling.
- Keep the single shared verification for both entry points: `classifyExisting` for pull and `pushDemos` for push both call it, so the alias rule applies identically to pull and push and no call site changes.
- Cover the behaviour in `scripts/demo-video/repository.test.mjs` through the existing `makeRunner` demos-origin seam, extended with a separate expanded-origin answer so the configured and expanded spellings can differ; the existing wrong-origin and SSH-origin cases keep pinning the unchanged rules beside them.
- Extend `product/specs/demo-videos.md` in its pulling section with the alias rule for both pull and push. No command, flag or key binding changes, so no help page changes, and neither documentation tree under `documentation/` is edited.

## Preserved behavior

1. A shallow clone whose origin is an SSH or scp-like URL for the resolved repository still pulls successfully and has its origin rewritten to the canonical HTTPS URL; the representative existing test is 'updates a clean shallow clone whose origin is an SSH URL' in `scripts/demo-video/repository.test.mjs`, and it guards against the expanded-first read refusing the spellings `parseGitHubRepository` already accepts.
2. The real-runner push still lands only the in-use waiting clip on the local bare remote, prints its path, and prints `nothing to push` on a rerun; the representative existing test is 'prints the pushed file for an in-use clip beside an unused one, then nothing to push on a rerun' in `scripts/demo-video.test.mjs`, and it guards against judging identity only by an expanded non-GitHub transport URL.
3. A wrong-origin clone still refuses untouched for pull, and push still refuses a plain `demos/` directory and a full clone before copying; the representative existing tests are 'stops untouched for a wrong-origin clone' and 'refuses before copying for a wrong-origin demos/ clone' in `scripts/demo-video/repository.test.mjs`, and they guard against the alias handling weakening the foreign refusal.
4. A correct clone still pushes a waiting clip with the narration-only subject and a failed push still restores the clone; the representative existing test is 'commits and pushes an in-use waiting clip with no captions waiting, containing only that path' in `scripts/demo-video/repository.test.mjs`, and it guards against the identity change disturbing the copy, commit, push or restore path.

## Assumptions

1. `scripts/demo-video/repository.mjs:59` settles that repository resolution reads the expanded origin, in `"run('git', ['remote', 'get-url', 'origin'], { cwd: root, env })"` inside `resolveRepository`, so clone identity aligning to that read derives the same repository from an alias-stored origin.
2. `scripts/demo-video/repository.mjs:235` settles the fault: `"['config', '--get', 'remote.origin.url']"` reads the raw configured value inside `verifyCloneIdentity`, and line 237 compares its parsed owner and name case-insensitively, so an alias whose host is not `github.com` never parses.
3. `scripts/demo-video/repository.mjs:245` settles that pull reaches the shared check through `classifyExisting`, in `"const headSha = verifyCloneIdentity(demosDirectory, repository, env, run)"`, and `scripts/demo-video/repository.mjs:312` settles the same for push, in `"const startingSha = verifyCloneIdentity(demosDirectory, repository, env, run)"` inside `pushDemos`, so one change in the shared verification fixes both commands.
4. `scripts/demo-video/repository.test.mjs:97` settles the existing seam that answers origin reads inside `demos/` from `demosOrigin`, with the `get-url` answer at line 100 also keyed on `demosOrigin`, so the seam only needs the expanded answer split out.
5. `scripts/demo-video.test.mjs:140` settles the preserved local-transport shape, in `"insteadOf = ${PULL_SCP_ORIGIN}"` mapping the scp-like origin onto `file://` bare remote for the real-runner push, whose expanded value is not a GitHub URL while the configured origin parses to the resolved repository.

## Existing functionality

1. `scripts/demo-video/repository.mjs:51` `resolveRepository` already reads an origin with `remote get-url` and parses it with `parseGitHubRepository` at line 60; reuse that read inside `verifyCloneIdentity` instead of inventing an expansion of `insteadOf` rules in code.
2. `scripts/demo-video/repository.mjs:227` `verifyCloneIdentity` already owns the work-tree, own-root, shallow, parsed-origin equality and `HEAD` checks and throws the one foreign message; extend only its origin read.
3. `scripts/demo-video/repository.test.mjs:77` `makeRunner` already intercepts origin reads inside `demos/` while delegating every other git call to real git; extend that interception with the expanded-origin answer rather than adding a new fixture style.

## Implementation steps

1. In `scripts/demo-video/repository.mjs`, change only the origin read in `verifyCloneIdentity`: read `remote get-url origin` and parse it; if it does not parse as a GitHub repository, read `config --get remote.origin.url` and parse that instead; then apply the existing case-insensitive equality and foreign refusal unchanged. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `scripts/demo-video/repository.test.mjs`, extend `makeRunner` so its `get-url` answer inside `demos/` can differ from its configured-origin answer, and add the alias pull, alias push and expanded-other-repository pull cases named in the Tests section. Build command: `$janissary/scripts/run.mjs check-diff`.
3. In `product/specs/demo-videos.md`, state the alias rule in the pulling section. Build command: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. **Command output.** Pull and push print exactly what they print today for a correct clone; the only change is that an alias-stored correct clone no longer prints the foreign refusal naming the resolved repository. No new output, flag or key binding appears.

## Tests

- `scripts/demo-video/repository.test.mjs`: 'pulls a clean shallow clone whose origin is stored through an insteadOf alias' — the runner answers the configured origin `gh:testowner/testdemos.git` and the expanded origin as the canonical HTTPS URL, the remote has not advanced, and pull reports `current`, moves nothing, and rewrites the clone origin to the canonical URL (requirement 1); judging identity by the configured spelling alone refuses it as foreign.
- `scripts/demo-video/repository.test.mjs`: 'pushes from a clone whose origin is stored through an insteadOf alias' — the same configured/expanded split with a waiting clip, and push commits and pushes it once with the narration subject and the waiting clip left in `temp/` (requirement 2); judging by the configured spelling alone refuses before copying.
- `scripts/demo-video/repository.test.mjs`: 'stops untouched when the expanded origin names another repository' — the configured origin is the canonical resolved URL but the expanded origin is another GitHub repository, and pull throws the foreign message naming the resolved repository with the clone head unchanged and no fetch recorded (requirement 3); accepting either spelling lets the fetch rewrite begin.
- The preserved-behavior tests named above must keep passing unchanged, in particular the real-runner entry push at `scripts/demo-video.test.mjs:546`, which pins requirement 4's fallback to the configured origin when expansion targets a local path.

## Out of scope

- Rewriting `insteadOf` expansion in code, changing which spellings `parseGitHubRepository` accepts, or changing `resolveRepository`, the pull origin rewrite to the canonical URL, push transport, credential handling or any message wording.
- Every other pull-request backlog entry, which stays in `product/backlog/pull-request.md` untouched.
- Help pages and the user and developer documentation trees: no command, flag or key binding changes, and neither tree is edited by this fix.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` (equivalently `npm --silent run check:diff -- --quiet`).
2. Mutation check: temporarily restore the configured-only origin read in `verifyCloneIdentity`, run `npm --silent run check:diff -- --quiet`, and confirm the new alias pull and alias push cases fail with the foreign refusal while the rest pass; then temporarily judge identity by accepting either spelling, rerun, and confirm the expanded-other-repository case fails; restore the planned read and confirm the check is green again. The change is incomplete if an alias-stored clone of the resolved repository is refused, or if an alias expanding to another GitHub repository is pulled or pushed.
