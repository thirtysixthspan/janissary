# Run a successful pull through the demo-video entry point for each outcome line

**Complexity: 1/10** — 0 added production lines, 0 production files edited, 4 requirements and 4 scenarios (p=3.31)

## Goal

A user running `demo-video pull` sees exactly one success line for the outcome that happened — cloned, updated, or already current — followed by the list of demos found. Today the entry point's printed mapping is never exercised on a successful pull: the only entry pull cases are the extra-argument usage line and a refusal, so swapping the cloned, updated, and current lines or mangling the `Demos:` list would leave every test green while telling the user the wrong thing. This fix adds entry cases that run a real successful `pull` through the runner for each outcome and pins the exact two stdout lines, so the printed feedback is discriminated from the `pullDemos` return values the repository tests already pin.

## Requirements

1. A successful pull of a missing `demos/` through the entry point prints exactly `Cloned testowner/testdemos into demos/` as its first line. (Backlog entry: "No entry case runs a successful pull, so the cloned, updated and current output lines and the Demos list line are never discriminated.")
2. A successful pull of an existing shallow `demos/` that is behind its remote prints exactly `Updated demos/ to the latest commit` as its first line, and not the cloned or current line. (Same backlog entry.)
3. A successful pull of an existing shallow `demos/` already at its remote head prints exactly `demos/ is already current` as its first line, and not the cloned or updated line. (Same backlog entry.)
4. A successful pull prints `Demos: <names>` with the qualifying demo names in sorted, comma-separated order as its second line, or `Demos: none` when no demo directory qualifies. (Same backlog entry, naming the Demos list line.)

## Design decisions

- Make no production change: `runPull` in `scripts/demo-video.mjs` already maps the `pullDemos` result to the pinned lines, and `product/plans/complete/demo-videos-from-prose-script-3-repository-pull.md` already specifies those exact lines, so the gap is only the missing entry coverage. This links requirements 1–4 to the backlog evidence that the repository tests pin `action` and `demos` values but never the printed mapping.
- Run each new case as a real entry subprocess through `scripts/run.mjs demo-video pull` in a fixture workspace, driving the real `pullDemos` against a local bare remote, because the printed lines are the only feedback a pull user sees and only the entry path produces them. Satisfy the prerequisites inside the fixture instead of depending on the host: fake `ffmpeg` and `ffprobe` executables first on `PATH`, a dummy attached-browser endpoint, and a fake Playwright client package at version 1.66.1, none of which launches a browser or records a real endpoint.
- Redirect the canonical repository URL to the local bare remote only for the subprocess, through a fixture `GIT_CONFIG_GLOBAL` file whose `url.<file://bare>.insteadOf` entry replaces `https://github.com/testowner/testdemos.git`, plus `GIT_CONFIG_NOSYSTEM=1`; the clone, read check, dry-run push, and fetch then all stay local with no network or credential helper involved, following the canonical-to-`file://` mapping `makeRunner` already uses in the repository tests.
- For the existing-clone cases, set the fixture clone's `origin` to the scp-like spelling `git@github.com:testowner/testdemos.git` before running pull, because `git remote get-url` expands `insteadOf` and would otherwise report the `file://` bare path, which classification rejects as foreign, while the scp-like spelling is untouched by the HTTPS rewrite and still parses to the resolved owner and name that classification compares.
- Put every fixture artifact — source repo, bare remote, fake tools, fake Playwright package, and gitconfig — under the entry test's per-test temporary root, outside `demos/`, so the existing `afterEach` cleanup removes all of it; the workspace root itself is a plain temporary directory in no Git worktree, so the containing-repository ignore fallback is skipped exactly as it is for a non-repository root.
- State the successful-pull output in `product/specs/demo-videos.md` under its pulling heading: one of the three first lines followed by the `Demos:` line or `Demos: none`. No command, flag, or key binding changes, so no help page changes, and neither documentation tree is edited.

## Preserved behavior

1. `pull` with an extra argument still prints the usage line to stderr, nothing to stdout, and exits non-zero; the representative existing test is 'reports the pull usage line for an extra argument' in `scripts/demo-video.test.mjs`, and it guards against the new success wiring swallowing the argument check.
2. `pull` with no resolvable repository still prints the pinned no-default refusal to stdout and exits non-zero; the representative existing test is 'prints the no-demo-repository refusal for pull when origin cannot give a default' in `scripts/demo-video.test.mjs`, and it guards against a successful-pull fixture setup leaking into the refusal path.
3. `pullDemos` still returns the cloned action with its demos list for a missing clone; the representative existing test is 'shallow-clones a missing demos/ at the bare remote HEAD with the credential pair' in `scripts/demo-video/repository.test.mjs`, and it guards against the entry cases passing while the underlying clone result changes meaning.
4. `pullDemos` still returns the updated action and moves a behind clone to the newer head; the representative existing test is 'updates a clean shallow clone to a newer remote HEAD and stays shallow' in `scripts/demo-video/repository.test.mjs`, and it guards against the updated entry line being pinned to a result the repository layer no longer returns.
5. `pullDemos` still returns the current action at the remote head; the representative existing test is 'reports current and moves nothing on a rerun at the remote HEAD' in `scripts/demo-video/repository.test.mjs`, and it guards against the current entry line being pinned to a result the repository layer no longer returns.

## Assumptions

1. `scripts/demo-video/repository.mjs:41` settles that the scp-like spelling is an accepted repository form, in `"const match = /^(?:[^@/\\s:]+@)?([^/:\\s]+):(.*)$/.exec(value)"`, so a fixture origin spelled `git@github.com:testowner/testdemos.git` parses to the resolved repository.
2. `scripts/demo-video/repository.mjs:225` settles that classification compares the parsed owner and name case-insensitively, in `"parsedOrigin.owner.toLowerCase() !== repository.owner.toLowerCase()"`, so the scp-like fixture origin is a usable clone rather than a foreign one.
3. `scripts/e2e/session.mjs:32` settles that the attached-browser prerequisite needs only both variables present, in `"if (!endpoint || !clientPath)"`, so a dummy endpoint value satisfies it without launching a browser.
4. `scripts/demo-video/repository.mjs:87` settles that the tool prerequisites are bare `ffmpeg`/`ffprobe` presence checks through the runner, in `"for (const tool of ['ffmpeg', 'ffprobe'])"`, so fake executables first on `PATH` satisfy them.
5. `scripts/demo-video/repository.mjs:136` settles that a root in no Git worktree skips the ignore fallback, in `"if (!succeeded(topLevel) || stdoutOf(topLevel).trim() === '') return;"`, so a plain temporary workspace root needs no containing repository.

## Existing functionality

1. `scripts/demo-video.mjs:76` `runPull` already maps the result action to the first line, in `"result.action === 'cloned' ? \`Cloned ${result.repository} into demos/\`"` with the updated and current spellings beside it; pin that mapping through the entry point instead of changing it.
2. `scripts/demo-video.mjs:78` already prints the second line, in `"result.demos.length > 0 ? \`Demos: ${result.demos.join(', ')}\` : 'Demos: none'"`; the empty-list case pins the `none` side of that branch.
3. `scripts/demo-video/repository.mjs:285` `pullDemos` already returns the mapped values, in `"return { action, demos: listDemos(demosDirectory), name: repository.name, owner: repository.owner, repository: repository.repository }"`; the new entry cases consume those values end to end.
4. `scripts/demo-video/repository.test.mjs:75` `makeRunner` already maps the canonical URL to a local bare remote for clones, in `"arg === CANONICAL_URL ? \`file://${config.bare}\` : arg"`, and likewise for fetches at `:77`; the entry fixture reaches the same destination through git's own `insteadOf` rewriting because the subprocess has no injected runner.
5. `scripts/demo-video/repository.test.mjs:103` `makeBareRemote` already builds the bare-remote fixture shape with an initial-branch master push; reuse that shape under the entry test's temporary root.
6. `scripts/git-fixture.mjs:23` `git` and `:32` `commitFiles` already run scratch repositories with a scrubbed environment and fixed identity; use them to build the source repo, bare remote, and existing clones.
7. `scripts/check-diff.test.mjs:40` already writes fake `/bin/sh` executables for tools a subprocess needs on `PATH`, in `"writeFileSync(file, \`#!/bin/sh\\n${body}\\n\`, { mode: 0o755 })"`; follow that precedent for the fake `ffmpeg` and `ffprobe`.

## Implementation steps

1. In `scripts/demo-video.test.mjs`, import the scratch-repo helpers from `scripts/git-fixture.mjs` and add fixture builders under the existing per-test temporary root: a source repo and bare remote holding named demo files, fake `ffmpeg`/`ffprobe` executables, a fake Playwright package at 1.66.1, a `GIT_CONFIG_GLOBAL` file rewriting the canonical test repository URL to the bare remote, and an existing-clone builder that shallow-clones the bare remote into `demos/` and spells its `origin` in scp-like form. Add a pull runner helper that spawns the entry point with those settings in the environment and a generous timeout. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In the same file, add the four entry pull cases named in the Tests section beside the existing pull usage and refusal cases, each asserting the exact two stdout lines, empty stderr, and a zero exit. Build command: `$janissary/scripts/run.mjs check-diff`.
3. In `product/specs/demo-videos.md`, add the successful-pull output rule under the pulling heading. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `scripts/demo-video.test.mjs`: 'prints the cloned line and the Demos list for a successful pull' — no `demos/` exists, the bare remote holds `alpha/script.md` and `beta/script.md`, and stdout is exactly the cloned line for `testowner/testdemos` followed by `Demos: alpha, beta` (requirements 1 and 4).
- `scripts/demo-video.test.mjs`: 'prints the updated line and the Demos list for a successful pull' — an existing shallow clone is behind a remote that gained `beta/script.md`, and stdout is exactly the updated line followed by `Demos: alpha, beta` (requirements 2 and 4).
- `scripts/demo-video.test.mjs`: 'prints the current line and the Demos list for a successful pull' — an existing shallow clone sits at the remote head, and stdout is exactly the current line followed by `Demos: alpha, beta` (requirements 3 and 4).
- `scripts/demo-video.test.mjs`: 'prints Demos: none when a successful pull finds no demos' — the bare remote holds only `README.md`, and stdout is exactly the cloned line followed by `Demos: none` (requirement 4).
- The preserved-behavior tests named above must keep passing unchanged, in particular the pull usage and no-default refusal entry cases.

## Out of scope

- Changing the printed spellings, the `pullDemos` result values, or any repository-resolution, prerequisite, access, fetch, ignore, or listing behavior: the mapping under test already matches the subplan's pinned lines.
- Injecting a fake `pullDemos` or a fake git runner into the entry point: the cases run the real subprocess and real git against a local bare remote so the whole printed path is exercised.
- Help pages and the user and developer documentation trees: no command, flag, or key binding changes, and neither tree is edited by this fix.
- Every other pull-request backlog entry, which stays in `product/backlog/pull-request.md` untouched.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`.
2. Mutation check: temporarily swap the cloned and updated first-line spellings in `runPull` in `scripts/demo-video.mjs`, run `npm --silent run check:diff -- --quiet`, and confirm the new cloned and updated entry cases fail while the preserved cases still pass; restore the mapping and confirm the check is green again. The change is incomplete if any successful pull prints a first line belonging to a different outcome, or a `Demos:` line that does not match the demos actually present after the pull.
