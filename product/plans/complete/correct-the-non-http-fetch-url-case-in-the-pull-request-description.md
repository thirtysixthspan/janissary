# Correct the non-HTTP fetch URL case in the pull request description

**Complexity: 1/10** — 0 production lines added and 0 production files edited; a GitHub description edit with 4 quoted requirements (p=2.71).

## Goal

The `### Additional test cases` section of pull request #2306 lists case G4 as a check that a `file:///etc/passwd` fetch is refused with the public-destination refusal text. The `web` MCP tool never reaches the destination guard for that input: `fetchRequest` rejects any URL that fails `isWebFetchUrl` with `WEB_FETCH_USAGE` before the executor can run `isPublicFetchDestination`. This correction rewrites G4 to state the usage line the tool actually returns, while leaving the separate public-destination refusal assertion for blocked http(s) destinations intact, so a reviewer running the published case sees the tool's real behavior.

## Requirements

1. "call `web` with `{\"action\":\"fetch\",\"url\":\"file:///etc/passwd\"}` and expect an error result whose text is exactly `WEB_FETCH_USAGE` with no executor call" — G4's expected text is the fetch usage line, not the public-destination refusal.
2. "the tool returns the web fetch usage line" — the text G4 pins is exactly `Usage: web fetch <url> [--format markdown|text|html] [--timeout <1-120>] [--max-chars <200-100000>] [--offset <n>] [--provider <name>]`.
3. "keeping the exact public-destination refusal assertion for a blocked http(s) destination such as `http://localhost/`" — the refusal assertion for blocked http(s) destinations stays in the description unchanged.
4. "changing ONLY that G4 item and leaving every other character of the description ... byte-for-byte unchanged" — the other four additional cases, the `Tested at 82f23634.` line, and the rest of the body stay identical, and the title is untouched.

## Design decisions

- Correct the live GitHub description, not repository files: the defect is in a published test-case step, and the tool's behavior is already right. Apply the edit with `gh pr edit --body-file` after the commit and push, never before, so the description cannot describe work that is not on the branch.
- Change only G4's expected-text line. Keep its heading and `Do:` line as written, and write the full revised body to `./temp/pr-body.md` so every other character of the description survives the wholesale body replacement.
- Name the usage text both by its constant `WEB_FETCH_USAGE` and by its exact literal line, and state that no executor call happens, so the case is distinguishable from the public-destination refusal path.
- Leave the existing public-destination refusal assertion for `http://localhost/` in place: that assertion belongs to the http(s) pre-flight guard and remains correct.
- Change no application behavior: no source, test, spec, help, or documentation edit is needed, and the task's "update help if affected" step is not triggered by a description correction.
- Record no AI authorship in the plan, commit, or description.

## Preserved behavior

1. A blocked http(s) destination such as `http://localhost/` is still refused with `PUBLIC_FETCH_REFUSAL` after the pre-flight destination check, with no request issued; this must not be replaced by the usage-line expectation, and it is pinned by the test `refuses an authenticated localhost fetch through the real executor` in `src/mcp/manager-http.test.ts:196-203`.

## Assumptions

1. `src/mcp/web-tool.ts:113` reads `if (url === undefined || !isWebFetchUrl(url)) return { error: WEB_FETCH_USAGE };`, so a `file:` URL is refused in validation before the executor is called.
2. `src/web/fetch/command.ts:35-36` defines `WEB_FETCH_USAGE` as `Usage: web fetch <url> [--format markdown|text|html] [--timeout <1-120>] [--max-chars <200-100000>] [--offset <n>] [--provider <name>]`.
3. `src/web/fetch/command.ts:58-62` defines `isWebFetchUrl` to accept only `http:` and `https:` protocols, so `file:///etc/passwd` cannot pass it.
4. `src/mcp/web-executor.ts:38` reads `if (!isPublic) return { text: PUBLIC_FETCH_REFUSAL, isError: true };`, which is the separate, still-correct blocked-destination path.
5. `src/mcp/web-tool.test.ts:183` already carries `{ label: 'a non-HTTP(S) url', call: { action: 'fetch', url: 'file:///tmp/page' }, error: WEB_FETCH_USAGE }`, so no new test is needed to support the corrected wording.
6. The work item's proposal, recorded in `product/backlog/pull-request.md`, is the authority for the corrected G4 wording and for keeping the http(s) refusal assertion.

## Existing functionality

1. `src/mcp/web-tool.ts:111-113` — `fetchRequest` is the existing validation step that answers a non-http(s) URL with `WEB_FETCH_USAGE`.
2. `src/web/fetch/command.ts:35` — the `WEB_FETCH_USAGE` constant supplies the exact line the corrected case must quote.
3. `src/mcp/web-executor.ts:31-38` — the `isPublicFetchDestination` pre-flight and `PUBLIC_FETCH_REFUSAL` return are the existing blocked-destination path that the separate assertion describes.
4. `src/mcp/web-tool.test.ts:181-183` — the existing parameterized test table already pins non-http(s) URLs to the usage text.
5. `ai/tasks/feature/work-pull-request-issue.md:148-152` — `gh pr edit <reference> --body-file ./temp/pr-body.md` is the prescribed mechanism for a description correction after push.

## Implementation steps

1. Read the current body with `gh pr view <reference> --json body`, copy it verbatim into `./temp/pr-body.md`, and replace only G4's `Expect:` line with the exact `WEB_FETCH_USAGE` line and the "with no executor call" condition. Leave G4's heading and `Do:` line, the other four additional cases, the tested-commit line, and every other character unchanged; do not touch the title. Build command: `npm --silent run check:diff -- --quiet`.
2. Write this plan to `./product/plans/draft/`, rate it, move it to `./product/plans/ready/`, and promote it to `./product/plans/complete/`; remove the resolved entry from `./product/backlog/pull-request.md` and restore the exact comment-and-heading skeleton. Build command: `npm --silent run check:diff -- --quiet`.
3. With the PR still `OPEN` on head branch `mcp-web-search-fetch`, commit the plan and backlog change with `$janissary/scripts/run.mjs pr-commit`, then publish with `$janissary/scripts/run.mjs pr-push-branch origin mcp-web-search-fetch`. Build command: `npm --silent run check:diff -- --quiet`.
4. Only after the push succeeds, apply `gh pr edit <reference> --body-file ./temp/pr-body.md`, then confirm the state is `OPEN` and `headRefOid` matches `git rev-parse HEAD`. Build command: `npm --silent run check:diff -- --quiet`.

## UI design

None. The correction changes a pull request description on GitHub; it adds or modifies no user interface surface in the application.

## Tests

The plan changes no application behavior and introduces no code, so no new tests are added. The corrected expectation is already covered by `src/mcp/web-tool.test.ts:183` for the non-http(s) usage refusal, and the kept public-destination assertion is covered by `src/mcp/manager-http.test.ts:196-203`.

## Out of scope

No source code, test, spec, help page, or documentation tree edit; no change to the PR title or to any description paragraph other than G4; no new regression test and no change-set statistics in the corrected paragraph; no merge, close, or replacement of the pull request; no force-push or history rewrite.

## Verification

Run `$janissary/scripts/run.mjs check-diff` (equivalently `npm --silent run check:diff -- --quiet`) and confirm lint, typecheck, and tests are green.

Manual check: read `gh pr view https://github.com/thirtysixthspan/janissary/pull/2306 --json body` and confirm additional case 4 now expects the error result text to be exactly `Usage: web fetch <url> [--format markdown|text|html] [--timeout <1-120>] [--max-chars <200-100000>] [--offset <n>] [--provider <name>]` with no executor call, while every other character — including the other four additional cases, the `Tested at 82f23634.` line, and the `http://localhost/` refusal assertion in edge case 7 — is unchanged. Then run `gh pr view https://github.com/thirtysixthspan/janissary/pull/2306 --json state,headRefName,headRefOid`: the state must be `OPEN`, the head branch `mcp-web-search-fetch`, and `headRefOid` must equal `git rev-parse HEAD`. Any mismatch means the correction or publication did not land correctly.
