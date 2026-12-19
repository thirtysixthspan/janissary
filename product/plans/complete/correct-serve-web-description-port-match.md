# Correct the serve web pull request description's port-matching sentence

**Complexity: 1/10** — no production lines or files, 2 requirements, description-only (p=2.35)

## Goal

The Architecture paragraph of pull request #2659's description says the client body "reads finished xterm rows for `port (\d+)`". The startup-line repair on this branch replaced that loose match: `reportedPort` now reads only a finished line that starts with `Serving`, so a request line a network client causes python to log can never set the tab's URL. A reviewer judging that boundary reads the removed pattern, and a maintainer aligning the code with the description could restore the unanchored match and reopen the request-line spoof. Correcting the one clause so it matches the code and `product/specs/serve-web.md` removes that risk.

## Requirements

1. The What section's Architecture paragraph says the client reads python's startup line only, a finished line starting with `Serving` that names `port <n>`, so a logged request line never sets the URL, from the backlog entry's proposal "replace 'reads finished xterm rows for `port (\d+)`' with a clause saying it reads python's startup line only, a finished line starting with `Serving` that names `port <n>`".
2. The same clause names `reportedPort` in `src/plugins/serve/shared.ts` and `scanReportedPort` in `web/src/plugins/serve/scan-port.ts`, and anchors to the tests `reportedPort and serveUrl › reads no port from a line a network client writes` and `scanReportedPort › reads nothing while the line continues onto the row the cursor sits on`, from the same proposal.

## Design decisions

- Edit only the pull request body, after the branch is pushed; no code, test, spec, or help file changes, because the code and the spec already behave and read as the corrected clause will (Assumptions 1–3).
- Leave every other paragraph as written. The description mentions neither `send` nor `schedule`, and its "read-only terminal" wording already agrees with the later repair that makes them refuse the web server tab (Assumption 4), so nothing else needs aligning.

## Preserved behavior

1. A request line python logs, even one naming a port, never yields a port. Pinned by `reportedPort and serveUrl` › `reads no port from a line a network client writes` in `src/plugins/serve/shared.test.ts`.
2. A startup line still being written onto the cursor's row is not read as a shorter port. Pinned by `scanReportedPort` › `reads nothing while the line continues onto the row the cursor sits on` in `web/src/plugins/serve/scan-port.test.ts`.

## Assumptions

1. The match is anchored to the startup line: `src/plugins/serve/shared.ts:78` `/^Serving\b.*\bport (\d+)/`.
2. The client reads only finished logical lines through that function: `web/src/plugins/serve/scan-port.ts:22` `reportedPort(logical)`.
3. The spec already says only the startup line is read: `product/specs/serve-web.md:63` "Only the startup line is read: a request line the server logs in the tab never sets the URL, even one that names a port."
4. The spec states the `send` and `schedule` refusals: `product/specs/serve-web.md:49` "Because the tab takes no input, `send` and `schedule` refuse it".

## Existing functionality

1. `gh pr edit --body-file` with a body file under `./temp/`, as Step 8 of `ai/tasks/feature/work-pull-request-issue.md` prescribes.

## Implementation steps

1. After the branch is pushed, read the current body with `gh pr view <url> --json body`, replace "reads finished xterm rows for `port (\d+)`" in the Architecture paragraph with a clause saying it reads python's startup line only, a finished line starting with `Serving` that names `port <n>` (`reportedPort` in `src/plugins/serve/shared.ts`, called by `scanReportedPort` in `web/src/plugins/serve/scan-port.ts`), so a logged request line never sets the URL, citing the two tests named in Requirement 2. Write the full body to `./temp/pr-body.md` and apply it with `gh pr edit --body-file`. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only: no code changes and no new tests. Verify by reading the updated pull request body.

## Out of scope

- Any code, test, spec, or help change.
- The other entry of the pull request backlog (the remote URL host sentence in the spec).
- Every other paragraph of the description.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read the pull request body with `gh pr view <url> --json body` and confirm the Architecture paragraph describes the `Serving`-anchored startup-line match, that `port (\d+)` no longer appears as the description of the client's match, and that a diff against the previous body changes only that clause.
