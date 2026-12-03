<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Correct the additional test case that expects the public-destination refusal for a non-HTTP fetch URL.

Existing Issue: The generated case G4 expects the policy refusal for `file:///etc/passwd`, but the tool returns the web fetch usage line. Severity: 3/10

Existing Risk: 2/10 - A reviewer running the published case would see a mismatch and could mistake correct input validation for a blocked destination.

Proposal Risk: 2/10 - Once the case is worded around the usage text, the distinct invalid-input and blocked-destination paths stay easy to tell apart.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2306 "Correct the additional test case for a non-HTTP fetch URL". Generated step G4 calls `web` over the authenticated MCP listener with `{"action":"fetch","url":"file:///etc/passwd"}` and expects an error result whose text is exactly `Web fetch: only public HTTP(S) URLs are allowed.`; it failed identically in the first batch and in the fresh-app rerun (2 of 2), returning `Usage: web fetch <url> [--format markdown|text|html] [--timeout <1-120>] [--max-chars <200-100000>] [--offset <n>] [--provider <name>]` with isError true. The step, not the code, is wrong: `fetchRequest` in `src/mcp/web-tool.ts` rejects any URL that fails `isWebFetchUrl` with `WEB_FETCH_USAGE` before the executor in `src/mcp/web-executor.ts` can run `isPublicFetchDestination` and return `PUBLIC_FETCH_REFUSAL`; `product/specs/web-fetch.md` defines fetch as taking an absolute http(s) URL and description step D10 pins the usage text for a missing URL. The corrected case should read: call `web` with `{"action":"fetch","url":"file:///etc/passwd"}` and expect an error result whose text is exactly `WEB_FETCH_USAGE` with no executor call, while keeping the exact public-destination refusal assertion for a blocked http(s) destination such as `http://localhost/`. A regression check should assert both paths through the real listener: a non-HTTP(S) scheme yields the usage line and a private http(s) destination yields the refusal constant.
