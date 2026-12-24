# Allow zsh heredocs in the sandbox

**Complexity: 2/10** — 3 added lines, 2 files, 3 requirements (p=3.92).

## Goal

Let a shell command use a heredoc inside a confined workspace. zsh, the default macOS shell and the one harnesses commonly run commands with, writes each heredoc to a temporary file named from `TMPPREFIX`. That variable defaults to `/tmp/zsh`, and zsh ignores `TMPDIR` for this purpose. The sandbox denies writes to `/tmp`, so every heredoc in a workspaced zsh fails with `can't create temp file for here document: operation not permitted`. The system bash and sh are unaffected.

## Requirements

1. A zsh heredoc works inside a confined workspace: “allow heredocs in the sandbox”.
2. The temp file prefix lands in the private temp directory of the spawn, including an explicitly chosen one, and replaces any inherited `TMPPREFIX`. This follows from “in the sandbox”, since that directory is the one the sandbox makes writable for scratch files.
3. Commands run by a Codex harness receive the prefix through the standard project configuration, in new and refreshed projects. Without it, “allow heredocs in the sandbox” would not hold for Codex.

## Design decisions

- Set `TMPPREFIX` to a `zsh` prefix inside the same private temp directory that `TMPDIR` names. That directory is already readable and writable, so the Seatbelt profile stays as it is. See assumption 1.
- Do not allow writes to `/tmp/zsh*`. That would open a location shared with processes outside the workspace.
- Set the variable only on a confined spawn, beside `TMPDIR`. An unconfined spawn can already write to `/tmp`.
- Add `TMPPREFIX` to the Codex include filters, because Codex drops variables that its allowlist does not name.

## Preserved behavior

1. Writes outside the workspace stay denied. A confined process must never gain a new writable path from this change. Pinned by `denies writing outside the workspace` in `src/sandbox/live.sandbox.test.ts`.
2. `TMPDIR` keeps naming the private temp directory and must never fall back to the inherited one. Pinned by `sets TMPDIR to the workspace-adjacent temp dir` in `src/sandbox/harness-spawn.test.ts`.

## Assumptions

1. The profile already lets a confined process write to its private temp directory: `src/sandbox/profile.ts:75`, `(subpath (param "TMPDIR"))`.
2. The Codex filters are an allowlist: `.codex/config.toml:4`, `Include filters form an allowlist`.

## Existing functionality

1. The confined spawn already sets the temp directory: `src/sandbox/harness-spawn.ts:161`, `scrubbed.TMPDIR = tmpDir`.
2. The Codex allowlist sits under `[shell_environment_policy.filters]` in `.codex/config.toml`, and `src/project/init.ts:22`, `CONFIG_DIRS`, names that directory as one copied into projects.

## Implementation steps

1. In `src/sandbox/harness-spawn.ts`, have `confinedHarnessSpawn` set `TMPPREFIX` next to `TMPDIR`, with a short comment saying why zsh needs its own variable. Add its tests. Run `$janissary/scripts/run.mjs check-diff`.
2. Include `TMPPREFIX` in `.codex/config.toml` and extend the filter test in `src/project/init.test.ts`. Run `$janissary/scripts/run.mjs check-diff`.
3. Update `product/specs/sandbox.md`, `product/specs/workspaced-agent.md`, and the two user pages that list these variables, `workspacing.md` and `workspaced-agent.md` in `documentation/user-documentation/advanced-agents/`. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/sandbox/harness-spawn.test.ts`: the prefix sits inside the default temp directory and replaces an inherited value, and it follows an explicit temp directory (requirement 2).
- `src/sandbox/live.sandbox.test.ts`: a confined `/bin/zsh` writes a heredoc to a file (requirement 1).
- `src/project/init.test.ts`: the Codex filters include `TMPPREFIX` in a new project and an existing one (requirement 3).

## Out of scope

- Any change to what the sandbox can read or write.
- The end-to-end browser child, which runs no shell.
- Sessions that are already open. They keep the environment they started with.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. On a host that can apply a Seatbelt profile, run `npm run test:sandbox`. In a new workspaced shell tab, run a `cat` heredoc in zsh and expect it to print its text. The failure looks like `can't create temp file for here document: operation not permitted`.
