<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Share the MCP tools' other-action field check and string-argument helper between the web and tts tools instead of copying them, to pay down the duplication this change adds.

Existing Issue: The tts tool copies `hasAnyField` and `givenString` verbatim from the web tool, so the rule that refuses fields belonging to the other action, which both tools' strict schemas depend on, now has two independent definitions. Severity: 2/10

Existing Risk: 3/10 - A later fix to how a present field is detected (for example treating an explicitly undefined key as absent) lands in one copy and not the other, so the web and tts schemas quietly disagree about which cross-action calls they refuse.

Proposal Risk: 1/10 - One shared helper keeps both refinements identical, leaving only the risk that the move breaks an import, which typecheck and the two tools' existing schema tests would catch at once.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2674 "share hasAnyField and givenString between the MCP web and tts tools". Create a small module such as `src/mcp/tool-args.ts` that exports `hasAnyField(args, fields)` and `givenString(value)` with the exact bodies now duplicated in `src/mcp/web-tool.ts` and `src/mcp/tts-tool.ts`, then delete both private copies and import the helpers directly (no barrel, per `ai/guidelines/imports-and-barrel-files.md`). Leave `src/memory/validate.ts`'s older `givenString` alone unless the move is trivially safe, since it predates this change. Keep each tool's own field lists (`SEARCH_ONLY_FIELDS`, `FETCH_ONLY_FIELDS`, `TEXT_ONLY_FIELDS`, `FILE_ONLY_FIELDS`) and refinement messages where they are. The behavior that must not move is pinned by `src/mcp/web-tool.test.ts` and `src/mcp/tts-tool.test.ts` (the "refuses the other action field" cases and the mapped-command cases), which must pass unchanged; add a colocated `src/mcp/tool-args.test.ts` covering a present key, an absent key, and a non-string value so the shared rule has its own pin.
