<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Give the web MCP tool's advertised fields and refusals one authoritative spec description instead of circular cross-references.

Existing Issue: Both web command specs now claim the web MCP tool's advertised fields and refusal texts are described in the MCP server spec, whose new web tool section instead hands those fields back to the web command specs, so no spec actually states the MCP field set or validation behavior that tools/list carries from src/mcp/web-tool.ts. Severity: 4/10

Existing Risk: 4/10 - A reader following either cross-reference loops without finding the MCP contract, and a later change to the web input schema can drift from every spec because no spec owns its description.

Proposal Risk: 2/10 - Only three spec sentences change; the tool description, worked examples, schema, and tests stay untouched, and no typed-command grammar, output, or refusal text is duplicated.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2306 "resolve the circular spec cross-references for the web MCP tool contract". In product/specs/mcp-server.md's web tool section, replace the sentence that hands the tool's fields and descriptions to the web command specs with a pointer to the advertised input schema in src/mcp/web-tool.ts as the source of truth for field names and validation behavior. In product/specs/web-search.md and product/specs/web-fetch.md's MCP tool sections, replace the claim that the advertised fields and refusal texts are described in product/specs/mcp-server.md with a pointer to that same source, leaving typed-command grammar, output, and refusal texts where they already live in those two specs. Do not restate any grammar, output, or refusal string, and do not change src/mcp/web-tool.ts, src/mcp/instructions.ts, the two worked examples, or src/mcp/handler-schema.test.ts. Verify by reading all three sections end to end: both web specs and the MCP server spec must lead to one identifiable source for the MCP field set and validation behavior, with no typed-command grammar, output, or refusal text duplicated.
