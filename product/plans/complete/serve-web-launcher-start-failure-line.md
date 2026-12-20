# Report why the serve-web launcher could not start the server

**Complexity: 2/10** — ~3 added lines in 1 file, 4 requirements, 1 test scenario (p=3.57)

## Goal

When `bin/serve-web` cannot start the server program it picked, for example because no `dist/serve-web/` or `node_modules/tsx` is present and `npx` is not on the `PATH`, the launcher exits 1 and prints nothing. A `serve web` tab then opens and closes with no line in its transcript saying what failed, even though the serve-web spec promises that the stopped server's own output states the reason. The launcher should print one line naming the program it tried and the error before it exits.

## Requirements

1. When the launcher's child process emits an `error` event, the launcher writes exactly one line to stderr, `serve-web: cannot start <command>: <error message>`, where `<command>` is the program it tried (`process.execPath` or `npx`). From the backlog proposal: "change the `child.on('error', …)` handler to write one line to stderr before exiting 1, for example `serve-web: cannot start <command>: <error.message>`".
2. After writing that line the launcher still exits with status 1. From the proposal: "Keep the exit status 1".
3. A test runs a copy of the launcher with no `dist/` or `node_modules/` beside it and a `PATH` without `npx`, and asserts status 1 and the stderr line `serve-web: cannot start npx: spawn npx ENOENT`. From the proposal: "It should assert status 1 and the stderr line."
4. `product/specs/serve-web.md` lists the line among the launcher's failures. From the proposal: "Add the line to the failure list in `product/specs/serve-web.md`."

## Design decisions

- Write the line with `console.error`, which adds the newline, and call `process.exit(1)` after it in the same handler; stderr writes to a pipe or terminal are synchronous for the process's own exit in Node on macOS and Linux, so the line is not lost (Assumption 2).
- Use `error.message` as the reason, as the proposal names. For a spawn failure Node's message is `spawn <command> ENOENT`, which already names the missing program and its error code (Assumption 3).
- Prefix the line with `serve-web:` so it reads as the launcher's own message, distinct from the server's python-style lines that the spec quotes.
- Test with a temporary layout: the launcher copied to `<tmp>/bin/serve-web` and a `<tmp>/package.json` declaring `"type": "module"`, so its `import` syntax loads the same way it does in the package (Assumption 4). The launcher resolves its root as the parent of its own directory, so that layout has no `dist/` or `node_modules/` and falls through to `npx` (Assumption 1). `PATH` points at an empty temporary directory and the copy is run through `process.execPath`, so Node itself needs no `PATH` lookup.

## Preserved behavior

1. The launcher still starts the compiled or source server and passes its output through, so a served file is reachable on the port the startup line names; it must never stop starting the server it can find. Pinned by `bin/serve-web > starts the server, which serves a file on the port its startup line names` in `src/serve-web/bin.test.ts`.
2. The server's own exit status and output pass through the launcher unchanged, so a usage error still exits 2 with the usage line; the `exit` handler must not change. Pinned by `bin/serve-web > passes the usage line and status 2 through` in `src/serve-web/bin.test.ts`.

## Assumptions

1. `bin/serve-web:10` resolves its root as `path.join(import.meta.dirname, '..')` and falls through to `command = 'npx'` when neither `compiled` nor `localTsx` exists under it (`bin/serve-web:17-26`).
2. `bin/serve-web:32` handles a spawn failure today with `child.on('error', () => process.exit(1));`, printing nothing.
3. Node reports a missing program from `spawn` as an `error` event whose message is `spawn npx ENOENT`.
4. The package declares `"type": "module"` at `package.json:113`, which is what lets the extensionless launcher use `import`.

## Existing functionality

1. `src/serve-web/bin.test.ts:7` defines `BIN` as the launcher's path and uses `mkdtemp` temporary directories with an `afterEach` cleanup; the new case reuses `BIN` as the copy's source and the same temporary-directory pattern.
2. `src/serve-web/bin.test.ts:43-54` collects a launcher's output and waits for `close` to read its status; the new case collects stderr the same way.

## Implementation steps

1. In `bin/serve-web`, change the `child.on('error', …)` handler to take the error, write `serve-web: cannot start ${command}: ${error.message}` to stderr with `console.error`, and then exit 1. Leave the spawn, signal forwarding, and `exit` handler unchanged. Example transcript in a checkout with no build, no `tsx`, and no `npx`:

   ```
   serve-web: cannot start npx: spawn npx ENOENT
   ```

   Build command: `$janissary/scripts/run.mjs check-diff`.
2. Add the test case to `src/serve-web/bin.test.ts` and the failure line to `product/specs/serve-web.md`. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

`src/serve-web/bin.test.ts`, new case `reports the program it could not start and exits 1`: copies `bin/serve-web` into a temporary `bin/` beside a `package.json` with `"type": "module"`, runs it through `process.execPath` with a site directory argument and `PATH` set to an empty temporary directory, and asserts stderr is `serve-web: cannot start npx: spawn npx ENOENT\n` and the status is 1 (Requirements 1–3). The two existing cases keep passing (Preserved behavior 1–2).

## Out of scope

- Making the `npx tsx` fallback work inside the sandbox; it stays a documented limitation.
- Friendlier wording of Node's spawn error messages.
- Any change to the server itself under `src/serve-web/`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then by hand: copy `bin/serve-web` to an empty directory's `bin/` beside a `package.json` holding `{"type":"module"}`, run `PATH=/nonexistent "$(command -v node)" <dir>/bin/serve-web .`, and confirm it prints `serve-web: cannot start npx: spawn npx ENOENT` and `echo $?` shows `1`. Printing nothing, or a status other than 1, means the fix is incomplete.
