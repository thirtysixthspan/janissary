<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Make the registered editor reference test drive serveOpenFile so the claimed serve-time text-policy refusal is actually verified.

Existing Issue: The added registered editor reference policy test in src/open/route.test.ts calls classifyTextFile directly and never invokes serveOpenFile, which serves a registered file without any text-policy check. Severity: 5/10

Existing Risk: 5/10 - The test name and describe block assert a serve-time refusal that does not happen, so a future change treats the route as text-policy protected while a registered file with invalid UTF-8 or oversized content is still streamed with 200.

Proposal Risk: 2/10 - Driving the real route pins whatever refusal behavior exists and exposes a missing guard, without changing production behavior as part of this work item.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2324 "make the registered editor reference test drive serveOpenFile". In src/open/route.test.ts replace the direct classifyTextFile assertions in the registered editor reference policy describe block with calls to serveOpenFile for the registered target using the existing fetchRange and fakeResponse harness, and assert the response status and body before and after the target becomes invalid UTF-8. Decide in the same work item whether src/open/route.ts should apply the shared text policy from src/mcp/file-target.ts to registered references; if it should, add that guard so the test passes for the real reason, and keep every existing range-serving test intact. Leave classifyTextFile unit coverage in src/mcp/file-target.test.ts.")
