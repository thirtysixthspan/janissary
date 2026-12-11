# Share ACP session guards and native tool results

**Complexity: 3/10** — ~34 added lines in five production files and nine verification scenarios (p=4.78).

## Goal

Keep local ACP prompt and callback guards consistent across all runners. Use the same native tool result mapping for core prompts and subagents.

## Requirements

1. Local runners guard the prompt and its chunk, end, and error callbacks using the runner's own activity condition. The backlog asks for one wrapper that “gates `prompt`, `onChunk`, `onEnd`, and `onError` on `active()`.”
2. Core and subagent callers use one conversion from native dispatch results to tool output, preserving the existing result priority and error wording. This satisfies the backlog's request to use `mapNativeToolResult` from both callers.

## Design decisions

- Keep the helpers in the existing ACP guard module. The session helper wraps only the local prompt interface.
- Pass each runner's existing activity predicate through directly. Remote sessions still use their own transport and loop handling.

## Preserved behavior

1. A callback arriving after abort cannot settle a core prompt. `src/acp/run-prompt.test.ts` covers this in “drops a provider error that arrives after the abort.”
2. A settled subagent ignores callbacks that arrive later. `src/subagent/attempt.test.ts` covers this in “retains one result while all late callbacks stay inert.”
3. Remote agent runs still send caller tool output back over the remote loop. `src/agent/execute.test.ts` covers this in “runs a remote run's caller tool locally and writes its result back.”
4. A string result, including empty or a core response, reaches the loop verbatim. `src/subagent/attempt-host.test.ts` covers this in “returns ordinary and core-response string results verbatim, including empty.”

## Assumptions

1. `src/acp/drive-loop.ts:121` checks `'remote' in session` to select the remote transport.
2. `src/command/manager.ts:98` defines `dispatchNativeLine` with the result fields both native callers already use.

## Existing functionality

1. `src/acp/guard-handlers.ts:4` owns `guardAcpHandlers` for callbacks from the tool loop.
2. `src/acp/run-prompt.ts:97` defines `guardedSession` with the local behavior shared by the other two runners.
3. `src/subagent/attempt-host.ts:24` maps a native dispatch via `mapCallerResult`, duplicating the core prompt's result handling.

## Implementation steps

1. In `src/acp/guard-handlers.ts`, extract `guardAcpSession` and replace the local wrappers in the core prompt, subagent attempt, and agent executor. Preserve direct transport dispatch for remote sessions. Run `$janissary/scripts/run.mjs check-diff`.
2. Extract `mapNativeToolResult` into the same module and call it from the core prompt and subagent caller. Run `$janissary/scripts/run.mjs check-diff`.
3. State the existing late-callback and result precedence behavior in `product/specs/acp.md`. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- In `src/acp/guard-handlers.test.ts`, use a fake session and toggle activity while its callbacks are retained. Verify prompt forwarding and the exact chunk, end, and error arguments while active, cancellation suppressing all three retained callbacks, and inactive prompt suppression.
- In the same suite, verify undispatched results fail even if they include a string, an empty string wins over output, core results and missing results use output, an ordinary object is JSON-encoded, and a symbol falls back to its string form.

## Out of scope

Transport routing, command policy, prompt settlement, and native dispatch behavior.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and the focused guard, core prompt, subagent attempt/host, and agent execution suites. In the fake provider fixture, switch activity off after a prompt starts and emit a chunk, completion, and error. Any forwarded event or new provider prompt after that switch is a regression.
