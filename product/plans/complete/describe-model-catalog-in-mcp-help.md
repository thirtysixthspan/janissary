# docs(help): describe the model catalog resource and its startup instruction in mcp help

**Complexity: 1/10** — help text only: 0 production lines and files, 5 requirements, no test scenarios (p=2.84)

## Goal

The MCP server's startup instructions now tell every harness to read `models://catalog`, or `models://catalog/<harness>` for one harness, before choosing a launch model, but the in-application `mcp` help page still names only the `harness://runs/<runId>` resource and summarizes the startup instructions without the catalog sentence. A user who watches a delegating agent read an unfamiliar `models://` URI, or sees a launch model refused as disabled, finds nothing about it in `help mcp`. This plan brings `help/mcp.md` in line with `MCP_INSTRUCTIONS` and the MCP server spec, changing help text only.

## Requirements

1. `help/mcp.md` names the read-only `models://catalog` resource and its per-harness form `models://catalog/<harness>` beside the existing `harness://runs/<runId>` resource sentence ("add a sentence naming the read-only `models://catalog` resource and its per-harness form `models://catalog/<harness>`").
2. The help page says those resources serve the host's effective model catalog as JSON, the fixed URI the whole catalog and a harness URI only that harness's records ("which serve the host's effective model catalog as JSON").
3. The help page says any bearer the server accepts can read the catalog resources, matching the spec's access rule ("wording that misstates the access rule" is the named hazard).
4. The help page's summary of the startup instructions says they tell the agent to read that catalog to choose a `model` for a `harness` `launch` ("extend the startup-instructions sentence so it also says the instructions tell the agent to read that catalog to choose a `model` for a `harness` `launch`").
5. The same summary says a record marked `disabled` is refused ("and that a record marked `disabled` is refused").

## Design decisions

- Extend the existing resource sentence and the existing startup-instructions sentence in the paragraph that already describes them, rather than adding a new paragraph, so the page keeps one place for resources and one for instructions (entry Proposal).
- Take the wording from `MCP_INSTRUCTIONS` and the spec's catalog paragraphs only; state nothing those sources do not, such as change notifications or far-host snapshot timing ([Assumption 1](#assumptions), [Assumption 2](#assumptions)).
- Change no code or tests; the instruction text is already pinned by an existing test ([Preserved behavior 1](#preserved-behavior)).
- Leave `documentation/user-documentation/` untouched; that tree is owned by `update-documentation.md`.

## Preserved behavior

1. The startup instructions keep their exact catalog sentence, once, before the web sentence; a regression would be a help edit that tempts a code change to the instruction text. Pinned by `names the catalog resource before the web sentence` in `src/mcp/handler-schema.test.ts`, which must stay untouched and passing.
2. Every help page still parses and renders as a help page; a regression would be a malformed `help/mcp.md` heading or section. Pinned by the existing tests in `src/help-pages.test.ts`.

## Assumptions

1. `src/mcp/instructions.ts:16` holds the instruction sentence "Read `models://catalog`, or `models://catalog/<harness>` for one harness, to choose a `model` for `harness` `launch`; a record marked `disabled` is refused."
2. `product/specs/mcp-server.md:79` says the endpoint "serves two read-only catalog resources, `models://catalog` and the per-harness template `models://catalog/{harness}`", the fixed URI serving "the host's whole effective catalog" and a harness URI "only that harness's records", both "JSON in the catalog-file shape".
3. `product/specs/mcp-server.md:81` says "A catalog read needs no resolved caller identity: the shared server token and any bearer the endpoint accepts can read either view".
4. `product/specs/mcp-server.md:59` says the instructions "tell the agent to read `models://catalog`, or `models://catalog/<harness>` for one harness, to choose a `model` for `harness` `launch`, and that a record marked `disabled` is refused."

## Existing functionality

1. `help/mcp.md:22` — the paragraph with "The server also offers a read-only `harness://runs/<runId>` resource" and "The server also sends the harness startup instructions, which name all six tools" is the place both sentences are extended.

## Implementation steps

1. In `help/mcp.md`, extend the `harness://runs/<runId>` resource sentence to also name the read-only `models://catalog` and `models://catalog/<harness>` resources, which serve the host's effective model catalog as JSON (whole catalog or one harness's records) to any bearer the server accepts. Extend the startup-instructions sentence so its list ends with reading `models://catalog`, or `models://catalog/<harness>` for one harness, to choose a `model` for a `harness` `launch`, where a record marked `disabled` is refused. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

This is a documentation-only change with no code changes, so no new tests are written. The existing `src/help-pages.test.ts` tests and `names the catalog resource before the web sentence` in `src/mcp/handler-schema.test.ts` keep passing unchanged. The edited page is verified by reading it beside its sources.

## Out of scope

- Any change to `MCP_INSTRUCTIONS`, the catalog resources, or their tests.
- Describing catalog change notifications, far-host snapshot timing, or resource-not-found errors in help.
- Edits to `documentation/user-documentation/` or `documentation/developer-documentation/`.
- Spec changes; `product/specs/mcp-server.md` already describes this behavior.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read `help/mcp.md` beside `MCP_INSTRUCTIONS` in `src/mcp/instructions.ts` and the catalog paragraphs of `product/specs/mcp-server.md`, and confirm the page names both catalog URIs, says they are read-only and serve the effective catalog as JSON to any accepted bearer, and says the startup instructions direct the agent to the catalog for a `harness` `launch` model with `disabled` records refused. The edit is incomplete if either URI form, the access rule, the launch-model instruction, or the disabled rule is missing, or if the page claims anything the sources do not state.
