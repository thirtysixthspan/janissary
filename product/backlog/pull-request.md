<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request




* Pin the relayed roles failure-path conversions with tests, closing the technical-debt gap in the new error branches.

Existing Issue: No test asserts that a thrown local listing read becomes a settled error result instead of propagating out of the relay, or that a rejecting relay leaves the far-side source's last-known listing intact. Severity: 4/10

Existing Risk: 4/10 - A later refactor that drops the local catch or clears the kept listing on rejection would still pass the current suites, and a hand-edited roles file that fails to read would then fault the reply path instead of reaching the far-side template list's last-known fallback.

Proposal Risk: 2/10 - The added tests pin the two failure conversions, but the relay mock still stands in for the real listing reader, so a failure inside the real reader's file or catalog handling would only be caught by its own existing tests.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2493 "pin the relayed roles failure-path conversions with tests". In src/remote/mcp-relay.test.ts, extend the hoisted roles-listing mock so a test can make the mocked readRolesListing throw while keeping the existing text mode and its per-test reset, make the mock observable enough to assert it was called with the fixture managers, and add a test that sends a roles call, expects exactly one error mcp-result carrying the thrown message with no question registered, then re-sends the same call id and expects the settled error replayed without a second listing read. In src/mcp/roles-resource.test.ts, add a rejecting-relay case beside the existing relayed source test: after one successful read, make the relay reject, expect the read to reject with that error, and expect the last-known listing to still be the successful text, mirroring the existing error-result assertion. Keep production code unchanged unless a new test exposes a defect, in which case fix that defect in the same pass; the existing success, settled-replay, error-result, and grace-window roles tests in src/remote/mcp-relay.test.ts, src/mcp/roles-resource.test.ts, and src/remote/serve-mcp.test.ts must keep passing untouched.


