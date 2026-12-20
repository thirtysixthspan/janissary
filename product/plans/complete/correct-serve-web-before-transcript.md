# Correct the serve-web pull request's "Before" transcript

**Complexity: 1/10** — no production code or files, 8 requirements on one description block (p=3.13)

## Goal

The description of pull request 2664 shows the old failure on a host without python3 as `zsh: command not found: python3`. Master never prints that line. Its serve plugin hands `python3` to node-pty as the terminal's program, so no shell runs, and the failure is whatever the failed exec prints. The block's proof bullet also says only that no test covers the old behavior and names no code. This repair corrects that one transcript line and its proof bullet so a reviewer who checks the before-and-after claim finds what the description says.

## Requirements

1. The first Behavior examples block no longer contains `zsh: command not found: python3` ("replace the `zsh: command not found: python3` line in the first Behavior examples block").
2. The block says what the old launch printed, described per platform because the wording differs ("or with a plain description of it if the wording depends on the platform").
3. The block still says the tab opens, then closes with `Web server "serve" stopped.`
4. The "Before" proof bullet names `SERVER_PROGRAM` in master's `src/plugins/serve/command.ts` and the direct `launch` spawn in `src/tab/plugin-terminals.ts` as the source ("change the "Before" proof bullet so it names `SERVER_PROGRAM` ... and the direct `launch` spawn").
5. The proof bullet keeps its note that no test on the branch exercises the old behavior.
6. The proof bullet keeps its anchor for the stop notice, `is reported on mount and then closed by the client's terminal-exit close` in `src/plugins/serve/close-on-exit.test.ts`.
7. Every other paragraph of the body, the screenshots pinned to `d2b71ff9`, and How to verify stay byte for byte unchanged ("Leave every other paragraph ... byte for byte unchanged").
8. The pull request title is unchanged.

## Design decisions

- Describe the failure per platform rather than quoting one line, because the three launch paths print different things (see Assumptions 3, 4 and 5).
- Edit only the description with `gh pr edit --body-file`, after the push of this plan and the backlog removal, as Step 8 of `ai/tasks/feature/work-pull-request-issue.md` prescribes.
- Change no code, test, or spec, since the entry is about the description alone and master's behavior is already gone from the branch.

## Preserved behavior

None found

## Assumptions

1. `src/plugins/serve/command.ts:6` on master holds `const SERVER_PROGRAM = 'python3';`, and `startServer` passes it as `shell: SERVER_PROGRAM` at line 34.
2. `src/tab/plugin-terminals.ts:108` on master passes `{ shell: options.shell, args: options.args ?? [] }` to `pty.spawn` as the launch, so `spawnPty` in `src/pty.ts:62` uses `launch?.shell` as the program and runs no shell around it.
3. On macOS, node-pty 1.1.0 starts every program through its spawn helper; `node_modules/node-pty/src/unix/spawn-helper.cc:21` calls `execvp(file, argv); return 1;` and prints nothing. Spawning a missing program through node-pty on this macOS host gave an empty transcript and exit code 1.
4. On Linux, the forked child in `node_modules/node-pty/src/unix/pty.cc:441` calls `perror("execvp(3) failed.");`, which writes `execvp(3) failed.: No such file or directory` to the terminal.
5. A workspaced shell runs `sandbox-exec`, which exists, so the failed exec is `sandbox-exec`'s own `execvp()` of `python3`, reported on stderr. `executableAccess` in master's `src/sandbox/harness-spawn.ts:81` falls back to a placeholder path for a missing command instead of refusing the spawn. The exact `sandbox-exec` wording could not be captured here, because this workspace is already sandboxed and refuses a nested `sandbox_apply`.

## Existing functionality

None found

## Implementation steps

1. Move this plan to `complete/`, remove the resolved entry from `product/backlog/pull-request.md` so the file returns to its comment-and-heading skeleton, and run `$janissary/scripts/run.mjs check-diff`. Commit and push to `feature/serve-web-node-server`.
2. Read the current body with `gh pr view 2664 --json body`. Replace the one transcript comment line under `# Before: a host without python3` with two comment lines: the tab opens and closes with the stop notice, and the transcript holds only the failed exec, which is empty on macOS, `sandbox-exec`'s `execvp()` failure when workspaced, and `execvp(3) failed.: No such file or directory` on Linux. Replace the "Before" proof bullet with one that names `SERVER_PROGRAM` and the direct `launch` spawn, says why no shell runs, keeps the no-test note, and keeps the stop-notice anchor. Write the body to `temp/pr-body.md` and apply it with `gh pr edit --body-file`.

## Tests

Documentation-only change with no code. No tests are added or changed. Verify by reading the body back.

## Out of scope

Any code, test, spec, or help change. Any other paragraph of the description, its title, and the screenshots.

## Verification

Run `$janissary/scripts/run.mjs check-diff` after the plan and backlog edits. Then read the body back with `gh pr view 2664 --json body` and diff it against the body saved before the edit. The diff must show only the transcript line under `# Before: a host without python3` and the "Before" proof bullet changed. Any other changed line, or a body that still contains `zsh: command not found`, shows the edit is wrong.
