# Run the serve-web launcher through its shebang in the default suite

**Complexity: 1/10** — no production lines or files, 4 requirements, 2 test scenarios (p=3.12)

## Goal

Every web server tab starts the server by running `serve-web` by name, which depends on the launcher's `#!/usr/bin/env node` first line and its committed executable bit. The default suite only starts the launcher as `node bin/serve-web`, so a checkout or tool that drops the mode, or an edit to the first line, leaves the suite green while every web server tab fails with `permission denied`. One default-suite case should run the launcher directly, so either loss fails a test.

## Requirements

1. The usage case in `src/serve-web/bin.test.ts` starts `bin/serve-web` directly, not as an argument to `node`, from "change `passes the usage line and status 2 through` to `spawn(BIN, [], …)` instead of `spawn(process.execPath, [BIN], …)`".
2. That case still asserts the exact output `Usage: serve-web <directory> [<port>]\n` and exit status 2 after the child's `close`, from "keeping its `close` wait and its exact usage-line and status-2 assertions".
3. The spawned environment's `PATH` starts with the directory of the running Node, so `#!/usr/bin/env node` resolves to the Node running the suite, from "Make sure the spawned environment's `PATH` starts with `path.dirname(process.execPath)`".
4. With the launcher's executable bit removed, the usage case fails with `EACCES`, from "a lost shebang or executable bit fails a test".

## Design decisions

- Only the usage case runs the launcher directly. The server case keeps spawning through `process.execPath`, so one case still covers the server path independently of the launcher's mode, as the backlog entry proposes.
- The environment is the test process's own environment with `PATH` prefixed by `path.dirname(process.execPath)` and joined with `path.delimiter`, so a host whose first `node` on `PATH` is another version still runs the suite's Node, and the rest of `PATH` stays available to the launcher.
- A spawn `error` event rejects the case's wait, so a missing executable bit surfaces as an `EACCES` failure instead of a hang until the timeout.

## Preserved behavior

1. The launcher starts the compiled or source server, which serves a file on the port its startup line names; a regression would be the server case no longer reaching a listening server. Pinned by `bin/serve-web > starts the server, which serves a file on the port its startup line names` in `src/serve-web/bin.test.ts`.

## Assumptions

1. The launcher is committed with mode `100755` (`git ls-files -s bin/serve-web` prints `100755 … bin/serve-web`).
2. The launcher's first line is `#!/usr/bin/env node` (`bin/serve-web:1`).
3. The usage case today spawns `spawn(process.execPath, [BIN], { stdio: ['ignore', 'pipe', 'inherit'] })` (`src/serve-web/bin.test.ts:44`).

## Existing functionality

1. `BIN`, `path.join(janissaryRoot(), 'bin', 'serve-web')` (`src/serve-web/bin.test.ts:8`), already names the launcher by path; the changed case reuses it as the spawned program.

## Implementation steps

1. In `src/serve-web/bin.test.ts`, change the usage case to spawn `BIN` with no arguments, passing `env` with `PATH` prefixed by `path.dirname(process.execPath)`, and make its wait reject on the child's `error` event while still resolving on `close`. Leave the server case unchanged. Build and test with `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/serve-web/bin.test.ts`, `passes the usage line and status 2 through`: runs the launcher by path through its shebang and asserts the usage line and status 2 (requirements 1–3).
- Manual mutation check for requirement 4: with `chmod -x bin/serve-web` the same case fails with `EACCES`.

## Out of scope

- Proving that the installed package's `bin` link resolves on a user's `PATH`.
- Running the server case through the shebang.
- Changing `bin/serve-web` or the spec: the behavior is unchanged.

## Verification

Run `$janissary/scripts/run.mjs check-diff`; it must pass with the changed case. Then run `chmod -x bin/serve-web` and `npx vitest run src/serve-web/bin.test.ts`: the usage case must fail with `spawn … EACCES`. Restore with `chmod +x bin/serve-web`, rerun the test file green, and confirm `git diff --summary` shows no mode change.
