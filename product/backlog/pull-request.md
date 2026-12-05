<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Update the mcp command help so its running-state example and tool description include open and edit

Existing Issue: The in-application help for the mcp command still shows three tools in its running-state block and names only question, memory, and web, while the command renders all five names from the shared registry. Severity: 4/10

Existing Risk: 3/10 - A harness reading the help expects three tools, overlooks the two file tools, and misreads its own tools/list output, so the advertised open and edit capability goes unused.

Proposal Risk: 1/10 - The edit is confined to one help page whose running output is already pinned by a command test and a spec, so the only remaining risk is the page drifting again when a future tool joins the registry.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2324 "update the mcp command help to list open and edit". In help/mcp.md change the running-state example's tools line to question, memory, web, open, edit and extend the following tool-description sentence with open and edit taking a literal path and opening an authorized file in an editor tab, with edit accepting an optional 1-based line, matching product/specs/mcp-server.md. Keep the four-line block shape and the token-safety wording as they are; src/commands/mcp.test.ts already pins the exact command output, so no test change is needed.
