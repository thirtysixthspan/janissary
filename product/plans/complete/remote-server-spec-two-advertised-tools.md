# Bring the remote-server spec in line with the two advertised MCP tools and the local refusal of all but `question`

**Complexity: 1/10** — a prose-only correction to three passages of one spec; no production code, no edited code files, 3 requirements (p=2.56)

## Goal

The far-side MCP endpoint now advertises `memory` as well as `question`, and the local side serves only `question`, refusing every other tool by name with `Unknown MCP tool "<tool>".`. The remote-server spec still says the endpoint "serves the same question tool a local harness sees", that a call is refused when its tool name "is not one the local server advertises", and that the local side "reads exactly what the far-side harness sent". Each sentence contradicts the behavior and the Remote relay section of `product/specs/mcp-server.md`. This change corrects the three passages so a later change to the relay is judged against the real rule.

## Requirements

1. The protocol version 49 paragraph states that the local side serves only the `question` tool and refuses a call naming any other tool, including the advertised `memory` tool, with `Unknown MCP tool "<tool>".`, matching the Remote relay section of `product/specs/mcp-server.md`.
2. The "MCP on the far side" section states that the endpoint advertises the same tools as the local server but serves only `question`, and that a `memory` call is relayed and refused locally with nothing stored on either host.
3. The sentence that the local side "reads exactly what the far-side harness sent" is qualified so it holds for `question` calls only.

## Design decisions

- Only `product/specs/remote-server.md` changes. `product/specs/mcp-server.md` already carries the correct Remote relay wording, so the remote-server spec points at it rather than restating more.
- Describe only the current behavior. Later subplans of the shared-orchestration-scoped-agent-memory feature that serve `memory` on the far side are not written here.
- Code and behavior do not change.

## Preserved behavior

1. A relayed `memory` call is refused by name and creates no memory file; nothing about the refusal changes. Negative assertion: the relay must not register a call or touch the memory directory. Test: `refuses a relayed memory call by name and creates no memory file` in `src/remote/mcp-relay.test.ts`.

## Assumptions

1. The relay refuses any tool but `question` after the arguments decode to a JSON object. Anchor: `src/remote/mcp-relay.ts:19` `if (frame.tool !== QUESTION_TOOL) return { error: unknownToolError(frame.tool) };`.
2. The far-side endpoint advertises `memory` in its tool list. Anchor: `src/mcp/tools.ts:53` `export const MEMORY_TOOL = 'memory';`, with the endpoint built from the shared handler in `src/remote/serve-mcp.ts`.
3. The far side relays call arguments in the question shape. Anchor: `src/remote/serve-mcp.ts:159` `args: JSON.stringify(questionArguments(args as QuestionArgs))`, which is why the exact-arguments sentence holds for `question` calls only.

## Existing functionality

1. The Remote relay wording to match. Anchor: `product/specs/mcp-server.md:77` "The endpoint advertises both tools, but only `question` is served".
2. The existing test that pins the refusal. Anchor: `src/remote/mcp-relay.test.ts:257` `refuses a relayed memory call by name and creates no memory file`.

## Implementation steps

1. Edit the protocol version 49 paragraph of `product/specs/remote-server.md` so it says the local side serves only `question` and answers any other tool, `memory` included, with `Unknown MCP tool "<tool>".`.
2. Edit the "MCP on the far side" passage in the same file so the endpoint advertises the same tools as the local server but serves only `question`, with a `memory` call relayed, refused locally, and stored nowhere.
3. Qualify the "reads exactly what the far-side harness sent" sentence as holding for a question call.
4. Remove the resolved entry from `product/backlog/pull-request.md`, restoring the empty skeleton. Build command: `$janissary/scripts/run.mjs check-diff`.

## User interface

None. No user-facing surface changes.

## Tests

The plan changes no application behavior and introduces no code, so no tests are added. The existing relay test named under Preserved behavior stays green.

## Out of scope

- Any code or behavior change to the relay or the far-side endpoint.
- The far-side memory store, the `memory` spawn flag, and launch sweeps, which later subplans deliver and which will revise this spec themselves.
- The mcp-server spec, which is already correct.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`.
2. Read the three edited passages in `product/specs/remote-server.md` against `src/remote/mcp-relay.ts:19`, the `refuses a relayed memory call by name` test in `src/remote/mcp-relay.test.ts`, and the Remote relay section of `product/specs/mcp-server.md`. Each passage should name `question` as the only served tool, `memory` as advertised but refused with `Unknown MCP tool "memory".`, and the exact-arguments claim as limited to `question`. A leftover "not one the local server advertises" or "same question tool" means the change was not made correctly.
