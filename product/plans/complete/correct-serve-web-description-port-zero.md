# Correct the serve web pull request description's out-of-range port sentence

**Complexity: 1/10** — no production lines or files, 2 requirements, description-only (p=2.35)

## Goal

The description of pull request #2659 says an out-of-range `--port` "(outside 1 to 65535)" leaves the server tab's row without a URL until python exits and the tab closes. That holds for values above 65535, but `serve web --port 0` (or `--port 00`) makes python bind an unused port and keep serving, and the client reads that port from python's startup line, so the row shows a URL and the tab stays open. A reviewer following the description could treat the working port-0 path as a bug, or a later change could "fix" the code to match the sentence. Correcting the one sentence so it matches the code and `product/specs/serve-web.md` removes that risk.

## Requirements

1. The What section's "Design decisions worth calling out" paragraph describes the no-URL outcome only for "A `--port` above 65535", from the backlog entry's proposal "change 'An out-of-range `--port` (outside 1 to 65535)' to 'A `--port` above 65535'".
2. The same paragraph states that `--port 0` behaves like no `--port`, with the port read from python's startup line, from the proposal "add one clause saying `--port 0` behaves like no `--port`, with the port read from python's startup line".

## Design decisions

- Edit only the pull request body, after the branch is pushed; no code, test, spec, or help file changes, because the code and the spec already behave and read as the corrected sentence will (Assumptions 1–4).
- Match the spec's wording "A `--port` above 65535" so the description and `product/specs/serve-web.md` § The metadata row say the same thing (Assumption 4).
- Leave How to verify step 16 (`--port 70000`), the `--port 70000` behavior example, and the "`--port 70000` storing no port" proof bullet as written: they are about a value above 65535 and stay correct.

## Preserved behavior

1. A `--port` above 65535 is passed to python unchanged and stores no port in the payload; it must never start storing one. Pinned by `serve web launches` › `stores no port for a --port outside 1 to 65535` in `src/plugins/serve/activate.test.ts`.
2. A launch with no stored port reads the port from python's startup line and sends one `port` intent; this must keep working for `--port 0`. Pinned by `useServeTerminal` › `sends one port intent once the startup line, written in two chunks, is finished` in `web/src/plugins/serve/useServeTerminal.test.ts`.

## Assumptions

1. `--port 0` is stored as no port: `src/plugins/serve/command.ts:38` `Number(start.port)` and `:48` `...(isServePort(port) && { port })`, with `isServePort` requiring `value >= 1` at `src/plugins/serve/shared.ts:36`.
2. Python receives the typed value unchanged: `src/plugins/serve/command.ts:28` `port ?? '0'`.
3. The client scans for the port while the payload has none: `web/src/plugins/serve/useServeTerminal.ts:34` `payload.port !== undefined` and `:57` `scanReportedPort(terminal)`; the startup line is matched by `src/plugins/serve/shared.ts:77` `/port (\d+)/`.
4. The spec already limits the no-URL case to values above 65535: `product/specs/serve-web.md:61` "A `--port` above 65535, however many digits it has, shows no URL".

## Existing functionality

1. `gh pr edit --body-file` with a body file under `./temp/`, as Step 8 of `ai/tasks/feature/work-pull-request-issue.md` prescribes.

## Implementation steps

1. After the branch is pushed, read the current body with `gh pr view <url> --json body`, replace "An out-of-range `--port` (outside 1 to 65535) still reaches python exactly as typed, but the tab stores no port for it, so its row shows no URL or URL buttons until python exits and the tab closes." with a sentence for "A `--port` above 65535" plus a clause that `--port 0` behaves like no `--port`, with python picking an unused port and the tab reading it from the startup line, anchored to the `isServePort` guard in `startServer` (`src/plugins/serve/command.ts`) and the test `useServeTerminal › sends one port intent once the startup line, written in two chunks, is finished` (`web/src/plugins/serve/useServeTerminal.test.ts`). Write the full body to `./temp/pr-body.md` and apply it with `gh pr edit --body-file`. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only: no code changes and no new tests. Verify by reading the updated pull request body.

## Out of scope

- Any code, test, spec, or help change.
- The other entry of the pull request backlog (the tab-plugins spec and serve activation comment).
- How to verify step 16 and every other paragraph of the description.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read the pull request body with `gh pr view <url> --json body` and confirm the "Design decisions worth calling out" paragraph says "A `--port` above 65535" and describes `--port 0` as reading the port from the startup line, and that a diff against the previous body changes only that sentence. The edit is incomplete if "outside 1 to 65535" still appears in that paragraph or any other paragraph differs.
