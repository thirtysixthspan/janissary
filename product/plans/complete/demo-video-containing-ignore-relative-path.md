# Pin the containing-repository ignore for a root below the worktree root and an exclude without a trailing newline

**Complexity: 1/10** — 0 added production lines, 0 production files edited, 2 requirements and 2 scenarios (p=2.76)

## Goal

`pull` must make the containing repository ignore `demos/` even when the project root is not the containing worktree root, and must put the ignore line on its own line when the containing exclude file does not end with a newline. `ensureDemosIgnored` in `scripts/demo-video/repository.mjs` already computes the `demos` path relative to the containing worktree, writes the anchored `/<relative>/` line into the containing exclude file, and inserts a newline separator when existing text does not end with one, but in `scripts/demo-video/repository.test.mjs` every containing case uses a workspace that is the worktree root and exclude files that end with a newline. Hardcoding `/demos/` or appending without the separator therefore passes every case today, while a project root below the worktree root would write the ignore line for the wrong path and leave the cloned `demos/` visible as untracked in the containing repository, and a glued-on exclude line would likewise leave `demos/` unignored. Adding cases for a root in a subdirectory and for an exclude file with no trailing newline discriminates the relative anchored path and the separator logic, so either wrong version cannot pass behind a green suite.

## Requirements

1. Pulling with the project root in a subdirectory of the containing worktree writes `/subdir/demos/` to the containing repository's exclude file, writes no `/demos/` line there, and writes no such line to the `demos/` clone's exclude file, so the containing repository ignores the clone at its actual path. (Backlog entry: "No containing-repository ignore case uses a project root below the worktree root or an exclude file without a trailing newline, so the relative anchored path and the separator logic are never discriminated.")
2. Pulling when the containing exclude file's existing text does not end with a newline puts the anchored line on its own line after that text, preserving the existing text and ending the file with the anchored line and a newline.

## Design decisions

- Make no production change unless a new case fails against the current code: `ensureDemosIgnored` in `scripts/demo-video/repository.mjs` already derives the worktree-relative path, forms the anchored line from it, and inserts the separator only when existing exclude text is non-empty and does not end with a newline, so the gap named by the entry is missing discrimination, not missing behavior.
- Add both cases to the `containing-repository ignore fallback` describe in `scripts/demo-video/repository.test.mjs`, beside the existing top-level cases and through `pullDemos` on an existing clean shallow clone, because the entry names what a `pull` from a subdirectory or from a non-newline-terminated exclude must promise, and `pullDemos` reaches the shared ignore step on that path.
- For the subdirectory case, build the fixture from `makeWorkspace` and `cloneInto` under a `subdir` directory of that workspace and pull from the subdirectory: the containing exclude gains exactly the line `/subdir/demos/`, gains no `/demos/` line, and the clone's own exclude gains no `/subdir/demos/` line, and the containing repository's status stays clean because the actual clone path is ignored.
- For the separator case, replace the containing exclude file's text with a single line of existing text holding no trailing newline before pulling from the worktree root, then assert the file is exactly that text, a newline, `/demos/` and a trailing newline: appending without the separator glues the anchored line onto the existing text and fails the exact-content assertion, while the current separator logic passes.
- State the rules in `product/specs/demo-videos.md` under its pulling heading: a root below the containing worktree root gets the ignore line for its path relative to that root, and existing exclude text without a trailing newline keeps the new line on its own line. No command, flag or key binding changes, so no help page changes, and neither documentation tree is edited.

## Preserved behavior

1. A root at the worktree root still writes the anchored line only to the containing exclude file, leaves the clone's exclude and tracked files unchanged, and keeps the containing status clean; the representative existing test is 'writes the anchored line only to the containing exclude file' in `scripts/demo-video/repository.test.mjs`, and it guards against the subdirectory case being satisfied by writing the relative line to the clone's exclude or by hardcoding the subdirectory path.
2. An already ignored `demos/` still gains no duplicate anchored line; the representative existing test is 'adds no duplicate line when demos/ is already ignored' in `scripts/demo-video/repository.test.mjs`, and it guards against the separator case being pinned by appending a second line after a newline-terminated exclude that already carries it.
3. A root in no Git worktree still skips the ignore step entirely; the representative existing test is 'skips the ignore step when the root is in no Git worktree' in `scripts/demo-video/repository.test.mjs`, and it guards against the subdirectory case turning a below-root path into a skip or an error.
4. A containing repository that already tracks `demos/` still stops with the pinned tracked message and leaves the exclude file unchanged; the representative existing test is 'stops when the containing repository already tracks demos/' in `scripts/demo-video/repository.test.mjs`, and it guards against the new cases being pinned by weakening the tracked-path refusal.

## Assumptions

1. `scripts/demo-video/repository.mjs:150` settles that the ignore path is already relative to the containing worktree, in `"const relative = path.relative(worktree, path.join(rootReal, 'demos')).split(path.sep).join('/');"`.
2. `scripts/demo-video/repository.mjs:168` settles that the written line is already anchored on that relative path, in `"const anchored = \`/${relative}/\`;"`.
3. `scripts/demo-video/repository.mjs:171` settles that the separator is already inserted only for non-empty existing text without a trailing newline, in `"const separator = existing.length > 0 && !existing.endsWith('\\n') ? '\\n' : '';"`, with the write at `:172` appending the anchored line and a newline after it.
4. `scripts/demo-video/repository.test.mjs:658` settles that the existing containing cases all pull from the worktree root, in `"it('writes the anchored line only to the containing exclude file', () => {"` with the workspace as both root and worktree.

## Existing functionality

1. `scripts/demo-video/repository.mjs:135` `ensureDemosIgnored` resolves the containing worktree, skips outside paths, honours an already-ignored path and the tracked-path refusal, and writes the anchored line to the containing exclude file only; pin its relative path and separator in place through `pullDemos` instead of changing it.
2. `scripts/demo-video/repository.mjs:249` `pullDemos` calls `ensureDemosIgnored` on both the existing-clone path at `:259` and the fresh-clone path at `:282`; the new cases exercise the existing-clone path beside the current containing cases.
3. `scripts/demo-video/repository.test.mjs:122` `makeBareRemote`, `:137` `makeWorkspace`, and `:145` `cloneInto` build the local bare remote, the containing workspace repository, and a shallow `demos/` clone inside a given root; the subdirectory case reuses `cloneInto` under a subdirectory of the workspace rather than adding a new harness.
4. `product/specs/demo-videos.md:29` 'Pulling the demo repository' already states the successful-pull rules for the demo repository; add the relative anchored path and separator rules there beside them.

## Implementation steps

1. In `scripts/demo-video/repository.test.mjs`, add the subdirectory-root and no-trailing-newline cases named in the Tests section to the `containing-repository ignore fallback` describe. If any new case fails against the current logic, fix `ensureDemosIgnored` in `scripts/demo-video/repository.mjs` minimally so the anchored line names the worktree-relative `demos` path and lands on its own line. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `product/specs/demo-videos.md`, add to the pulling passage that a root below the containing worktree root is ignored by the line for its relative `demos` path, and that a containing exclude file whose text does not end with a newline gains the anchored line on its own new line. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `scripts/demo-video/repository.test.mjs`: 'writes the anchored subdir line only to the containing exclude file when the root is below the worktree root' — a shallow clone at `subdir/demos/` of a workspace whose worktree root is the workspace pulls from `subdir` as `current`, the containing exclude contains `/subdir/demos/` and no `/demos/` line, the clone's exclude contains no `/subdir/demos/` line, and the containing status is clean (requirement 1); hardcoding `/demos/` fails the containing-line and status assertions.
- `scripts/demo-video/repository.test.mjs`: 'puts the anchored line on its own line when the containing exclude has no trailing newline' — a shallow clone at the worktree root pulls as `current` after the containing exclude is replaced with existing text holding no trailing newline, and the file afterwards is exactly that text, a newline, `/demos/` and a newline (requirement 2); appending without the separator glues the line onto the existing text and fails the exact-content assertion.
- The preserved-behavior tests named above must keep passing unchanged, in particular the top-level anchored-line case, the no-duplicate case, the no-worktree skip, and the tracked-path refusal.

## Out of scope

- Changing the ignore location, the already-ignored check, the tracked-path refusal, or the anchored-line form: the current logic already states the promised behavior, and the entry names only the missing discrimination.
- A fresh-clone subdirectory or separator case: `pullDemos` reaches the same `ensureDemosIgnored` from both branches, and the existing-clone path is the one the current containing cases pin.
- Help pages and the user and developer documentation trees: no command, flag or key binding changes, and neither tree is edited by this fix.
- Every other pull-request backlog entry, which stays in `product/backlog/pull-request.md` untouched.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`.
2. Mutation check: temporarily hardcode the anchored line to `/demos/` in `ensureDemosIgnored`, run `npm --silent run check:diff -- --quiet`, and confirm exactly the subdirectory case fails while the top-level and separator cases still pass; restore the relative anchored line. Then temporarily remove the separator so existing exclude text is written back with no inserted newline, rerun the check, and confirm exactly the no-trailing-newline case fails; restore the separator and confirm the check is green again. The change is incomplete if a hardcoded `/demos/` line passes the subdirectory case or if a glued-on line passes the separator case.
