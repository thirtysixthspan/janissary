# docs(spec): qualify stale question-routing and memory-minting sentences in the MCP and remote server specs

**Complexity: 1/10** — spec-only edits, 0 production lines and files, 6 requirements (p=2.95)

## Goal

This pull request answers a delegated child's `audience: "caller"` question on the host that owns the run and hands a caller-supplied `memoryId` to a far-side child, but untouched paragraphs in `product/specs/remote-server.md` and `product/specs/mcp-server.md` still state as absolute rules that every question travels back to the local Janissary, that a question is never answered on the remote host, and that the far host always mints the store's identity. Qualifying those sentences removes the contradiction with the spec's own delegated-runs section, so a later change made from the stale text cannot reintroduce relaying of caller-routed questions or minting over a supplied store id.

## Requirements

1. In `remote-server.md` "MCP on the far side", the sentence "Each question call is passed back to the local Janissary" applies only to a question without `audience`, per the entry: "qualify ... so they apply to a question without `audience`".
2. In the same paragraph, "A question is never answered on the remote host" applies only to a question without `audience`.
3. The same paragraph says an `audience: "caller"` question is answered on the run's host and links to [Delegated runs on the far side](#delegated-runs-on-the-far-side), per the entry: "say an `audience: "caller"` question is answered on the run's host with a link to the delegated-runs-on-the-far-side section".
4. In `remote-server.md` "Remote memory SQL", "That host mints the store's identity at launch" says the host uses the caller-supplied id for a delegated child and otherwise mints one, per the entry: "change ... to say it uses the caller-supplied id for a delegated child and otherwise mints one".
5. In `mcp-server.md` "The `question` tool", the optional `audience` field is described with a link to `[[agent-questions]]`, per the entry: "add the optional `audience` field to the `question` tool section with a link to `product/specs/agent-questions.md`".
6. In `mcp-server.md` "Remote relay", "The `question` call travels back to the local Janissary" is qualified the same way as requirement 1, per the entry: "qualify ... in the far-side endpoint paragraph the same way".

## Design decisions

- Text-only edits to two spec files; the entry's proposal states "No code or test changes", and the behavior is already implemented and tested (see Assumptions 1–3).
- Cross-spec links use the `[[agent-questions]]` wiki-link form already used in `mcp-server.md`, and same-file links use the `#delegated-runs-on-the-far-side` anchor already used at `product/specs/remote-server.md:566`.
- The `question` tool section only names `audience` and its single value and points to `[[agent-questions]]` for routing and refusal texts, so the refusal wording keeps one owner.

## Preserved behavior

1. An ordinary question from a remote harness keeps travelling to the local panel; a regression would answer it on the far host. Pinned by `answers a caller-targeted question here and leaves an ordinary question on the relay` in `src/remote/serve-mcp.test.ts`.
2. A remote `memory` call keeps being answered on the remote host and is never relayed. These edits do not touch that sentence; no code changes, so existing `src/remote/serve-mcp.test.ts` coverage continues to pin it.

## Assumptions

1. `src/mcp/executor.ts:62` routes `if (request.audience === 'caller')` to the caller-question executor instead of the relay.
2. `src/remote/serve-delegation.ts:54` `askCaller` writes the prompt into the caller's terminal on the far host and waits for the `answer` action.
3. `src/remote/serve-mcp.ts:98` `memory ? { ...launch, memory: memoryId ?? randomUUID() } : launch` uses a supplied id and mints otherwise; `src/remote/serve-delegation-launch.ts:134` passes `launch.memoryId` through.
4. `product/specs/agent-questions.md:52` "### Caller-routed questions" owns the `audience` contract and its refusal texts.

## Existing functionality

1. `product/specs/remote-server.md:1097` "#### Delegated runs on the far side" already describes caller-routed questions and the supplied memory id; the qualified sentences link to it.
2. `product/specs/agent-memory.md:13` "A caller that supplies `memoryId` hands its own store to the child" already gives the wording to match.

## Implementation steps

1. Edit `product/specs/remote-server.md`: qualify the two question sentences in "MCP on the far side" and add the caller-routed sentence with its link; rewrite the minting sentence in "Remote memory SQL". Build command: `$janissary/scripts/run.mjs check-diff`.
2. Edit `product/specs/mcp-server.md`: add the `audience` field to "The `question` tool" and qualify the far-side sentence in "Remote relay". Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only change with no code changes; no tests are added. Verify by reading the edited paragraphs against `src/mcp/executor.ts`, `src/remote/serve-delegation.ts`, and `src/remote/serve-mcp.ts`.

## Out of scope

Edits under `documentation/user-documentation/` or `documentation/developer-documentation/`, and any change to question or memory behavior.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then grep both specs for "passed back to the local Janissary", "never answered on", "mints the store", and "travels back to the local Janissary": each remaining hit must be qualified to apply to a question without `audience` or to a launch without a supplied id. An unqualified hit shows the edit is incomplete.
