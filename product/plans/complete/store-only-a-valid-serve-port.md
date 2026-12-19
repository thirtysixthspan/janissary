# Store only a valid port in the serve payload so an oversized --port cannot disable the plugin

**Complexity: 2/10** — ~4 added lines in 2 files, 5 requirements, 3 test scenarios (p=4.17)

## Goal

`serve web --port <digits>` accepts any all-digits value, and the payload factory stores `Number(value)` whenever it is above zero. A value too large to be a safe integer, such as `99999999999999999999`, produces a payload that the plugin's own `isServePayload` guard rejects, so the host's launch validation fails, the serve plugin is disabled, and every open web server tab closes with its server stopped. The spec promises instead that the value is passed to the server unchanged and that a server which exits on its own closes only its own tab with the stop notice. Storing a port in the payload only when it is a valid port keeps the plugin alive for any typed digits, lets python refuse the value itself, and stops an out-of-range value like `70000` from briefly showing a URL and working buttons for a port no server listens on.

## Requirements

1. `serve web --port 99999999999999999999` opens a server tab whose python3 command line ends with `99999999999999999999` exactly as typed, from "the value is passed to the server unchanged" (`product/specs/serve-web.md` § Command line).
2. The payload of that launch carries no `port`, so it passes the plugin's payload guard and the plugin stays enabled, from the backlog entry "produces a payload the plugin's own guard rejects and disables the whole serve plugin".
3. `serve web --port 70000` opens a server tab whose payload carries no `port`, so the metadata row shows no URL and no URL buttons for a port outside 1–65535, from the backlog entry's proposal "the better outcome for an out-of-range value like `70000`".
4. `serve web --port 8080` still stores port `8080` in the payload from the start, from "With `--port` the port is known from the start" (`product/specs/serve-web.md` § The metadata row).
5. The payload guard accepts a payload's `port` only when it is a whole number from 1 to 65535, the same rule the port report intent and the startup-line reader already apply, from the backlog entry's "keeps the guard and the stored values on one rule".

## Design decisions

- Decide whether `--port` is stored with the existing `isServePort` from `src/plugins/serve/shared.ts` rather than a new range check, so the factory, the guard, the port report intent, and the startup-line reader share one rule (Assumption 2, Existing functionality 1).
- Leave the parser accepting any all-digits value and `serverArgs` passing it through unchanged; python remains the one that refuses an unusable port, and its exit closes the tab with the stop notice as for any other refused port (Assumption 1, Assumption 4).
- Tighten `isServePayload` to use `isServePort` for `port`. The plugin is unreleased on this branch, so no stored payload with a port outside 1–65535 needs to keep validating.
- A value of `0` or `00` keeps today's behavior: no stored port, python picks an unused one, and the client reads it from the startup line (Assumption 3).

## Preserved behavior

1. A valid `--port` is passed to python and stored as the known port from the start; it must never be dropped from the payload. Pinned by `serve web launches` › `serves the origin's cwd for a bare serve web, and passes --port through as the known port` in `src/plugins/serve/activate.test.ts`.
2. A launch with no `--port` passes `0` to python and stores no port. Pinned by `serve web launches` › `starts python3 in isolated mode on port 0, confined to the origin's clone, and prints nothing` in `src/plugins/serve/activate.test.ts`.
3. The port report intent stores a reported port once and refuses an out-of-range value. Pinned by `serve intents` › `stores a reported port once and refuses a second report and an out-of-range value` in `src/plugins/serve/activate.test.ts`.
4. The payload guard accepts a starting payload with no port and one with a port and a reported stop, and rejects a mistyped port. Pinned by `isServePayload` › `accepts a starting payload with no port, and one with a port and a reported stop` and `rejects arrays, null, and payloads missing or mistyping a field` in `src/plugins/serve/shared.test.ts`.

## Assumptions

1. The parser accepts any all-digits `--port` value and keeps it as typed: `src/plugins/serve/parse-argument.ts:33` `!/^\d+$/.test(value)`.
2. `isServePort` is the 1–65535 safe-integer rule: `src/plugins/serve/shared.ts:35` `Number.isSafeInteger(value) && value >= 1 && value <= 65_535`.
3. The factory stores the port only when it is above zero: `src/plugins/serve/command.ts:38` `const port = start.port === undefined ? 0 : Number(start.port);` and `:48` `...(port > 0 && { port })`.
4. Python receives the typed digits unchanged: `src/plugins/serve/command.ts:28` `port ?? '0'`.
5. The guard only checks that a present port is a safe integer: `src/plugins/serve/shared.ts:49` `Number.isSafeInteger(value.port)`.
6. The guard is the plugin's launch validation: `src/plugins/serve/activate.ts:11` `isPayload: isServePayload`.

## Existing functionality

1. `isServePort` in `src/plugins/serve/shared.ts:35`, already used by `isServePortReport` (`:58`) and `reportedPort` (`:80`); reuse it in `startServer` and `isServePayload`.
2. The `run` and `fakeCapabilities` helpers in `src/plugins/serve/activate.test.ts` capture spawns and launch payloads; reuse them for the new launch cases.

## Implementation steps

1. In `src/plugins/serve/command.ts` `startServer`, convert `start.port` to a number when present and spread `port` into the payload only when `isServePort` holds for it, importing `isServePort` from `./shared.js`; `serverArgs` and the spawn stay unchanged. In `src/plugins/serve/shared.ts` `isServePayload`, replace the `port` safe-integer check with `isServePort`. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Add the tests below. Build command: `$janissary/scripts/run.mjs check-diff`.

Observable example: `serve web --port 99999999999999999999` in a shell tab opens a `serve` tab showing python's own error, which then closes with `Web server "serve" stopped.` in the notifications feed; other server tabs stay open and the serve command keeps working.

## Tests

- `src/plugins/serve/activate.test.ts`, `serve web launches`: a launch with `web --port 99999999999999999999` spawns python whose final argument is `99999999999999999999`, whose payload has no `port`, and whose payload passes `isServePayload` (Requirements 1, 2); a launch with `web --port 70000` whose payload has no `port` (Requirement 3). The existing `--port 8080` test covers Requirement 4.
- `src/plugins/serve/shared.test.ts`, `isServePayload`: rejects a payload whose `port` is `0`, `65_536`, or `80.5` (Requirement 5).

## Out of scope

- Refusing an out-of-range `--port` at the command line with the usage line; the spec passes the value to python unchanged and this fix keeps that.
- The other entries of the pull request backlog.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Manually, in a scratch instance, open a `serve web` tab, then type `serve web --port 99999999999999999999` in a shell tab: a second `serve` tab opens, python prints its error, and the tab closes with `Web server "serve-2" stopped.` while the first server tab stays open. A failure shows as a plugin-failure notice and both server tabs closing.
