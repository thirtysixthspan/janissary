# Update the settled specs, help page and startup instructions

**Complexity: 2/10** — ~10 added lines in 1 production file with 4 requirements and 4 scenarios (p=4.12).

Source plan: `./product/plans/complete/expose-the-existing-open-and-edit-commands-over-mcp.md`. Depends on: `expose-the-existing-open-and-edit-commands-over-mcp-11-register-tools-and-local-execution.md`, `expose-the-existing-open-and-edit-commands-over-mcp-13-remote-relay-and-identity.md`, `expose-the-existing-open-and-edit-commands-over-mcp-14-remote-open-and-editor-reuse.md`.

## Goal

Bring the behavior specs, the MCP help page and the harness startup instructions in line with the contract the code now implements: two file tools, the 16 MiB editor ceiling, remote save and close behavior, the advertised status tool list and the exact refusal wording. This is a documentation and instruction update; no new behavior is introduced.

## Requirements

1. `product/specs/mcp-server.md` describes the `open` and `edit` tools, their literal `path` and optional `line`, the exact success text `Opened <name> in Janissary.`, the `Unauthorized` shared-bearer refusal, the scoped-bearer identity, malformed-call input validation, the relayed file tools and the updated `mcp` status tool list.
2. `product/specs/open.md` and `product/specs/editor-tab.md` describe the 16 MiB editor ceiling, a missing target opened clean and created on first save, the atomic first-save conflict prompt, and the text classification rule including empty and extensionless files.
3. `product/specs/remote-server.md` describes the relayed file tools with verified launch identity, the full-file cache transfer bounded at 16 MiB, save back to the source host with write-back ending on close, protocol version 52, and the version-51 peer refusal.
4. `help/mcp.md` shows the status tool list in registry order, and `MCP_INSTRUCTIONS` in `src/mcp/instructions.ts` names both file tools alongside the existing three; the browser keeps its existing dirty-buffer behavior.
5. Folded full-review finding: `MCP_INSTRUCTIONS` names `open` and `edit` with their literal `path` and optional 1-based `line`, keeping `WEB_STARTUP_SENTENCE` as the shared last line.
6. Folded full-review finding: the `question` tool section keeps "any authenticated caller may name any tab" while distinguishing the server-wide token from scoped bearers carrying launch identity, replacing "the token is not bound to a tab".
7. Folded full-review finding: `help/mcp.md` describes what `MCP_INSTRUCTIONS` actually says after the update.

## Design decisions

- Update specs and the help page named by the source plan rather than adding a new page. `product/specs/` is the behavior authority (`architecture-principles.md` §10), and `help/mcp.md` is the command help page the source plan names.
- Add the two tool names to `MCP_INSTRUCTIONS` in `src/mcp/instructions.ts:5` so a harness that defers tool descriptions still learns about them, alongside the existing `WEB_STARTUP_SENTENCE` line at line 3.
- Keep every refusal verbatim as the code emits it, especially `Unauthorized`, `The remote connection ended.` and `limit 16 MB`; quote them in the specs rather than paraphrasing.
- Do not name a page under `documentation/user-documentation/` or `documentation/developer-documentation/` as a requirement. A user-facing page is a follow-up feature candidate and is recorded in the report's Open items.
- Verify by reading, not by a new automated spec-consistency test: testing practices forbid automated assertions over the `ai/` tree, and these documents are checked by following their references.

## Preserved behavior

1. The browser must not replace an editor's dirty text after an external file change. Keep `does not reload a dirty buffer when mtimeMs changes, and prompts to overwrite on save` in `web/src/editor/EditorTab.test.tsx` passing; no client change is made in this subplan.

## Assumptions

1. `product/specs/mcp-server.md:3` states the server exposes question, memory and web, and line 7 describes one server-wide token.
2. `product/specs/mcp-server.md:65` shows the `mcp` status output with `tools: question, memory, web`.
3. `help/mcp.md:11` shows the same status line and line 21 names the three tools.
4. `src/mcp/instructions.ts:5` defines `MCP_INSTRUCTIONS` as an array joined into the startup instructions.
5. `src/remote/protocol.ts:293` is updated to version 52 by `expose-the-existing-open-and-edit-commands-over-mcp-13-remote-relay-and-identity.md`, with a version-51 peer refused at the handshake.

## Existing functionality

1. `product/specs/mcp-server.md:15` — the tool-description sections to extend.
2. `product/specs/open.md:36` and line 65 — the edit dispatch and served-file policy sections to extend.
3. `product/specs/editor-tab.md` — the editor behavior spec to align.
4. `product/specs/remote-server.md:360` — the versioned remote MCP frame section to align.
5. `help/mcp.md:1` — the command help page to align.
6. `src/mcp/instructions.ts:5` `MCP_INSTRUCTIONS` — the production startup text to extend.

## Implementation steps

1. Extend `product/specs/mcp-server.md` with the two tools, their fields, exact results and refusals, the scoped-bearer rule, the relayed file tools and the new status tool list; rewrite the question tool's "token is not bound to a tab" clause so any authenticated caller may still name any tab while the server-wide token is distinguished from scoped bearers carrying launch identity. Build and verify with `$janissary/scripts/run.mjs check-diff`.
2. Extend `product/specs/open.md`, `product/specs/editor-tab.md` and `product/specs/remote-server.md` with the editor ceiling, missing-target first save and conflict prompt, text rule, remote transfer, save-back and close behavior, and version 52 with the version-51 peer refusal. Build and verify with `$janissary/scripts/run.mjs check-diff`.
3. Keep `help/mcp.md`'s status block at `tools: question, memory, web, open, edit` in `TOOLS` order and describe the startup instructions accurately; add `open` and `edit` to `MCP_INSTRUCTIONS` in `src/mcp/instructions.ts` with their literal path and optional 1-based line, keeping `WEB_STARTUP_SENTENCE` as the shared last line. Build and verify with `$janissary/scripts/run.mjs check-diff`.
4. Read each edited document beside the code it describes and confirm the quoted strings match exactly; run the dirty-buffer test named in Preserved behavior 1. Build and verify with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. No user-facing surface is added. The editor keeps the layout and states of `web/src/editor/EditorTab.tsx`, and the `OverwriteConflictDialog` wording stays as implemented. Verification is by reading the editor tab and dialog components against the specs.

## Tests

- `web/src/editor/EditorTab.test.tsx` — keep `does not reload a dirty buffer when mtimeMs changes, and prompts to overwrite on save` passing (Preserved behavior 1).
- `src/commands/mcp.test.ts` — keep the running tool list assertion matching the registry order documented in `help/mcp.md` and `product/specs/mcp-server.md`.
- Reading-based checks: read `product/specs/mcp-server.md`, `product/specs/open.md`, `product/specs/editor-tab.md`, `product/specs/remote-server.md`, `help/mcp.md` and `src/mcp/instructions.ts` and confirm each quoted refusal and tool name matches the code. This subplan adds no automated tests over the documents themselves.

## Out of scope

- A new user-documentation page; that is a follow-up feature candidate, not a plan requirement.
- New behavior, new tools or new refusal text.
- Reopening old planning decisions.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Read the five named specs and help page and confirm the status block reads `tools: question, memory, web, open, edit` in the same order as `TOOLS`, the ceiling reads 16 MiB with the `limit 16 MB` refusal, the remote protocol reads version 52 with a version-51 peer refused at the handshake, and the refusal strings are `Unauthorized` and `The remote connection ended.`. Confirm `MCP_INSTRUCTIONS` names both new tools with their literal path and optional 1-based line while keeping the web sentence last, that the question-tool section keeps "any authenticated caller may name any tab", and that `help/mcp.md` describes the instructions. Then open a remote editor, change it externally and confirm the dirty buffer is not replaced.
