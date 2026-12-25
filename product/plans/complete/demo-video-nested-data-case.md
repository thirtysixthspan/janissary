# Pin the top-level-only data exemption with a nested data executable case

**Complexity: 1/10** — 0 added production lines, 0 production files edited, 1 requirement and 1 scenario (p=2.32)

## Goal

Close the executable-script coverage gap in `scripts/demo-video/files.test.mjs`: files under the demo's top-level `data` directory are allowed as content, but no existing case places an executable under a nested directory also named `data` below the demo root, so an implementation that skips descent into any directory named `data` at any depth passes every case while letting a runnable script outside the top-level `data` directory escape `demo-video check`.

## Requirements

1. An executable under a nested `data` directory is reported: an executable-bit `sub/data/tool.sh` in the demo directory yields exactly one executable problem, at demo-relative path `sub/data/tool.sh` with message `executable script in demo directory`.

## Design decisions

- Add the one case to the existing executable-scripts cluster in `scripts/demo-video/files.test.mjs`, in the neighboring style: the `write` helper places the file and `checkFiles(demo, [])` returns the problems asserted by exact equality.
- Use `sub/data/tool.sh` so the only distinguishing feature is the nested `data` name: its demo-relative directory is `sub/data`, not the top-level `data`, so the promised result comes from the top-level-only rule and not from the file's name, content, or mode alone.
- Make the file both executable-bit and shebang-bearing, mirroring the allowed `data/run.sh` case, so it is an executable script by either signal the checker uses.
- Change no production code: `collectExecutableProblems` already descends into every directory whose demo-relative path is not exactly `data`.
- State the top-level-only rule in `product/specs/demo-videos.md`, whose checking section does not currently state the executable or `data` rule.

## Preserved behavior

1. Executable and shebang files under the top-level `data` directory, at any depth below it, remain allowed with no problems; the regression guarded against is the new case being read as exempting every `data` directory or as ending the top-level exemption. Representative existing test: `allows executable and shebang files nested under data` in `scripts/demo-video/files.test.mjs`.
2. An executable-bit file outside `data` remains reported at its demo-relative path; the regression guarded against is loosening the outside-`data` rule while adding the new case. Representative existing test: `flags an executable-bit file outside data` in `scripts/demo-video/files.test.mjs`.

## Assumptions

1. The checker descends into every directory except the one whose demo-relative path is exactly `data`: `scripts/demo-video/files.mjs:69` "`if (relativePath !== 'data') walk(fullPath, relativePath);`".
2. An executable problem carries the demo-relative path and the message `executable script in demo directory`: `scripts/demo-video/files.mjs:5` "`const EXECUTABLE_MESSAGE = 'executable script in demo directory';`" and `scripts/demo-video/files.mjs:80` "`problems.push({ path: relativePath, message: EXECUTABLE_MESSAGE });`".
3. Source files under the top-level `data/` directory are allowed as content and are never run, and any file outside `data/` with an executable bit or a leading `#!` is reported: `product/plans/complete/demo-videos-from-prose-script-2-script-check.md:17` "Source files under `data/` are allowed as content and are never run" and `product/plans/complete/demo-videos-from-prose-script-2-script-check.md:37` "reports every file outside `data/` (at any depth under `data/` is allowed and is never run) that has any executable bit set or whose first two bytes are `#!`".

## Existing functionality

1. `collectExecutableProblems` walks the demo directory and skips only the directory whose demo-relative path is exactly `data`: `scripts/demo-video/files.mjs:43` "`function collectExecutableProblems(demoDirectory)`" and `scripts/demo-video/files.mjs:69` "`if (relativePath !== 'data') walk(fullPath, relativePath);`", so a nested `sub/data` directory is descended into and its executable files are reported at `sub/data/...` paths.
2. The allowed case places executable and shebang files at `data/run.sh` and `data/deep/tool` and expects no problems: `scripts/demo-video/files.test.mjs:133` "`it('allows executable and shebang files nested under data', () => {`", which pins the top-level exemption the new case must not disturb.
3. The outside-`data` cases flag `run.sh` and `a/tool.sh`: `scripts/demo-video/files.test.mjs:119` "`it('flags an executable-bit file outside data', () => {`" and `scripts/demo-video/files.test.mjs:160` "`it('reports nested executables sorted by demo-relative path', () => {`", neither placing the executable under a nested directory named `data`.
4. The checking spec section is where the executable rule belongs: `product/specs/demo-videos.md:3` "`### Checking a demo script`".

## Implementation steps

1. Add one case to `scripts/demo-video/files.test.mjs` in the executable-scripts cluster, after `allows executable and shebang files nested under data`: write `sub/data/tool.sh` with a shebang and the executable bit and expect exactly one problem at `sub/data/tool.sh`. No production file changes. Build command: `$janissary/scripts/run.mjs check-diff`.
2. State the rule in the checking section of `product/specs/demo-videos.md`: an executable script in the demo directory is a problem unless it is under the demo's top-level `data` directory, and a nested directory named `data` below another directory does not exempt its files. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `scripts/demo-video/files.test.mjs`: `flags an executable under a nested data directory` (requirement 1) rejects a wrong implementation that skips descent by directory name at any depth, because that implementation returns no problems for `sub/data/tool.sh` while the expected problem at that path comes from the top-level-only rule in Assumption 1. The preserved-behavior tests named above must keep passing unchanged.

## Out of scope

- Any change to `collectExecutableProblems` or other production code in `scripts/demo-video/files.mjs`; the exact-path check already matches the required rule.
- The other entries in `product/backlog/pull-request.md`; this run works the first entry only.
- Help pages: `demo-video` is a shipped script subcommand with no entry in `help/`, so no help page describes it.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`.
2. Manual check: confirm the new case passes by name in the `scripts/demo-video/files.test.mjs` result; then confirm by inspection that an implementation skipping any directory named `data` would report no problem for `sub/data/tool.sh`, which is the visible failure this fix exists to catch. The change is incomplete if the new case passes under that wrong implementation, or if it does not assert the exact problem at `sub/data/tool.sh`.
