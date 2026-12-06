# Harness delegation 24: document the harness tool and update the specs

**Complexity: 3/10** — ~10 added lines and 6 documentation files, 6 requirements, 3 scenarios (p=4.84).

Source: `./product/plans/complete/harness-delegation.md`
Depends on: `harness-delegation-1-run-record-settlement.md` through `harness-delegation-23-remote-reconnect.md`; it documents their combined behavior.

## Goal

The delegation surface is complete only when the specs describe it and the MCP instructions tell a harness how to use it. This subplan updates the five affected specs and adds the accepted `harness` calls to the startup instructions so a caller can discover how to hand in a result and how to ask its caller a question. It changes no application behavior.

## Requirements

1. `product/specs/harness.md` describes the background delegated launch: receipt before provisioning, the fresh workspaced child, the fixed flags, background focus, and the child's close and exit outcomes.
2. `product/specs/mcp-server.md` describes the `harness` tool: its nine actions, launch fields, `runId` addressing, status shape, bounded result wait, refusal codes, and the `harness://runs/{runId}` resource.
3. `product/specs/remote-server.md` describes the remote run service, run-clone leases, child projection frames, Attach inventory, reconnect window, and teardown.
4. `product/specs/agent-questions.md` describes `audience: caller`, its routing to the immediate caller, and how a matching `harness answer` settles it while an omitted audience keeps the human panel.
5. `product/specs/agent-memory.md` describes how a delegated child receives its caller's memory store ID, or a fresh one on the same host, and that remote memory is answered on the remote host.
6. `src/mcp/instructions.ts` names the accepted `harness` calls so harnesses can discover how to hand in results and ask their caller.

## Design decisions

- **Specs are written from behavior, not from the plan.** Each update states what a user or agent observes, with the exact refusal texts and defaults, following `ai/guidelines/developer-documentation.md`.
- **One instructions sentence per capability.** The startup instructions gain a short `harness` line for launching and managing a child and a short line for asking the caller, matching the existing terse style rather than pasting the tool schema.
- **No user-documentation page is part of this plan.** The documentation site is owned by a separate documentation task, so this plan names only the specs and the startup instructions it touches.

## Preserved behavior

None found. This subplan changes documentation and the instructions string only.

## Assumptions

None found beyond the behavior the earlier subplans deliver.

## Existing functionality

1. `src/mcp/instructions.ts:5` composes `MCP_INSTRUCTIONS` from the tool guidance sentences. Add the harness sentences there.
2. `product/specs/mcp-server.md:3` lists the currently advertised tools. Extend that list and add the tool's section beside the existing ones.
3. `product/specs/harness.md:440` is the MCP server config section and `product/specs/harness.md:452` the memory store section; both are the natural anchors for the delegated launch text.

## Implementation steps

1. Update `product/specs/harness.md` with the background launch behavior.
2. Update `product/specs/mcp-server.md` with the tool and resource contract.
3. Update `product/specs/remote-server.md` with the remote service and projection.
4. Update `product/specs/agent-questions.md` and `product/specs/agent-memory.md` with the caller routing and memory handoff.
5. Add the harness guidance to `src/mcp/instructions.ts`.
6. Run `$janissary/scripts/run.mjs check-diff` and confirm no behavior changed.

Each numbered step ends with a green checkpoint: run `$janissary/scripts/run.mjs check-diff` and leave the tree green before the next step.

## Tests

This is a documentation-only plan for application behavior; the instructions string is its only production change. Verify by reading the five spec files against the delivered behavior and confirming that each requirement in this subplan has a matching paragraph. Confirm that `src/mcp/instructions.ts` mentions launch, management, result hand-in, and asking the caller, and that no existing instruction sentence was dropped.

## Out of scope

- Any code change beyond the instructions string.
- Re-specifying behavior not delivered by the earlier subplans.

## Verification

`$janissary/scripts/run.mjs check-diff`

Then read the five updated specs and confirm each one names the behavior it owns, quotes the exact error texts, and agrees with its neighbors: the tool description in `mcp-server.md` matches the actions the code registers, the remote section matches the frames the code sends, and the question and memory sections match the routing the code takes.
